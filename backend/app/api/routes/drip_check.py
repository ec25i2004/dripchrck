from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, Request, UploadFile, status
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.api.routes.wardrobe import to_wardrobe_response
from app.core.config import get_settings
from app.core.database import get_db
from app.core.rate_limit import limiter
from app.models.drip_check import DripCheckAnalysis
from app.models.user import User
from app.models.wardrobe import DripCheckImprovement, WardrobeItem
from app.schemas.auth import MessageResponse
from app.schemas.drip_check import (
    AESTHETICS,
    OCCASIONS,
    DripCheckCreateResponse,
    DripCheckDetail,
    DripCheckListResponse,
    DripCheckSummary,
    DripScoreBreakdown,
    SaveToggleRequest,
)
from app.schemas.wardrobe import ImproveFitRequest, ImproveFitResponse
from app.services.ai_analyzer import analyze_outfit_image
from app.services.storage import delete_stored_file, save_validated_image
from app.services.wardrobe_ai import generate_fit_improvements

router = APIRouter(prefix="/drip-checks", tags=["drip-check"])


def _to_detail(record: DripCheckAnalysis) -> DripCheckDetail:
    return DripCheckDetail(
        id=record.id,
        user_id=record.user_id,
        image_url=record.image_url,
        image_width=record.image_width,
        image_height=record.image_height,
        occasion=record.occasion,
        aesthetic=record.aesthetic,
        analysis_mode=record.analysis_mode,
        model_name=record.model_name,
        overall_score=record.overall_score,
        potential_improved_score=record.potential_improved_score,
        breakdown=DripScoreBreakdown(
            colour_harmony=record.colour_harmony_score,
            occasion_match=record.occasion_match_score,
            aesthetic_match=record.aesthetic_match_score,
            fit_proportions=record.fit_proportions_score,
            accessories=record.accessories_score,
        ),
        detected_items=record.detected_items,
        whats_working=record.whats_working,
        needs_work=record.needs_work,
        quick_fixes=record.quick_fixes,
        accessory_suggestions=record.accessory_suggestions,
        grooming_suggestions=record.grooming_suggestions,
        outfit_explanation=record.outfit_explanation,
        uncertainty_notice=record.uncertainty_notice,
        is_saved=record.is_saved,
        created_at=record.created_at,
    )


def _to_summary(record: DripCheckAnalysis) -> DripCheckSummary:
    return DripCheckSummary(
        id=record.id,
        image_url=record.image_url,
        occasion=record.occasion,
        aesthetic=record.aesthetic,
        analysis_mode=record.analysis_mode,
        overall_score=record.overall_score,
        potential_improved_score=record.potential_improved_score,
        is_saved=record.is_saved,
        created_at=record.created_at,
    )


def _to_improve_response(record: DripCheckImprovement) -> ImproveFitResponse:
    return ImproveFitResponse(
        id=record.id,
        drip_check_id=record.drip_check_id,
        prompt=record.prompt,
        analysis_mode=record.analysis_mode,
        summary=record.summary,
        recommended_changes=record.recommended_changes or [],
        alternative_combinations=record.alternative_combinations or [],
        wardrobe_items_used=record.wardrobe_items_used or [],
        optional_additions=record.optional_additions or [],
        estimated_new_score=record.estimated_new_score,
        created_at=record.created_at,
    )


@router.post("", response_model=DripCheckCreateResponse, status_code=status.HTTP_201_CREATED)
@limiter.limit(lambda: get_settings().RATE_LIMIT_ANALYZE)
async def create_drip_check(
    request: Request,
    file: UploadFile = File(...),
    occasion: str = Form(...),
    aesthetic: str = Form(...),
    save_result: bool = Form(True),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if occasion not in OCCASIONS:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=f"Invalid occasion '{occasion}'. Must be one of: {', '.join(OCCASIONS)}.",
        )
    if aesthetic not in AESTHETICS:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=f"Invalid aesthetic '{aesthetic}'. Must be one of: {', '.join(AESTHETICS)}.",
        )

    stored = await save_validated_image(file, subfolder=f"drip-checks/{current_user.id}")

    try:
        result = analyze_outfit_image(
            image_bytes=stored.normalized_bytes,
            mime_type=stored.mime_type,
            occasion=occasion,
            aesthetic=aesthetic,
        )
    except Exception:
        delete_stored_file(stored.storage_key)
        raise

    record = DripCheckAnalysis(
        user_id=current_user.id,
        image_url=stored.public_url,
        image_storage_key=stored.storage_key,
        image_width=stored.width,
        image_height=stored.height,
        occasion=occasion,
        aesthetic=aesthetic,
        analysis_mode=result.analysis_mode,
        model_name=result.model_name,
        overall_score=result.overall_score,
        potential_improved_score=result.potential_improved_score,
        colour_harmony_score=result.breakdown.colour_harmony,
        occasion_match_score=result.breakdown.occasion_match,
        aesthetic_match_score=result.breakdown.aesthetic_match,
        fit_proportions_score=result.breakdown.fit_proportions,
        accessories_score=result.breakdown.accessories,
        detected_items=result.detected_items,
        rubric_signals=result.rubric_signals,
        whats_working=result.whats_working,
        needs_work=result.needs_work,
        quick_fixes=result.quick_fixes,
        accessory_suggestions=result.accessory_suggestions,
        grooming_suggestions=result.grooming_suggestions,
        outfit_explanation=result.outfit_explanation,
        uncertainty_notice=result.uncertainty_notice,
        is_saved=save_result,
    )
    db.add(record)
    db.commit()
    db.refresh(record)

    return DripCheckCreateResponse(analysis=_to_detail(record))


@router.get("", response_model=DripCheckListResponse)
def list_drip_checks(
    saved_only: bool = Query(False),
    limit: int = Query(20, ge=1, le=50),
    offset: int = Query(0, ge=0),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    query = db.query(DripCheckAnalysis).filter(DripCheckAnalysis.user_id == current_user.id)
    if saved_only:
        query = query.filter(DripCheckAnalysis.is_saved.is_(True))

    total = query.count()
    records = (
        query.order_by(DripCheckAnalysis.created_at.desc())
        .offset(offset)
        .limit(limit)
        .all()
    )
    return DripCheckListResponse(items=[_to_summary(r) for r in records], total=total)


@router.get("/{analysis_id}", response_model=DripCheckDetail)
def get_drip_check(
    analysis_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    record = (
        db.query(DripCheckAnalysis)
        .filter(
            DripCheckAnalysis.id == analysis_id,
            DripCheckAnalysis.user_id == current_user.id,
        )
        .first()
    )
    if not record:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Drip Check not found.")
    return _to_detail(record)


@router.patch("/{analysis_id}/save", response_model=DripCheckDetail)
def toggle_save_drip_check(
    analysis_id: str,
    body: SaveToggleRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    record = (
        db.query(DripCheckAnalysis)
        .filter(
            DripCheckAnalysis.id == analysis_id,
            DripCheckAnalysis.user_id == current_user.id,
        )
        .first()
    )
    if not record:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Drip Check not found.")

    record.is_saved = body.is_saved
    db.commit()
    db.refresh(record)
    return _to_detail(record)


@router.post("/{analysis_id}/improve", response_model=ImproveFitResponse, status_code=status.HTTP_201_CREATED)
def improve_drip_check_fit(
    analysis_id: str,
    body: ImproveFitRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    record = (
        db.query(DripCheckAnalysis)
        .filter(
            DripCheckAnalysis.id == analysis_id,
            DripCheckAnalysis.user_id == current_user.id,
        )
        .first()
    )
    if not record:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Drip Check not found.")

    wardrobe_items = (
        db.query(WardrobeItem).filter(WardrobeItem.user_id == current_user.id).all()
        if body.use_wardrobe
        else []
    )
    result = generate_fit_improvements(
        analysis=record,
        prompt=body.prompt.strip(),
        wardrobe_items=wardrobe_items,
        use_wardrobe=body.use_wardrobe,
    )
    serialized_items = [
        to_wardrobe_response(item).model_dump(mode="json") for item in result.wardrobe_items_used
    ]

    improvement = DripCheckImprovement(
        drip_check_id=record.id,
        user_id=current_user.id,
        prompt=body.prompt.strip(),
        analysis_mode=result.analysis_mode,
        summary=result.summary,
        recommended_changes=result.recommended_changes,
        alternative_combinations=result.alternative_combinations,
        wardrobe_items_used=serialized_items,
        optional_additions=result.optional_additions,
        estimated_new_score=result.estimated_new_score,
    )
    db.add(improvement)
    db.commit()
    db.refresh(improvement)
    return _to_improve_response(improvement)


@router.get("/{analysis_id}/improvements", response_model=list[ImproveFitResponse])
def list_drip_check_improvements(
    analysis_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    record = (
        db.query(DripCheckAnalysis)
        .filter(
            DripCheckAnalysis.id == analysis_id,
            DripCheckAnalysis.user_id == current_user.id,
        )
        .first()
    )
    if not record:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Drip Check not found.")

    rows = (
        db.query(DripCheckImprovement)
        .filter(
            DripCheckImprovement.drip_check_id == analysis_id,
            DripCheckImprovement.user_id == current_user.id,
        )
        .order_by(DripCheckImprovement.created_at.desc())
        .all()
    )
    return [_to_improve_response(r) for r in rows]


@router.delete("/{analysis_id}", response_model=MessageResponse)
def delete_drip_check(
    analysis_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    record = (
        db.query(DripCheckAnalysis)
        .filter(
            DripCheckAnalysis.id == analysis_id,
            DripCheckAnalysis.user_id == current_user.id,
        )
        .first()
    )
    if not record:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Drip Check not found.")

    storage_key = record.image_storage_key
    db.delete(record)
    db.commit()
    delete_stored_file(storage_key)
    return MessageResponse(message="Drip Check deleted.")
