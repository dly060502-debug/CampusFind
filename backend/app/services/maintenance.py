from __future__ import annotations

from datetime import datetime, timedelta

from sqlalchemy.orm import Session

from app.config import settings
from app.models import ClaimCode, Item, ItemStatus


def run_maintenance(db: Session) -> dict:
    now = datetime.now()
    expired_before = now - timedelta(days=settings.ITEM_EXPIRE_DAYS)
    items = (
        db.query(Item)
        .filter(Item.status == ItemStatus.ACTIVE.value, Item.occurred_at < expired_before)
        .all()
    )
    for item in items:
        item.status = ItemStatus.EXPIRED.value
        item.updated_at = now

    code_cutoff = now - timedelta(hours=settings.CLAIM_CODE_TTL_HOURS)
    codes = (
        db.query(ClaimCode)
        .filter(ClaimCode.status == "ISSUED", ClaimCode.issued_at < code_cutoff)
        .all()
    )
    for code in codes:
        code.status = "EXPIRED"

    db.commit()
    return {"expired_items": len(items), "expired_codes": len(codes)}
