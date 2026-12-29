from __future__ import annotations

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.database import get_db
from app.models import Message, User
from app.utils.response import AppError, ok
from app.utils.serializers import iso

router = APIRouter(prefix="/messages", tags=["messages"])


def _message_dict(message: Message) -> dict:
    return {
        "id": message.id,
        "type": message.type,
        "title": message.title,
        "content": message.content,
        "related_item_id": message.related_item_id,
        "is_read": message.is_read,
        "created_at": iso(message.created_at),
    }


@router.get("")
def list_messages(
    page: int = Query(1, ge=1),
    page_size: int = Query(10, ge=1, le=50),
    unread_only: bool = Query(False),
    sort: str = Query("newest", pattern="^(newest|oldest)$"),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    base = db.query(Message).filter(Message.user_id == user.id)
    unread = base.filter(Message.is_read.is_(False)).count()
    query = base.filter(Message.is_read.is_(False)) if unread_only else base
    total = query.count()
    order = Message.created_at.asc() if sort == "oldest" else Message.created_at.desc()
    rows = query.order_by(order).offset((page - 1) * page_size).limit(page_size).all()
    return ok(
        {
            "items": [_message_dict(message) for message in rows],
            "unread": unread,
            "total": total,
            "page": page,
            "page_size": page_size,
        }
    )


@router.get("/unread-count")
def unread_count(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    count = (
        db.query(Message)
        .filter(Message.user_id == user.id, Message.is_read.is_(False))
        .count()
    )
    return ok({"unread": count})


@router.post("/read-all")
def read_all(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    changed = (
        db.query(Message)
        .filter(Message.user_id == user.id, Message.is_read.is_(False))
        .update({Message.is_read: True}, synchronize_session=False)
    )
    db.commit()
    return ok({"updated": changed}, "全部标记为已读")


@router.post("/{message_id}/read")
def mark_read(
    message_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    message = db.get(Message, message_id)
    if not message:
        raise AppError(2001, "消息不存在", 404)
    if message.user_id != user.id:
        raise AppError(1003, "无权操作该消息", 403)
    message.is_read = True
    db.commit()
    return ok({"id": message.id, "is_read": True})
