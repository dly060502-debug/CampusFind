from __future__ import annotations

from app.database import SessionLocal
from app.models import Message, User


def _seed_messages(student_no: str, count: int = 3):
    db = SessionLocal()
    try:
        user = db.query(User).filter(User.student_no == student_no).first()
        for index in range(count):
            db.add(
                Message(
                    user_id=user.id,
                    type="SYSTEM",
                    title=f"测试消息 {index}",
                    content="这是一条用于测试的站内消息。",
                    is_read=False,
                )
            )
        db.commit()
    finally:
        db.close()


def test_messages_require_login(client):
    assert client.get("/api/v1/messages").status_code == 401


def test_list_and_unread_count(client, user_headers):
    _seed_messages("S1001", 3)
    response = client.get("/api/v1/messages", headers=user_headers)
    assert response.status_code == 200
    data = response.json()["data"]
    assert data["unread"] == 3
    assert data["total"] == 3
    assert len(data["items"]) == 3

    count = client.get("/api/v1/messages/unread-count", headers=user_headers)
    assert count.json()["data"]["unread"] == 3


def test_mark_single_read(client, user_headers):
    _seed_messages("S1001", 1)
    messages = client.get("/api/v1/messages", headers=user_headers).json()["data"]["items"]
    response = client.post(f"/api/v1/messages/{messages[0]['id']}/read", headers=user_headers)
    assert response.status_code == 200
    assert response.json()["data"]["is_read"] is True
    assert client.get("/api/v1/messages/unread-count", headers=user_headers).json()["data"]["unread"] == 0


def test_mark_all_read(client, user_headers):
    _seed_messages("S1001", 4)
    response = client.post("/api/v1/messages/read-all", headers=user_headers)
    assert response.status_code == 200
    assert response.json()["data"]["updated"] == 4
    assert client.get("/api/v1/messages/unread-count", headers=user_headers).json()["data"]["unread"] == 0


def test_cannot_read_other_message(client, user_headers, second_headers):
    _seed_messages("S1002", 1)
    db = SessionLocal()
    try:
        message = db.query(Message).first()
    finally:
        db.close()
    response = client.post(f"/api/v1/messages/{message.id}/read", headers=user_headers)
    assert response.status_code == 403


def test_unread_only_filter(client, user_headers):
    _seed_messages("S1001", 2)
    client.post("/api/v1/messages/read-all", headers=user_headers)
    _seed_messages("S1001", 1)
    response = client.get("/api/v1/messages", params={"unread_only": "true"}, headers=user_headers)
    assert response.json()["data"]["unread"] == 1
    assert len(response.json()["data"]["items"]) == 1
