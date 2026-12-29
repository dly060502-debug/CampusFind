from __future__ import annotations

from datetime import datetime

from sqlalchemy import DateTime, Float, ForeignKey, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from app.database import Base


class MatchLog(Base):
    __tablename__ = "match_logs"

    id: Mapped[int] = mapped_column(primary_key=True)
    query_type: Mapped[str] = mapped_column(String(12), index=True)
    query_text: Mapped[str | None] = mapped_column(Text, nullable=True)
    result_item_id: Mapped[int] = mapped_column(ForeignKey("items.id"), index=True)
    score_total: Mapped[float] = mapped_column(Float)
    score_text: Mapped[float | None] = mapped_column(Float, nullable=True)
    score_image: Mapped[float | None] = mapped_column(Float, nullable=True)
    score_struct: Mapped[float | None] = mapped_column(Float, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.now, index=True)
