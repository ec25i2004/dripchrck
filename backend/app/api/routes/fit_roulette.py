from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.api.routes.drip_check import _to_detail
from app.api.routes.wardrobe import to_wardrobe_response
from app.core.database import get_db
from app.models.drip_check import DripCheckAnalysis
from app.models.user import User
from app.models.wardrobe import SavedOutfit, WardrobeItem
from app.schemas.auth import MessageResponse
from app.schemas.drip_check import DripCheckCreateResponse
from app.schemas.wardrobe import (
    FitRouletteComboResponse,
    FitRouletteGenerateRequest,
    FitRouletteGenerateResponse,
    FitRouletteReplaceRequest,
    FitRouletteReplaceResponse,
    SavedOutfitCreateRequest,
    SavedOutfitListResponse,
    SavedOutfitResponse,
    SendToDripCheckRequest,
)
from app.services.ai_analyzer import analyze_outfit_image
from app.services.fit_roulette import (
    compose_outfit_collage,
    find_slot_candidates,
    generate_fit_combinations,
    score_specific_items,
)

router = APIRouter(prefix="/fit-roulette", tags=["fit-roulette"])


def _get_owned_items(db: Session, user_id: str, item_ids: list[str]) -> list[WardrobeItem]:
    items = (
        db.query(WardrobeItem)
        .filter(WardrobeItem.user_id == user_id, WardrobeItem.id.in_(item_ids))
        .all()
    )
    by_id = {i.id: i for i in items}
    ordered = [by_id[iid] for iid in item_ids if iid in by_id]
    if len(ordered) != len(set(item_ids)):
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="One or more wardrobe items were not found in your closet.",
        )
    return ordered


def _combo_to_response(combo, occasion: str, aesthetic: str) -> FitRouletteComboResponse:
    return FitRouletteComboResponse(
        combo_id=combo.combo_id,
        title=combo.title,
        occasion=occasion,
        aesthetic=aesthetic,
        items=[to_wardrobe_response(i) for i in combo.items],
        drip_score=combo.score.overall_score,
        breakdown=combo.score.breakdown,
        explanation=combo.explanation,
        accessory_recommendations=combo.accessory_recommendations,
        missing_categories=combo.missing_categories,
        optional_shopping_suggestions=combo.optional_shopping_suggestions,
    )


@router.post("/generate", response_model=FitRouletteGenerateResponse)
def generate_fits(
    body: FitRouletteGenerateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    items = db.query(WardrobeItem).filter(WardrobeItem.user_id == current_user.id).all()
    combos = generate_fit_combinations(
        wardrobe_items=items,
        occasion=body.occasion,
        aesthetic=body.aesthetic,
        count=body.count,
        include_outerwear=body.include_outerwear,
    )
    return FitRouletteGenerateResponse(
        combinations=[_combo_to_response(c, body.occasion, body.aesthetic) for c in combos],
        wardrobe_count=len(items),
    )


@router.post("/replace", response_model=FitRouletteReplaceResponse)
def replace_combo_item(
    body: FitRouletteReplaceRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    all_items = db.query(WardrobeItem).filter(WardrobeItem.user_id == current_user.id).all()
    by_id = {i.id: i for i in all_items}

    if body.replace_item_id not in by_id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Item to replace not found.")

    replace_item = by_id[body.replace_item_id]
    candidates = find_slot_candidates(
        wardrobe_items=all_items,
        replace_item=replace_item,
        occasion=body.occasion,
        aesthetic=body.aesthetic,
    )
    # Exclude items already in combo
    current_set = set(body.current_item_ids)
    candidates = [c for c in candidates if c.id not in current_set]

    updated_combo = None
    if candidates:
        replacement = candidates[0]
        next_items = [
            replacement if iid == body.replace_item_id else by_id[iid]
            for iid in body.current_item_ids
            if iid in by_id
        ]
        combo = score_specific_items(
            items=next_items,
            occasion=body.occasion,
            aesthetic=body.aesthetic,
        )
        updated_combo = _combo_to_response(combo, body.occasion, body.aesthetic)

    return FitRouletteReplaceResponse(
        replacement_candidates=[to_wardrobe_response(c) for c in candidates],
        updated_combo=updated_combo,
    )


@router.post("/save", response_model=SavedOutfitResponse, status_code=status.HTTP_201_CREATED)
def save_outfit(
    body: SavedOutfitCreateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    items = _get_owned_items(db, current_user.id, body.wardrobe_item_ids)
    record = SavedOutfit(
        user_id=current_user.id,
        title=body.title.strip(),
        occasion=body.occasion,
        aesthetic=body.aesthetic,
        wardrobe_item_ids=[i.id for i in items],
        estimated_drip_score=body.estimated_drip_score,
        explanation=body.explanation,
        accessory_recommendations=[a.model_dump() for a in body.accessory_recommendations],
    )
    db.add(record)
    db.commit()
    db.refresh(record)

    return SavedOutfitResponse(
        id=record.id,
        title=record.title,
        occasion=record.occasion,
        aesthetic=record.aesthetic,
        items=[to_wardrobe_response(i) for i in items],
        estimated_drip_score=record.estimated_drip_score,
        explanation=record.explanation,
        accessory_recommendations=body.accessory_recommendations,
        drip_check_id=record.drip_check_id,
        created_at=record.created_at,
    )


@router.get("/saved", response_model=SavedOutfitListResponse)
def list_saved_outfits(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    saved = (
        db.query(SavedOutfit)
        .filter(SavedOutfit.user_id == current_user.id)
        .order_by(SavedOutfit.created_at.desc())
        .all()
    )
    all_items = db.query(WardrobeItem).filter(WardrobeItem.user_id == current_user.id).all()
    by_id = {i.id: i for i in all_items}

    responses: list[SavedOutfitResponse] = []
    for rec in saved:
        items = [to_wardrobe_response(by_id[iid]) for iid in (rec.wardrobe_item_ids or []) if iid in by_id]
        responses.append(
            SavedOutfitResponse(
                id=rec.id,
                title=rec.title,
                occasion=rec.occasion,
                aesthetic=rec.aesthetic,
                items=items,
                estimated_drip_score=rec.estimated_drip_score,
                explanation=rec.explanation,
                accessory_recommendations=rec.accessory_recommendations or [],
                drip_check_id=rec.drip_check_id,
                created_at=rec.created_at,
            )
        )
    return SavedOutfitListResponse(items=responses, total=len(responses))


@router.delete("/saved/{outfit_id}", response_model=MessageResponse)
def delete_saved_outfit(
    outfit_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    rec = (
        db.query(SavedOutfit)
        .filter(SavedOutfit.id == outfit_id, SavedOutfit.user_id == current_user.id)
        .first()
    )
    if not rec:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Saved outfit not found.")
    db.delete(rec)
    db.commit()
    return MessageResponse(message="Saved outfit deleted.")


@router.post("/send-to-drip-check", response_model=DripCheckCreateResponse, status_code=status.HTTP_201_CREATED)
def send_to_drip_check(
    body: SendToDripCheckRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    items = _get_owned_items(db, current_user.id, body.wardrobe_item_ids)
    storage_key, public_url, width, height, collage_bytes = compose_outfit_collage(
        items, current_user.id
    )

    result = analyze_outfit_image(
        image_bytes=collage_bytes,
        mime_type="image/jpeg",
        occasion=body.occasion,
        aesthetic=body.aesthetic,
    )

    # Enrich detected items with the exact owned wardrobe pieces in the collage
    owned_detected = [
        {
            "category": i.category_name,
            "colour": i.main_colour,
            "fit": i.style,
            "notes": f"From your Wardrobe: {i.name}",
        }
        for i in items
    ]

    record = DripCheckAnalysis(
        user_id=current_user.id,
        image_url=public_url,
        image_storage_key=storage_key,
        image_width=width,
        image_height=height,
        occasion=body.occasion,
        aesthetic=body.aesthetic,
        analysis_mode=result.analysis_mode,
        model_name=result.model_name,
        overall_score=result.overall_score,
        potential_improved_score=result.potential_improved_score,
        colour_harmony_score=result.breakdown.colour_harmony,
        occasion_match_score=result.breakdown.occasion_match,
        aesthetic_match_score=result.breakdown.aesthetic_match,
        fit_proportions_score=result.breakdown.fit_proportions,
        accessories_score=result.breakdown.accessories,
        detected_items=owned_detected,
        rubric_signals=result.rubric_signals,
        whats_working=result.whats_working,
        needs_work=result.needs_work,
        quick_fixes=result.quick_fixes,
        accessory_suggestions=result.accessory_suggestions,
        grooming_suggestions=result.grooming_suggestions,
        outfit_explanation=result.outfit_explanation,
        uncertainty_notice=(
            "Generated from a Fit Roulette wardrobe collage rather than a worn full-body photo; "
            "drape and exact proportions may vary when worn. "
            + (result.uncertainty_notice or "")
        ),
        is_saved=body.save_result,
    )
    db.add(record)
    db.commit()
    db.refresh(record)
    return DripCheckCreateResponse(analysis=_to_detail(record))
