from __future__ import annotations

from tests.conftest import PASSWORD, register_user


def test_register_returns_token_and_user(client):
    response = client.post(
        "/api/v1/auth/register",
        json={"student_no": "S9001", "nickname": "新同学", "password": PASSWORD},
    )
    assert response.status_code == 201
    body = response.json()
    assert body["code"] == 0
    assert body["data"]["user"]["student_no"] == "S9001"
    assert body["data"]["user"]["role"] == "student"
    assert body["data"]["access_token"]


def test_register_duplicate_student_no(client):
    register_user(client, student_no="S9002")
    response = client.post(
        "/api/v1/auth/register",
        json={"student_no": "S9002", "nickname": "重复", "password": PASSWORD},
    )
    assert response.status_code == 409
    assert response.json()["code"] == 1001


def test_register_invalid_student_no(client):
    response = client.post(
        "/api/v1/auth/register",
        json={"student_no": "带空格 的号", "nickname": "无效", "password": PASSWORD},
    )
    assert response.status_code == 422
    assert response.json()["code"] == 1001


def test_register_short_password_rejected(client):
    response = client.post(
        "/api/v1/auth/register",
        json={"student_no": "S9003", "nickname": "短密码", "password": "123"},
    )
    assert response.status_code == 422
    assert response.json()["code"] == 1001


def test_login_success(client):
    register_user(client, student_no="S9004", nickname="登录者")
    response = client.post(
        "/api/v1/auth/login",
        json={"student_no": "S9004", "password": PASSWORD},
    )
    assert response.status_code == 200
    data = response.json()["data"]
    assert data["user"]["nickname"] == "登录者"
    assert data["token_type"] == "bearer"


def test_login_wrong_password(client):
    register_user(client, student_no="S9005")
    response = client.post(
        "/api/v1/auth/login",
        json={"student_no": "S9005", "password": "wrong-password"},
    )
    assert response.status_code == 401
    assert response.json()["code"] == 1001


def test_login_unknown_user(client):
    response = client.post(
        "/api/v1/auth/login",
        json={"student_no": "nobody", "password": PASSWORD},
    )
    assert response.status_code == 401


def test_me_requires_auth(client):
    response = client.get("/api/v1/auth/me")
    assert response.status_code == 401
    assert response.json()["code"] == 1002


def test_me_returns_profile(client):
    _, headers = register_user(client, student_no="S9006", nickname="个人页")
    response = client.get("/api/v1/auth/me", headers=headers)
    assert response.status_code == 200
    assert response.json()["data"]["student_no"] == "S9006"


def test_invalid_token_rejected(client):
    response = client.get("/api/v1/auth/me", headers={"Authorization": "Bearer invalid.token.here"})
    assert response.status_code == 401
    assert response.json()["code"] == 1002


def test_public_config(client):
    response = client.get("/api/v1/auth/config")
    assert response.status_code == 200
    data = response.json()["data"]
    assert "水杯" in data["categories"]
    assert len(data["pois"]) >= 12
