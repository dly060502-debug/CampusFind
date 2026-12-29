from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, Field

from app.schemas.item import ItemBaseOut


class ReviewRequest(BaseModel):
    action: Literal["approve", "reject", "unpublish"]
    reason: str | None = Field(default=None, max_length=200)


class ReportHandleRequest(BaseModel):
    action: Literal["resolve", "dismiss"]


class ReportOut(BaseModel):
    id: int
    item_id: int
    item_title: str
    reporter_nickname: str
    reason: str
    status: str
    created_at: str


class StatsOut(BaseModel):
    total_items: int
    published_last_7d: int
    pending_review: int
    resolved_items: int
    claim_request_count: int
    match_rate: float
    verification_pass_rate: float
    pending_reports: int
    category_distribution: list[dict]
    trend: list[dict]
    status_distribution: list[dict]
    embedding_failed: int


class AdminItemPage(BaseModel):
    items: list[ItemBaseOut]
    total: int
    page: int
    page_size: int
