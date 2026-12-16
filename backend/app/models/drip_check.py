from datetime import datetime

from sqlalchemy import JSON, Boolean, DateTime, Float, ForeignKey, Index, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base
from app.models.user import new_uuid, utcnow


class DripCheckAnalysis(Base):
    __tablename__ = "drip_check_analyses"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    user_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )

    image_url: Mapped[str] = mapped_column(String(500), nullable=False)
    image_storage_key: Mapped[str] = mapped_column(String(255), nullable=False)
    image_width: Mapped[int | None] = mapped_column(Integer, nullable=True)
    image_height: Mapped[int | None] = mapped_column(Integer, nullable=True)

    occasion: Mapped[str] = mapped_column(String(50), nullable=False, index=True)
    aesthetic: Mapped[str] = mapped_column(String(50), nullable=False, index=True)

    # Tracks whether analysis used live OpenAI Vision or labeled Demo/Heuristic fallback
    analysis_mode: Mapped[str] = mapped_column(String(30), nullable=False)
    model_name: Mapped[str] = mapped_column(String(80), nullable=False)

    # Deterministic Drip Score (0.0 - 10.0) & 5-category breakdown
    overall_score: Mapped[float] = mapped_column(Float, nullable=False)
    potential_improved_score: Mapped[float] = mapped_column(Float, nullable=False)
    colour_harmony_score: Mapped[float] = mapped_column(Float, nullable=False)
    occasion_match_score: Mapped[float] = mapped_column(Float, nullable=False)
    aesthetic_match_score: Mapped[float] = mapped_column(Float, nullable=False)
    fit_proportions_score: Mapped[float] = mapped_column(Float, nullable=False)
    accessories_score: Mapped[float] = mapped_column(Float, nullable=False)

    detected_items: Mapped[list[dict]] = mapped_column(JSON, default=list, nullable=False)
    rubric_signals: Mapped[dict] = mapped_column(JSON, default=dict, nullable=False)

    whats_working: Mapped[list[str]] = mapped_column(JSON, default=list, nullable=False)
    needs_work: Mapped[list[str]] = mapped_column(JSON, default=list, nullable=False)
    quick_fixes: Mapped[list[str]] = mapped_column(JSON, default=list, nullable=False)
    accessory_suggestions: Mapped[list[dict]] = mapped_column(JSON, default=list, nullable=False)
    grooming_suggestions: Mapped[list[dict]] = mapped_column(JSON, default=list, nullable=False)

    outfit_explanation: Mapped[str] = mapped_column(Text, nullable=False)
    uncertainty_notice: Mapped[str | None] = mapped_column(Text, nullable=True)

    is_saved: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False, index=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, nullable=False, index=True
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False
    )

    user = relationship("User", back_populates="drip_checks")

    __table_args__ = (
        Index("ix_drip_check_user_created", "user_id", "created_at"),
    )
