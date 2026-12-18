from fastapi import APIRouter, Depends, File, UploadFile
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.core.database import get_db
from app.models.community import CommunityPost
from app.models.competition import DripDuel
from app.models.drip_check import DripCheckAnalysis
from app.models.user import User, UserProfile
from app.models.wardrobe import WardrobeItem
from app.schemas.auth import MessageResponse
from app.schemas.user import (
    OnboardingRequest,
    ProfileUpdateRequest,
    UserMeResponse,
    UserProfileResponse,
)
from app.services.storage import delete_stored_file, save_validated_image

router = APIRouter(prefix="/profile", tags=["profile"])


def _to_user_me(user: User) -> UserMeResponse:
    profile = user.profile
    return UserMeResponse(
        id=user.id,
        email=user.email,
        username=user.username,
        onboarding_completed=user.onboarding_completed,
        subscription_tier=user.subscription_tier,
        created_at=user.created_at,
        profile=UserProfileResponse(
            display_name=profile.display_name if profile else user.username,
            bio=profile.bio if profile else "",
            avatar_url=profile.avatar_url if profile else None,
            is_private=profile.is_private if profile else False,
            preferred_aesthetics=profile.preferred_aesthetics if profile else [],
            style_preferences=profile.style_preferences if profile else {},
        ),
    )


def _extract_storage_key(public_url: str | None) -> str | None:
    if not public_url or not public_url.startswith("/uploads/"):
        return None
    return public_url.removeprefix("/uploads/")


@router.get("/me", response_model=UserMeResponse)
def get_my_profile(current_user: User = Depends(get_current_user)):
    return _to_user_me(current_user)


@router.post("/onboarding", response_model=UserMeResponse)
def complete_onboarding(
    body: OnboardingRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    profile = current_user.profile
    if profile is None:
        profile = UserProfile(user_id=current_user.id, display_name=current_user.username)
        db.add(profile)

    if not body.skip_optional:
        profile.preferred_aesthetics = body.preferred_aesthetics
        profile.style_preferences = body.style_preferences
    else:
        if body.preferred_aesthetics:
            profile.preferred_aesthetics = body.preferred_aesthetics

    current_user.onboarding_completed = True
    db.commit()
    db.refresh(current_user)
    return _to_user_me(current_user)


@router.patch("/me", response_model=UserMeResponse)
def update_my_profile(
    body: ProfileUpdateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    profile = current_user.profile
    if body.display_name is not None:
        profile.display_name = body.display_name.strip()
    if body.bio is not None:
        profile.bio = body.bio.strip()
    if body.is_private is not None:
        profile.is_private = body.is_private
    if body.preferred_aesthetics is not None:
        profile.preferred_aesthetics = body.preferred_aesthetics
    if body.style_preferences is not None:
        profile.style_preferences = body.style_preferences

    db.commit()
    db.refresh(current_user)
    return _to_user_me(current_user)


@router.post("/me/avatar", response_model=UserMeResponse)
async def upload_avatar(
    file: UploadFile = File(...),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    stored = await save_validated_image(file, subfolder=f"avatars/{current_user.id}")
    old_key = _extract_storage_key(current_user.profile.avatar_url)
    current_user.profile.avatar_url = stored.public_url
    db.commit()
    db.refresh(current_user)
    if old_key and old_key != stored.storage_key:
        delete_stored_file(old_key)
    return _to_user_me(current_user)


@router.delete("/me", response_model=MessageResponse)
def delete_my_account(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    avatar_key = _extract_storage_key(current_user.profile.avatar_url if current_user.profile else None)
    analyses = db.query(DripCheckAnalysis).filter(DripCheckAnalysis.user_id == current_user.id).all()
    wardrobe_items = db.query(WardrobeItem).filter(WardrobeItem.user_id == current_user.id).all()
    posts = db.query(CommunityPost).filter(CommunityPost.user_id == current_user.id).all()
    duels = db.query(DripDuel).filter(DripDuel.creator_id == current_user.id).all()
    storage_keys = [a.image_storage_key for a in analyses]
    for w in wardrobe_items:
        key = w.image_storage_key or _extract_storage_key(w.image_url)
        if key:
            storage_keys.append(key)
    for p in posts:
        key = p.image_storage_key or _extract_storage_key(p.image_url)
        if key:
            storage_keys.append(key)
    for d in duels:
        for k in (
            d.fit_a_storage_key or _extract_storage_key(d.fit_a_image_url),
            d.fit_b_storage_key or _extract_storage_key(d.fit_b_image_url),
        ):
            if k:
                storage_keys.append(k)
    if avatar_key:
        storage_keys.append(avatar_key)

    db.delete(current_user)
    db.commit()

    for key in storage_keys:
        delete_stored_file(key)

    return MessageResponse(message="Your account and associated data have been permanently deleted.")
