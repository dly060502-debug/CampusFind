from __future__ import annotations

from sqlalchemy.orm import Session

from app.models import Message, MessageType


def notify(
    db: Session,
    user_id: int,
    title: str,
    content: str,
    message_type: MessageType = MessageType.SYSTEM,
    related_item_id: int | None = None,
) -> Message:
    message = Message(
        user_id=user_id,
        type=message_type.value,
        title=title,
        content=content,
        related_item_id=related_item_id,
    )
    db.add(message)
    return message
