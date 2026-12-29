from __future__ import annotations

from datetime import datetime, timedelta

from app.config import settings
from app.database import SessionLocal
from app.models import ClaimCode, ClaimRequest, Item, ItemStatus
from app.services.maintenance import run_maintenance


def test_health_endpoint(client):
    response = client.get("/api/v1/health")
    assert response.status_code == 200
    data = response.json()["data"]
    assert data["status"] == "ok"
    assert "text_model" in data["models"]
    assert data["models"]["vector_backend"] == "json"
    assert "database" in data


def test_root_health_endpoint(client):
    response = client.get("/health")
    assert response.status_code == 200


def test_api_index(client):
    response = client.get("/api/v1")
    assert response.status_code == 200
    assert response.json()["data"]["prefix"] == "/api/v1"


def test_unknown_route_returns_2001(client):
    response = client.get("/api/v1/not-a-real-route")
    assert response.status_code == 404
    assert response.json()["code"] == 2001


def test_unknown_item_returns_2001(client):
    response = client.get("/api/v1/items/99999")
    assert response.status_code == 404
    assert response.json()["code"] == 2001


def test_maintenance_expires_old_items(db, make_item):
    old = make_item(status="ACTIVE", hours_ago=settings.ITEM_EXPIRE_DAYS * 24 + 5)
    result = run_maintenance(db)
    assert result["expired_items"] >= 1
    db.expire_all()
    assert db.get(Item, old.id).status == ItemStatus.EXPIRED.value


def test_maintenance_expires_old_codes(db, make_item):
    item = make_item()
    claim = ClaimRequest(
        item_id=item.id,
        claimant_id=item.user_id,
        status="VERIFIED",
    )
    db.add(claim)
    db.flush()
    code = ClaimCode(
        item_id=item.id,
        claim_request_id=claim.id,
        code="ABC234",
        status="ISSUED",
        issued_at=datetime.now() - timedelta(hours=settings.CLAIM_CODE_TTL_HOURS + 2),
    )
    db.add(code)
    db.commit()
    result = run_maintenance(db)
    assert result["expired_codes"] >= 1
    db.expire_all()
    assert db.query(ClaimCode).filter(ClaimCode.code == "ABC234").first().status == "EXPIRED"


def test_uploaded_image_url_is_served(client, db, make_item):
    item = make_item()
    response = client.get(f"/api/v1/items/{item.id}")
    url = response.json()["data"]["images"][0]["thumb_url"]
    image = client.get(url)
    assert image.status_code == 200
    assert image.headers["content-type"].startswith("image/")


def test_validation_error_envelope(client):
    response = client.post("/api/v1/auth/login", json={"student_no": 123})
    assert response.status_code == 422
    body = response.json()
    assert body["code"] == 1001
    assert isinstance(body["data"], list)
