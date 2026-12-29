from __future__ import annotations

from datetime import datetime

from app.config import settings
from app.models import ClaimRequest, Item, User


def iso(value: datetime | None) -> str | None:
    return value.isoformat(timespec="seconds") if value else None


def image_url(path: str) -> str:
    return f"/uploads/{path.lstrip('/')}"


def user_public(user: User) -> dict:
    return {
        "id": user.id,
        "student_no": user.student_no,
        "nickname": user.nickname,
        "role": user.role,
        "avatar_color": user.avatar_color,
        "created_at": iso(user.created_at),
    }


def item_summary(item: Item) -> dict:
    images = [
        {
            "id": image.id,
            "url": image_url(image.file_path),
            "thumb_url": image_url(image.thumb_path),
            "width": image.width,
            "height": image.height,
            "order": image.order_index,
        }
        for image in item.images
    ]
    return {
        "id": item.id,
        "type": item.type,
        "title": item.title,
        "description": item.description,
        "category": item.category,
        "colors": item.colors or [],
        "location_name": item.location_name,
        "location_lat": item.location_lat,
        "location_lng": item.location_lng,
        "occurred_at": item.occurred_at,
        "status": item.status,
        "embedding_status": item.embedding_status,
        "created_at": item.created_at,
        "updated_at": item.updated_at,
        "owner": {
            "id": item.owner.id,
            "nickname": item.owner.nickname,
            "avatar_color": item.owner.avatar_color,
        },
        "images": images,
    }


def claim_brief(claim: ClaimRequest) -> dict:
    code_data = None
    if claim.status == "VERIFIED":
        latest = claim.claim_codes[-1] if claim.claim_codes else None
        if latest:
            code_data = {
                "code": latest.code,
                "status": latest.status,
                "issued_at": iso(latest.issued_at),
                "used_at": iso(latest.used_at),
            }
    required = max(1, int(len(claim.item.secret_questions) * settings.CLAIM_PASS_RATIO + 0.999))
    return {
        "id": claim.id,
        "item_id": claim.item_id,
        "item_title": claim.item.title,
        "item_type": claim.item.type,
        "item_status": claim.item.status,
        "claimant_id": claim.claimant_id,
        "claimant_nickname": claim.claimant.nickname,
        "status": claim.status,
        "attempt_count": claim.attempt_count,
        "cooldown_until": iso(claim.cooldown_until),
        "verified_at": iso(claim.verified_at),
        "created_at": iso(claim.created_at),
        "questions_count": len(claim.item.secret_questions),
        "required_correct": required,
        "code": code_data,
        "cover_url": image_url(claim.item.images[0].thumb_path) if claim.item.images else None,
    }


def item_detail(item: Item, current_user: User | None = None) -> dict:
    data = item_summary(item)
    questions = (
        [
            {"id": question.id, "question_text": question.question_text, "order": question.order_index}
            for question in item.secret_questions
        ]
        if item.type == "FOUND"
        else []
    )
    data["secret_questions"] = questions
    data["claim_count"] = len([claim for claim in item.claims if claim.status in {"PENDING", "VERIFIED"}])
    data["can_claim"] = bool(
        current_user
        and item.type == "FOUND"
        and item.status == "ACTIVE"
        and item.user_id != current_user.id
        and questions
    )

    data["my_claim"] = None
    data["my_claim_code"] = None
    if current_user:
        claim = next((c for c in item.claims if c.claimant_id == current_user.id), None)
        if claim:
            data["my_claim"] = {
                "id": claim.id,
                "status": claim.status,
                "attempt_count": claim.attempt_count,
                "cooldown_until": iso(claim.cooldown_until),
                "verified_at": iso(claim.verified_at),
            }
            if claim.status == "VERIFIED" and claim.claim_codes:
                latest = claim.claim_codes[-1]
                data["my_claim_code"] = {
                    "code": latest.code,
                    "status": latest.status,
                    "issued_at": iso(latest.issued_at),
                    "used_at": iso(latest.used_at),
                }
    return data
