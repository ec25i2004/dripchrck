from datetime import datetime
from typing import Literal, Optional

from pydantic import BaseModel, Field, field_validator, model_validator

NEEDS_WORK_REASONS = (
    "Colours clash.",
    "Wrong footwear.",
    "Doesn't fit occasion.",
    "Doesn't fit aesthetic.",
    "Poor layering.",
)

REPORT_REASONS = (
    "Spam or promotional content",
    "Harassment or abusive behaviour",
    "Inappropriate or explicit imagery",
    "Impersonation or stolen outfit photo",
    "Off-topic / not fashion related",
)


class CommunityAuthorSummary(BaseModel):
    id: str
    username: str
    display_name: str
    avatar_url: Optional[str] = None


class CommunityPostResponse(BaseModel):
    id: str
    author: CommunityAuthorSummary
    image_url: str
    caption: str
    occasion: str
    aesthetic: str
    show_drip_score: bool
    drip_score: Optional[float] = None
    drip_check_id: Optional[str] = None
    likes_count: int
    saves_count: int
    fire_count: int
    needs_work_count: int
    needs_work_reasons_breakdown: dict[str, int]
    viewer_has_liked: bool
    viewer_has_saved: bool
    viewer_vote: Optional[Literal["fire", "needs_work"]] = None
    viewer_vote_reasons: list[str]
    created_at: datetime


class CommunityFeedResponse(BaseModel):
    items: list[CommunityPostResponse]
    total: int


class PostVoteRequest(BaseModel):
    vote_type: Literal["fire", "needs_work"]
    reasons: list[str] = Field(default_factory=list, max_length=5)

    @model_validator(mode="after")
    def validate_reasons(self):
        if self.vote_type == "fire":
            self.reasons = []
        else:
            invalid = [r for r in self.reasons if r not in NEEDS_WORK_REASONS]
            if invalid:
                raise ValueError(
                    f"Needs Work reasons must be chosen from structured options: {', '.join(NEEDS_WORK_REASONS)}"
                )
            self.reasons = list(dict.fromkeys(self.reasons))
        return self


class PostReportRequest(BaseModel):
    reason: str = Field(..., min_length=3, max_length=120)
    details: str = Field(default="", max_length=400)

    @field_validator("reason")
    @classmethod
    def validate_reason(cls, value: str) -> str:
        cleaned = value.strip()
        if cleaned not in REPORT_REASONS:
            raise ValueError(f"Report reason must be one of: {', '.join(REPORT_REASONS)}")
        return cleaned


class PublicUserProfileResponse(BaseModel):
    id: str
    username: str
    display_name: str
    bio: str
    avatar_url: Optional[str] = None
    is_private: bool
    preferred_aesthetics: list[str]
    published_outfits_count: int
    received_likes_count: int
    viewer_has_blocked: bool
    posts: list[CommunityPostResponse]


class BlockedUserResponse(BaseModel):
    id: str
    username: str
    display_name: str
    avatar_url: Optional[str] = None
    blocked_at: datetime
