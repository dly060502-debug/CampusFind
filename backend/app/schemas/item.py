from __future__ import annotations

from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field, field_validator

from app.config import settings

Category = Literal["证件", "电子产品", "书籍", "水杯", "钥匙", "衣物", "其他"]


class ItemImageOut(BaseModel):
    id: int
    url: str
    thumb_url: str
    width: int
    height: int
    order: int


class SecretQuestionOut(BaseModel):
    id: int
    question_text: str
    order: int


class OwnerOut(BaseModel):
    id: int
    nickname: str
    avatar_color: str


class ItemBaseOut(BaseModel):
    id: int
    type: str
    title: str
    description: str
    category: str
    colors: list[str]
    location_name: str
    location_lat: float
    location_lng: float
    occurred_at: datetime
    status: str
    embedding_status: str
    created_at: datetime
    updated_at: datetime
    owner: OwnerOut
    images: list[ItemImageOut]


class ItemDetailOut(ItemBaseOut):
    secret_questions: list[SecretQuestionOut] = []
    claim_count: int = 0
    can_claim: bool = False
    my_claim: dict | None = None
    my_claim_code: dict | None = None


class ItemUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=2, max_length=120)
    description: str | None = Field(default=None, min_length=4, max_length=2000)
    category: Category | None = None
    colors: list[str] | None = None
    location_name: str | None = Field(default=None, max_length=80)
    location_lat: float | None = Field(default=None, ge=-90, le=90)
    location_lng: float | None = Field(default=None, ge=-180, le=180)
    occurred_at: datetime | None = None

    @field_validator("colors")
    @classmethod
    def valid_colors(cls, value):
        if value is None:
            return value
        unknown = [c for c in value if c not in settings.COLORS]
        if unknown:
            raise ValueError(f"不支持的颜色：{', '.join(unknown)}")
        return list(dict.fromkeys(value))


class ResolveRequest(BaseModel):
    note: str | None = Field(default=None, max_length=200)


class ReportRequest(BaseModel):
    reason: str = Field(min_length=2, max_length=200)


class ItemListQuery(BaseModel):
    page: int = 1
    page_size: int = 12
    type: str | None = None
    category: str | None = None
    status: str | None = None
    sort: str = "newest"
