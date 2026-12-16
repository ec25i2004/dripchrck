from datetime import datetime
from typing import Any, Optional

from pydantic import BaseModel, Field, field_validator

from app.schemas.drip_check import AESTHETICS


class UserProfileResponse(BaseModel):
    display_name: str
    bio: str
    avatar_url: Optional[str] = None
    is_private: bool
    preferred_aesthetics: list[str]
    style_preferences: dict[str, Any]


class UserMeResponse(BaseModel):
    id: str
    email: str
    username: str
    onboarding_completed: bool
    subscription_tier: str
    created_at: datetime
    profile: UserProfileResponse


class OnboardingRequest(BaseModel):
    preferred_aesthetics: list[str] = Field(default_factory=list, max_length=7)
    style_preferences: dict[str, Any] = Field(default_factory=dict)
    skip_optional: bool = False

    @field_validator("preferred_aesthetics")
    @classmethod
    def validate_aesthetics(cls, values: list[str]) -> list[str]:
        invalid = [item for item in values if item not in AESTHETICS]
        if invalid:
            raise ValueError(f"Unsupported aesthetic(s): {', '.join(invalid)}")
        return list(dict.fromkeys(values))


class ProfileUpdateRequest(BaseModel):
    display_name: Optional[str] = Field(default=None, min_length=1, max_length=80)
    bio: Optional[str] = Field(default=None, max_length=400)
    is_private: Optional[bool] = None
    preferred_aesthetics: Optional[list[str]] = None
    style_preferences: Optional[dict[str, Any]] = None

    @field_validator("preferred_aesthetics")
    @classmethod
    def validate_aesthetics(cls, values: Optional[list[str]]) -> Optional[list[str]]:
        if values is None:
            return None
        invalid = [item for item in values if item not in AESTHETICS]
        if invalid:
            raise ValueError(f"Unsupported aesthetic(s): {', '.join(invalid)}")
        return list(dict.fromkeys(values))
