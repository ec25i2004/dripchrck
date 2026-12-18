from datetime import datetime

from sqlalchemy import (
    DateTime,
    Float,
    ForeignKey,
    Index,
    Integer,
    String,
    UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base
from app.models.user import new_uuid, utcnow


class DripDuel(Base):
    __tablename__ = "drip_duels"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    creator_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    title: Mapped[str] = mapped_column(String(160), nullable=False)
    fit_a_image_url: Mapped[str] = mapped_column(String(500), nullable=False)
    fit_a_storage_key: Mapped[str] = mapped_column(String(255), default="", nullable=False)
    fit_b_image_url: Mapped[str] = mapped_column(String(500), nullable=False)
    fit_b_storage_key: Mapped[str] = mapped_column(String(255), default="", nullable=False)
    occasion: Mapped[str] = mapped_column(String(50), nullable=False, index=True)
    aesthetic: Mapped[str] = mapped_column(String(50), nullable=False, index=True)
    status: Mapped[str] = mapped_column(String(20), default="active", nullable=False, index=True)
    closes_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, nullable=False, index=True
    )


class DuelVote(Base):
    __tablename__ = "duel_votes"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    duel_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("drip_duels.id", ondelete="CASCADE"), nullable=False, index=True
    )
    user_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    choice: Mapped[str] = mapped_column(String(10), nullable=False)  # A | B
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)

    __table_args__ = (UniqueConstraint("duel_id", "user_id", name="uq_duel_votes_duel_user"),)


class CreatorStats(Base):
    __tablename__ = "creator_stats"

    user_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("users.id", ondelete="CASCADE"), primary_key=True
    )
    total_valid_likes: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    weekly_valid_likes: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    published_outfits_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    rising_growth_score: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False
    )


class WeeklyLeaderboard(Base):
    __tablename__ = "weekly_leaderboards"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    week_key: Mapped[str] = mapped_column(String(20), nullable=False, index=True)
    user_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False
    )
    rank: Mapped[int] = mapped_column(Integer, nullable=False)
    valid_likes: Mapped[int] = mapped_column(Integer, nullable=False)

    __table_args__ = (
        UniqueConstraint("week_key", "user_id", name="uq_weekly_lb_week_user"),
        Index("ix_weekly_lb_week_rank", "week_key", "rank"),
    )


class AllTimeLeaderboard(Base):
    __tablename__ = "all_time_leaderboards"

    user_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("users.id", ondelete="CASCADE"), primary_key=True
    )
    rank: Mapped[int] = mapped_column(Integer, nullable=False)
    valid_likes: Mapped[int] = mapped_column(Integer, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False
    )


class AchievementBadge(Base):
    __tablename__ = "achievement_badges"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    slug: Mapped[str] = mapped_column(String(60), unique=True, nullable=False)
    name: Mapped[str] = mapped_column(String(100), nullable=False)
    description: Mapped[str] = mapped_column(String(255), nullable=False)


class UserBadge(Base):
    __tablename__ = "user_badges"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    user_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    badge_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("achievement_badges.id", ondelete="CASCADE"), nullable=False
    )
    awarded_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)

    __table_args__ = (UniqueConstraint("user_id", "badge_id", name="uq_user_badges_pair"),)
