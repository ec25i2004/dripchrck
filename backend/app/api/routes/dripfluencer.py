from typing import Literal, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.schemas.competition import (
    CreatorHighlightsResponse,
    DripfluencerLeaderboardResponse,
)
from app.schemas.drip_check import AESTHETICS
from app.services.dripfluencer import (
    get_creator_highlights,
    recompute_and_fetch_leaderboards,
)

router = APIRouter(prefix="/dripfluencer", tags=["dripfluencer"])


@router.get("/leaderboards", response_model=DripfluencerLeaderboardResponse)
def get_leaderboards(
    category: Literal["weekly", "all_time", "aesthetic", "rising"] = Query("weekly"),
    aesthetic: Optional[str] = Query(None),
    db: Session = Depends(get_db),
):
    if category == "aesthetic":
        chosen = aesthetic or AESTHETICS[0]
        if chosen not in AESTHETICS:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail=f"Invalid aesthetic '{chosen}'.",
            )
    else:
        chosen = None

    return recompute_and_fetch_leaderboards(
        db, category=category, aesthetic_filter=chosen
    )


@router.get("/creators/{username}", response_model=CreatorHighlightsResponse)
def get_creator_profile_highlights(
    username: str,
    db: Session = Depends(get_db),
):
    highlights = get_creator_highlights(db, username)
    if not highlights:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Creator not found.")
    return highlights
