from __future__ import annotations

from datetime import datetime

from sqlalchemy import DateTime, String
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base


class User(Base):
    __tablename__ = "users"

    id: Mapped[int] = mapped_column(primary_key=True)
    student_no: Mapped[str] = mapped_column(String(32), unique=True, index=True)
    nickname: Mapped[str] = mapped_column(String(40))
    password_hash: Mapped[str] = mapped_column(String(128))
    role: Mapped[str] = mapped_column(String(16), default="student", index=True)
    avatar_color: Mapped[str] = mapped_column(String(16), default="#2563EB")
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.now)

    items = relationship("Item", back_populates="owner", cascade="all, delete-orphan")
    claims = relationship("ClaimRequest", back_populates="claimant", cascade="all, delete-orphan")
    messages = relationship("Message", back_populates="user", cascade="all, delete-orphan")
