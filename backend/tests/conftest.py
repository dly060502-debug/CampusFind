from __future__ import annotations

import os
import tempfile
import uuid
from datetime import datetime, timedelta
from pathlib import Path

import pytest
from PIL import Image

# 必须在导入 app 前配置测试环境
TEST_ROOT = Path(tempfile.mkdtemp(prefix="campusfind-test-"))
os.environ["CAMPUSFIND_DATA_DIR"] = str(TEST_ROOT / "data")
os.environ["CAMPUSFIND_UPLOAD_DIR"] = str(TEST_ROOT / "uploads")
os.environ["CAMPUSFIND_DATABASE_URL"] = f"sqlite:///{(TEST_ROOT / 'test.db').as_posix()}"
os.environ["CAMPUSFIND_VECTOR_BACKEND"] = "json"
os.environ["CAMPUSFIND_BCRYPT_ROUNDS"] = "4"
os.environ["CAMPUSFIND_ENABLE_HEAVY_MODELS"] = "0"
os.environ["CAMPUSFIND_CLAIM_COOLDOWN_MINUTES"] = "30"

from fastapi.testclient import TestClient  # noqa: E402
from sqlalchemy.orm import Session  # noqa: E402

from app.config import settings  # noqa: E402
from app.database import Base, SessionLocal, engine  # noqa: E402
from app.main import app  # noqa: E402
from app.models import Item, ItemImage, SecretQuestion, User  # noqa: E402
from app.utils.hashing import sha256_answer  # noqa: E402
from app.utils.image_utils import extract_visual_features  # noqa: E402
from app.utils.security import hash_password  # noqa: E402

PASSWORD = "Test@1234"
ADMIN_PASSWORD = "Admin@123"


def _make_image(color: tuple[int, int, int], width: int = 360, height: int = 260) -> dict:
    settings.UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
    settings.THUMB_DIR.mkdir(parents=True, exist_ok=True)
    name = f"test-{uuid.uuid4().hex}"
    image = Image.new("RGB", (width, height), color)
    full_path = settings.UPLOAD_DIR / f"{name}.jpg"
    thumb_path = settings.THUMB_DIR / f"{name}.jpg"
    image.save(full_path, "JPEG")
    image.save(thumb_path, "JPEG")
    return {
        "file_path": f"{name}.jpg",
        "thumb_path": f"thumbs/{name}.jpg",
        "width": width,
        "height": height,
        "order_index": 0,
        "feature_json": extract_visual_features(full_path),
    }


@pytest.fixture(autouse=True)
def reset_database():
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)
    for directory in (settings.UPLOAD_DIR, settings.THUMB_DIR, settings.DATA_DIR / "vectors"):
        if directory.exists():
            for file in directory.glob("*"):
                if file.is_file():
                    file.unlink(missing_ok=True)
    db = SessionLocal()
    try:
        admin = User(
            student_no="admin",
            nickname="测试管理员",
            password_hash=hash_password(ADMIN_PASSWORD),
            role="admin",
            avatar_color="#0F172A",
        )
        db.add(admin)
        db.commit()
    finally:
        db.close()
    yield


@pytest.fixture
def client():
    with TestClient(app) as test_client:
        yield test_client


@pytest.fixture
def db():
    session = SessionLocal()
    try:
        yield session
    finally:
        session.close()


def register_user(client: TestClient, student_no="S1001", nickname="测试同学", password=PASSWORD):
    response = client.post(
        "/api/v1/auth/register",
        json={"student_no": student_no, "nickname": nickname, "password": password},
    )
    assert response.status_code == 201, response.text
    payload = response.json()["data"]
    return payload["user"], {"Authorization": f"Bearer {payload['access_token']}"}


@pytest.fixture
def user_headers(client):
    _, headers = register_user(client)
    return headers


@pytest.fixture
def second_headers(client):
    _, headers = register_user(client, student_no="S1002", nickname="第二位同学")
    return headers


@pytest.fixture
def admin_headers(client):
    response = client.post(
        "/api/v1/auth/login",
        json={"student_no": "admin", "password": ADMIN_PASSWORD},
    )
    assert response.status_code == 200, response.text
    token = response.json()["data"]["access_token"]
    return {"Authorization": f"Bearer {token}"}


@pytest.fixture
def make_item(db: Session):
    counter = {"value": 0}

    def _make(
        *,
        owner: User | None = None,
        item_type: str = "FOUND",
        title: str = "图书馆捡到蓝色保温杯",
        description: str = "蓝色保温杯，杯身贴着小猫贴纸，在图书馆三楼靠窗自习区捡到。",
        category: str = "水杯",
        colors: list[str] | None = None,
        location_name: str = "图书馆",
        hours_ago: float = 24,
        status: str = "ACTIVE",
        questions: list[tuple[str, str]] | None = None,
        image_color: tuple[int, int, int] = (37, 99, 235),
    ) -> Item:
        counter["value"] += 1
        if owner is None:
            owner = User(
                student_no=f"OWN{counter['value']:04d}",
                nickname=f"发布者{counter['value']}",
                password_hash=hash_password(PASSWORD),
                role="student",
                avatar_color="#2563EB",
            )
            db.add(owner)
            db.flush()
        poi = next(
            (row for row in settings.CAMPUS_POIS if row["name"] == location_name),
            settings.CAMPUS_POIS[0],
        )
        image_data = _make_image(image_color)
        item = Item(
            user_id=owner.id,
            type=item_type,
            title=title,
            description=description,
            category=category,
            colors=colors or ["蓝色"],
            location_name=location_name,
            location_lat=poi["lat"],
            location_lng=poi["lng"],
            occurred_at=datetime.now() - timedelta(hours=hours_ago),
            status=status,
            embedding_status="ready",
        )
        db.add(item)
        db.flush()
        db.add(
            ItemImage(
                item_id=item.id,
                file_path=image_data["file_path"],
                thumb_path=image_data["thumb_path"],
                width=image_data["width"],
                height=image_data["height"],
                order_index=0,
                feature_json=image_data["feature_json"],
            )
        )
        if item_type == "FOUND":
            rows = questions if questions is not None else [("杯身主色是什么？", "蓝色"), ("贴纸是什么图案？", "小猫")]
            for index, (question, answer) in enumerate(rows):
                db.add(
                    SecretQuestion(
                        item_id=item.id,
                        question_text=question,
                        answer_hash=sha256_answer(answer),
                        order_index=index,
                    )
                )
        db.commit()
        db.refresh(item)
        return item

    return _make


@pytest.fixture
def item_response():
    def _find(client, item_id):
        response = client.get(f"/api/v1/items/{item_id}")
        assert response.status_code == 200, response.text
        return response.json()["data"]

    return _find


def image_upload() -> tuple[str, bytes, str]:
    settings.UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
    image = Image.new("RGB", (320, 240), (30, 100, 220))
    path = settings.UPLOAD_DIR / f"upload-{uuid.uuid4().hex}.jpg"
    image.save(path, "JPEG")
    data = path.read_bytes()
    path.unlink(missing_ok=True)
    return ("test.jpg", data, "image/jpeg")


@pytest.fixture
def upload_image():
    return image_upload
