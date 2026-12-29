from __future__ import annotations

from pydantic import BaseModel


class MessageOut(BaseModel):
    id: int
    type: str
    title: str
    content: str
    related_item_id: int | None = None
    is_read: bool
    created_at: str


class MessageListOut(BaseModel):
    items: list[MessageOut]
    unread: int
    total: int
    page: int
    page_size: int
