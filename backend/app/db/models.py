from __future__ import annotations

from datetime import datetime, timezone

from sqlalchemy import DateTime, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from app.db.database import Base


class Share(Base):
    __tablename__ = "shares"

    slug: Mapped[str] = mapped_column(String(16), primary_key=True)
    title: Mapped[str] = mapped_column(String(80), nullable=False)
    tag: Mapped[str] = mapped_column(String(24), nullable=False, default="Art")
    project_json: Mapped[str] = mapped_column(Text, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), nullable=False)
    likes: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
