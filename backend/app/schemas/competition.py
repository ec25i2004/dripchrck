from datetime import datetime
from typing import Literal, Optional

from pydantic import BaseModel, Field


class DuelAuthorSummary(BaseModel):
    id: str
    username: str
    display_name: str
    avatar_url: Optional[str] = None


class DripDuelResponse(BaseModel):
    id: str
    creator: DuelAuthorSummary
    title: str
    fit_a_image_url: str
    fit_b_image_url: str
    occasion: str
    aesthetic: str
    status: Literal["active", "closed"]
    closes_at: Optional[datetime] = None
    votes_a: int
    votes_b: int
    total_votes: int
    pct_a: int
    pct_b: int
    viewer_choice: Optional[Literal["A", "B"]] = None
    created_at: datetime


class DripDuelListResponse(BaseModel):
    items: list[DripDuelResponse]
    total: int


class DuelVoteRequest(BaseModel):
    choice: Literal["A", "B"]


class BadgeResponse(BaseModel):
    slug: str
    name: str
    description: str
    awarded_at: Optional[datetime] = None


class LeaderboardEntryResponse(BaseModel):
    rank: int
    user_id: str
    username: str
    display_name: str
    avatar_url: Optional[str] = None
    preferred_aesthetics: list[str]
    valid_likes: int
    weekly_valid_likes: int
    published_outfits_count: int
    rising_growth_score: float
    badges: list[BadgeResponse]
    highlight_note: str


class DripfluencerLeaderboardResponse(BaseModel):
    category: Literal["weekly", "all_time", "aesthetic", "rising"]
    week_key: Optional[str] = None
    aesthetic_filter: Optional[str] = None
    featured_creators: list[LeaderboardEntryResponse]
    entries: list[LeaderboardEntryResponse]
    anti_fraud_note: str


class CreatorHighlightsResponse(BaseModel):
    username: str
    display_name: str
    weekly_rank: Optional[int] = None
    all_time_rank: Optional[int] = None
    total_valid_likes: int
    weekly_valid_likes: int
    published_outfits_count: int
    rising_growth_score: float
    badges: list[BadgeResponse]
