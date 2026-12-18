from datetime import datetime

from sqlalchemy import JSON, Boolean, DateTime, Float, ForeignKey, Index, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base
from app.models.user import new_uuid, utcnow


class ClothingCategory(Base):
    __tablename__ = "clothing_categories"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    slug: Mapped[str] = mapped_column(String(50), unique=True, nullable=False)
    name: Mapped[str] = mapped_column(String(80), nullable=False)


class WardrobeItem(Base):
    __tablename__ = "wardrobe_items"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    user_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    category_id: Mapped[str | None] = mapped_column(
        String(36), ForeignKey("clothing_categories.id", ondelete="SET NULL"), nullable=True
    )
    category_name: Mapped[str] = mapped_column(String(80), default="T-shirts", nullable=False)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    image_url: Mapped[str] = mapped_column(String(500), nullable=False)
    image_storage_key: Mapped[str] = mapped_column(String(255), default="", nullable=False)
    main_colour: Mapped[str] = mapped_column(String(40), nullable=False)
    secondary_colours: Mapped[list[str]] = mapped_column(JSON, default=list, nullable=False)
    style: Mapped[str] = mapped_column(String(60), nullable=False)
    formality: Mapped[str] = mapped_column(String(40), nullable=False)
    aesthetic_tags: Mapped[list[str]] = mapped_column(JSON, default=list, nullable=False)
    ai_tagged: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    analysis_mode: Mapped[str] = mapped_column(String(30), default="demo_heuristic", nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False
    )

    __table_args__ = (Index("ix_wardrobe_user_category", "user_id", "category_name"),)


class SavedOutfit(Base):
    __tablename__ = "saved_outfits"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    user_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    title: Mapped[str] = mapped_column(String(120), nullable=False)
    occasion: Mapped[str] = mapped_column(String(50), nullable=False)
    aesthetic: Mapped[str] = mapped_column(String(50), nullable=False)
    wardrobe_item_ids: Mapped[list[str]] = mapped_column(JSON, default=list, nullable=False)
    estimated_drip_score: Mapped[float | None] = mapped_column(Float, nullable=True)
    explanation: Mapped[str] = mapped_column(Text, default="", nullable=False)
    accessory_recommendations: Mapped[list[dict]] = mapped_column(JSON, default=list, nullable=False)
    drip_check_id: Mapped[str | None] = mapped_column(
        String(36), ForeignKey("drip_check_analyses.id", ondelete="SET NULL"), nullable=True
    )
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)


class DripCheckImprovement(Base):
    __tablename__ = "drip_check_improvements"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    drip_check_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("drip_check_analyses.id", ondelete="CASCADE"), nullable=False, index=True
    )
    user_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    prompt: Mapped[str] = mapped_column(String(240), nullable=False)
    analysis_mode: Mapped[str] = mapped_column(String(30), nullable=False)
    summary: Mapped[str] = mapped_column(Text, nullable=False)
    recommended_changes: Mapped[list[str]] = mapped_column(JSON, default=list, nullable=False)
    alternative_combinations: Mapped[list[dict]] = mapped_column(JSON, default=list, nullable=False)
    wardrobe_items_used: Mapped[list[dict]] = mapped_column(JSON, default=list, nullable=False)
    optional_additions: Mapped[list[dict]] = mapped_column(JSON, default=list, nullable=False)
    estimated_new_score: Mapped[float] = mapped_column(Float, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
