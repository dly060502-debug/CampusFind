from __future__ import annotations

import math

from fastapi import APIRouter, Depends, Query, Request
from sqlalchemy import and_, or_
from sqlalchemy.orm import Session, selectinload

from app.api.deps import get_current_user
from app.database import get_db
from app.models import ClaimCode, ClaimRequest, Item, User
from app.schemas.claim import ClaimSubmitRequest, ConfirmCodeRequest
from app.services.claim_service import confirm_handover, submit_claim
from app.utils.response import AppError, ok
from app.utils.serializers import claim_brief

router = APIRouter(tags=["claims"])


def _claim_options():
    return (
        selectinload(ClaimRequest.item).selectinload(Item.images),
        selectinload(ClaimRequest.item).selectinload(Item.secret_questions),
        selectinload(ClaimRequest.claimant),
        selectinload(ClaimRequest.claim_codes),
    )


def _load_claim(db: Session, claim_id: int) -> ClaimRequest | None:
    return (
        db.query(ClaimRequest)
        .options(*_claim_options())
        .filter(ClaimRequest.id == claim_id)
        .first()
    )


@router.post("/items/{item_id}/claim")
def submit_item_claim(
    item_id: int,
    payload: ClaimSubmitRequest,
    request: Request,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    item = (
        db.query(Item)
        .options(
            selectinload(Item.secret_questions),
            selectinload(Item.claims).selectinload(ClaimRequest.claim_codes),
            selectinload(Item.images),
        )
        .filter(Item.id == item_id)
        .first()
    )
    if not item:
        raise AppError(2001, "物品不存在", 404)
    result = submit_claim(
        db,
        item=item,
        claimant=user,
        answers=payload.answers,
        ip_address=request.client.host if request.client else None,
    )
    return ok(result, result["message"])


@router.get("/claims/mine")
def my_claims(
    page: int = Query(1, ge=1),
    page_size: int = Query(10, ge=1, le=50),
    sort: str = Query("newest", pattern="^(newest|oldest)$"),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    query = (
        db.query(ClaimRequest)
        .join(Item, ClaimRequest.item_id == Item.id)
        .options(*_claim_options())
        .filter(
            or_(
                ClaimRequest.claimant_id == user.id,
                and_(Item.user_id == user.id, ClaimRequest.status == "VERIFIED"),
            )
        )
    )
    total = query.count()
    order = ClaimRequest.created_at.asc() if sort == "oldest" else ClaimRequest.created_at.desc()
    rows = query.order_by(order).offset((page - 1) * page_size).limit(page_size).all()
    claims = []
    for claim in rows:
        data = claim_brief(claim)
        data["role"] = "claimant" if claim.claimant_id == user.id else "owner"
        claims.append(data)

    code_claims = (
        db.query(ClaimRequest)
        .join(Item, ClaimRequest.item_id == Item.id)
        .options(*_claim_options())
        .filter(
            ClaimRequest.status == "VERIFIED",
            or_(ClaimRequest.claimant_id == user.id, Item.user_id == user.id),
        )
        .all()
    )
    codes = []
    seen_codes = set()
    for claim in code_claims:
        for code in sorted(claim.claim_codes, key=lambda row: row.id, reverse=True):
            if code.code in seen_codes:
                continue
            seen_codes.add(code.code)
            codes.append(
                {
                    "claim_id": claim.id,
                    "item_id": claim.item_id,
                    "item_title": claim.item.title,
                    "cover_url": (
                        f"/uploads/{claim.item.images[0].thumb_path}" if claim.item.images else None
                    ),
                    "code": code.code,
                    "status": code.status,
                    "issued_at": code.issued_at.isoformat(timespec="seconds"),
                    "used_at": code.used_at.isoformat(timespec="seconds") if code.used_at else None,
                    "role": "claimant" if claim.claimant_id == user.id else "owner",
                    "can_confirm": code.status == "ISSUED" and claim.item.status == "ACTIVE",
                }
            )

    return ok(
        {
            "claims": claims,
            "codes": codes,
            "pagination": {
                "page": page,
                "page_size": page_size,
                "total": total,
                "total_pages": math.ceil(total / page_size) if total else 0,
            },
        }
    )


@router.get("/claims/{claim_id}")
def get_claim(
    claim_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    claim = _load_claim(db, claim_id)
    if not claim:
        raise AppError(2001, "认领记录不存在", 404)
    if user.id not in {claim.claimant_id, claim.item.user_id}:
        raise AppError(1003, "无权查看该认领记录", 403)
    if user.id == claim.item.user_id and claim.status != "VERIFIED":
        raise AppError(1003, "该认领尚未通过核验", 403)
    return ok(claim_brief(claim))


@router.post("/claims/{claim_id}/code/confirm")
def confirm_code(
    claim_id: int,
    payload: ConfirmCodeRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    claim = _load_claim(db, claim_id)
    if not claim:
        raise AppError(2001, "认领记录不存在", 404)
    result = confirm_handover(db, claim=claim, user=user, code=payload.code)
    return ok(result, result["message"])
