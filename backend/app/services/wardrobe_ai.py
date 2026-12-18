"""AI clothing recognition and Improve My Fit services for Phase 2."""

import base64
import colorsys
import io
import json
from dataclasses import dataclass
from typing import Any

from fastapi import HTTPException, status
from openai import OpenAI
from PIL import Image
from pydantic import BaseModel, Field

from app.core.config import get_settings
from app.core.logging import logger
from app.models.drip_check import DripCheckAnalysis
from app.models.wardrobe import WardrobeItem
from app.schemas.drip_check import AESTHETICS
from app.schemas.wardrobe import WARDROBE_CATEGORIES, ImproveFitAlternative


class ClothingTagPayload(BaseModel):
    category_name: str
    name: str
    main_colour: str
    secondary_colours: list[str] = Field(default_factory=list)
    style: str
    formality: str
    aesthetic_tags: list[str] = Field(default_factory=list)


@dataclass
class ClothingAnalysisResult:
    category_name: str
    name: str
    main_colour: str
    secondary_colours: list[str]
    style: str
    formality: str
    aesthetic_tags: list[str]
    analysis_mode: str


class ImproveFitPayload(BaseModel):
    summary: str
    recommended_changes: list[str] = Field(..., min_length=1, max_length=5)
    alternative_combinations: list[ImproveFitAlternative] = Field(..., min_length=1, max_length=3)
    optional_additions: list[str] = Field(default_factory=list)
    estimated_new_score: float = Field(..., ge=1.0, le=9.9)


@dataclass
class ImproveFitResult:
    analysis_mode: str
    summary: str
    recommended_changes: list[str]
    alternative_combinations: list[dict[str, Any]]
    wardrobe_items_used: list[WardrobeItem]
    optional_additions: list[str]
    estimated_new_score: float


def _rgb_to_colour_name(rgb: tuple[int, int, int]) -> str:
    r, g, b = [x / 255.0 for x in rgb]
    h, s, v = colorsys.rgb_to_hsv(r, g, b)
    if v < 0.22:
        return "Black"
    if s < 0.14:
        if v > 0.82:
            return "White"
        if v > 0.55:
            return "Light Grey"
        return "Charcoal"
    deg = h * 360
    if deg < 18 or deg >= 342:
        return "Red" if s > 0.45 else "Burgundy"
    if deg < 46:
        return "Beige" if v > 0.62 else "Brown"
    if deg < 72:
        return "Olive" if v < 0.6 else "Mustard"
    if deg < 160:
        return "Sage Green" if s < 0.45 else "Forest Green"
    if deg < 248:
        return "Light Blue" if v > 0.65 else "Navy"
    return "Purple"


def _infer_category_from_filename(filename: str | None) -> str | None:
    if not filename:
        return None
    low = filename.lower()
    keyword_map = [
        ("cargo", "Cargo pants"),
        ("jean", "Jeans"),
        ("denim", "Jeans"),
        ("trouser", "Trousers"),
        ("chino", "Trousers"),
        ("pant", "Trousers"),
        ("hoodie", "Hoodies"),
        ("sweatshirt", "Hoodies"),
        ("jacket", "Jackets"),
        ("blazer", "Jackets"),
        ("coat", "Jackets"),
        ("shoe", "Footwear"),
        ("sneaker", "Footwear"),
        ("boot", "Footwear"),
        ("loafer", "Footwear"),
        ("shirt", "Shirts"),
        ("polo", "Shirts"),
        ("tee", "T-shirts"),
        ("t-shirt", "T-shirts"),
        ("tshirt", "T-shirts"),
        ("watch", "Accessories"),
        ("chain", "Accessories"),
        ("cap", "Accessories"),
        ("sunglass", "Accessories"),
        ("ring", "Accessories"),
        ("bag", "Accessories"),
    ]
    for kw, cat in keyword_map:
        if kw in low:
            return cat
    return None


def _normalize_category(raw: str) -> str:
    for cat in WARDROBE_CATEGORIES:
        if cat.lower() == raw.strip().lower():
            return cat
    low = raw.lower()
    if "cargo" in low:
        return "Cargo pants"
    if "jean" in low or "denim" in low:
        return "Jeans"
    if "trouser" in low or "pant" in low or "chino" in low:
        return "Trousers"
    if "hoodie" in low or "sweat" in low:
        return "Hoodies"
    if "jacket" in low or "blazer" in low or "coat" in low:
        return "Jackets"
    if "shoe" in low or "sneaker" in low or "boot" in low or "loafer" in low:
        return "Footwear"
    if "shirt" in low and "t-shirt" not in low and "tee" not in low:
        return "Shirts"
    if "accessor" in low or "watch" in low or "cap" in low or "bag" in low:
        return "Accessories"
    return "T-shirts"


def _analyze_clothing_heuristic(
    image_bytes: bytes, filename: str | None = None
) -> ClothingAnalysisResult:
    with Image.open(io.BytesIO(image_bytes)) as img:
        rgb = img.convert("RGB")
        w, h = rgb.size
        # Sample center 60% crop to focus on the garment over background edges
        left, top = int(w * 0.2), int(h * 0.2)
        right, bottom = max(left + 1, int(w * 0.8)), max(top + 1, int(h * 0.8))
        center = rgb.crop((left, top, right, bottom)).resize((48, 48))
        pixels = list(center.getdata())

    # Quantize into coarse buckets to find primary & secondary colours
    buckets: dict[str, list[tuple[int, int, int]]] = {}
    for p in pixels:
        name = _rgb_to_colour_name(p)
        buckets.setdefault(name, []).append(p)

    sorted_colours = sorted(buckets.items(), key=lambda kv: len(kv[1]), reverse=True)
    main_colour = sorted_colours[0][0] if sorted_colours else "Black"
    secondary_colours = [
        name
        for name, pts in sorted_colours[1:3]
        if len(pts) >= len(pixels) * 0.12
    ]

    inferred = _infer_category_from_filename(filename)
    if inferred:
        category = inferred
    elif w > h * 1.15:
        category = "Footwear"
    elif h > w * 1.25:
        category = "Trousers"
    else:
        category = "T-shirts"

    category_defaults = {
        "T-shirts": ("Relaxed Everyday Tee", "Casual", ["Casual", "Streetwear"]),
        "Shirts": ("Clean Structured Shirt", "Smart Casual", ["Smart Casual", "Old Money"]),
        "Trousers": ("Tailored Straight Trousers", "Smart Casual", ["Minimalist", "Korean"]),
        "Jeans": ("Classic Straight Denim", "Casual", ["Casual", "Streetwear"]),
        "Cargo pants": ("Utility Cargo Pants", "Street", ["Streetwear", "Y2K"]),
        "Jackets": ("Layering Outerwear Jacket", "Smart Casual", ["Streetwear", "Korean"]),
        "Hoodies": ("Heavyweight Boxy Hoodie", "Casual", ["Streetwear", "Casual"]),
        "Footwear": ("Everyday Low-Top Pair", "Casual", ["Streetwear", "Minimalist"]),
        "Accessories": ("Accent Wardrobe Piece", "Casual", ["Minimalist", "Streetwear"]),
    }
    style_label, formality, aesthetics = category_defaults.get(
        category, ("Versatile Wardrobe Piece", "Casual", ["Casual"])
    )

    singular = category[:-1] if category.endswith("s") and category != "Cargo pants" else category
    return ClothingAnalysisResult(
        category_name=category,
        name=f"{main_colour} {singular}",
        main_colour=main_colour,
        secondary_colours=secondary_colours,
        style=style_label,
        formality=formality,
        aesthetic_tags=aesthetics,
        analysis_mode="demo_heuristic",
    )


def analyze_clothing_image(
    *, image_bytes: bytes, mime_type: str, filename: str | None = None
) -> ClothingAnalysisResult:
    settings = get_settings()
    if settings.has_openai_key:
        try:
            client = OpenAI(api_key=settings.OPENAI_API_KEY)
            b64 = base64.b64encode(image_bytes).decode("utf-8")
            prompt = (
                "Identify this individual clothing item or accessory. Return JSON with:\n"
                "{\n"
                f'  "category_name": "one of {list(WARDROBE_CATEGORIES)}",\n'
                '  "name": "short descriptive title e.g. Charcoal Boxy Hoodie",\n'
                '  "main_colour": "single dominant colour name",\n'
                '  "secondary_colours": ["optional accent colours"],\n'
                '  "style": "e.g. Oversized Streetwear, Tailored Oxford, Chunky Runner",\n'
                '  "formality": "Casual|Street|Smart Casual|Semi-Formal|Formal",\n'
                f'  "aesthetic_tags": ["1-3 from {list(AESTHETICS)}"]\n'
                "}"
            )
            resp = client.chat.completions.create(
                model=settings.OPENAI_VISION_MODEL,
                temperature=0.1,
                response_format={"type": "json_object"},
                messages=[
                    {
                        "role": "system",
                        "content": "You classify individual garments accurately into structured JSON.",
                    },
                    {
                        "role": "user",
                        "content": [
                            {"type": "text", "text": prompt},
                            {
                                "type": "image_url",
                                "image_url": {"url": f"data:{mime_type};base64,{b64}", "detail": "low"},
                            },
                        ],
                    },
                ],
            )
            parsed = ClothingTagPayload.model_validate(json.loads(resp.choices[0].message.content or "{}"))
            valid_aesthetics = [a for a in parsed.aesthetic_tags if a in AESTHETICS] or ["Casual"]
            return ClothingAnalysisResult(
                category_name=_normalize_category(parsed.category_name),
                name=parsed.name.strip()[:120],
                main_colour=parsed.main_colour.strip()[:40],
                secondary_colours=[c.strip()[:40] for c in parsed.secondary_colours[:4]],
                style=parsed.style.strip()[:60],
                formality=parsed.formality.strip()[:40],
                aesthetic_tags=valid_aesthetics[:3],
                analysis_mode="openai_vision",
            )
        except Exception as exc:
            logger.warning("OpenAI clothing recognition failed (%s), falling back to heuristic.", exc)
            if not settings.ALLOW_DEMO_AI_FALLBACK:
                raise HTTPException(
                    status_code=status.HTTP_502_BAD_GATEWAY,
                    detail="AI clothing recognition failed.",
                ) from exc

    return _analyze_clothing_heuristic(image_bytes, filename=filename)


def generate_fit_improvements(
    *,
    analysis: DripCheckAnalysis,
    prompt: str,
    wardrobe_items: list[WardrobeItem],
    use_wardrobe: bool,
) -> ImproveFitResult:
    settings = get_settings()
    wardrobe_lookup = {item.id: item for item in wardrobe_items}

    if settings.has_openai_key:
        try:
            client = OpenAI(api_key=settings.OPENAI_API_KEY)
            wardrobe_summary = [
                {
                    "id": item.id,
                    "name": item.name,
                    "category": item.category_name,
                    "colour": item.main_colour,
                    "formality": item.formality,
                    "aesthetics": item.aesthetic_tags,
                }
                for item in wardrobe_items[:40]
            ]
            system_msg = (
                "You are DripCheck's stylist helping improve an evaluated outfit. "
                "Never shame the wearer or comment on body shape/attractiveness. "
                "When recommending items, ONLY reference owned_item_ids that appear in the provided wardrobe list. "
                "Any unowned item must go in optional_additions and be clearly treated as optional."
            )
            user_msg = (
                f"Current outfit occasion: {analysis.occasion}, aesthetic: {analysis.aesthetic}, "
                f"Drip Score: {analysis.overall_score}/10.\n"
                f"Detected items: {json.dumps(analysis.detected_items)}\n"
                f"Needs work: {json.dumps(analysis.needs_work)}\n"
                f"User improvement request: '{prompt}'\n"
                f"Use owned wardrobe: {use_wardrobe}\n"
                f"Owned wardrobe items: {json.dumps(wardrobe_summary)}\n\n"
                "Return JSON:\n"
                "{\n"
                '  "summary": "2-3 sentence explanation of the upgrade direction",\n'
                '  "recommended_changes": ["actionable change 1", "actionable change 2", "..."],\n'
                '  "alternative_combinations": [\n'
                '    {"title": "...", "changes": ["..."], "explanation": "...", "uses_owned_wardrobe": true, "owned_item_ids": ["..."]}\n'
                "  ],\n"
                '  "optional_additions": ["optional unowned piece if wardrobe lacks a match"],\n'
                '  "estimated_new_score": 8.6\n'
                "}"
            )
            resp = client.chat.completions.create(
                model=settings.OPENAI_VISION_MODEL,
                temperature=0.3,
                response_format={"type": "json_object"},
                messages=[
                    {"role": "system", "content": system_msg},
                    {"type": "user", "content": user_msg},
                ],
            )
            parsed = ImproveFitPayload.model_validate(json.loads(resp.choices[0].message.content or "{}"))
            used_ids: list[str] = []
            cleaned_alts = []
            for alt in parsed.alternative_combinations:
                valid_ids = [oid for oid in alt.owned_item_ids if oid in wardrobe_lookup]
                used_ids.extend(valid_ids)
                cleaned_alts.append(
                    {
                        "title": alt.title,
                        "changes": alt.changes,
                        "explanation": alt.explanation,
                        "uses_owned_wardrobe": bool(valid_ids),
                        "owned_item_ids": valid_ids,
                    }
                )
            used_items = [wardrobe_lookup[uid] for uid in dict.fromkeys(used_ids)]
            bounded_score = round(
                min(9.8, max(analysis.overall_score + 0.2, parsed.estimated_new_score)), 1
            )
            return ImproveFitResult(
                analysis_mode="openai_vision",
                summary=parsed.summary,
                recommended_changes=parsed.recommended_changes,
                alternative_combinations=cleaned_alts,
                wardrobe_items_used=used_items,
                optional_additions=parsed.optional_additions,
                estimated_new_score=bounded_score,
            )
        except Exception as exc:
            logger.warning("OpenAI Improve My Fit failed (%s), using heuristic stylist.", exc)

    # Heuristic / rule-based Improve My Fit grounded in real owned wardrobe items
    low_prompt = prompt.lower()
    target_tag = analysis.aesthetic
    for style in AESTHETICS:
        if style.lower() in low_prompt:
            target_tag = style
            break
    if "formal" in low_prompt or "clean" in low_prompt:
        target_formality = "Smart Casual"
    elif "date" in low_prompt:
        target_formality = "Smart Casual"
    elif "street" in low_prompt or "trend" in low_prompt:
        target_formality = "Street"
    else:
        target_formality = "Casual"

    matched_items: list[WardrobeItem] = []
    if use_wardrobe and wardrobe_items:
        scored = []
        for item in wardrobe_items:
            score = 0
            if target_tag in (item.aesthetic_tags or []):
                score += 3
            if item.formality.lower() == target_formality.lower():
                score += 2
            if item.category_name in ("Jackets", "Footwear", "Accessories"):
                score += 1
            scored.append((score, item))
        scored.sort(key=lambda pair: pair[0], reverse=True)
        # Pick up to 1 per category for cohesive alternative
        seen_cats: set[str] = set()
        for _, item in scored:
            if item.category_name not in seen_cats:
                matched_items.append(item)
                seen_cats.add(item.category_name)
            if len(matched_items) >= 4:
                break

    if "formal" in low_prompt:
        changes = [
            "Swap relaxed outerwear or graphic tops for a structured collared shirt or clean overshirt.",
            "Anchor the lower half with straight-leg tailored trousers instead of distressed or cargo silhouettes.",
            "Keep footwear minimal and scuff-free (leather loafers or clean monochrome sneakers).",
        ]
    elif "street" in low_prompt:
        changes = [
            "Introduce proportion contrast—pair a boxy/oversized top layer with wider cargo or relaxed denim.",
            "Add a layered silver chain or structured cap to sharpen the streetwear silhouette.",
            "Finish with chunky or retro-court sneakers that balance the trouser hem.",
        ]
    elif "clean" in low_prompt:
        changes = [
            "Tighten the colour palette to 2–3 cohesive neutral tones with zero competing graphics.",
            "Tidy sleeve cuffs and trouser breaks so lines read crisp from head to toe.",
            "Limit accessories to one refined timepiece or minimal metallic ring.",
        ]
    elif "date" in low_prompt:
        changes = [
            "Elevate texture—layer an open overshirt, knit polo, or clean jacket over a fitted base tee.",
            "Choose dark or neutral bottoms with a clean hem break for effortless confidence.",
            "Add one subtle focal accessory (watch or understated chain) + light fresh grooming.",
        ]
    else:
        changes = [
            f"Align your layering and proportions more intentionally toward '{prompt}'.",
            "Tighten colour contrast between upper and lower garments.",
            "Add a cohesive footwear & accessory finish tailored to the occasion.",
        ]

    owned_ids = [m.id for m in matched_items]
    owned_desc = (
        f"Pulling {', '.join(m.name for m in matched_items)} directly from your Wardrobe."
        if matched_items
        else "No matching items were found in your Wardrobe yet—add pieces to your Closet for personalized swaps."
    )

    alternatives = [
        {
            "title": f"{target_tag} Pivot Using Your Wardrobe" if matched_items else f"{target_tag} Styling Direction",
            "changes": changes[:2],
            "explanation": owned_desc,
            "uses_owned_wardrobe": bool(matched_items),
            "owned_item_ids": owned_ids,
        },
        {
            "title": "Proportion & Finishing Polish",
            "changes": [changes[-1], "Balance neckline and wrist details with a single metal tone."],
            "explanation": f"Refines your existing {analysis.occasion} base without rebuilding the whole outfit.",
            "uses_owned_wardrobe": False,
            "owned_item_ids": [],
        },
    ]

    optional_additions = []
    if not any(m.category_name == "Jackets" for m in matched_items):
        optional_additions.append(f"Optional add-on (not in wardrobe): Structured {target_tag} overshirt or cropped jacket")
    if not any(m.category_name == "Accessories" for m in matched_items):
        optional_additions.append("Optional add-on (not in wardrobe): Minimalist steel watch or subtle silver chain")

    estimated_new = round(min(9.8, max(analysis.overall_score + 0.4, analysis.potential_improved_score)), 1)

    return ImproveFitResult(
        analysis_mode="demo_heuristic",
        summary=(
            f"To adapt your {analysis.occasion} fit for '{prompt}', focus on {target_formality.lower()} structure "
            f"and sharper {target_tag} proportions. " + owned_desc
        ),
        recommended_changes=changes,
        alternative_combinations=alternatives,
        wardrobe_items_used=matched_items,
        optional_additions=optional_additions,
        estimated_new_score=estimated_new,
    )
