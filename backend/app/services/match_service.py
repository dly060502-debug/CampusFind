from __future__ import annotations

import math
import re
from dataclasses import dataclass, field
from datetime import datetime, timedelta
from pathlib import Path

from sqlalchemy.orm import Session, selectinload

from app.config import settings
from app.models import Item, ItemStatus, MatchLog
from app.schemas.match import MatchFilters
from app.services.embedding_service import embedding_service
from app.services.text_features import CATEGORY_HINTS, build_item_text, expand_text
from app.utils.image_utils import histogram_similarity
from app.utils.serializers import item_summary


def haversine_m(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    radius = 6371000.0
    phi1, phi2 = math.radians(lat1), math.radians(lat2)
    d_phi = math.radians(lat2 - lat1)
    d_lambda = math.radians(lng2 - lng1)
    a = math.sin(d_phi / 2) ** 2 + math.cos(phi1) * math.cos(phi2) * math.sin(d_lambda / 2) ** 2
    return 2 * radius * math.asin(math.sqrt(a))


def infer_category(text: str) -> str | None:
    text = (text or "").lower()
    best_category, best_hits = None, 0
    for category, hints in CATEGORY_HINTS.items():
        hits = sum(1 for hint in hints if hint in text)
        if category in text:
            hits += 3
        if hits > best_hits:
            best_category, best_hits = category, hits
    return best_category if best_hits else None


def infer_colors(text: str) -> list[str]:
    text = (text or "").lower()
    return [color for color in settings.COLORS if color in text]


def infer_time(text: str) -> datetime | None:
    text = text or ""
    now = datetime.now()
    match = re.search(r"(\d+)\s*小时前", text)
    if match:
        return now - timedelta(hours=int(match.group(1)))
    match = re.search(r"(\d+)\s*天前", text)
    if match:
        return now - timedelta(days=int(match.group(1)))
    if "昨天" in text:
        return now - timedelta(days=1)
    if "前天" in text:
        return now - timedelta(days=2)
    if "今天" in text or "刚才" in text or "刚刚" in text:
        return now - timedelta(hours=2)
    if "上周" in text or "一星期前" in text:
        return now - timedelta(days=7)
    return None


def infer_poi(text: str) -> dict | None:
    for poi in settings.CAMPUS_POIS:
        if poi["name"] in (text or ""):
            return poi
    return None


def color_jaccard(a: list[str], b: list[str]) -> float:
    set_a, set_b = set(a or []), set(b or [])
    if not set_a or not set_b:
        return 0.0
    return len(set_a & set_b) / len(set_a | set_b)


def _struct_scores(item: Item, query: dict) -> tuple[float | None, dict, float | None, float | None]:
    breakdown: dict[str, float | None] = {
        "category": None,
        "color": None,
        "location": None,
        "time": None,
    }
    distance = None
    delta_hours = None
    weighted: list[tuple[float, float]] = []

    if query.get("category"):
        value = 1.0 if item.category == query["category"] else 0.0
        breakdown["category"] = value
        weighted.append((value, settings.STRUCT_WEIGHTS["category"]))

    if query.get("colors"):
        value = color_jaccard(query["colors"], item.colors or [])
        breakdown["color"] = round(value, 4)
        weighted.append((value, settings.STRUCT_WEIGHTS["color"]))

    if query.get("lat") is not None and query.get("lng") is not None:
        distance = haversine_m(query["lat"], query["lng"], item.location_lat, item.location_lng)
        value = math.exp(-distance / settings.DISTANCE_DECAY_METERS)
        breakdown["location"] = round(value, 4)
        weighted.append((value, settings.STRUCT_WEIGHTS["location"]))

    if query.get("occurred_at"):
        delta_hours = abs((query["occurred_at"] - item.occurred_at).total_seconds()) / 3600
        value = math.exp(-delta_hours / settings.TIME_DECAY_HOURS)
        breakdown["time"] = round(value, 4)
        weighted.append((value, settings.STRUCT_WEIGHTS["time"]))

    if not weighted:
        return None, breakdown, distance, delta_hours
    # 缺失的结构化维度按 0 处理，不做内部再归一化；否则只猜中地点也会得到满分
    score = sum(value * weight for value, weight in weighted)
    return round(min(1.0, score), 4), breakdown, distance, delta_hours


def _human_distance(distance: float) -> str:
    if distance < 1000:
        return f"{max(1, round(distance))} 米"
    return f"{distance / 1000:.1f} 公里"


def _human_time(hours: float) -> str:
    if hours < 1:
        return "不到 1 小时"
    if hours < 48:
        return f"{round(hours)} 小时"
    return f"{round(hours / 24)} 天"


def _build_reasons(
    item: Item,
    category: str | None,
    text_score: float | None,
    image_score: float | None,
    breakdown: dict,
    distance: float | None,
    delta_hours: float | None,
    query_colors: list[str],
) -> list[str]:
    candidates: list[tuple[float, str]] = []
    if breakdown.get("category") == 1.0 and category:
        candidates.append((1.0, f"类别一致（{item.category}）"))
    if breakdown.get("color") is not None and breakdown["color"] > 0:
        shared = [color for color in query_colors if color in (item.colors or [])]
        color_label = "、".join(shared) if shared else "同一色系"
        candidates.append((float(breakdown["color"]), f"主色相近（{color_label}，相似度 {breakdown['color']:.2f}）"))
    if distance is not None and distance < 3000:
        candidates.append((breakdown.get("location") or 0.0, f"地点相距约 {_human_distance(distance)}"))
    if delta_hours is not None and delta_hours < 24 * 20:
        candidates.append((breakdown.get("time") or 0.0, f"丢失/拾获时间相差 {_human_time(delta_hours)}"))
    if text_score is not None and text_score >= 0.3:
        candidates.append((text_score, f"描述语义相似（{round(text_score * 100)} 分）"))
    if image_score is not None and image_score >= 0.45:
        colors = "、".join((item.colors or [])[:2])
        suffix = f"{colors}系" if colors else "主色"
        candidates.append((image_score, f"图像特征相近（{suffix}，相似度 {image_score:.2f}）"))

    if image_score is not None and image_score >= 0.45 and len(candidates) < 2:
        candidates.append((image_score * 0.8, "图像整体构图与物品比例接近"))

    candidates.sort(key=lambda pair: pair[0], reverse=True)
    reasons = [text for _, text in candidates[:3]]
    if not reasons:
        reasons = ["综合文本与结构化特征存在轻度相似"]
    return reasons


@dataclass
class MatchOutput:
    matches: list[dict]
    degraded_channels: list[str]
    unavailable_channels: list[str]
    weights: dict[str, float] = field(default_factory=dict)


def run_match(
    db: Session,
    *,
    query_type: str,
    query_text: str | None,
    query_image_path: Path | None = None,
    query_image_features: dict | None = None,
    filters: MatchFilters | None = None,
    page_size: int = 10,
    write_log: bool = True,
) -> MatchOutput:
    embedding_service.ensure_loaded()
    filters = filters or MatchFilters()
    now = datetime.now()

    stmt = (
        db.query(Item)
        .options(
            selectinload(Item.images),
            selectinload(Item.owner),
            selectinload(Item.secret_questions),
            selectinload(Item.claims),
        )
        .filter(Item.status == ItemStatus.ACTIVE.value, Item.type == filters.item_type.value)
    )
    if filters.category:
        stmt = stmt.filter(Item.category == filters.category)
    if filters.time_window_hours:
        stmt = stmt.filter(Item.occurred_at >= now - timedelta(hours=filters.time_window_hours))
    candidates: list[Item] = stmt.order_by(Item.occurred_at.desc()).all()

    inferred_poi = infer_poi(query_text or "")
    query_struct = {
        "category": filters.category or infer_category(query_text or ""),
        "colors": filters.colors or infer_colors(query_text or ""),
        "lat": filters.lat if filters.lat is not None else (inferred_poi or {}).get("lat"),
        "lng": filters.lng if filters.lng is not None else (inferred_poi or {}).get("lng"),
        "occurred_at": filters.occurred_at or infer_time(query_text or ""),
    }

    if filters.lat is not None and filters.lng is not None and filters.radius_m:
        candidates = [
            item
            for item in candidates
            if haversine_m(filters.lat, filters.lng, item.location_lat, item.location_lng) <= filters.radius_m
        ]

    documents = [
        build_item_text(item.title, item.description, item.category, item.colors, item.location_name)
        for item in candidates
    ]
    ids = [item.id for item in candidates]

    text_scores: list[float | None] = [None] * len(candidates)
    degraded: set[str] = set()
    if query_text:
        scores, is_degraded = embedding_service.text_scores(query_text, ids, documents)
        text_scores = list(scores)
        if is_degraded:
            degraded.add("text")

    image_scores: list[float | None] = [None] * len(candidates)
    if query_image_path is not None:
        if embedding_service.image_model is not None:
            scores, is_degraded = embedding_service.image_scores(
                query_image_path, ids, [item.id for item in candidates if item.images]
            )
            image_scores = list(scores)
            if is_degraded:
                degraded.add("image")
        else:
            degraded.add("image")
            query_features = query_image_features or {}
            for index, item in enumerate(candidates):
                if not item.images:
                    image_scores[index] = 0.0
                    continue
                features = item.images[0].feature_json
                if not features:
                    from app.utils.image_utils import extract_visual_features

                    path = settings.UPLOAD_DIR / item.images[0].file_path
                    if path.exists():
                        features = extract_visual_features(path)
                        item.images[0].feature_json = features
                    else:
                        features = None
                histogram_score = histogram_similarity(query_features, features)
                color_hint_score = color_jaccard(
                    (query_features or {}).get("dominant_colors") or [],
                    item.colors or [],
                )
                image_scores[index] = round(
                    min(1.0, 0.68 * histogram_score + 0.32 * color_hint_score), 4
                )

    struct_values: list[float | None] = []
    breakdowns = []
    distances = []
    deltas = []
    for item in candidates:
        value, breakdown, distance, delta = _struct_scores(item, query_struct)
        struct_values.append(value)
        breakdowns.append(breakdown)
        distances.append(distance)
        deltas.append(delta)

    available = {
        "text": query_text is not None and bool(candidates),
        "image": query_image_path is not None and bool(candidates),
        "struct": any(value is not None for value in struct_values),
    }
    unavailable = [channel for channel, is_available in available.items() if not is_available]
    active_weights = {
        channel: settings.FUSION_WEIGHTS[channel]
        for channel, is_available in available.items()
        if is_available
    }
    weight_sum = sum(active_weights.values()) or 1.0
    normalized_weights = {channel: weight / weight_sum for channel, weight in active_weights.items()}

    results = []
    for index, item in enumerate(candidates):
        channel_scores = {
            "text": text_scores[index],
            "image": image_scores[index],
            "struct": struct_values[index],
        }
        total = 0.0
        for channel, weight in normalized_weights.items():
            score = channel_scores.get(channel)
            if score is not None:
                total += weight * score
        total = round(min(1.0, total), 4)
        if total < settings.MATCH_MIN_SCORE:
            continue
        results.append(
            {
                "item": item,
                "total": total,
                "text": channel_scores["text"],
                "image": channel_scores["image"],
                "struct": channel_scores["struct"],
                "breakdown": breakdowns[index],
                "distance": distances[index],
                "delta_hours": deltas[index],
                "reasons": _build_reasons(
                    item,
                    query_struct.get("category"),
                    channel_scores["text"],
                    channel_scores["image"],
                    breakdowns[index],
                    distances[index],
                    deltas[index],
                    query_struct.get("colors") or [],
                ),
            }
        )

    results.sort(key=lambda row: row["total"], reverse=True)
    results = results[: min(page_size, settings.MATCH_MAX_RESULTS)]

    if write_log and results:
        log_text = query_text or "[图像检索]"
        for row in results:
            db.add(
                MatchLog(
                    query_type=query_type,
                    query_text=log_text[:500],
                    result_item_id=row["item"].id,
                    score_total=row["total"],
                    score_text=row["text"],
                    score_image=row["image"],
                    score_struct=row["struct"],
                )
            )
        db.commit()

    matches = [
        {
            "item": item_summary(row["item"]),
            "scores": {
                "total": row["total"],
                "text": row["text"],
                "image": row["image"],
                "struct": row["struct"],
            },
            "breakdown": row["breakdown"],
            "reasons": row["reasons"],
            "distance_m": round(row["distance"], 1) if row["distance"] is not None else None,
            "time_delta_hours": round(row["delta_hours"], 1) if row["delta_hours"] is not None else None,
        }
        for row in results
    ]

    suggestions: list[str] = []
    if len(matches) < 3:
        suggestions.append("放宽时间窗到最近 7 天，可能有更多线索")
        suggestions.append("扩大地点范围到 1 公里")
    if not query_struct.get("category") and not query_struct.get("colors"):
        suggestions.append("补充类别、颜色或更具体的外观描述")
    if not suggestions and len(matches) < 8:
        suggestions.append("试试上传一张物品照片进行跨模态检索")
    if not suggestions:
        suggestions.append("可以按类别筛选，进一步缩小候选范围")

    return MatchOutput(
        matches=matches,
        degraded_channels=sorted(degraded),
        unavailable_channels=unavailable,
        weights={key: round(value, 4) for key, value in normalized_weights.items()},
    )
