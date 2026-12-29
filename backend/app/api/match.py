from __future__ import annotations

import json
from pathlib import Path

from fastapi import APIRouter, Depends, File, Form, UploadFile
from pydantic import ValidationError
from sqlalchemy.orm import Session

from app.config import settings
from app.database import get_db
from app.schemas.match import MatchFilters, MatchTextRequest
from app.services.match_service import run_match
from app.utils.image_utils import validate_and_save_upload
from app.utils.response import AppError, ok

router = APIRouter(prefix="/match", tags=["match"])


def _parse_filters(raw: str | None) -> MatchFilters:
    if not raw:
        return MatchFilters()
    try:
        parsed = json.loads(raw)
        return MatchFilters.model_validate(parsed)
    except (json.JSONDecodeError, ValidationError) as exc:
        raise AppError(1001, f"筛选条件格式不正确：{exc}", 400) from None


def _response_payload(result, query_type: str, query_text: str | None) -> dict:
    return {
        "query_type": query_type,
        "query_text": query_text,
        "total": len(result.matches),
        "matches": result.matches,
        "degraded_channels": result.degraded_channels,
        "unavailable_channels": result.unavailable_channels,
        "suggestions": [],
        "weights": result.weights,
    }


@router.post("/text")
def match_text(payload: MatchTextRequest, db: Session = Depends(get_db)):
    result = run_match(
        db,
        query_type="TEXT",
        query_text=payload.query.strip(),
        filters=payload.filters,
        page_size=payload.page_size,
    )
    data = _response_payload(result, "TEXT", payload.query.strip())
    data["suggestions"] = _suggestions(data["total"])
    return ok(data)


def _suggestions(total: int) -> list[str]:
    if total == 0:
        return [
            "把时间窗放宽到最近 7 天",
            "把地点范围扩大到 1 公里",
            "补充类别、颜色或更具体的外观描述",
        ]
    if total < 3:
        return ["试试补充颜色或类别", "扩大地点范围可能有更多线索"]
    return []


@router.post("/image")
async def match_image(
    image: UploadFile = File(...),
    query: str | None = Form(None),
    filters: str | None = Form(None),
    page_size: int = Form(10),
    db: Session = Depends(get_db),
):
    parsed_filters = _parse_filters(filters)
    if not 1 <= page_size <= 20:
        raise AppError(1001, "page_size 需在 1–20 之间", 400)
    saved = validate_and_save_upload(image, 0)
    saved["thumb_path"] = f"thumbs/{saved['file_path']}"
    image_path = settings.UPLOAD_DIR / saved["file_path"]
    try:
        result = run_match(
            db,
            query_type="IMAGE",
            query_text=query.strip() if query else None,
            query_image_path=image_path,
            query_image_features=saved.get("feature_json"),
            filters=parsed_filters,
            page_size=page_size,
        )
        data = _response_payload(result, "IMAGE", query.strip() if query else None)
        data["suggestions"] = _suggestions(data["total"])
        return ok(data)
    finally:
        for path in (settings.UPLOAD_DIR / saved["file_path"], settings.UPLOAD_DIR / saved["thumb_path"]):
            try:
                path.unlink(missing_ok=True)
            except OSError:
                pass
