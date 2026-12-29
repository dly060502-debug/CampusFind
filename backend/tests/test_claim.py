from __future__ import annotations

from datetime import datetime, timedelta

from app.config import settings
from app.models import ClaimAttempt, ClaimCode, ClaimRequest, Item, User
from app.utils.hashing import sha256_answer
from tests.conftest import PASSWORD, register_user


def _answers(questions, values):
    return [
        {"question_id": question["id"], "answer_hash": sha256_answer(value)}
        for question, value in zip(questions, values)
    ]


def _claim_questions(client, item_id):
    response = client.get(f"/api/v1/items/{item_id}")
    assert response.status_code == 200
    return response.json()["data"]["secret_questions"]


def test_claim_passes_with_two_of_three(client, db, make_item, user_headers):
    item = make_item(
        questions=[("问题一？", "甲"), ("问题二？", "乙"), ("问题三？", "丙")],
    )
    questions = _claim_questions(client, item.id)
    response = client.post(
        f"/api/v1/items/{item.id}/claim",
        json={"answers": _answers(questions, ["甲", "乙", "错误答案"])},
        headers=user_headers,
    )
    assert response.status_code == 200, response.text
    data = response.json()["data"]
    assert data["passed"] is True
    assert data["correct_count"] == 2
    assert data["required_correct"] == 2
    assert len(data["claim_code"]) == 6

    db.expire_all()
    claim = db.query(ClaimRequest).filter(ClaimRequest.item_id == item.id).first()
    assert claim.status == "VERIFIED"
    assert db.query(ClaimCode).filter(ClaimCode.claim_request_id == claim.id).count() == 1
    attempts = db.query(ClaimAttempt).filter(ClaimAttempt.claim_request_id == claim.id).all()
    assert len(attempts) == 3
    assert sum(1 for attempt in attempts if attempt.is_correct) == 2
    assert attempts[0].ip_masked
    assert all("甲" not in (attempt.answer_hash or "") for attempt in attempts)


def test_claim_failure_hides_correct_count(client, db, make_item, user_headers):
    item = make_item()
    questions = _claim_questions(client, item.id)
    response = client.post(
        f"/api/v1/items/{item.id}/claim",
        json={"answers": _answers(questions, ["错误一", "错误二"])},
        headers=user_headers,
    )
    data = response.json()["data"]
    assert data["passed"] is False
    assert data["correct_count"] is None
    assert data["status"] == "PENDING"
    assert data["cooldown_until"] is not None
    assert data["attempts_left"] == 2


def test_claim_cooldown_blocks_immediate_retry(client, db, make_item, user_headers):
    item = make_item()
    questions = _claim_questions(client, item.id)
    payload = {"answers": _answers(questions, ["错误", "错误"])}
    first = client.post(f"/api/v1/items/{item.id}/claim", json=payload, headers=user_headers)
    assert first.status_code == 200
    second = client.post(f"/api/v1/items/{item.id}/claim", json=payload, headers=user_headers)
    assert second.status_code == 429
    assert second.json()["code"] == 3001
    assert second.json()["data"]["remaining_seconds"] > 0


def test_claim_locks_after_three_failures(client, db, make_item, user_headers, monkeypatch):
    monkeypatch.setattr(settings, "CLAIM_COOLDOWN_MINUTES", 0)
    item = make_item()
    questions = _claim_questions(client, item.id)
    payload = {"answers": _answers(questions, ["错误", "错误"])}
    statuses = []
    for _ in range(3):
        response = client.post(f"/api/v1/items/{item.id}/claim", json=payload, headers=user_headers)
        assert response.status_code == 200
        statuses.append(response.json()["data"]["status"])
    assert statuses[-1] == "LOCKED"
    blocked = client.post(f"/api/v1/items/{item.id}/claim", json=payload, headers=user_headers)
    assert blocked.status_code == 403
    assert blocked.json()["code"] == 3001


def test_cannot_claim_own_item(client, db, make_item, user_headers):
    owner = db.query(User).filter(User.student_no == "S1001").first()
    item = make_item(owner=owner)
    questions = _claim_questions(client, item.id)
    response = client.post(
        f"/api/v1/items/{item.id}/claim",
        json={"answers": _answers(questions, ["蓝色", "小猫"])},
        headers=user_headers,
    )
    assert response.status_code == 403


def test_cannot_claim_lost_item(client, db, make_item, user_headers):
    item = make_item(item_type="LOST")
    response = client.post(
        f"/api/v1/items/{item.id}/claim",
        json={"answers": [{"question_id": 1, "answer_hash": "a" * 64}]},
        headers=user_headers,
    )
    assert response.status_code == 400


def test_claim_rejects_unknown_question(client, db, make_item, user_headers):
    item = make_item()
    response = client.post(
        f"/api/v1/items/{item.id}/claim",
        json={"answers": [{"question_id": 99999, "answer_hash": "a" * 64}]},
        headers=user_headers,
    )
    assert response.status_code == 400


def test_claim_requires_complete_answers(client, db, make_item, user_headers):
    item = make_item()
    questions = _claim_questions(client, item.id)
    response = client.post(
        f"/api/v1/items/{item.id}/claim",
        json={"answers": [{"question_id": questions[0]["id"], "answer_hash": sha256_answer("蓝色")}]},
        headers=user_headers,
    )
    assert response.status_code == 400


def test_claim_duplicate_question_rejected(client, db, make_item, user_headers):
    item = make_item()
    questions = _claim_questions(client, item.id)
    answer = {"question_id": questions[0]["id"], "answer_hash": sha256_answer("蓝色")}
    response = client.post(
        f"/api/v1/items/{item.id}/claim",
        json={"answers": [answer, answer]},
        headers=user_headers,
    )
    assert response.status_code == 400


def test_claim_cannot_repeat_after_verified(client, db, make_item, user_headers):
    item = make_item()
    questions = _claim_questions(client, item.id)
    payload = {"answers": _answers(questions, ["蓝色", "小猫"])}
    assert client.post(f"/api/v1/items/{item.id}/claim", json=payload, headers=user_headers).status_code == 200
    repeat = client.post(f"/api/v1/items/{item.id}/claim", json=payload, headers=user_headers)
    assert repeat.status_code == 400


def test_claims_mine_lists_claim_and_code(client, db, make_item, user_headers):
    item = make_item()
    questions = _claim_questions(client, item.id)
    client.post(
        f"/api/v1/items/{item.id}/claim",
        json={"answers": _answers(questions, ["蓝色", "小猫"])},
        headers=user_headers,
    )
    response = client.get("/api/v1/claims/mine", headers=user_headers)
    assert response.status_code == 200
    data = response.json()["data"]
    assert data["claims"]
    assert data["codes"]
    assert data["claims"][0]["status"] == "VERIFIED"
    assert data["claims"][0]["role"] == "claimant"
    assert len(data["codes"][0]["code"]) == 6


def test_confirm_code_resolves_item(client, db, make_item, user_headers):
    item = make_item()
    questions = _claim_questions(client, item.id)
    claimed = client.post(
        f"/api/v1/items/{item.id}/claim",
        json={"answers": _answers(questions, ["蓝色", "小猫"])},
        headers=user_headers,
    ).json()["data"]
    claim_id = claimed["claim_id"]
    code = claimed["claim_code"]

    wrong = client.post(
        f"/api/v1/claims/{claim_id}/code/confirm",
        json={"code": "AAAAAA"},
        headers=user_headers,
    )
    assert wrong.status_code == 400

    response = client.post(
        f"/api/v1/claims/{claim_id}/code/confirm",
        json={"code": code},
        headers=user_headers,
    )
    assert response.status_code == 200, response.text
    assert response.json()["data"]["item_status"] == "RESOLVED"
    assert response.json()["data"]["code_status"] == "USED"

    detail = client.get(f"/api/v1/items/{item.id}").json()["data"]
    assert detail["status"] == "RESOLVED"

    again = client.post(
        f"/api/v1/claims/{claim_id}/code/confirm",
        json={"code": code},
        headers=user_headers,
    )
    assert again.status_code == 400


def test_owner_can_confirm_handover(client, db, make_item, user_headers):
    item = make_item()
    questions = _claim_questions(client, item.id)
    claimed = client.post(
        f"/api/v1/items/{item.id}/claim",
        json={"answers": _answers(questions, ["蓝色", "小猫"])},
        headers=user_headers,
    ).json()["data"]
    owner = db.get(User, item.user_id)
    login = client.post(
        "/api/v1/auth/login",
        json={"student_no": owner.student_no, "password": PASSWORD},
    )
    owner_headers = {"Authorization": f"Bearer {login.json()['data']['access_token']}"}
    response = client.post(
        f"/api/v1/claims/{claimed['claim_id']}/code/confirm",
        json={"code": claimed["claim_code"]},
        headers=owner_headers,
    )
    assert response.status_code == 200


def test_unrelated_user_cannot_confirm(client, db, make_item, user_headers, second_headers):
    item = make_item()
    questions = _claim_questions(client, item.id)
    claimed = client.post(
        f"/api/v1/items/{item.id}/claim",
        json={"answers": _answers(questions, ["蓝色", "小猫"])},
        headers=user_headers,
    ).json()["data"]
    response = client.post(
        f"/api/v1/claims/{claimed['claim_id']}/code/confirm",
        json={"code": claimed["claim_code"]},
        headers=second_headers,
    )
    assert response.status_code == 403


def test_expired_code_rejected(client, db, make_item, user_headers, monkeypatch):
    item = make_item()
    questions = _claim_questions(client, item.id)
    claimed = client.post(
        f"/api/v1/items/{item.id}/claim",
        json={"answers": _answers(questions, ["蓝色", "小猫"])},
        headers=user_headers,
    ).json()["data"]
    code_row = db.query(ClaimCode).filter(ClaimCode.claim_request_id == claimed["claim_id"]).first()
    code_row.issued_at = datetime.now() - timedelta(hours=settings.CLAIM_CODE_TTL_HOURS + 1)
    db.commit()
    response = client.post(
        f"/api/v1/claims/{claimed['claim_id']}/code/confirm",
        json={"code": claimed["claim_code"]},
        headers=user_headers,
    )
    assert response.status_code == 400
