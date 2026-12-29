from __future__ import annotations

import math
from datetime import datetime, timedelta

from fastapi import APIRouter, BackgroundTasks, Depends, Query
from sqlalchemy import func, or_
from sqlalchemy.orm import Session, selectinload

from app.api.deps import require_admin
from app.api.items import _load_item
from app.database import get_db
from app.models import (
    ClaimRequest,
    EmbeddingStatus,
    Item,
    ItemReport,
    ItemStatus,
    MatchLog,
    MessageType,
    User,
)
from app.schemas.admin import ReportHandleRequest, ReviewRequest
from app.services.embedding_service import embedding_service
from app.services.notification_service import notify
from app.utils.response import AppError, ok
from app.utils.serializers import item_detail, item_summary

router = APIRouter(prefix="/admin", tags=["admin"])


@router.get("/items/pending")
def pending_items(
    page: int = Query(1, ge=1),
    page_size: int = Query(10, ge=1, le=50),
    _admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    query = (
        db.query(Item)
        .options(selectinload(Item.images), selectinload(Item.owner))
        .filter(Item.status == ItemStatus.PENDING.value)
    )
    total = query.count()
    rows = (
        query.order_by(Item.created_at.asc())
        .offset((page - 1) * page_size)
        .limit(page_size)
        .all()
    )
    return ok(
        {
            "items": [item_summary(item) for item in rows],
            "total": total,
            "page": page,
            "page_size": page_size,
            "total_pages": math.ceil(total / page_size) if total else 0,
        }
    )


@router.post("/items/{item_id}/review")
def review_item(
    item_id: int,
    payload: ReviewRequest,
    background_tasks: BackgroundTasks,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    item = _load_item(db, item_id)
    if not item:
        raise AppError(2001, "物品不存在", 404)
    action = payload.action
    if action == "approve":
        if item.status != ItemStatus.PENDING.value:
            raise AppError(1001, "只有待审核物品可以通过", 400)
        item.status = ItemStatus.ACTIVE.value
        item.embedding_status = "pending"
        item.reject_reason = None
        title = "发布审核通过"
        content = f"你发布的《{item.title}》已通过审核，现已公开展示。"
        background_tasks.add_task(embedding_service.process_item, item.id)
    elif action == "reject":
        if item.status not in {ItemStatus.PENDING.value, ItemStatus.ACTIVE.value}:
            raise AppError(1001, "当前状态不能驳回", 400)
        item.status = ItemStatus.REJECTED.value
        item.reject_reason = payload.reason or "信息不完整或不符合社区规范"
        title = "发布审核未通过"
        content = f"你发布的《{item.title}》未通过审核：{item.reject_reason}"
    else:
        if item.status != ItemStatus.ACTIVE.value:
            raise AppError(1001, "只有公开中的物品可以下架", 400)
        item.status = ItemStatus.REJECTED.value
        item.reject_reason = payload.reason or "管理员下架"
        title = "物品已下架"
        content = f"你发布的《{item.title}》已被管理员下架：{item.reject_reason}"
    item.updated_at = datetime.now()
    notify(db, item.user_id, title, content, MessageType.REVIEW, item.id)
    db.commit()
    loaded = _load_item(db, item.id)
    return ok(item_detail(loaded, admin), "审核操作成功")


@router.post("/items/{item_id}/rebuild-embedding")
def rebuild_embedding(
    item_id: int,
    background_tasks: BackgroundTasks,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    item = _load_item(db, item_id)
    if not item:
        raise AppError(2001, "物品不存在", 404)
    item.embedding_status = EmbeddingStatus.PENDING.value
    db.commit()
    background_tasks.add_task(embedding_service.process_item, item.id)
    return ok({"item_id": item.id, "embedding_status": "pending"}, "已加入重建队列")


@router.get("/stats")
def stats(_admin: User = Depends(require_admin), db: Session = Depends(get_db)):
    now = datetime.now()
    week_ago = now - timedelta(days=7)
    total_items = db.query(Item).count()
    published_last_7d = db.query(Item).filter(Item.created_at >= week_ago).count()
    pending_review = db.query(Item).filter(Item.status == ItemStatus.PENDING.value).count()
    resolved_items = db.query(Item).filter(Item.status == ItemStatus.RESOLVED.value).count()
    claim_count = db.query(ClaimRequest).count()
    pending_reports = db.query(ItemReport).filter(ItemReport.status == "OPEN").count()
    embedding_failed = db.query(Item).filter(Item.embedding_status == "failed").count()

    eligible = (
        db.query(Item)
        .filter(Item.status.in_([ItemStatus.ACTIVE.value, ItemStatus.RESOLVED.value]))
        .count()
    )
    claimed_item_count = (
        db.query(func.count(func.distinct(ClaimRequest.item_id))).scalar() or 0
    )
    match_rate = round(claimed_item_count / eligible, 4) if eligible else 0.0

    attempted_claims = (
        db.query(ClaimRequest).filter(ClaimRequest.attempt_count > 0).count()
    )
    verified_claims = (
        db.query(ClaimRequest).filter(ClaimRequest.status == "VERIFIED").count()
    )
    pass_rate = round(verified_claims / attempted_claims, 4) if attempted_claims else 0.0

    category_rows = (
        db.query(Item.category, func.count(Item.id)).group_by(Item.category).all()
    )
    category_distribution = [
        {"name": category, "value": count} for category, count in category_rows
    ]

    status_rows = db.query(Item.status, func.count(Item.id)).group_by(Item.status).all()
    status_distribution = [
        {
            "name": {
                "PENDING": "待审核",
                "ACTIVE": "公开中",
                "RESOLVED": "已解决",
                "EXPIRED": "已归档",
                "REJECTED": "已下架",
            }.get(status, status),
            "value": count,
        }
        for status, count in status_rows
    ]

    trend = []
    for offset in range(6, -1, -1):
        day_start = (now - timedelta(days=offset)).replace(hour=0, minute=0, second=0, microsecond=0)
        day_end = day_start + timedelta(days=1)
        item_count = (
            db.query(Item)
            .filter(Item.created_at >= day_start, Item.created_at < day_end)
            .count()
        )
        claim_count_day = (
            db.query(ClaimRequest)
            .filter(ClaimRequest.created_at >= day_start, ClaimRequest.created_at < day_end)
            .count()
        )
        trend.append(
            {
                "date": day_start.strftime("%m-%d"),
                "items": item_count,
                "claims": claim_count_day,
            }
        )

    return ok(
        {
            "total_items": total_items,
            "published_last_7d": published_last_7d,
            "pending_review": pending_review,
            "resolved_items": resolved_items,
            "claim_request_count": claim_count,
            "match_rate": match_rate,
            "verification_pass_rate": pass_rate,
            "pending_reports": pending_reports,
            "category_distribution": category_distribution,
            "trend": trend,
            "status_distribution": status_distribution,
            "embedding_failed": embedding_failed,
        }
    )


@router.get("/reports")
def list_reports(
    status: str = Query("OPEN", pattern="^(OPEN|RESOLVED|ALL)$"),
    page: int = Query(1, ge=1),
    page_size: int = Query(50, ge=1, le=100),
    sort: str = Query("newest", pattern="^(newest|oldest)$"),
    _admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    query = db.query(ItemReport).options(selectinload(ItemReport.item), selectinload(ItemReport.reporter))
    if status != "ALL":
        query = query.filter(ItemReport.status == status)
    total = query.count()
    order = ItemReport.created_at.asc() if sort == "oldest" else ItemReport.created_at.desc()
    rows = query.order_by(order).offset((page - 1) * page_size).limit(page_size).all()
    return ok(
        {
            "total": total,
            "page": page,
            "page_size": page_size,
            "items": [
                {
                    "id": report.id,
                    "item_id": report.item_id,
                    "item_title": report.item.title if report.item else "已删除物品",
                    "reporter_nickname": report.reporter.nickname,
                    "reason": report.reason,
                    "status": report.status,
                    "created_at": report.created_at.isoformat(timespec="seconds"),
                }
                for report in rows
            ]
        }
    )


@router.post("/reports/{report_id}/handle")
def handle_report(
    report_id: int,
    payload: ReportHandleRequest,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    report = db.query(ItemReport).filter(ItemReport.id == report_id).first()
    if not report:
        raise AppError(2001, "举报记录不存在", 404)
    if report.status != "OPEN":
        raise AppError(1001, "该举报已处理", 400)
    report.status = "RESOLVED"
    report.handled_at = datetime.now()
    if payload.action == "resolve":
        item = db.get(Item, report.item_id)
        if item and item.status == ItemStatus.ACTIVE.value:
            item.status = ItemStatus.REJECTED.value
            item.reject_reason = f"因举报下架：{report.reason}"
            notify(
                db,
                item.user_id,
                "物品因举报下架",
                f"《{item.title}》因“{report.reason}”被管理员下架。如有疑问请联系管理员。",
                MessageType.REVIEW,
                item.id,
            )
    db.commit()
    return ok({"id": report.id, "status": report.status, "action": payload.action}, "举报已处理")


@router.get("/match-logs")
def match_logs(
    limit: int = Query(50, ge=1, le=200),
    _admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    rows = db.query(MatchLog).order_by(MatchLog.created_at.desc()).limit(limit).all()
    return ok(
        {
            "items": [
                {
                    "id": row.id,
                    "query_type": row.query_type,
                    "query_text": row.query_text,
                    "result_item_id": row.result_item_id,
                    "score_total": row.score_total,
                    "score_text": row.score_text,
                    "score_image": row.score_image,
                    "score_struct": row.score_struct,
                    "created_at": row.created_at.isoformat(timespec="seconds"),
                }
                for row in rows
            ]
        }
    )
