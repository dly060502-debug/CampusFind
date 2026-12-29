from __future__ import annotations

import json
from datetime import datetime

from tests.conftest import ADMIN_PASSWORD, PASSWORD, register_user


def _publish(client, headers, *, item_type="FOUND", questions=None, with_image=True, **overrides):
    data = {
        "type": item_type,
        "title": overrides.get("title", "图书馆捡到蓝色保温杯"),
        "description": overrides.get("description", "蓝色保温杯，杯身贴着小猫贴纸，在图书馆三楼捡到。"),
        "category": overrides.get("category", "水杯"),
        "colors": json.dumps(overrides.get("colors", ["蓝色"]), ensure_ascii=False),
        "location_name": overrides.get("location_name", "图书馆"),
        "location_lat": str(overrides.get("lat", 30.2749)),
        "location_lng": str(overrides.get("lng", 120.1291)),
        "occurred_at": overrides.get("occurred_at", datetime.now().isoformat(timespec="seconds")),
    }
    if item_type == "FOUND":
        rows = questions if questions is not None else [
            {"question_text": "杯身主色？", "answer_hash": "a" * 64},
            {"question_text": "贴纸图案？", "answer_hash": "b" * 64},
        ]
        data["secret_questions"] = json.dumps(rows, ensure_ascii=False)
    files = [("images", overrides.get("upload"))] if with_image else None
    return client.post("/api/v1/items", data=data, files=files, headers=headers)


def _approve(client, item_id):
    login = client.post(
        "/api/v1/auth/login",
        json={"student_no": "admin", "password": ADMIN_PASSWORD},
    )
    headers = {"Authorization": f"Bearer {login.json()['data']['access_token']}"}
    response = client.post(
        f"/api/v1/admin/items/{item_id}/review",
        json={"action": "approve"},
        headers=headers,
    )
    assert response.status_code == 200, response.text


def test_publish_creates_pending_item(client, user_headers, upload_image):
    response = _publish(client, user_headers, upload=upload_image())
    assert response.status_code == 201, response.text
    data = response.json()["data"]
    assert data["status"] == "PENDING"
    assert len(data["images"]) == 1
    assert len(data["secret_questions"]) == 2
    assert all("answer_hash" not in question for question in data["secret_questions"])


def test_publish_requires_image(client, user_headers):
    response = _publish(client, user_headers, with_image=False)
    assert response.status_code == 400
    assert response.json()["code"] == 1001


def test_publish_found_requires_secret_questions(client, user_headers, upload_image):
    response = _publish(client, user_headers, questions=[], upload=upload_image())
    assert response.status_code == 400


def test_publish_rejects_invalid_category(client, user_headers, upload_image):
    response = _publish(client, user_headers, category="宠物", upload=upload_image())
    assert response.status_code == 400


def test_publish_rejects_invalid_image(client, user_headers):
    response = _publish(
        client,
        user_headers,
        upload=("bad.jpg", b"not-an-image", "image/jpeg"),
    )
    assert response.status_code == 400


def test_pending_item_not_in_public_list(client, user_headers, upload_image):
    response = _publish(client, user_headers, upload=upload_image())
    item_id = response.json()["data"]["id"]
    public = client.get("/api/v1/items").json()["data"]["items"]
    assert all(item["id"] != item_id for item in public)
    detail = client.get(f"/api/v1/items/{item_id}")
    assert detail.status_code == 404


def test_owner_can_view_pending_item(client, user_headers, upload_image):
    response = _publish(client, user_headers, upload=upload_image())
    item_id = response.json()["data"]["id"]
    detail = client.get(f"/api/v1/items/{item_id}", headers=user_headers)
    assert detail.status_code == 200
    assert detail.json()["data"]["status"] == "PENDING"


def test_approved_item_visible_and_has_embedding(client, user_headers, upload_image):
    response = _publish(client, user_headers, upload=upload_image())
    item_id = response.json()["data"]["id"]
    _approve(client, item_id)
    public = client.get("/api/v1/items").json()["data"]["items"]
    assert any(item["id"] == item_id for item in public)
    detail = client.get(f"/api/v1/items/{item_id}").json()["data"]
    assert detail["status"] == "ACTIVE"
    assert detail["embedding_status"] in {"ready", "pending"}


def test_owner_can_edit_before_claim(client, user_headers, upload_image):
    response = _publish(client, user_headers, upload=upload_image())
    item_id = response.json()["data"]["id"]
    updated = client.patch(
        f"/api/v1/items/{item_id}",
        json={"title": "修改后的标题", "colors": ["蓝色", "白色"]},
        headers=user_headers,
    )
    assert updated.status_code == 200
    assert updated.json()["data"]["title"] == "修改后的标题"
    assert updated.json()["data"]["colors"] == ["蓝色", "白色"]


def test_non_owner_cannot_edit(client, user_headers, second_headers, upload_image):
    response = _publish(client, user_headers, upload=upload_image())
    item_id = response.json()["data"]["id"]
    updated = client.patch(
        f"/api/v1/items/{item_id}",
        json={"title": "别人修改"},
        headers=second_headers,
    )
    assert updated.status_code == 403
    assert updated.json()["code"] == 1003


def test_owner_can_resolve(client, user_headers, upload_image):
    response = _publish(client, user_headers, upload=upload_image())
    item_id = response.json()["data"]["id"]
    resolved = client.post(f"/api/v1/items/{item_id}/resolve", headers=user_headers)
    assert resolved.status_code == 200
    assert resolved.json()["data"]["status"] == "RESOLVED"


def test_owner_can_unpublish(client, user_headers, upload_image):
    response = _publish(client, user_headers, upload=upload_image())
    item_id = response.json()["data"]["id"]
    unpublished = client.post(f"/api/v1/items/{item_id}/unpublish", headers=user_headers)
    assert unpublished.status_code == 200
    assert unpublished.json()["data"]["status"] == "REJECTED"


def test_report_item(client, user_headers, second_headers, upload_image):
    response = _publish(client, user_headers, upload=upload_image())
    item_id = response.json()["data"]["id"]
    reported = client.post(
        f"/api/v1/items/{item_id}/report",
        json={"reason": "图片与描述不一致"},
        headers=second_headers,
    )
    assert reported.status_code == 201
    duplicate = client.post(
        f"/api/v1/items/{item_id}/report",
        json={"reason": "再次举报"},
        headers=second_headers,
    )
    assert duplicate.status_code == 400


def test_list_filters_and_keyword(client, db, make_item):
    make_item(title="图书馆蓝色保温杯", category="水杯", location_name="图书馆")
    make_item(title="体育馆灰色卫衣", description="灰色连帽卫衣，左袖有白色字母。", category="衣物", colors=["灰色"], location_name="体育馆")
    response = client.get("/api/v1/items", params={"category": "衣物"})
    items = response.json()["data"]["items"]
    assert len(items) == 1
    assert items[0]["category"] == "衣物"
    keyword = client.get("/api/v1/items", params={"keyword": "保温杯"}).json()["data"]["items"]
    assert len(keyword) == 1


def test_detail_hides_answer_hash(client, db, make_item):
    item = make_item()
    response = client.get(f"/api/v1/items/{item.id}")
    assert response.status_code == 200
    data = response.json()["data"]
    assert len(data["secret_questions"]) == 2
    serialized = json.dumps(data, ensure_ascii=False)
    assert "answer_hash" not in serialized


def test_my_items_requires_auth(client):
    response = client.get("/api/v1/items", params={"mine": "true"})
    assert response.status_code == 401


def test_my_items_only_returns_own(client, user_headers, second_headers, upload_image):
    _publish(client, user_headers, upload=upload_image())
    mine = client.get("/api/v1/items", params={"mine": "true"}, headers=user_headers).json()["data"]["items"]
    other = client.get("/api/v1/items", params={"mine": "true"}, headers=second_headers).json()["data"]["items"]
    assert len(mine) == 1
    assert other == []
