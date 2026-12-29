from __future__ import annotations

from datetime import datetime

from sqlalchemy import DateTime, ForeignKey, Integer, String, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base


class ClaimRequest(Base):
    __tablename__ = "claim_requests"
    __table_args__ = (UniqueConstraint("item_id", "claimant_id", name="uq_claim_item_user"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    item_id: Mapped[int] = mapped_column(ForeignKey("items.id"), index=True)
    claimant_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    status: Mapped[str] = mapped_column(String(16), default="PENDING", index=True)
    attempt_count: Mapped[int] = mapped_column(Integer, default=0)
    cooldown_until: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    verified_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.now)

    item = relationship("Item", back_populates="claims")
    claimant = relationship("User", back_populates="claims")
    attempts = relationship("ClaimAttempt", back_populates="claim_request", cascade="all, delete-orphan")
    claim_codes = relationship("ClaimCode", back_populates="claim_request", cascade="all, delete-orphan")


class ClaimAttempt(Base):
    __tablename__ = "claim_attempts"

    id: Mapped[int] = mapped_column(primary_key=True)
    claim_request_id: Mapped[int] = mapped_column(ForeignKey("claim_requests.id"), index=True)
    question_id: Mapped[int] = mapped_column(ForeignKey("secret_questions.id"))
    answer_hash: Mapped[str] = mapped_column(String(64))
    is_correct: Mapped[bool] = mapped_column(default=False)
    ip_masked: Mapped[str | None] = mapped_column(String(64), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.now)

    claim_request = relationship("ClaimRequest", back_populates="attempts")


class ClaimCode(Base):
    __tablename__ = "claim_codes"

    id: Mapped[int] = mapped_column(primary_key=True)
    item_id: Mapped[int] = mapped_column(ForeignKey("items.id"), index=True)
    claim_request_id: Mapped[int] = mapped_column(ForeignKey("claim_requests.id"), index=True)
    code: Mapped[str] = mapped_column(String(12), unique=True, index=True)
    status: Mapped[str] = mapped_column(String(16), default="ISSUED", index=True)
    issued_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.now)
    used_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)

    claim_request = relationship("ClaimRequest", back_populates="claim_codes")
    item = relationship("Item")
