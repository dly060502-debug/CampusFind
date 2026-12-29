from __future__ import annotations

from pathlib import Path

from app.config import settings
from app.models import MatchLog


def test_text_match_returns_relevant_candidate(client, db, make_item):
    target = make_item(
        title="图书馆捡到蓝色保温杯",
        description="蓝色保温杯，杯身贴着小猫贴纸，杯盖内侧有字母，在图书馆三楼靠窗自习区捡到。",
        category="水杯",
        colors=["蓝色"],
        location_name="图书馆",
    )
    make_item(
        title="体育馆捡到灰色卫衣",
        description="灰色连帽卫衣，左袖有白色字母，在体育馆东侧看台捡到。",
        category="衣物",
        colors=["灰色"],
        location_name="体育馆",
    )
    response = client.post(
        "/api/v1/match/text",
        json={"query": "昨天下午在图书馆丢了一个蓝色保温杯，杯身有小猫贴纸"},
    )
    assert response.status_code == 200, response.text
    data = response.json()["data"]
    assert data["total"] >= 1
    assert data["matches"][0]["item"]["id"] == target.id
    match = data["matches"][0]
    assert match["scores"]["total"] >= 0.35
    assert match["scores"]["text"] is not None
    assert match["scores"]["struct"] is not None
    assert match["reasons"]
    assert data["degraded_channels"] == ["text"]
    assert "image" in data["unavailable_channels"]
    assert data["weights"]


def test_text_match_returns_no_weak_candidates(client, db, make_item):
    make_item(
        title="图书馆捡到蓝色保温杯",
        description="蓝色保温杯，杯身贴着小猫贴纸。",
        category="水杯",
        colors=["蓝色"],
        location_name="图书馆",
    )
    response = client.post(
        "/api/v1/match/text",
        json={"query": "紫色长柄雨伞在体育馆看台遗失"},
    )
    assert response.status_code == 200
    data = response.json()["data"]
    assert data["total"] == 0
    assert data["matches"] == []
    assert data["suggestions"]


def test_match_category_and_type_filters(client, db, make_item):
    cup = make_item(category="水杯")
    make_item(title="捡到一本书", category="书籍", colors=["绿色"])
    response = client.post(
        "/api/v1/match/text",
        json={"query": "图书馆蓝色保温杯", "filters": {"category": "书籍", "item_type": "FOUND"}},
    )
    data = response.json()["data"]
    ids = [row["item"]["id"] for row in data["matches"]]
    assert cup.id not in ids

    lost_item = make_item(item_type="LOST", title="丢失蓝色保温杯")
    lost_response = client.post(
        "/api/v1/match/text",
        json={"query": "捡到蓝色保温杯", "filters": {"item_type": "LOST"}},
    )
    lost_ids = [row["item"]["id"] for row in lost_response.json()["data"]["matches"]]
    assert lost_item.id in lost_ids


def test_match_location_radius_filter(client, db, make_item):
    library_item = make_item(location_name="图书馆")
    make_item(location_name="体育馆")
    response = client.post(
        "/api/v1/match/text",
        json={
            "query": "蓝色保温杯",
            "filters": {
                "lat": 30.2749,
                "lng": 120.1291,
                "radius_m": 100,
            },
        },
    )
    data = response.json()["data"]
    ids = [row["item"]["id"] for row in data["matches"]]
    assert library_item.id in ids
    assert len(ids) == 1
    assert data["matches"][0]["distance_m"] is not None
    assert "地点相距约" in " ".join(data["matches"][0]["reasons"])


def test_image_match_uses_image_channel(client, db, make_item):
    target = make_item()
    cover = target.images[0]
    image_bytes = (settings.UPLOAD_DIR / cover.file_path).read_bytes()
    response = client.post(
        "/api/v1/match/image",
        files={"image": ("query.jpg", image_bytes, "image/jpeg")},
        data={"filters": '{"item_type": "FOUND"}', "page_size": "10"},
    )
    assert response.status_code == 200, response.text
    data = response.json()["data"]
    assert data["query_type"] == "IMAGE"
    assert data["total"] >= 1
    top = data["matches"][0]
    assert top["item"]["id"] == target.id
    assert top["scores"]["image"] is not None
    assert top["scores"]["image"] > 0.8
    assert "image" in data["degraded_channels"]


def test_image_match_with_text(client, db, make_item):
    target = make_item()
    image_bytes = (settings.UPLOAD_DIR / target.images[0].file_path).read_bytes()
    response = client.post(
        "/api/v1/match/image",
        files={"image": ("query.jpg", image_bytes, "image/jpeg")},
        data={"query": "蓝色保温杯", "filters": '{"item_type":"FOUND"}'},
    )
    data = response.json()["data"]
    assert data["matches"]
    assert data["matches"][0]["scores"]["text"] is not None
    assert data["matches"][0]["scores"]["image"] is not None


def test_match_logs_written(client, db, make_item):
    make_item()
    client.post("/api/v1/match/text", json={"query": "图书馆蓝色保温杯"})
    db.expire_all()
    logs = db.query(MatchLog).all()
    assert logs
    assert logs[0].query_type == "TEXT"
    assert logs[0].score_total > 0


def test_match_rejects_empty_query(client):
    response = client.post("/api/v1/match/text", json={"query": ""})
    assert response.status_code == 422
    assert response.json()["code"] == 1001


def test_match_rejects_bad_filters(client):
    response = client.post(
        "/api/v1/match/text",
        json={"query": "蓝色杯子", "filters": {"time_window_hours": 5}},
    )
    assert response.status_code == 422
    assert response.json()["code"] == 1001


def test_match_falls_back_when_image_missing(client, db, make_item):
    make_item()
    response = client.post(
        "/api/v1/match/image",
        files={"image": ("bad.jpg", b"not-an-image", "image/jpeg")},
    )
    assert response.status_code == 400
