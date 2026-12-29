"""Runtime configuration.

Values are read from environment variables so the test suite and local demos can
point at throwaway data directories without touching the checked-in defaults.
"""
from __future__ import annotations

import os
import secrets
from pathlib import Path


def _env_bool(name: str, default: bool = False) -> bool:
    raw = os.getenv(name)
    if raw is None:
        return default
    return raw.strip().lower() in {"1", "true", "yes", "on"}


def _env_int(name: str, default: int) -> int:
    try:
        return int(os.getenv(name, default))
    except (TypeError, ValueError):
        return default


def _env_float(name: str, default: float) -> float:
    try:
        return float(os.getenv(name, default))
    except (TypeError, ValueError):
        return default


class Settings:
    APP_NAME = "寻迹 · CampusFind"
    API_PREFIX = "/api/v1"
    VERSION = "1.0.0"

    BASE_DIR = Path(__file__).resolve().parent.parent
    DATA_DIR = Path(os.getenv("CAMPUSFIND_DATA_DIR", BASE_DIR / "data"))
    UPLOAD_DIR = Path(os.getenv("CAMPUSFIND_UPLOAD_DIR", BASE_DIR / "uploads"))
    THUMB_DIR = UPLOAD_DIR / "thumbs"
    CHROMA_DIR = DATA_DIR / "chroma"
    FRONTEND_DIST = BASE_DIR.parent / "frontend" / "dist"

    DATABASE_URL = os.getenv(
        "CAMPUSFIND_DATABASE_URL", f"sqlite:///{(DATA_DIR / 'campusfind.db').as_posix()}"
    )
    VECTOR_BACKEND = os.getenv("CAMPUSFIND_VECTOR_BACKEND", "chroma")

    SECRET_KEY = os.getenv("CAMPUSFIND_SECRET_KEY") or secrets.token_urlsafe(48)
    JWT_ALGORITHM = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES = _env_int("CAMPUSFIND_TOKEN_MINUTES", 60 * 24 * 7)

    BCRYPT_ROUNDS = _env_int("CAMPUSFIND_BCRYPT_ROUNDS", 12)
    MAX_IMAGE_COUNT = 3
    MAX_IMAGE_BYTES = 8 * 1024 * 1024

    # 融合权重：文本 / 图像 / 结构化
    FUSION_WEIGHTS = {
        "text": _env_float("CAMPUSFIND_WEIGHT_TEXT", 0.45),
        "image": _env_float("CAMPUSFIND_WEIGHT_IMAGE", 0.35),
        "struct": _env_float("CAMPUSFIND_WEIGHT_STRUCT", 0.20),
    }
    MATCH_MIN_SCORE = _env_float("CAMPUSFIND_MATCH_MIN_SCORE", 0.35)
    MATCH_MAX_RESULTS = _env_int("CAMPUSFIND_MATCH_MAX_RESULTS", 10)

    STRUCT_WEIGHTS = {"category": 0.4, "color": 0.2, "location": 0.2, "time": 0.2}
    DISTANCE_DECAY_METERS = 500.0
    TIME_DECAY_HOURS = 72.0

    CLAIM_MAX_ATTEMPTS = _env_int("CAMPUSFIND_CLAIM_MAX_ATTEMPTS", 3)
    CLAIM_COOLDOWN_MINUTES = _env_int("CAMPUSFIND_CLAIM_COOLDOWN_MINUTES", 30)
    CLAIM_PASS_RATIO = _env_float("CAMPUSFIND_CLAIM_PASS_RATIO", 2 / 3)
    CLAIM_CODE_LENGTH = 6
    CLAIM_CODE_TTL_HOURS = _env_int("CAMPUSFIND_CLAIM_CODE_TTL_HOURS", 72)

    ITEM_EXPIRE_DAYS = _env_int("CAMPUSFIND_ITEM_EXPIRE_DAYS", 30)
    ENABLE_HEAVY_MODELS = _env_bool("CAMPUSFIND_ENABLE_HEAVY_MODELS", False)
    TEXT_MODEL_ID = os.getenv("CAMPUSFIND_TEXT_MODEL", "BAAI/bge-small-zh-v1.5")
    IMAGE_MODEL_ID = os.getenv("CAMPUSFIND_IMAGE_MODEL", "OFA-Sys/chinese-clip-vit-base-patch16")
    TEXT_MODEL_DIR = Path(os.getenv("CAMPUSFIND_TEXT_MODEL_DIR", BASE_DIR / "models" / "bge-small-zh-v1.5"))
    IMAGE_MODEL_DIR = Path(os.getenv("CAMPUSFIND_IMAGE_MODEL_DIR", BASE_DIR / "models" / "chinese-clip-vit-base-patch16"))

    CORS_ORIGINS = [
        item.strip()
        for item in os.getenv(
            "CAMPUSFIND_CORS_ORIGINS",
            "http://localhost:5173,http://127.0.0.1:5173,http://localhost:4173",
        ).split(",")
        if item.strip()
    ]

    # 校园 POI 供前端地图和结构化地点匹配共用
    CAMPUS_POIS = [
        {"name": "图书馆", "lat": 30.27490, "lng": 120.12910},
        {"name": "第一教学楼", "lat": 30.27590, "lng": 120.12760},
        {"name": "第二教学楼", "lat": 30.27680, "lng": 120.12580},
        {"name": "中心食堂", "lat": 30.27370, "lng": 120.12680},
        {"name": "学生活动中心", "lat": 30.27290, "lng": 120.12860},
        {"name": "东区宿舍", "lat": 30.27160, "lng": 120.13120},
        {"name": "西区宿舍", "lat": 30.27300, "lng": 120.12420},
        {"name": "风雨操场", "lat": 30.27760, "lng": 120.12970},
        {"name": "体育馆", "lat": 30.27850, "lng": 120.13180},
        {"name": "实验楼", "lat": 30.27630, "lng": 120.12340},
        {"name": "南门", "lat": 30.27040, "lng": 120.12710},
        {"name": "北门", "lat": 30.27990, "lng": 120.12630},
        {"name": "咖啡书屋", "lat": 30.27420, "lng": 120.13050},
        {"name": "行政楼", "lat": 30.27800, "lng": 120.12460},
    ]

    CATEGORIES = ["证件", "电子产品", "书籍", "水杯", "钥匙", "衣物", "其他"]
    COLORS = ["黑色", "白色", "蓝色", "粉色", "灰色", "绿色", "红色", "黄色", "紫色", "银色"]


settings = Settings()


def ensure_directories() -> None:
    for path in (settings.DATA_DIR, settings.UPLOAD_DIR, settings.THUMB_DIR, settings.CHROMA_DIR):
        path.mkdir(parents=True, exist_ok=True)
