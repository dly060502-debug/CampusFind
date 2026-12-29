from __future__ import annotations

import json
import math
import re
from datetime import datetime, timedelta

from fastapi import APIRouter, BackgroundTasks, Depends, File, Form, Query, Request, UploadFile
from sqlalchemy import or_
from sqlalchemy.orm import Session, selectinload

from app.api.deps import get_current_user, get_optional_user
from app.config import settings
from app.database import get_db
from app.models import ClaimRequest, Item, ItemImage, ItemReport, ItemStatus, ItemType, SecretQuestion, User
from app.schemas.item import ItemUpdate, ReportRequest, ResolveRequest
from app.services.embedding_service import embedding_service
from app.services.notification_service import notify
from app.utils.image_utils import validate_and_save_upload
from app.utils.response import AppError, ok
from app.utils.serializers import item_detail, item_summary

router = APIRouter(prefix="/items", tags=["items"])

HASH_RE = re.compile(r"^[0-9a-fA-F]{64}$")


def _load_item(db: Session, item_id: int) -> Item | None:
    return (
        db.query(Item)
        .options(
            selectinload(Item.images),
            selectinload(Item.owner),
            selectinload(Item.secret_questions),
            selectinload(Item.claims).selectinload(ClaimRequest.claim_codes),
        )
        .filter(Item.id == item_id)
        .first()
    )


def _parse_datetime(raw: str, field_name: str) -> datetime:
    try:
        dt = datetime.fromisoformat(raw.replace("Z", "+00:00"))
    except (ValueError, AttributeError):
        raise AppError(1001, f"{field_name}格式不正确", 400) from None
    if dt.tzinfo is not None:
        dt = dt.astimezone().replace(tzinfo=None)
    return dt


def _parse_list(raw: str | None, field_name: str) -> list:
    if not raw:
        return []
    try:
        value = json.loads(raw)
    except json.JSONDecodeError:
        raise AppError(1001, f"{field_name}不是有效的 JSON", 400) from None
    if not isinstance(value, list):
        raise AppError(1001, f"{field_name}必须是数组", 400)
    return value


def _cleanup_files(rows: list[dict]) -> None:
    for row in rows:
        for key in ("file_path", "thumb_path"):
            path = settings.UPLOAD_DIR / row[key]
            try:
                path.unlink(missing_ok=True)
            except OSError:
                pass


def _can_view(item: Item, user: User | None) -> bool:
    if item.status in {"ACTIVE", "RESOLVED", "EXPIRED"}:
        return True
    if not user:
        return False
    return user.role == "admin" or user.id == item.user_id


@router.post("", status_code=201)
async def create_item(
    background_tasks: BackgroundTasks,
    type: str = Form(...),
    title: str = Form(...),
    description: str = Form(...),
    category: str = Form(...),
    colors: str = Form("[]"),
    location_name: str = Form(...),
    location_lat: float = Form(...),
    location_lng: float = Form(...),
    occurred_at: str = Form(...),
    secret_questions: str = Form("[]"),
    images: list[UploadFile] | None = File(None),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    item_type = type.strip().upper()
    if item_type not in {ItemType.LOST.value, ItemType.FOUND.value}:
        raise AppError(1001, "发布类型只能是 LOST 或 FOUND", 400)
    title = title.strip()
    description = description.strip()
    if not (2 <= len(title) <= 120):
        raise AppError(1001, "标题长度需在 2–120 字之间", 400)
    if not (4 <= len(description) <= 2000):
        raise AppError(1001, "描述长度需在 4–2000 字之间", 400)
    if category not in settings.CATEGORIES:
        raise AppError(1001, "物品类别不在支持范围内", 400)
    color_list = _parse_list(colors, "colors")
    if any(color not in settings.COLORS for color in color_list):
        raise AppError(1001, "包含不支持的颜色", 400)
    color_list = list(dict.fromkeys(color_list))
    if not (-90 <= location_lat <= 90 and -180 <= location_lng <= 180):
        raise AppError(1001, "地点坐标不合法", 400)
    occurred = _parse_datetime(occurred_at, "发生时间")
    if occurred > datetime.now().replace(microsecond=0) + timedelta(days=1):
        raise AppError(1001, "发生时间不能晚于明天", 400)

    if not images or len(images) == 0:
        raise AppError(1001, "请至少上传 1 张图片", 400)
    if len(images) > settings.MAX_IMAGE_COUNT:
        raise AppError(1001, "最多上传 3 张图片", 400)

    question_rows: list[dict] = []
    if item_type == ItemType.FOUND.value:
        raw_questions = _parse_list(secret_questions, "secret_questions")
        if not 1 <= len(raw_questions) <= 3:
            raise AppError(1001, "拾物必须设置 1–3 个隐藏特征问题", 400)
        for row in raw_questions:
            if not isinstance(row, dict):
                raise AppError(1001, "隐藏问题格式不正确", 400)
            text = str(row.get("question_text", "")).strip()
            answer_hash = str(row.get("answer_hash", "")).strip().lower()
            if not (2 <= len(text) <= 160):
                raise AppError(1001, "隐藏问题长度需在 2–160 字之间", 400)
            if not HASH_RE.fullmatch(answer_hash):
                raise AppError(1001, "隐藏答案必须是 SHA-256 哈希", 400)
            question_rows.append({"question_text": text, "answer_hash": answer_hash})

    saved: list[dict] = []
    try:
        for index, upload in enumerate(images):
            saved.append(validate_and_save_upload(upload, index))

        item = Item(
            user_id=user.id,
            type=item_type,
            title=title,
            description=description,
            category=category,
            colors=color_list,
            location_name=location_name.strip()[:80] or "未标注地点",
            location_lat=location_lat,
            location_lng=location_lng,
            occurred_at=occurred,
            status=ItemStatus.PENDING.value,
            embedding_status="pending",
        )
        db.add(item)
        db.flush()
        for data in saved:
            db.add(
                ItemImage(
                    item_id=item.id,
                    file_path=data["file_path"],
                    thumb_path=data["thumb_path"],
                    width=data["width"],
                    height=data["height"],
                    order_index=data["order_index"],
                    feature_json=data.get("feature_json"),
                )
            )
        for index, row in enumerate(question_rows):
            db.add(
                SecretQuestion(
                    item_id=item.id,
                    question_text=row["question_text"],
                    answer_hash=row["answer_hash"],
                    order_index=index,
                )
            )
        db.commit()
    except Exception:
        db.rollback()
        _cleanup_files(saved)
        raise

    background_tasks.add_task(embedding_service.process_item, item.id)
    loaded = _load_item(db, item.id)
    return ok(item_detail(loaded, user), "发布成功，等待管理员审核")


@router.get("")
def list_items(
    page: int = Query(1, ge=1),
    page_size: int = Query(12, ge=1, le=50),
    type: str | None = Query(None),
    category: str | None = Query(None),
    sort: str = Query("newest", pattern="^(newest|oldest|occurred)$"),
    keyword: str | None = Query(None, max_length=80),
    mine: bool = Query(False),
    status: str | None = Query(None),
    user: User | None = Depends(get_optional_user),
    db: Session = Depends(get_db),
):
    query = db.query(Item).options(selectinload(Item.images), selectinload(Item.owner))
    if mine:
        if not user:
            raise AppError(1002, "请先登录", 401)
        query = query.filter(Item.user_id == user.id)
        if status:
            query = query.filter(Item.status == status)
    else:
        query = query.filter(Item.status == ItemStatus.ACTIVE.value)
    if type:
        normalized = type.upper()
        if normalized not in {"LOST", "FOUND"}:
            raise AppError(1001, "type 只能是 LOST 或 FOUND", 400)
        query = query.filter(Item.type == normalized)
    if category:
        query = query.filter(Item.category == category)
    if keyword:
        like = f"%{keyword.strip()}%"
        query = query.filter(or_(Item.title.like(like), Item.description.like(like), Item.location_name.like(like)))
    total = query.count()
    if sort == "oldest":
        query = query.order_by(Item.created_at.asc())
    elif sort == "occurred":
        query = query.order_by(Item.occurred_at.desc())
    else:
        query = query.order_by(Item.created_at.desc())
    rows = query.offset((page - 1) * page_size).limit(page_size).all()
    return ok(
        {
            "items": [item_summary(item) for item in rows],
            "pagination": {
                "page": page,
                "page_size": page_size,
                "total": total,
                "total_pages": math.ceil(total / page_size) if total else 0,
            },
        }
    )


@router.get("/{item_id}")
def get_item(
    item_id: int,
    user: User | None = Depends(get_optional_user),
    db: Session = Depends(get_db),
):
    item = _load_item(db, item_id)
    if not item or not _can_view(item, user):
        raise AppError(2001, "物品不存在或已下架", 404)
    return ok(item_detail(item, user))


@router.patch("/{item_id}")
def update_item(
    item_id: int,
    payload: ItemUpdate,
    background_tasks: BackgroundTasks,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    item = _load_item(db, item_id)
    if not item:
        raise AppError(2001, "物品不存在", 404)
    if item.user_id != user.id:
        raise AppError(1003, "只能编辑自己发布的物品", 403)
    claim_exists = db.query(ClaimRequest).filter(ClaimRequest.item_id == item.id).count()
    if claim_exists:
        raise AppError(1001, "已有认领申请，无法再编辑", 400)
    if item.status == ItemStatus.RESOLVED.value:
        raise AppError(1001, "已解决的物品不可编辑", 400)

    for field, value in payload.model_dump(exclude_unset=True).items():
        if field == "occurred_at" and value is not None and value.tzinfo is not None:
            value = value.astimezone().replace(tzinfo=None)
        setattr(item, field, value)
    item.embedding_status = "pending"
    item.updated_at = datetime.now()
    db.commit()
    background_tasks.add_task(embedding_service.process_item, item.id)
    loaded = _load_item(db, item.id)
    return ok(item_detail(loaded, user), "修改成功")


@router.post("/{item_id}/resolve")
def resolve_item(
    item_id: int,
    _payload: ResolveRequest | None = None,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    item = _load_item(db, item_id)
    if not item:
        raise AppError(2001, "物品不存在", 404)
    if item.user_id != user.id and user.role != "admin":
        raise AppError(1003, "只能操作自己发布的物品", 403)
    if item.status == ItemStatus.RESOLVED.value:
        return ok(item_detail(item, user), "物品已经是已解决状态")
    item.status = ItemStatus.RESOLVED.value
    item.updated_at = datetime.now()
    for claim in item.claims:
        if claim.status == "VERIFIED":
            notify(
                db,
                claim.claimant_id,
                "物品已标记为解决",
                f"你认领的《{item.title}》已被发布者标记为已解决。",
                related_item_id=item.id,
            )
    db.commit()
    loaded = _load_item(db, item_id)
    return ok(item_detail(loaded, user), "已标记为已解决")


@router.post("/{item_id}/unpublish")
def unpublish_item(
    item_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    item = _load_item(db, item_id)
    if not item:
        raise AppError(2001, "物品不存在", 404)
    if item.user_id != user.id:
        raise AppError(1003, "只能下架自己发布的物品", 403)
    if any(claim.status in {"PENDING", "VERIFIED"} for claim in item.claims):
        raise AppError(1001, "存在进行中的认领流程，暂时不能下架", 400)
    item.status = ItemStatus.REJECTED.value
    item.reject_reason = "发布者主动下架"
    db.commit()
    loaded = _load_item(db, item_id)
    return ok(item_detail(loaded, user), "已下架")


@router.post("/{item_id}/report", status_code=201)
def report_item(
    item_id: int,
    payload: ReportRequest,
    request: Request,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    item = _load_item(db, item_id)
    if not item:
        raise AppError(2001, "物品不存在", 404)
    existing = (
        db.query(ItemReport)
        .filter(
            ItemReport.item_id == item_id,
            ItemReport.reporter_id == user.id,
            ItemReport.status == "OPEN",
        )
        .first()
    )
    if existing:
        raise AppError(1001, "你已经举报过该物品，请等待处理", 400)
    report = ItemReport(item_id=item.id, reporter_id=user.id, reason=payload.reason.strip())
    db.add(report)
    db.commit()
    return ok({"id": report.id, "status": report.status}, "举报已提交，管理员会尽快处理")
