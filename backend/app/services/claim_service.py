from __future__ import annotations

import math
from datetime import datetime, timedelta

from sqlalchemy.orm import Session

from app.config import settings
from app.models import (
    ClaimAttempt,
    ClaimCode,
    ClaimRequest,
    ClaimStatus,
    Item,
    ItemStatus,
    MessageType,
    User,
)
from app.services.notification_service import notify
from app.utils.hashing import compare_hashes
from app.utils.response import AppError
from app.utils.security import generate_claim_code, mask_ip
from app.utils.serializers import iso


def required_correct(total_questions: int) -> int:
    return max(1, math.ceil(total_questions * settings.CLAIM_PASS_RATIO))


def _issue_code(db: Session, claim: ClaimRequest) -> ClaimCode:
    for _ in range(20):
        code = generate_claim_code()
        if not db.query(ClaimCode).filter(ClaimCode.code == code).first():
            break
    else:  # pragma: no cover - 极低概率
        raise AppError(5000, "认领码生成失败，请稍后重试", 500)

    claim_code = ClaimCode(
        item_id=claim.item_id,
        claim_request_id=claim.id,
        code=code,
        status="ISSUED",
        issued_at=datetime.now(),
    )
    db.add(claim_code)
    db.flush()
    return claim_code


def submit_claim(
    db: Session,
    *,
    item: Item,
    claimant: User,
    answers: list,
    ip_address: str | None = None,
) -> dict:
    if item.type != "FOUND":
        raise AppError(1001, "只有拾物信息可以申请认领", 400)
    if item.status != ItemStatus.ACTIVE.value:
        raise AppError(1001, "该物品当前不可认领", 400)
    if item.user_id == claimant.id:
        raise AppError(1003, "不能认领自己发布的拾物", 403)
    if not item.secret_questions:
        raise AppError(1001, "该物品未设置核验问题", 400)

    questions = {question.id: question for question in item.secret_questions}
    submitted = {}
    for answer in answers:
        if answer.question_id in submitted:
            raise AppError(1001, "同一道题不能重复提交", 400)
        if answer.question_id not in questions:
            raise AppError(1001, "核验问题不属于该物品", 400)
        submitted[answer.question_id] = answer.answer_hash.lower()
    if set(submitted) != set(questions):
        raise AppError(1001, "请回答全部隐藏特征问题", 400)

    claim = (
        db.query(ClaimRequest)
        .filter(ClaimRequest.item_id == item.id, ClaimRequest.claimant_id == claimant.id)
        .first()
    )
    if claim is None:
        claim = ClaimRequest(item_id=item.id, claimant_id=claimant.id, status=ClaimStatus.PENDING.value)
        db.add(claim)
        db.flush()
    elif claim.status == ClaimStatus.VERIFIED.value:
        raise AppError(1001, "该物品已通过你的认领核验，请前往“我的认领码”查看", 400)
    elif claim.status == ClaimStatus.LOCKED.value:
        raise AppError(3001, "核验次数已用尽，该物品的认领通道已锁定", 403)

    now = datetime.now()
    if claim.cooldown_until and claim.cooldown_until > now:
        remaining = int((claim.cooldown_until - now).total_seconds())
        raise AppError(
            3001,
            f"核验失败后需要冷却，约 {max(1, remaining // 60)} 分钟后可重试",
            429,
            {"cooldown_until": iso(claim.cooldown_until), "remaining_seconds": remaining},
        )

    correct_count = 0
    for question in item.secret_questions:
        answer_hash = submitted[question.id]
        is_correct = compare_hashes(answer_hash, question.answer_hash)
        correct_count += int(is_correct)
        db.add(
            ClaimAttempt(
                claim_request_id=claim.id,
                question_id=question.id,
                answer_hash=answer_hash,
                is_correct=is_correct,
                ip_masked=mask_ip(ip_address),
            )
        )

    claim.attempt_count += 1
    threshold = required_correct(len(item.secret_questions))
    passed = correct_count >= threshold

    if passed:
        claim.status = ClaimStatus.VERIFIED.value
        claim.verified_at = now
        claim.cooldown_until = None
        claim_code = _issue_code(db, claim)
        notify(
            db,
            claimant.id,
            "认领核验通过",
            f"你已通过《{item.title}》的隐藏特征核验，认领码：{claim_code.code}。请在“我的认领码”中出示。",
            MessageType.CLAIM_VERIFIED,
            item.id,
        )
        notify(
            db,
            item.user_id,
            "拾物产生认领申请",
            f"你发布的《{item.title}》已有失主通过核验，认领码：{claim_code.code}。请当面核对物品后确认交接。",
            MessageType.CLAIM_CODE,
            item.id,
        )
        db.commit()
        return {
            "passed": True,
            "message": "核验通过，认领码已生成",
            "claim_id": claim.id,
            "status": claim.status,
            "correct_count": correct_count,
            "total_questions": len(item.secret_questions),
            "required_correct": threshold,
            "attempts_left": settings.CLAIM_MAX_ATTEMPTS - claim.attempt_count,
            "cooldown_until": None,
            "claim_code": claim_code.code,
        }

    attempts_left = max(0, settings.CLAIM_MAX_ATTEMPTS - claim.attempt_count)
    if attempts_left <= 0:
        claim.status = ClaimStatus.LOCKED.value
        claim.cooldown_until = None
    else:
        claim.cooldown_until = now + timedelta(minutes=settings.CLAIM_COOLDOWN_MINUTES)
    db.commit()
    return {
        "passed": False,
        "message": "特征不匹配，请补充更多细节后重试",
        "claim_id": claim.id,
        "status": claim.status,
        "correct_count": None,
        "total_questions": len(item.secret_questions),
        "required_correct": threshold,
        "attempts_left": attempts_left,
        "cooldown_until": iso(claim.cooldown_until),
        "claim_code": None,
    }


def confirm_handover(db: Session, *, claim: ClaimRequest, user: User, code: str) -> dict:
    item = claim.item
    if user.id not in {claim.claimant_id, item.user_id}:
        raise AppError(1003, "无权操作该认领码", 403)
    if claim.status != ClaimStatus.VERIFIED.value:
        raise AppError(1001, "该认领尚未通过核验", 400)
    claim_code = (
        db.query(ClaimCode)
        .filter(ClaimCode.claim_request_id == claim.id, ClaimCode.code == code.strip().upper())
        .first()
    )
    if not claim_code:
        raise AppError(1001, "认领码不正确", 400)
    if claim_code.status == "USED":
        raise AppError(1001, "该认领码已被核销", 400)
    if claim_code.status == "EXPIRED":
        raise AppError(1001, "该认领码已过期", 400)
    if claim_code.issued_at + timedelta(hours=settings.CLAIM_CODE_TTL_HOURS) < datetime.now():
        claim_code.status = "EXPIRED"
        db.commit()
        raise AppError(1001, "该认领码已过期", 400)
    if item.status == ItemStatus.RESOLVED.value:
        raise AppError(1001, "物品已完成交接", 400)
    if item.status != ItemStatus.ACTIVE.value:
        raise AppError(1001, "物品当前状态不可交接", 400)

    claim_code.status = "USED"
    claim_code.used_at = datetime.now()
    item.status = ItemStatus.RESOLVED.value
    item.updated_at = datetime.now()
    notify(
        db,
        claim.claimant_id,
        "交接完成",
        f"《{item.title}》已完成交接，感谢你使用寻迹。",
        MessageType.ITEM_RESOLVED,
        item.id,
    )
    notify(
        db,
        item.user_id,
        "交接完成",
        f"你发布的《{item.title}》已确认交接并标记为已解决。",
        MessageType.ITEM_RESOLVED,
        item.id,
    )
    db.commit()
    return {
        "success": True,
        "item_id": item.id,
        "claim_id": claim.id,
        "item_status": item.status,
        "code_status": claim_code.status,
        "used_at": iso(claim_code.used_at),
        "message": "交接确认成功，物品已标记为已解决",
    }
