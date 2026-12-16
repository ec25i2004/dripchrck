"""AI outfit analyzer using OpenAI Vision with structured JSON outputs
and a clearly-labeled heuristic fallback when OPENAI_API_KEY is unset.
"""

import base64
import colorsys
import io
import json
from dataclasses import dataclass
from typing import Any, Literal, Optional

from fastapi import HTTPException, status
from openai import OpenAI
from PIL import Image
from pydantic import BaseModel, Field

from app.core.config import get_settings
from app.core.logging import logger
from app.schemas.drip_check import (
    AccessorySuggestion,
    DetectedClothingItem,
    DripScoreBreakdown,
    GroomingSuggestion,
)
from app.services.scoring import compute_drip_score


class RubricSignalsSchema(BaseModel):
    colour_palette_cohesion: Literal["strong", "balanced", "clashing", "unclear"] = "balanced"
    contrast_balance: Literal["intentional", "adequate", "flat"] = "adequate"
    occasion_formality_alignment: Literal[
        "spot_on", "acceptable", "underdressed", "overdressed", "unclear"
    ] = "acceptable"
    aesthetic_alignment_level: Literal["high", "moderate", "low"] = "moderate"
    silhouette_balance: Literal["clean", "decent", "imbalanced", "unclear"] = "decent"
    garment_fit_quality: Literal[
        "tailored_or_intentional", "acceptable", "ill_fitting", "unclear"
    ] = "acceptable"
    footwear_visible: bool = True
    footwear_synergy: Literal["strong", "acceptable", "weak", "not_visible"] = "acceptable"
    accessories_count: int = Field(default=1, ge=0, le=6)
    accessories_cohesion: Literal["elevated", "subtle", "missing", "cluttered"] = "subtle"
    image_clarity: Literal["full_body_clear", "partial_body", "low_light_or_blurry"] = "full_body_clear"


class VisionAnalysisPayload(BaseModel):
    detected_items: list[DetectedClothingItem] = Field(default_factory=list)
    rubric_signals: RubricSignalsSchema
    whats_working: list[str] = Field(..., min_length=1, max_length=5)
    needs_work: list[str] = Field(..., min_length=1, max_length=5)
    quick_fixes: list[str] = Field(..., min_length=1, max_length=5)
    accessory_suggestions: list[AccessorySuggestion] = Field(..., min_length=1, max_length=4)
    grooming_suggestions: list[GroomingSuggestion] = Field(..., min_length=1, max_length=3)
    outfit_explanation: str
    uncertainty_notice: Optional[str] = None


@dataclass
class FullOutfitAnalysisResult:
    analysis_mode: str
    model_name: str
    overall_score: float
    potential_improved_score: float
    breakdown: DripScoreBreakdown
    detected_items: list[dict[str, Any]]
    rubric_signals: dict[str, Any]
    whats_working: list[str]
    needs_work: list[str]
    quick_fixes: list[str]
    accessory_suggestions: list[dict[str, Any]]
    grooming_suggestions: list[dict[str, Any]]
    outfit_explanation: str
    uncertainty_notice: Optional[str]


SYSTEM_PROMPT = """You are DripCheck's expert Gen-Z fashion stylist and visual outfit analyst.
Analyze ONLY the visible clothing, styling, footwear, accessories, colour coordination, fit/proportions, and optional grooming cues in the submitted outfit photo.

STRICT RULES:
1. Never comment on, judge, or make unsupported claims about the wearer's body shape, weight, skin, or physical attractiveness.
2. Never shame or insult the wearer. Keep feedback honest, constructive, and encouraging—like a stylish, candid friend.
3. If footwear, full silhouette, lighting, or details are cropped or unclear, explicitly set image_clarity / footwear_visible accordingly and explain the uncertainty in uncertainty_notice.
4. Do NOT output numeric scores. Output ONLY the categorical rubric_signals and structured text feedback matching the requested JSON schema.
5. Make accessory and grooming suggestions practical, respectful, and clearly optional."""


def _analyze_with_openai(
    image_bytes: bytes, mime_type: str, occasion: str, aesthetic: str
) -> tuple[VisionAnalysisPayload, str]:
    settings = get_settings()
    client = OpenAI(api_key=settings.OPENAI_API_KEY)
    b64_image = base64.b64encode(image_bytes).decode("utf-8")

    user_prompt = (
        f"Evaluate this outfit for the occasion '{occasion}' and target aesthetic '{aesthetic}'. "
        "Return a valid JSON object matching this exact structure:\n"
        "{\n"
        '  "detected_items": [{"category": "top/bottom/outerwear/footwear/accessory", "colour": "...", "fit": "...", "notes": "..."}],\n'
        '  "rubric_signals": {\n'
        '    "colour_palette_cohesion": "strong|balanced|clashing|unclear",\n'
        '    "contrast_balance": "intentional|adequate|flat",\n'
        '    "occasion_formality_alignment": "spot_on|acceptable|underdressed|overdressed|unclear",\n'
        '    "aesthetic_alignment_level": "high|moderate|low",\n'
        '    "silhouette_balance": "clean|decent|imbalanced|unclear",\n'
        '    "garment_fit_quality": "tailored_or_intentional|acceptable|ill_fitting|unclear",\n'
        '    "footwear_visible": true,\n'
        '    "footwear_synergy": "strong|acceptable|weak|not_visible",\n'
        '    "accessories_count": 1,\n'
        '    "accessories_cohesion": "elevated|subtle|missing|cluttered",\n'
        '    "image_clarity": "full_body_clear|partial_body|low_light_or_blurry"\n'
        "  },\n"
        '  "whats_working": ["..."],\n'
        '  "needs_work": ["..."],\n'
        '  "quick_fixes": ["..."],\n'
        '  "accessory_suggestions": [{"category": "Watch|Chain|Rings|Cap|Sunglasses|Bracelet", "suggestion": "...", "why": "..."}],\n'
        '  "grooming_suggestions": [{"area": "Hairstyle|Beard|Grooming", "suggestion": "...", "why": "..."}],\n'
        '  "outfit_explanation": "Concise 2-4 sentence summary of why the fit works or where it falls short for this occasion & aesthetic.",\n'
        '  "uncertainty_notice": null or "Explain any cropped/obscured/low-light details"\n'
        "}"
    )

    response = client.chat.completions.create(
        model=settings.OPENAI_VISION_MODEL,
        temperature=0.2,
        response_format={"type": "json_object"},
        messages=[
            {"role": "system", "content": SYSTEM_PROMPT},
            {
                "role": "user",
                "content": [
                    {"type": "text", "text": user_prompt},
                    {
                        "type": "image_url",
                        "image_url": {"url": f"data:{mime_type};base64,{b64_image}", "detail": "high"},
                    },
                ],
            },
        ],
    )

    raw_content = response.choices[0].message.content or "{}"
    parsed = VisionAnalysisPayload.model_validate(json.loads(raw_content))
    return parsed, settings.OPENAI_VISION_MODEL


def _describe_rgb(rgb: tuple[int, int, int]) -> str:
    r, g, b = [x / 255.0 for x in rgb]
    h, s, v = colorsys.rgb_to_hsv(r, g, b)
    if v < 0.2:
        return "charcoal black"
    if s < 0.14:
        return "crisp white" if v > 0.82 else "slate grey"
    hue_deg = h * 360
    if hue_deg < 20 or hue_deg >= 340:
        return "crimson red" if s > 0.45 else "terracotta"
    if hue_deg < 50:
        return "warm camel" if v > 0.55 else "espresso brown"
    if hue_deg < 75:
        return "olive ochre"
    if hue_deg < 160:
        return "forest sage" if s < 0.5 else "lime green"
    if hue_deg < 250:
        return "cobalt denim" if s > 0.4 else "slate navy"
    return "plum violet"


def _analyze_demo_heuristic(
    image_bytes: bytes, occasion: str, aesthetic: str
) -> tuple[VisionAnalysisPayload, str]:
    """Transparent heuristic fallback when OPENAI_API_KEY is not configured.

    Extracts real image luminance, aspect ratio, and dominant colour regions
    so responses react genuinely to the uploaded image while clearly disclosing
    that live Vision AI is not active.
    """
    with Image.open(io.BytesIO(image_bytes)) as img:
        rgb_img = img.convert("RGB")
        w, h = rgb_img.size
        sample = rgb_img.resize((64, 64))
        pixels = list(sample.getdata())

        # Split upper half (top/outerwear) and lower half (bottom/footwear)
        mid = len(pixels) // 2
        upper = pixels[:mid]
        lower = pixels[mid:]

        avg_upper = tuple(sum(p[i] for p in upper) // len(upper) for i in range(3))
        avg_lower = tuple(sum(p[i] for p in lower) // len(lower) for i in range(3))

        brightness = sum(sum(p) / 3.0 for p in pixels) / len(pixels)
        upper_lum = sum(avg_upper) / 3.0
        lower_lum = sum(avg_lower) / 3.0
        contrast_diff = abs(upper_lum - lower_lum)

        upper_colour = _describe_rgb(avg_upper)
        lower_colour = _describe_rgb(avg_lower)

    is_full_body_ratio = h >= w * 1.15
    low_light = brightness < 42

    if low_light:
        clarity = "low_light_or_blurry"
        footwear_visible = False
    elif is_full_body_ratio:
        clarity = "full_body_clear"
        footwear_visible = True
    else:
        clarity = "partial_body"
        footwear_visible = False

    if contrast_diff >= 38:
        colour_cohesion = "strong"
        contrast_balance = "intentional"
    elif contrast_diff >= 15:
        colour_cohesion = "balanced"
        contrast_balance = "adequate"
    else:
        colour_cohesion = "balanced"
        contrast_balance = "flat"

    formal_occasions = {"Interview", "Wedding"}
    casual_aesthetics = {"Streetwear", "Y2K", "Casual"}
    if occasion in formal_occasions and aesthetic in casual_aesthetics:
        occasion_align = "underdressed"
        aesthetic_align = "moderate"
    elif occasion in ("Fest", "Party", "College") and aesthetic in ("Streetwear", "Y2K", "Korean"):
        occasion_align = "spot_on"
        aesthetic_align = "high"
    else:
        occasion_align = "acceptable"
        aesthetic_align = "high" if contrast_balance == "intentional" else "moderate"

    aesthetic_acc_map = {
        "Streetwear": AccessorySuggestion(
            category="Chain",
            suggestion="Layered silver box chain or chunky curb link",
            why="Breaks up the neckline and reinforces streetwear edge without overcomplicating the palette.",
        ),
        "Old Money": AccessorySuggestion(
            category="Watch",
            suggestion="Slim leather-strap analog watch in brown or black",
            why="Adds timeless structure and effortless quiet-luxury polish.",
        ),
        "Minimalist": AccessorySuggestion(
            category="Watch",
            suggestion="Brushed steel minimalist timepiece with a clean dial",
            why="Keeps the silhouette sharp while respecting clean tonal restraint.",
        ),
        "Korean": AccessorySuggestion(
            category="Rings",
            suggestion="Two thin silver bands or a minimal cuff bracelet",
            why="Adds intentional detail that complements relaxed, tailored proportions.",
        ),
        "Y2K": AccessorySuggestion(
            category="Sunglasses",
            suggestion="Slim rectangular tinted frames or metallic wrap shades",
            why="Locks in the Y2K attitude immediately as a focal accent.",
        ),
    }
    primary_acc = aesthetic_acc_map.get(
        aesthetic,
        AccessorySuggestion(
            category="Watch",
            suggestion="Clean everyday metal or resin watch",
            why="Anchors the wrist and makes the overall styling look intentional.",
        ),
    )

    uncertainty_parts = [
        "Demo/Heuristic Mode: Live OpenAI Vision is inactive because OPENAI_API_KEY is not configured. "
        "Garment detection is estimated from colour zones and framing rather than full visual garment recognition."
    ]
    if clarity == "partial_body":
        uncertainty_parts.append(
            "Photo framing is wider than a standard full-body shot, so lower-half/footwear alignment could not be verified."
        )
    elif clarity == "low_light_or_blurry":
        uncertainty_parts.append(
            "Image exposure appears quite dark, which limits confidence in fabric texture and fine accessory details."
        )

    detected_items = [
        DetectedClothingItem(
            category="Upper Layer / Top",
            colour=upper_colour,
            fit="Estimated from frame",
            notes=f"Dominant upper-frame tone ({upper_colour}).",
        ),
        DetectedClothingItem(
            category="Lower Layer / Bottoms",
            colour=lower_colour,
            fit="Estimated from frame",
            notes=f"Dominant lower-frame tone ({lower_colour}).",
        ),
    ]
    if footwear_visible:
        detected_items.append(
            DetectedClothingItem(
                category="Footwear",
                colour=lower_colour,
                fit="Visible in lower frame",
                notes="Verify clean condition and silhouette balance against trousers.",
            )
        )

    payload = VisionAnalysisPayload(
        detected_items=detected_items,
        rubric_signals=RubricSignalsSchema(
            colour_palette_cohesion=colour_cohesion,
            contrast_balance=contrast_balance,
            occasion_formality_alignment=occasion_align,
            aesthetic_alignment_level=aesthetic_align,
            silhouette_balance="clean" if is_full_body_ratio else "decent",
            garment_fit_quality="acceptable",
            footwear_visible=footwear_visible,
            footwear_synergy="acceptable" if footwear_visible else "not_visible",
            accessories_count=1,
            accessories_cohesion="subtle",
            image_clarity=clarity,
        ),
        whats_working=[
            f"Your {upper_colour} and {lower_colour} pairing creates a grounded base for a {aesthetic} direction.",
            f"The tonal contrast level reads {contrast_balance}, keeping the outfit visually readable for {occasion}.",
        ],
        needs_work=[
            f"For {occasion} with a {aesthetic} target, adding one deliberate focal piece (outerwear texture or statement footwear) will elevate the look.",
            "Neckline/wrist finishing looks understated—introducing 1–2 cohesive accessories will boost visual polish.",
        ],
        quick_fixes=[
            "Define the waist or hem break cleanly (a crisp French tuck or cuff roll improves proportion immediately).",
            f"Match shoe cleanliness and silhouette intentionally to {occasion} expectations.",
            "Add one anchor accessory (watch, subtle chain, or structured bag) in a single metal tone.",
        ],
        accessory_suggestions=[
            primary_acc,
            AccessorySuggestion(
                category="Sunglasses",
                suggestion="Classic acetate frames in matte black or tortoise",
                why=f"Frames the upper silhouette and pairs cleanly with {upper_colour}.",
            ),
        ],
        grooming_suggestions=[
            GroomingSuggestion(
                area="Hairstyle",
                suggestion="Clean texture around the crown with neat side tapering",
                why="Frames the outfit intentionally without competing with your collar/layering.",
            ),
            GroomingSuggestion(
                area="Grooming",
                suggestion="Light matte lip/skin prep & fresh subtle fragrance",
                why=f"Especially impactful for close-up occasions like {occasion}.",
            ),
        ],
        outfit_explanation=(
            f"Built around {upper_colour} on top and {lower_colour} below, this fit establishes a wearable {aesthetic} "
            f"foundation for {occasion}. Sharpening the proportion break and adding one intentional accessory will take it from solid to standout."
        ),
        uncertainty_notice=" ".join(uncertainty_parts),
    )
    return payload, "dripcheck-heuristic-v1"


def analyze_outfit_image(
    *,
    image_bytes: bytes,
    mime_type: str,
    occasion: str,
    aesthetic: str,
) -> FullOutfitAnalysisResult:
    settings = get_settings()

    if settings.has_openai_key:
        try:
            payload, model_name = _analyze_with_openai(image_bytes, mime_type, occasion, aesthetic)
            analysis_mode = "openai_vision"
        except Exception as exc:
            logger.exception("OpenAI Vision analysis failed: %s", exc)
            if not settings.ALLOW_DEMO_AI_FALLBACK:
                raise HTTPException(
                    status_code=status.HTTP_502_BAD_GATEWAY,
                    detail="AI vision analysis service failed. Please try again shortly.",
                ) from exc
            payload, model_name = _analyze_demo_heuristic(image_bytes, occasion, aesthetic)
            analysis_mode = "demo_heuristic"
            payload.uncertainty_notice = (
                f"OpenAI Vision request failed ({type(exc).__name__}); fell back to Demo/Heuristic Mode. "
                + (payload.uncertainty_notice or "")
            )
    else:
        if not settings.ALLOW_DEMO_AI_FALLBACK:
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="OPENAI_API_KEY is not configured and demo fallback is disabled.",
            )
        payload, model_name = _analyze_demo_heuristic(image_bytes, occasion, aesthetic)
        analysis_mode = "demo_heuristic"

    rubric_dict = payload.rubric_signals.model_dump()
    score_result = compute_drip_score(
        occasion=occasion,
        aesthetic=aesthetic,
        rubric_signals=rubric_dict,
        quick_fix_count=len(payload.quick_fixes),
    )

    return FullOutfitAnalysisResult(
        analysis_mode=analysis_mode,
        model_name=model_name,
        overall_score=score_result.overall_score,
        potential_improved_score=score_result.potential_improved_score,
        breakdown=score_result.breakdown,
        detected_items=[item.model_dump() for item in payload.detected_items],
        rubric_signals=rubric_dict,
        whats_working=payload.whats_working,
        needs_work=payload.needs_work,
        quick_fixes=payload.quick_fixes,
        accessory_suggestions=[item.model_dump() for item in payload.accessory_suggestions],
        grooming_suggestions=[item.model_dump() for item in payload.grooming_suggestions],
        outfit_explanation=payload.outfit_explanation,
        uncertainty_notice=payload.uncertainty_notice,
    )
