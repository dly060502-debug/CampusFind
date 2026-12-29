from __future__ import annotations

from datetime import datetime

from pydantic import BaseModel, Field, field_validator

from app.config import settings
from app.models.enums import ItemType
from app.schemas.item import ItemBaseOut


class MatchFilters(BaseModel):
    category: str | None = None
    colors: list[str] = []
    item_type: ItemType = ItemType.FOUND
    time_window_hours: int | None = None
    lat: float | None = Field(default=None, ge=-90, le=90)
    lng: float | None = Field(default=None, ge=-180, le=180)
    radius_m: float | None = Field(default=None, gt=0, le=10000)
    occurred_at: datetime | None = None

    @field_validator("colors")
    @classmethod
    def valid_colors(cls, value: list[str]) -> list[str]:
        unknown = [color for color in value if color not in settings.COLORS]
        if unknown:
            raise ValueError(f"不支持的颜色：{', '.join(unknown)}")
        return list(dict.fromkeys(value))

    @field_validator("time_window_hours")
    @classmethod
    def valid_window(cls, value: int | None) -> int | None:
        if value is not None and value not in (24, 168, 720):
            raise ValueError("时间窗仅支持 24 / 168 / 720 小时")
        return value


class MatchTextRequest(BaseModel):
    query: str = Field(min_length=1, max_length=500)
    filters: MatchFilters = MatchFilters()
    page_size: int = Field(default=10, ge=1, le=20)


class MatchScores(BaseModel):
    total: float
    text: float | None = None
    image: float | None = None
    struct: float | None = None


class MatchBreakdown(BaseModel):
    category: float | None = None
    color: float | None = None
    location: float | None = None
    time: float | None = None


class MatchResult(BaseModel):
    item: ItemBaseOut
    scores: MatchScores
    breakdown: MatchBreakdown
    reasons: list[str]
    distance_m: float | None = None
    time_delta_hours: float | None = None


class MatchResponse(BaseModel):
    query_type: str
    query_text: str | None = None
    total: int
    matches: list[MatchResult]
    degraded_channels: list[str]
    unavailable_channels: list[str]
    suggestions: list[str]
    weights: dict[str, float]
