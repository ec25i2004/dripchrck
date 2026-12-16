"""Deterministic, explainable Drip Score calculation engine.

The AI vision model supplies structured categorical rubric observations ONLY.
All numeric sub-scores and the overall Drip Score are computed deterministically
here so scores remain consistent, reproducible, and auditable.
"""

from dataclasses import dataclass

from app.schemas.drip_check import DripScoreBreakdown

COLOUR_COHESION_MAP = {
    "strong": 8.9,
    "balanced": 7.6,
    "clashing": 4.4,
    "unclear": 6.0,
}

CONTRAST_BONUS_MAP = {
    "intentional": 0.6,
    "adequate": 0.1,
    "flat": -0.5,
}

OCCASION_ALIGNMENT_MAP = {
    "spot_on": 9.1,
    "acceptable": 7.4,
    "overdressed": 6.2,
    "underdressed": 4.9,
    "unclear": 6.1,
}

AESTHETIC_ALIGNMENT_MAP = {
    "high": 9.0,
    "moderate": 7.2,
    "low": 4.8,
}

SILHOUETTE_MAP = {
    "clean": 8.8,
    "decent": 7.3,
    "imbalanced": 5.0,
    "unclear": 6.1,
}

FIT_QUALITY_BONUS_MAP = {
    "tailored_or_intentional": 0.6,
    "acceptable": 0.1,
    "ill_fitting": -0.8,
    "unclear": -0.2,
}

FOOTWEAR_SYNERGY_BONUS_MAP = {
    "strong": 0.5,
    "acceptable": 0.1,
    "weak": -0.9,
    "not_visible": -0.2,
}

ACCESSORY_COHESION_MAP = {
    "elevated": 8.8,
    "subtle": 7.3,
    "missing": 5.4,
    "cluttered": 4.9,
}

# Occasion-specific weights (each tuple sums to 1.00):
# (colour, occasion, aesthetic, fit, accessories)
OCCASION_WEIGHTS: dict[str, tuple[float, float, float, float, float]] = {
    "Interview": (0.20, 0.34, 0.14, 0.24, 0.08),
    "Wedding": (0.22, 0.30, 0.18, 0.20, 0.10),
    "Date": (0.22, 0.24, 0.22, 0.20, 0.12),
    "Party": (0.20, 0.20, 0.26, 0.18, 0.16),
    "Fest": (0.20, 0.20, 0.28, 0.16, 0.16),
    "College": (0.22, 0.20, 0.24, 0.22, 0.12),
    "Casual Hangout": (0.22, 0.18, 0.24, 0.24, 0.12),
    "Travel": (0.20, 0.26, 0.20, 0.24, 0.10),
}

DEFAULT_WEIGHTS = (0.22, 0.22, 0.22, 0.22, 0.12)


@dataclass
class ComputedScoreResult:
    overall_score: float
    potential_improved_score: float
    breakdown: DripScoreBreakdown


def _clamp_score(value: float) -> float:
    return round(max(1.0, min(9.9, value)), 1)


def compute_drip_score(
    *,
    occasion: str,
    aesthetic: str,
    rubric_signals: dict,
    quick_fix_count: int,
) -> ComputedScoreResult:
    colour_base = COLOUR_COHESION_MAP.get(
        str(rubric_signals.get("colour_palette_cohesion", "balanced")), 7.2
    )
    contrast_adj = CONTRAST_BONUS_MAP.get(
        str(rubric_signals.get("contrast_balance", "adequate")), 0.0
    )
    colour_harmony = _clamp_score(colour_base + contrast_adj)

    occasion_base = OCCASION_ALIGNMENT_MAP.get(
        str(rubric_signals.get("occasion_formality_alignment", "acceptable")), 7.0
    )
    footwear_adj = FOOTWEAR_SYNERGY_BONUS_MAP.get(
        str(rubric_signals.get("footwear_synergy", "acceptable")), 0.0
    )
    occasion_match = _clamp_score(occasion_base + footwear_adj * 0.6)

    aesthetic_base = AESTHETIC_ALIGNMENT_MAP.get(
        str(rubric_signals.get("aesthetic_alignment_level", "moderate")), 7.0
    )
    # Streetwear and Y2K rely slightly more on footwear & silhouette synergy
    if aesthetic in ("Streetwear", "Y2K"):
        aesthetic_adj = footwear_adj * 0.5
    else:
        aesthetic_adj = contrast_adj * 0.3
    aesthetic_match = _clamp_score(aesthetic_base + aesthetic_adj)

    silhouette_base = SILHOUETTE_MAP.get(
        str(rubric_signals.get("silhouette_balance", "decent")), 7.0
    )
    fit_adj = FIT_QUALITY_BONUS_MAP.get(
        str(rubric_signals.get("garment_fit_quality", "acceptable")), 0.0
    )
    fit_proportions = _clamp_score(silhouette_base + fit_adj)

    acc_base = ACCESSORY_COHESION_MAP.get(
        str(rubric_signals.get("accessories_cohesion", "subtle")), 6.8
    )
    acc_count = int(rubric_signals.get("accessories_count", 1) or 0)
    if acc_count >= 2 and rubric_signals.get("accessories_cohesion") == "elevated":
        acc_count_bonus = 0.4
    elif acc_count == 0:
        acc_count_bonus = -0.3
    else:
        acc_count_bonus = 0.0
    accessories = _clamp_score(acc_base + acc_count_bonus)

    w_col, w_occ, w_aes, w_fit, w_acc = OCCASION_WEIGHTS.get(occasion, DEFAULT_WEIGHTS)
    weighted = (
        colour_harmony * w_col
        + occasion_match * w_occ
        + aesthetic_match * w_aes
        + fit_proportions * w_fit
        + accessories * w_acc
    )
    overall_score = round(max(1.0, min(9.8, weighted)), 1)

    # Calculate explainable potential upside from actionable quick fixes & lowest sub-scores
    sub_scores = sorted([colour_harmony, occasion_match, aesthetic_match, fit_proportions, accessories])
    room_to_grow = max(0.0, (9.5 - sub_scores[0]) * 0.24 + (9.5 - sub_scores[1]) * 0.14)
    fix_factor = min(3, max(1, quick_fix_count)) / 3.0
    upside = min(1.8, max(0.3, round(room_to_grow * (0.65 + 0.35 * fix_factor), 1)))
    potential_improved_score = round(min(9.8, max(overall_score + 0.2, overall_score + upside)), 1)

    return ComputedScoreResult(
        overall_score=overall_score,
        potential_improved_score=potential_improved_score,
        breakdown=DripScoreBreakdown(
            colour_harmony=colour_harmony,
            occasion_match=occasion_match,
            aesthetic_match=aesthetic_match,
            fit_proportions=fit_proportions,
            accessories=accessories,
        ),
    )
