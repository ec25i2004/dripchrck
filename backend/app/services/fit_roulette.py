"""Fit Roulette weighted outfit generator, collage composer, and Wardrobe Gap Analysis."""

import uuid
from dataclasses import dataclass
from pathlib import Path

from PIL import Image, ImageDraw, ImageOps

from app.core.config import get_settings
from app.models.wardrobe import WardrobeItem
from app.schemas.wardrobe import (
    WARDROBE_CATEGORIES,
    CategoryGapSummary,
    FitRouletteAccessoryNote,
    SuggestedAddition,
)
from app.services.scoring import ComputedScoreResult, compute_drip_score

TOP_CATEGORIES = {"T-shirts", "Shirts", "Hoodies"}
BOTTOM_CATEGORIES = {"Trousers", "Jeans", "Cargo pants"}
OUTERWEAR_CATEGORIES = {"Jackets"}
FOOTWEAR_CATEGORIES = {"Footwear"}
ACCESSORY_CATEGORIES = {"Accessories"}

NEUTRAL_COLOURS = {"black", "white", "charcoal", "light grey", "grey", "beige", "navy", "cream"}

OCCASION_FORMALITY_PREFS: dict[str, set[str]] = {
    "Interview": {"Formal", "Semi-Formal", "Smart Casual"},
    "Wedding": {"Formal", "Semi-Formal", "Smart Casual"},
    "Date": {"Smart Casual", "Semi-Formal", "Casual", "Street"},
    "Party": {"Street", "Smart Casual", "Casual", "Semi-Formal"},
    "Fest": {"Street", "Casual"},
    "College": {"Casual", "Street", "Smart Casual"},
    "Casual Hangout": {"Casual", "Street"},
    "Travel": {"Casual", "Street", "Smart Casual"},
}


@dataclass
class GeneratedCombo:
    combo_id: str
    title: str
    items: list[WardrobeItem]
    score: ComputedScoreResult
    explanation: str
    accessory_recommendations: list[FitRouletteAccessoryNote]
    missing_categories: list[str]
    optional_shopping_suggestions: list[str]


def _item_weight(item: WardrobeItem, occasion: str, aesthetic: str) -> float:
    weight = 1.0
    tags = [t.lower() for t in (item.aesthetic_tags or [])]
    if aesthetic.lower() in tags:
        weight += 3.0
    allowed_formality = OCCASION_FORMALITY_PREFS.get(occasion, {"Casual"})
    if item.formality in allowed_formality:
        weight += 2.2
    elif occasion in ("Interview", "Wedding") and item.formality in ("Casual", "Street"):
        weight -= 0.7
    if item.main_colour.lower() in NEUTRAL_COLOURS:
        weight += 0.6
    return max(0.2, weight)


def _is_compatible_pair(
    top: WardrobeItem | None,
    bottom: WardrobeItem | None,
    footwear: WardrobeItem | None,
    occasion: str,
) -> bool:
    if occasion in ("Interview", "Wedding"):
        if bottom and bottom.category_name == "Cargo pants":
            return False
        if top and top.category_name == "Hoodies" and occasion == "Interview":
            return False
    # Prevent three clashing loud non-neutral colours at once
    chosen = [x for x in (top, bottom, footwear) if x is not None]
    loud_colours = {
        x.main_colour.lower()
        for x in chosen
        if x.main_colour.lower() not in NEUTRAL_COLOURS
    }
    if len(loud_colours) >= 3:
        return False
    return True


def _score_combo(
    items: list[WardrobeItem],
    occasion: str,
    aesthetic: str,
    has_missing_core: bool,
) -> ComputedScoreResult:
    colours = [i.main_colour.lower() for i in items]
    non_neutrals = {c for c in colours if c not in NEUTRAL_COLOURS}
    if len(non_neutrals) <= 1 and len(set(colours)) >= 2:
        colour_cohesion = "strong"
        contrast = "intentional"
    elif len(non_neutrals) <= 2:
        colour_cohesion = "balanced"
        contrast = "adequate"
    else:
        colour_cohesion = "clashing"
        contrast = "adequate"

    allowed = OCCASION_FORMALITY_PREFS.get(occasion, {"Casual"})
    in_range = sum(1 for i in items if i.formality in allowed)
    if items and in_range == len(items):
        occ_align = "spot_on"
    elif items and in_range >= max(1, len(items) // 2):
        occ_align = "acceptable"
    else:
        occ_align = "underdressed"

    aes_matches = sum(1 for i in items if aesthetic in (i.aesthetic_tags or []))
    if items and aes_matches >= max(2, len(items) - 1):
        aes_align = "high"
    elif aes_matches >= 1:
        aes_align = "moderate"
    else:
        aes_align = "low"

    has_footwear = any(i.category_name in FOOTWEAR_CATEGORIES for i in items)
    acc_count = sum(1 for i in items if i.category_name in ACCESSORY_CATEGORIES)

    rubric = {
        "colour_palette_cohesion": colour_cohesion,
        "contrast_balance": contrast,
        "occasion_formality_alignment": occ_align,
        "aesthetic_alignment_level": aes_align,
        "silhouette_balance": "clean" if not has_missing_core else "decent",
        "garment_fit_quality": "tailored_or_intentional" if aes_align == "high" else "acceptable",
        "footwear_visible": has_footwear,
        "footwear_synergy": "strong" if has_footwear and occ_align == "spot_on" else ("acceptable" if has_footwear else "not_visible"),
        "accessories_count": acc_count,
        "accessories_cohesion": "elevated" if acc_count >= 1 else "missing",
        "image_clarity": "full_body_clear",
    }
    return compute_drip_score(
        occasion=occasion,
        aesthetic=aesthetic,
        rubric_signals=rubric,
        quick_fix_count=2,
    )


def generate_fit_combinations(
    *,
    wardrobe_items: list[WardrobeItem],
    occasion: str,
    aesthetic: str,
    count: int = 3,
    include_outerwear: bool = True,
) -> list[GeneratedCombo]:
    tops = sorted(
        [i for i in wardrobe_items if i.category_name in TOP_CATEGORIES],
        key=lambda x: _item_weight(x, occasion, aesthetic),
        reverse=True,
    )
    bottoms = sorted(
        [i for i in wardrobe_items if i.category_name in BOTTOM_CATEGORIES],
        key=lambda x: _item_weight(x, occasion, aesthetic),
        reverse=True,
    )
    outerwear = sorted(
        [i for i in wardrobe_items if i.category_name in OUTERWEAR_CATEGORIES],
        key=lambda x: _item_weight(x, occasion, aesthetic),
        reverse=True,
    )
    footwear = sorted(
        [i for i in wardrobe_items if i.category_name in FOOTWEAR_CATEGORIES],
        key=lambda x: _item_weight(x, occasion, aesthetic),
        reverse=True,
    )
    accessories = sorted(
        [i for i in wardrobe_items if i.category_name in ACCESSORY_CATEGORIES],
        key=lambda x: _item_weight(x, occasion, aesthetic),
        reverse=True,
    )

    missing_core: list[str] = []
    if not tops:
        missing_core.append("Top (T-shirts / Shirts / Hoodies)")
    if not bottoms:
        missing_core.append("Bottoms (Trousers / Jeans / Cargo pants)")
    if not footwear:
        missing_core.append("Footwear")

    if not wardrobe_items:
        return []

    top_pool = tops or [None]
    bottom_pool = bottoms or [None]
    foot_pool = footwear or [None]

    candidates: list[tuple[float, list[WardrobeItem]]] = []
    seen_signatures: set[tuple[str, ...]] = set()

    for t in top_pool[:4]:
        for b in bottom_pool[:4]:
            for f in foot_pool[:3]:
                if not _is_compatible_pair(t, b, f, occasion):
                    continue
                combo_items: list[WardrobeItem] = [x for x in (t, b, f) if x is not None]
                if not combo_items:
                    continue

                if include_outerwear and outerwear:
                    # Pick best jacket that matches occasion/aesthetic
                    for j in outerwear[:2]:
                        if occasion in ("Interview", "Wedding") and j.formality == "Street":
                            continue
                        combo_items.append(j)
                        break

                if accessories:
                    combo_items.append(accessories[len(candidates) % len(accessories)])

                sig = tuple(sorted(i.id for i in combo_items))
                if sig in seen_signatures:
                    continue
                seen_signatures.add(sig)

                total_weight = sum(_item_weight(i, occasion, aesthetic) for i in combo_items)
                candidates.append((total_weight, combo_items))

    # Relax compatibility filter only if nothing passed strict filter (e.g. tiny closet)
    if not candidates:
        fallback_items: list[WardrobeItem] = []
        if tops:
            fallback_items.append(tops[0])
        if bottoms:
            fallback_items.append(bottoms[0])
        if footwear:
            fallback_items.append(footwear[0])
        if outerwear and include_outerwear:
            fallback_items.append(outerwear[0])
        if accessories:
            fallback_items.append(accessories[0])
        if fallback_items:
            candidates.append((1.0, fallback_items))

    candidates.sort(key=lambda pair: pair[0], reverse=True)

    results: list[GeneratedCombo] = []
    for idx, (_, combo_items) in enumerate(candidates[:count]):
        score = _score_combo(combo_items, occasion, aesthetic, has_missing_core=bool(missing_core))

        acc_notes: list[FitRouletteAccessoryNote] = []
        owned_acc = [i for i in combo_items if i.category_name in ACCESSORY_CATEGORIES]
        for a in owned_acc:
            acc_notes.append(
                FitRouletteAccessoryNote(
                    source="owned_wardrobe",
                    name=a.name,
                    why=f"Pulled from your closet to tie the {a.main_colour.lower()} accents together.",
                )
            )
        if not owned_acc:
            acc_notes.append(
                FitRouletteAccessoryNote(
                    source="optional_suggestion",
                    name="Minimalist Watch or Subtle Chain (Optional Shopping Idea)",
                    why=f"You don't have an accessory uploaded for {aesthetic}; adding one completes the wrist/neckline.",
                )
            )

        shopping_suggestions = [
            f"Optional shopping suggestion (not in your wardrobe): Add {m} to unlock full {occasion} combinations."
            for m in missing_core
        ]

        piece_names = ", ".join(i.name for i in combo_items)
        explanation = (
            f"Built strictly from your wardrobe ({piece_names}) weighted for {occasion} in a {aesthetic} direction. "
            f"Colour pairing balances {', '.join(dict.fromkeys(i.main_colour for i in combo_items))}."
        )

        results.append(
            GeneratedCombo(
                combo_id=f"combo-{idx + 1}-{uuid.uuid4().hex[:6]}",
                title=f"{aesthetic} {occasion} Fit #{idx + 1}",
                items=combo_items,
                score=score,
                explanation=explanation,
                accessory_recommendations=acc_notes,
                missing_categories=missing_core,
                optional_shopping_suggestions=shopping_suggestions,
            )
        )

    return results


def find_slot_candidates(
    *,
    wardrobe_items: list[WardrobeItem],
    replace_item: WardrobeItem,
    occasion: str,
    aesthetic: str,
) -> list[WardrobeItem]:
    cat = replace_item.category_name
    if cat in TOP_CATEGORIES:
        group = TOP_CATEGORIES
    elif cat in BOTTOM_CATEGORIES:
        group = BOTTOM_CATEGORIES
    elif cat in OUTERWEAR_CATEGORIES:
        group = OUTERWEAR_CATEGORIES
    elif cat in FOOTWEAR_CATEGORIES:
        group = FOOTWEAR_CATEGORIES
    else:
        group = ACCESSORY_CATEGORIES

    candidates = [
        i for i in wardrobe_items if i.category_name in group and i.id != replace_item.id
    ]
    candidates.sort(key=lambda x: _item_weight(x, occasion, aesthetic), reverse=True)
    return candidates


def score_specific_items(
    *,
    items: list[WardrobeItem],
    occasion: str,
    aesthetic: str,
) -> GeneratedCombo:
    has_top = any(i.category_name in TOP_CATEGORIES for i in items)
    has_bottom = any(i.category_name in BOTTOM_CATEGORIES for i in items)
    has_foot = any(i.category_name in FOOTWEAR_CATEGORIES for i in items)
    missing = []
    if not has_top:
        missing.append("Top")
    if not has_bottom:
        missing.append("Bottoms")
    if not has_foot:
        missing.append("Footwear")

    score = _score_combo(items, occasion, aesthetic, has_missing_core=bool(missing))
    acc_notes = [
        FitRouletteAccessoryNote(
            source="owned_wardrobe",
            name=i.name,
            why="Owned wardrobe accessory.",
        )
        for i in items
        if i.category_name in ACCESSORY_CATEGORIES
    ]
    return GeneratedCombo(
        combo_id=f"custom-{uuid.uuid4().hex[:6]}",
        title=f"Custom {aesthetic} {occasion} Fit",
        items=items,
        score=score,
        explanation=f"Updated {aesthetic} combination for {occasion} using {', '.join(i.name for i in items)}.",
        accessory_recommendations=acc_notes,
        missing_categories=missing,
        optional_shopping_suggestions=[
            f"Optional shopping suggestion: Add {m} for a complete outfit." for m in missing
        ],
    )


def compose_outfit_collage(items: list[WardrobeItem], user_id: str) -> tuple[str, str, int, int, bytes]:
    """Compose selected wardrobe item photos onto a clean dark grid image for Drip Check."""
    settings = get_settings()
    canvas_w, canvas_h = 900, 1200
    canvas = Image.new("RGB", (canvas_w, canvas_h), (10, 10, 14))
    draw = ImageDraw.Draw(canvas)

    cols = 2 if len(items) > 1 else 1
    rows = max(1, (len(items) + cols - 1) // cols)
    pad = 28
    cell_w = (canvas_w - pad * (cols + 1)) // cols
    cell_h = (canvas_h - pad * (rows + 1)) // rows

    for idx, item in enumerate(items[:6]):
        r = idx // cols
        c = idx % cols
        x0 = pad + c * (cell_w + pad)
        y0 = pad + r * (cell_h + pad)

        storage_key = item.image_storage_key or item.image_url.removeprefix("/uploads/")
        file_path = (settings.upload_path / storage_key).resolve()
        if settings.upload_path in file_path.parents and file_path.is_file():
            with Image.open(file_path) as src:
                tile = ImageOps.fit(src.convert("RGB"), (cell_w, cell_h), Image.Resampling.LANCZOS)
                canvas.paste(tile, (x0, y0))
        else:
            draw.rectangle([x0, y0, x0 + cell_w, y0 + cell_h], fill=(24, 24, 30))

        draw.rectangle([x0, y0, x0 + cell_w, y0 + cell_h], outline=(180, 255, 0), width=2)

    import io

    buf = io.BytesIO()
    canvas.save(buf, format="JPEG", quality=88, optimize=True)
    collage_bytes = buf.getvalue()

    filename = f"collage_{uuid.uuid4().hex}.jpg"
    storage_key = f"drip-checks/{user_id}/{filename}"
    dest = settings.upload_path / f"drip-checks/{user_id}"
    dest.mkdir(parents=True, exist_ok=True)
    (dest / filename).write_bytes(collage_bytes)

    return storage_key, f"/uploads/{storage_key}", canvas_w, canvas_h, collage_bytes


def analyze_wardrobe_gaps(wardrobe_items: list[WardrobeItem]) -> dict:
    counts = {cat: 0 for cat in WARDROBE_CATEGORIES}
    for item in wardrobe_items:
        if item.category_name in counts:
            counts[item.category_name] += 1

    breakdown: list[CategoryGapSummary] = []
    low_variety: list[str] = []
    for cat in WARDROBE_CATEGORIES:
        cnt = counts[cat]
        if cnt == 0:
            st = "missing"
            low_variety.append(cat)
        elif cnt == 1 and cat in ("T-shirts", "Shirts", "Trousers", "Jeans", "Footwear"):
            st = "low_variety"
            low_variety.append(cat)
        else:
            st = "healthy"
        breakdown.append(CategoryGapSummary(category_name=cat, count=cnt, status=st))

    tops_cnt = counts["T-shirts"] + counts["Shirts"] + counts["Hoodies"]
    bottoms_cnt = counts["Trousers"] + counts["Jeans"] + counts["Cargo pants"]
    foot_cnt = counts["Footwear"]
    jackets_cnt = counts["Jackets"]

    potential_combos = tops_cnt * bottoms_cnt * max(1, foot_cnt) * (1 + min(2, jackets_cnt))

    # Estimate completeness based on category presence + core pairing depth
    covered_cats = sum(1 for c in WARDROBE_CATEGORIES if counts[c] >= 1)
    core_depth = min(1.0, (min(tops_cnt, 3) + min(bottoms_cnt, 2) + min(foot_cnt, 2)) / 7.0)
    estimated_pct = int(round((covered_cats / len(WARDROBE_CATEGORIES)) * 60 + core_depth * 40))

    suggestions: list[SuggestedAddition] = []
    if bottoms_cnt == 0 or counts["Trousers"] == 0:
        suggestions.append(
            SuggestedAddition(
                item_name="Charcoal Straight-Leg Trousers",
                category_name="Trousers",
                colour="Charcoal",
                unlocks_combinations_estimate=max(2, tops_cnt * max(1, foot_cnt)),
                reason="Bridges Casual, Korean, Old Money, and Smart Casual occasions effortlessly.",
            )
        )
    if foot_cnt == 0:
        suggestions.append(
            SuggestedAddition(
                item_name="Clean White or Off-White Low-Top Sneakers",
                category_name="Footwear",
                colour="White",
                unlocks_combinations_estimate=max(2, tops_cnt * max(1, bottoms_cnt)),
                reason="Missing footwear limits complete outfit generation; clean low-tops pair with nearly every bottom.",
            )
        )
    if tops_cnt < 2:
        suggestions.append(
            SuggestedAddition(
                item_name="Heavyweight Boxy Neutral Tee",
                category_name="T-shirts",
                colour="Off-White",
                unlocks_combinations_estimate=max(2, bottoms_cnt * max(1, foot_cnt)),
                reason="Acts as a clean base layer under jackets or standalone casual fits.",
            )
        )
    if counts["Jackets"] == 0:
        suggestions.append(
            SuggestedAddition(
                item_name="Cropped Workwear or Twill Overshirt Jacket",
                category_name="Jackets",
                colour="Black",
                unlocks_combinations_estimate=max(2, tops_cnt * bottoms_cnt),
                reason="Adds instant layering depth and doubles the versatility of your existing tops.",
            )
        )
    if counts["Accessories"] == 0:
        suggestions.append(
            SuggestedAddition(
                item_name="Minimal Steel Watch or Subtle Chain",
                category_name="Accessories",
                colour="Silver",
                unlocks_combinations_estimate=max(1, potential_combos),
                reason="Accessories consistently lift Drip Score polish across Date, Party, and Streetwear fits.",
            )
        )

    return {
        "total_items": len(wardrobe_items),
        "estimated_completeness_pct": min(100, max(0, estimated_pct)),
        "completeness_disclaimer": (
            "Estimated wardrobe completeness reflects category coverage and pairing versatility—it is a practical estimate, not an objective fashion rating."
        ),
        "potential_combinations_count": potential_combos,
        "category_breakdown": breakdown,
        "low_variety_categories": low_variety,
        "suggested_additions": suggestions[:5],
    }
