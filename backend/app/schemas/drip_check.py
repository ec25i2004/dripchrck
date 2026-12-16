from datetime import datetime
from typing import Literal, Optional

from pydantic import BaseModel, Field

OCCASIONS = (
    "College",
    "Date",
    "Wedding",
    "Party",
    "Interview",
    "Fest",
    "Casual Hangout",
    "Travel",
)

AESTHETICS = (
    "Streetwear",
    "Minimalist",
    "Old Money",
    "Korean",
    "Casual",
    "Y2K",
    "Smart Casual",
)

OccasionLiteral = Literal[
    "College",
    "Date",
    "Wedding",
    "Party",
    "Interview",
    "Fest",
    "Casual Hangout",
    "Travel",
]

AestheticLiteral = Literal[
    "Streetwear",
    "Minimalist",
    "Old Money",
    "Korean",
    "Casual",
    "Y2K",
    "Smart Casual",
]


class DetectedClothingItem(BaseModel):
    category: str
    colour: str
    fit: str
    notes: str = ""


class AccessorySuggestion(BaseModel):
    category: str
    suggestion: str
    why: str


class GroomingSuggestion(BaseModel):
    area: str
    suggestion: str
    why: str


class DripScoreBreakdown(BaseModel):
    colour_harmony: float = Field(..., ge=0, le=10)
    occasion_match: float = Field(..., ge=0, le=10)
    aesthetic_match: float = Field(..., ge=0, le=10)
    fit_proportions: float = Field(..., ge=0, le=10)
    accessories: float = Field(..., ge=0, le=10)


class DripCheckSummary(BaseModel):
    id: str
    image_url: str
    occasion: str
    aesthetic: str
    analysis_mode: str
    overall_score: float
    potential_improved_score: float
    is_saved: bool
    created_at: datetime


class DripCheckDetail(BaseModel):
    id: str
    user_id: str
    image_url: str
    image_width: Optional[int] = None
    image_height: Optional[int] = None
    occasion: str
    aesthetic: str
    analysis_mode: str
    model_name: str
    overall_score: float
    potential_improved_score: float
    breakdown: DripScoreBreakdown
    detected_items: list[DetectedClothingItem]
    whats_working: list[str]
    needs_work: list[str]
    quick_fixes: list[str]
    accessory_suggestions: list[AccessorySuggestion]
    grooming_suggestions: list[GroomingSuggestion]
    outfit_explanation: str
    uncertainty_notice: Optional[str] = None
    is_saved: bool
    created_at: datetime


class DripCheckCreateResponse(BaseModel):
    analysis: DripCheckDetail


class DripCheckListResponse(BaseModel):
    items: list[DripCheckSummary]
    total: int


class SaveToggleRequest(BaseModel):
    is_saved: bool
