from datetime import datetime
from typing import Optional

from pydantic import BaseModel, Field, field_validator

from app.schemas.drip_check import AESTHETICS, OCCASIONS, DripScoreBreakdown

WARDROBE_CATEGORIES = (
    "T-shirts",
    "Shirts",
    "Trousers",
    "Jeans",
    "Cargo pants",
    "Jackets",
    "Hoodies",
    "Footwear",
    "Accessories",
)

FORMALITY_LEVELS = (
    "Casual",
    "Street",
    "Smart Casual",
    "Semi-Formal",
    "Formal",
)


class ClothingCategoryResponse(BaseModel):
    slug: str
    name: str


class WardrobeItemResponse(BaseModel):
    id: str
    user_id: str
    category_name: str
    name: str
    image_url: str
    main_colour: str
    secondary_colours: list[str]
    style: str
    formality: str
    aesthetic_tags: list[str]
    ai_tagged: bool
    analysis_mode: str
    created_at: datetime
    updated_at: datetime


class WardrobeItemListResponse(BaseModel):
    items: list[WardrobeItemResponse]
    total: int


class WardrobeItemUpdateRequest(BaseModel):
    name: Optional[str] = Field(default=None, min_length=1, max_length=120)
    category_name: Optional[str] = None
    main_colour: Optional[str] = Field(default=None, min_length=1, max_length=40)
    secondary_colours: Optional[list[str]] = None
    style: Optional[str] = Field(default=None, min_length=1, max_length=60)
    formality: Optional[str] = Field(default=None, min_length=1, max_length=40)
    aesthetic_tags: Optional[list[str]] = None

    @field_validator("category_name")
    @classmethod
    def validate_category(cls, value: Optional[str]) -> Optional[str]:
        if value is None:
            return None
        if value not in WARDROBE_CATEGORIES:
            raise ValueError(f"Unsupported category '{value}'.")
        return value

    @field_validator("aesthetic_tags")
    @classmethod
    def validate_aesthetics(cls, values: Optional[list[str]]) -> Optional[list[str]]:
        if values is None:
            return None
        invalid = [v for v in values if v not in AESTHETICS]
        if invalid:
            raise ValueError(f"Unsupported aesthetic(s): {', '.join(invalid)}")
        return list(dict.fromkeys(values))


class FitRouletteGenerateRequest(BaseModel):
    occasion: str
    aesthetic: str
    count: int = Field(default=3, ge=1, le=3)
    include_outerwear: bool = True

    @field_validator("occasion")
    @classmethod
    def validate_occasion(cls, value: str) -> str:
        if value not in OCCASIONS:
            raise ValueError(f"Unsupported occasion '{value}'.")
        return value

    @field_validator("aesthetic")
    @classmethod
    def validate_aesthetic(cls, value: str) -> str:
        if value not in AESTHETICS:
            raise ValueError(f"Unsupported aesthetic '{value}'.")
        return value


class FitRouletteAccessoryNote(BaseModel):
    source: str  # "owned_wardrobe" | "optional_suggestion"
    name: str
    why: str


class FitRouletteComboResponse(BaseModel):
    combo_id: str
    title: str
    occasion: str
    aesthetic: str
    items: list[WardrobeItemResponse]
    drip_score: float
    breakdown: DripScoreBreakdown
    explanation: str
    accessory_recommendations: list[FitRouletteAccessoryNote]
    missing_categories: list[str]
    optional_shopping_suggestions: list[str]


class FitRouletteGenerateResponse(BaseModel):
    combinations: list[FitRouletteComboResponse]
    wardrobe_count: int


class FitRouletteReplaceRequest(BaseModel):
    occasion: str
    aesthetic: str
    current_item_ids: list[str] = Field(..., min_length=1)
    replace_item_id: str


class FitRouletteReplaceResponse(BaseModel):
    replacement_candidates: list[WardrobeItemResponse]
    updated_combo: Optional[FitRouletteComboResponse] = None


class SavedOutfitCreateRequest(BaseModel):
    title: str = Field(..., min_length=1, max_length=120)
    occasion: str
    aesthetic: str
    wardrobe_item_ids: list[str] = Field(..., min_length=1)
    estimated_drip_score: Optional[float] = None
    explanation: str = ""
    accessory_recommendations: list[FitRouletteAccessoryNote] = Field(default_factory=list)


class SavedOutfitResponse(BaseModel):
    id: str
    title: str
    occasion: str
    aesthetic: str
    items: list[WardrobeItemResponse]
    estimated_drip_score: Optional[float] = None
    explanation: str
    accessory_recommendations: list[FitRouletteAccessoryNote]
    drip_check_id: Optional[str] = None
    created_at: datetime


class SavedOutfitListResponse(BaseModel):
    items: list[SavedOutfitResponse]
    total: int


class SendToDripCheckRequest(BaseModel):
    occasion: str
    aesthetic: str
    wardrobe_item_ids: list[str] = Field(..., min_length=1)
    save_result: bool = True

    @field_validator("occasion")
    @classmethod
    def validate_occasion(cls, value: str) -> str:
        if value not in OCCASIONS:
            raise ValueError(f"Unsupported occasion '{value}'.")
        return value

    @field_validator("aesthetic")
    @classmethod
    def validate_aesthetic(cls, value: str) -> str:
        if value not in AESTHETICS:
            raise ValueError(f"Unsupported aesthetic '{value}'.")
        return value


class CategoryGapSummary(BaseModel):
    category_name: str
    count: int
    status: str  # "healthy" | "low_variety" | "missing"


class SuggestedAddition(BaseModel):
    item_name: str
    category_name: str
    colour: str
    unlocks_combinations_estimate: int
    reason: str


class WardrobeGapResponse(BaseModel):
    total_items: int
    estimated_completeness_pct: int
    completeness_disclaimer: str
    potential_combinations_count: int
    category_breakdown: list[CategoryGapSummary]
    low_variety_categories: list[str]
    suggested_additions: list[SuggestedAddition]


class ImproveFitRequest(BaseModel):
    prompt: str = Field(..., min_length=2, max_length=240)
    use_wardrobe: bool = True


class ImproveFitAlternative(BaseModel):
    title: str
    changes: list[str]
    explanation: str
    uses_owned_wardrobe: bool
    owned_item_ids: list[str] = Field(default_factory=list)


class ImproveFitResponse(BaseModel):
    id: str
    drip_check_id: str
    prompt: str
    analysis_mode: str
    summary: str
    recommended_changes: list[str]
    alternative_combinations: list[ImproveFitAlternative]
    wardrobe_items_used: list[WardrobeItemResponse]
    optional_additions: list[str]
    estimated_new_score: float
    created_at: datetime
