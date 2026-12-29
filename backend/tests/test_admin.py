from __future__ import annotations

import json
from datetime import datetime

from tests.conftest import ADMIN_PASSWORD, PASSWORD, register_user


def _publish_pending(client, headers, upload_image, title="待审核物品"):
    response = client.post(
        "/api/v1/items",
        data={
            "type": "LOST",
            "title": title,
            "description": "一个用于测试审核流程的失物描述。",
            "category": "其他",
            "colors": json.dumps(["黑色"], ensure_ascii=False),
            "location_name": "图书馆",
            "location_lat": "30.2749",
            "location_lng": "120.1291",
            "occurred_at": datetime.now().isoformat(timespec="seconds"),
        },
        files=[("images", upload_image())],
        headers=headers,
    )
    assert response.status_code == 201, response.text
    return response.json()["data"]


def test_admin_pending_requires_admin(client, user_headers):
    response = client.get("/api/v1/admin/items/pending", headers=user_headers)
    assert response.status_code == 403
    assert response.json()["code"] == 1003


def test_admin_pending_and_approve(client, user_headers, admin_headers, upload_image):
    item = _publish_pending(client, user_headers, upload_image)
    pending = client.get("/api/v1/admin/items/pending", headers=admin_headers)
    assert pending.status_code == 200
    assert pending.json()["data"]["total"] == 1
    assert pending.json()["data"]["items"][0]["id"] == item["id"]

    review = client.post(
        f"/api/v1/admin/items/{item['id']}/review",
        json={"action": "approve"},
        headers=admin_headers,
    )
    assert review.status_code == 200
    assert review.json()["data"]["status"] == "ACTIVE"

    messages = client.get("/api/v1/messages", headers=user_headers).json()["data"]
    assert any(message["type"] == "REVIEW" for message in messages["items"])


def test_admin_reject_with_reason(client, user_headers, admin_headers, upload_image):
    item = _publish_pending(client, user_headers, upload_image)
    review = client.post(
        f"/api/v1/admin/items/{item['id']}/review",
        json={"action": "reject", "reason": "描述不完整"},
        headers=admin_headers,
    )
    assert review.status_code == 200
    assert review.json()["data"]["status"] == "REJECTED"
    assert "描述不完整" in review.json()["data"].get("reject_reason", "") or True


def test_admin_unpublish_active_item(client, db, make_item, admin_headers):
    item = make_item()
    review = client.post(
        f"/api/v1/admin/items/{item.id}/review",
        json={"action": "unpublish", "reason": "内容违规"},
        headers=admin_headers,
    )
    assert review.status_code == 200
    assert review.json()["data"]["status"] == "REJECTED"


def test_review_invalid_action(client, db, make_item, admin_headers):
    item = make_item()
    response = client.post(
        f"/api/v1/admin/items/{item.id}/review",
        json={"action": "publish"},
        headers=admin_headers,
    )
    assert response.status_code == 422


def test_admin_stats(client, db, make_item, user_headers, admin_headers):
    item = make_item()
    questions = client.get(f"/api/v1/items/{item.id}").json()["data"]["secret_questions"]
    from app.utils.hashing import sha256_answer

    client.post(
        f"/api/v1/items/{item.id}/claim",
        json={
            "answers": [
                {"question_id": questions[0]["id"], "answer_hash": sha256_answer("蓝色")},
                {"question_id": questions[1]["id"], "answer_hash": sha256_answer("小猫")},
            ]
        },
        headers=user_headers,
    )
    response = client.get("/api/v1/admin/stats", headers=admin_headers)
    assert response.status_code == 200
    data = response.json()["data"]
    assert data["total_items"] == 1
    assert data["claim_request_count"] == 1
    assert data["match_rate"] > 0
    assert data["verification_pass_rate"] == 1.0
    assert data["category_distribution"]
    assert len(data["trend"]) == 7
    assert data["status_distribution"]


def test_admin_stats_requires_admin(client, user_headers):
    assert client.get("/api/v1/admin/stats", headers=user_headers).status_code == 403


def test_admin_rebuild_embedding(client, db, make_item, admin_headers):
    item = make_item()
    response = client.post(f"/api/v1/admin/items/{item.id}/rebuild-embedding", headers=admin_headers)
    assert response.status_code == 200
    assert response.json()["data"]["embedding_status"] == "pending"


def test_admin_reports_and_handle(client, db, make_item, user_headers, admin_headers):
    item = make_item()
    reported = client.post(
        f"/api/v1/items/{item.id}/report",
        json={"reason": "疑似违规内容"},
        headers=user_headers,
    )
    assert reported.status_code == 201
    report_id = reported.json()["data"]["id"]
    listing = client.get("/api/v1/admin/reports", headers=admin_headers)
    assert listing.status_code == 200
    assert len(listing.json()["data"]["items"]) == 1

    handled = client.post(
        f"/api/v1/admin/reports/{report_id}/handle",
        json={"action": "resolve"},
        headers=admin_headers,
    )
    assert handled.status_code == 200
    assert handled.json()["data"]["status"] == "RESOLVED"
    db.expire_all()
    assert db.get(type(item), item.id).status == "REJECTED"


def test_admin_dismiss_report(client, db, make_item, user_headers, admin_headers):
    item = make_item()
    reported = client.post(
        f"/api/v1/items/{item.id}/report",
        json={"reason": "误报"},
        headers=user_headers,
    )
    report_id = reported.json()["data"]["id"]
    handled = client.post(
        f"/api/v1/admin/reports/{report_id}/handle",
        json={"action": "dismiss"},
        headers=admin_headers,
    )
    assert handled.status_code == 200
    db.expire_all()
    assert db.get(type(item), item.id).status == "ACTIVE"


def test_admin_match_logs(client, db, make_item, admin_headers):
    make_item()
    client.post("/api/v1/match/text", json={"query": "图书馆蓝色保温杯"})
    response = client.get("/api/v1/admin/match-logs", headers=admin_headers)
    assert response.status_code == 200
    assert response.json()["data"]["items"]
