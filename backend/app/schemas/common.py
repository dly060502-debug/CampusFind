from __future__ import annotations

from typing import Any, Generic, TypeVar

from pydantic import BaseModel

T = TypeVar("T")


class ApiResponse(BaseModel, Generic[T]):
    code: int = 0
    message: str = "ok"
    data: T | None = None


class PageMeta(BaseModel):
    page: int
    page_size: int
    total: int
    total_pages: int


class PageData(BaseModel, Generic[T]):
    items: list[T]
    pagination: PageMeta


class ErrorBody(BaseModel):
    code: int
    message: str
    data: Any | None = None
