from collections import Counter
from datetime import datetime, timedelta, timezone
from typing import Optional

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, Request, UploadFile, status
from sqlalchemy import or_
from sqlalchemy.orm import Session, joinedload

from app.api.deps import get_current_user, get_optional_current_user
from app.core.database import get_db
from app.core.rate_limit import limiter
from app.models.community import BlockedUser
from app.models.competition import DripDuel, DuelVote
from app.models.user import User, UserProfile
from app.schemas.auth import MessageResponse
from app.schemas.competition import (
    DripDuelListResponse,
    DripDuelResponse,
    DuelAuthorSummary,
    DuelVoteRequest,
)
from app.schemas.drip_check import AESTHETICS, OCCASIONS
from app.services.notifications import create_notification
from app.services.storage import delete_stored_file, save_validated_image

router = APIRouter(prefix="/duels", tags=["drip-duel"])


def _ensure_utc(dt: datetime | None) -> datetime | None:
    if dt is None:
        return None
    return dt.replace(tzinfo=timezone.utc) if dt.tzinfo is None else dt


def _effective_status(duel: DripDuel, now: datetime) -> str:
    if duel.status == "closed":
        return "closed"
    closes_at = _ensure_utc(duel.closes_at)
    if closes_at is not None and closes_at <= now:
        return "closed"
    return "active"


def _blocked_ids(db: Session, viewer_id: str | None) -> set[str]:
    if not viewer_id:
        return set()
    rows = (
        db.query(BlockedUser)
        .filter(
            or_(
                BlockedUser.blocker_id == viewer_id,
                BlockedUser.blocked_id == viewer_id,
            )
        )
        .all()
    )
    blocked: set[str] = set()
    for r in rows:
        if r.blocker_id != viewer_id:
            blocked.add(r.blocker_id)
        if r.blocked_id != viewer_id:
            blocked.add(r.blocked_id)
    return blocked


def _hydrate_duels(
    db: Session, duels: list[DripDuel], viewer: User | None
) -> list[DripDuelResponse]:
    if not duels:
        return []

    now = datetime.now(timezone.utc)
    duel_ids = [d.id for d in duels]
    creator_ids = list({d.creator_id for d in duels})

    creators = (
        db.query(User)
        .options(joinedload(User.profile))
        .filter(User.id.in_(creator_ids))
        .all()
    )
    creator_map = {u.id: u for u in creators}

    votes = db.query(DuelVote).filter(DuelVote.duel_id.in_(duel_ids)).all()
    a_counts: Counter[str] = Counter()
    b_counts: Counter[str] = Counter()
    viewer_choices: dict[str, str] = {}

    for v in votes:
        if v.choice == "A":
            a_counts[v.duel_id] += 1
        elif v.choice == "B":
            b_counts[v.duel_id] += 1
        if viewer and v.user_id == viewer.id:
            viewer_choices[v.duel_id] = v.choice

    out: list[DripDuelResponse] = []
    for d in duels:
        creator = creator_map.get(d.creator_id)
        if not creator:
            continue
        prof = creator.profile
        va = a_counts[d.id]
        vb = b_counts[d.id]
        total = va + vb
        pct_a = int(round((va / total) * 100)) if total > 0 else 50
        pct_b = 100 - pct_a if total > 0 else 50
        eff_status = _effective_status(d, now)
        out.append(
            DripDuelResponse(
                id=d.id,
                creator=DuelAuthorSummary(
                    id=creator.id,
                    username=creator.username,
                    display_name=prof.display_name if prof else creator.username,
                    avatar_url=prof.avatar_url if prof else None,
                ),
                title=d.title,
                fit_a_image_url=d.fit_a_image_url,
                fit_b_image_url=d.fit_b_image_url,
                occasion=d.occasion,
                aesthetic=d.aesthetic,
                status="closed" if eff_status == "closed" else "active",
                closes_at=d.closes_at,
                votes_a=va,
                votes_b=vb,
                total_votes=total,
                pct_a=pct_a,
                pct_b=pct_b,
                viewer_choice=viewer_choices.get(d.id),  # type: ignore[arg-type]
                created_at=d.created_at,
            )
        )
    return out


@router.post("", response_model=DripDuelResponse, status_code=status.HTTP_201_CREATED)
@limiter.limit("10/hour")
async def create_duel(
    request: Request,
    title: str = Form(...),
    occasion: str = Form(...),
    aesthetic: str = Form(...),
    duration_hours: Optional[int] = Form(None),
    fit_a: UploadFile = File(...),
    fit_b: UploadFile = File(...),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    cleaned_title = title.strip()
    if len(cleaned_title) < 4 or len(cleaned_title) > 160:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Duel title must be between 4 and 160 characters.",
        )
    if occasion not in OCCASIONS:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="Invalid occasion.")
    if aesthetic not in AESTHETICS:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="Invalid aesthetic.")
    if duration_hours is not None and (duration_hours < 1 or duration_hours > 168):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Duration must be between 1 and 168 hours.",
        )

    stored_a = await save_validated_image(fit_a, subfolder=f"duels/{current_user.id}")
    try:
        stored_b = await save_validated_image(fit_b, subfolder=f"duels/{current_user.id}")
    except Exception:
        delete_stored_file(stored_a.storage_key)
        raise

    closes_at = (
        datetime.now(timezone.utc) + timedelta(hours=duration_hours)
        if duration_hours
        else None
    )

    duel = DripDuel(
        creator_id=current_user.id,
        title=cleaned_title,
        fit_a_image_url=stored_a.public_url,
        fit_a_storage_key=stored_a.storage_key,
        fit_b_image_url=stored_b.public_url,
        fit_b_storage_key=stored_b.storage_key,
        occasion=occasion,
        aesthetic=aesthetic,
        status="active",
        closes_at=closes_at,
    )
    db.add(duel)
    db.commit()
    db.refresh(duel)
    return _hydrate_duels(db, [duel], current_user)[0]


@router.get("", response_model=DripDuelListResponse)
def list_duels(
    status_filter: Optional[str] = Query(None, alias="status"),
    occasion: Optional[str] = Query(None),
    aesthetic: Optional[str] = Query(None),
    viewer: User | None = Depends(get_optional_current_user),
    db: Session = Depends(get_db),
):
    query = (
        db.query(DripDuel)
        .join(User, DripDuel.creator_id == User.id)
        .join(UserProfile, User.id == UserProfile.user_id)
        .filter(User.is_active.is_(True))
    )

    if viewer:
        query = query.filter(
            or_(UserProfile.is_private.is_(False), DripDuel.creator_id == viewer.id)
        )
        blocked = _blocked_ids(db, viewer.id)
        if blocked:
            query = query.filter(~DripDuel.creator_id.in_(blocked))
    else:
        query = query.filter(UserProfile.is_private.is_(False))

    if occasion:
        query = query.filter(DripDuel.occasion == occasion)
    if aesthetic:
        query = query.filter(DripDuel.aesthetic == aesthetic)

    duels = query.order_by(DripDuel.created_at.desc()).all()
    hydrated = _hydrate_duels(db, duels, viewer)
    if status_filter in ("active", "closed"):
        hydrated = [d for d in hydrated if d.status == status_filter]

    return DripDuelListResponse(items=hydrated, total=len(hydrated))


@router.get("/{duel_id}", response_model=DripDuelResponse)
def get_duel(
    duel_id: str,
    viewer: User | None = Depends(get_optional_current_user),
    db: Session = Depends(get_db),
):
    duel = db.query(DripDuel).filter(DripDuel.id == duel_id).first()
    if not duel:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Duel not found.")
    if viewer and duel.creator_id in _blocked_ids(db, viewer.id):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Duel not found.")
    return _hydrate_duels(db, [duel], viewer)[0]


@router.post("/{duel_id}/vote", response_model=DripDuelResponse)
@limiter.limit("60/minute")
def vote_in_duel(
    request: Request,
    duel_id: str,
    body: DuelVoteRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    duel = db.query(DripDuel).filter(DripDuel.id == duel_id).first()
    if not duel:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Duel not found.")

    if duel.creator_id in _blocked_ids(db, current_user.id):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Duel not found.")

    now = datetime.now(timezone.utc)
    if _effective_status(duel, now) == "closed":
        if duel.status != "closed":
            duel.status = "closed"
            db.commit()
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="This Drip Duel is closed for voting.",
        )

    existing = (
        db.query(DuelVote)
        .filter(DuelVote.duel_id == duel.id, DuelVote.user_id == current_user.id)
        .first()
    )
    if existing:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="You have already voted in this Drip Duel.",
        )

    db.add(DuelVote(duel_id=duel.id, user_id=current_user.id, choice=body.choice))
    if duel.creator_id != current_user.id:
        create_notification(
            db,
            user_id=duel.creator_id,
            kind="duel_voted",
            payload={
                "duel_id": duel.id,
                "title": duel.title,
                "actor_username": current_user.username,
                "choice": body.choice,
            },
        )
    db.commit()
    return _hydrate_duels(db, [duel], current_user)[0]


@router.post("/{duel_id}/close", response_model=DripDuelResponse)
def close_duel(
    duel_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    duel = (
        db.query(DripDuel)
        .filter(DripDuel.id == duel_id, DripDuel.creator_id == current_user.id)
        .first()
    )
    if not duel:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Duel not found.")
    duel.status = "closed"
    db.commit()
    db.refresh(duel)
    return _hydrate_duels(db, [duel], current_user)[0]


@router.delete("/{duel_id}", response_model=MessageResponse)
def delete_duel(
    duel_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    duel = (
        db.query(DripDuel)
        .filter(DripDuel.id == duel_id, DripDuel.creator_id == current_user.id)
        .first()
    )
    if not duel:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Duel not found.")

    key_a = duel.fit_a_storage_key
    key_b = duel.fit_b_storage_key
    db.delete(duel)
    db.commit()
    delete_stored_file(key_a)
    delete_stored_file(key_b)
    return MessageResponse(message="Drip Duel deleted.")
