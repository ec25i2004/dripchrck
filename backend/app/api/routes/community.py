from collections import Counter
from typing import Optional

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, Request, UploadFile, status
from sqlalchemy import func, or_
from sqlalchemy.orm import Session, joinedload

from app.api.deps import get_current_user, get_optional_current_user
from app.core.config import get_settings
from app.core.database import get_db
from app.core.rate_limit import limiter
from app.models.community import (
    BlockedUser,
    CommunityPost,
    PostLike,
    PostSave,
    PostVote,
    Report,
)
from app.models.drip_check import DripCheckAnalysis
from app.models.user import User, UserProfile
from app.schemas.auth import MessageResponse
from app.schemas.community import (
    NEEDS_WORK_REASONS,
    BlockedUserResponse,
    CommunityAuthorSummary,
    CommunityFeedResponse,
    CommunityPostResponse,
    PostReportRequest,
    PostVoteRequest,
    PublicUserProfileResponse,
)
from app.schemas.drip_check import AESTHETICS, OCCASIONS
from app.services.notifications import create_notification
from app.services.storage import delete_stored_file, save_validated_image

router = APIRouter(prefix="/community", tags=["community"])

AUTO_HIDE_REPORT_THRESHOLD = 3


def _blocked_user_ids(db: Session, viewer_id: str | None) -> set[str]:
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


def _hydrate_posts(
    db: Session, posts: list[CommunityPost], viewer: User | None
) -> list[CommunityPostResponse]:
    if not posts:
        return []

    post_ids = [p.id for p in posts]
    author_ids = list({p.user_id for p in posts})
    drip_ids = [p.drip_check_id for p in posts if p.drip_check_id]

    authors = (
        db.query(User)
        .options(joinedload(User.profile))
        .filter(User.id.in_(author_ids))
        .all()
    )
    author_map = {u.id: u for u in authors}

    drip_scores: dict[str, float] = {}
    if drip_ids:
        analyses = (
            db.query(DripCheckAnalysis.id, DripCheckAnalysis.overall_score)
            .filter(DripCheckAnalysis.id.in_(drip_ids))
            .all()
        )
        drip_scores = {row[0]: row[1] for row in analyses}

    likes = (
        db.query(PostLike)
        .filter(PostLike.post_id.in_(post_ids), PostLike.is_valid.is_(True))
        .all()
    )
    saves = db.query(PostSave).filter(PostSave.post_id.in_(post_ids)).all()
    votes = db.query(PostVote).filter(PostVote.post_id.in_(post_ids)).all()

    like_counts: Counter[str] = Counter()
    viewer_likes: set[str] = set()
    for lk in likes:
        like_counts[lk.post_id] += 1
        if viewer and lk.user_id == viewer.id:
            viewer_likes.add(lk.post_id)

    save_counts: Counter[str] = Counter()
    viewer_saves: set[str] = set()
    for sv in saves:
        save_counts[sv.post_id] += 1
        if viewer and sv.user_id == viewer.id:
            viewer_saves.add(sv.post_id)

    fire_counts: Counter[str] = Counter()
    nw_counts: Counter[str] = Counter()
    nw_reasons: dict[str, Counter[str]] = {pid: Counter() for pid in post_ids}
    viewer_votes: dict[str, PostVote] = {}

    for vt in votes:
        if vt.vote_type == "fire":
            fire_counts[vt.post_id] += 1
        elif vt.vote_type == "needs_work":
            nw_counts[vt.post_id] += 1
            for reason in vt.reasons or []:
                if reason in NEEDS_WORK_REASONS:
                    nw_reasons[vt.post_id][reason] += 1
        if viewer and vt.user_id == viewer.id:
            viewer_votes[vt.post_id] = vt

    responses: list[CommunityPostResponse] = []
    for p in posts:
        author = author_map.get(p.user_id)
        if not author:
            continue
        prof = author.profile
        v_vote = viewer_votes.get(p.id)
        score_val = (
            drip_scores.get(p.drip_check_id)
            if p.show_drip_score and p.drip_check_id
            else None
        )
        responses.append(
            CommunityPostResponse(
                id=p.id,
                author=CommunityAuthorSummary(
                    id=author.id,
                    username=author.username,
                    display_name=prof.display_name if prof else author.username,
                    avatar_url=prof.avatar_url if prof else None,
                ),
                image_url=p.image_url,
                caption=p.caption,
                occasion=p.occasion,
                aesthetic=p.aesthetic,
                show_drip_score=p.show_drip_score,
                drip_score=score_val,
                drip_check_id=p.drip_check_id if p.show_drip_score else None,
                likes_count=like_counts[p.id],
                saves_count=save_counts[p.id],
                fire_count=fire_counts[p.id],
                needs_work_count=nw_counts[p.id],
                needs_work_reasons_breakdown=dict(nw_reasons[p.id]),
                viewer_has_liked=p.id in viewer_likes,
                viewer_has_saved=p.id in viewer_saves,
                viewer_vote=v_vote.vote_type if v_vote else None,
                viewer_vote_reasons=list(v_vote.reasons or []) if v_vote else [],
                created_at=p.created_at,
            )
        )
    return responses


def _get_visible_post_or_404(
    db: Session, post_id: str, viewer: User | None
) -> CommunityPost:
    post = db.query(CommunityPost).filter(CommunityPost.id == post_id).first()
    if not post or post.is_hidden:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Post not found.")

    if viewer and post.user_id in _blocked_user_ids(db, viewer.id):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Post not found.")

    owner = db.query(User).options(joinedload(User.profile)).filter(User.id == post.user_id).first()
    if not owner or not owner.is_active:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Post not found.")
    if owner.profile and owner.profile.is_private and (not viewer or viewer.id != owner.id):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Post not found.")

    return post


@router.post("/posts", response_model=CommunityPostResponse, status_code=status.HTTP_201_CREATED)
@limiter.limit("15/hour")
async def create_community_post(
    request: Request,
    occasion: str = Form(...),
    aesthetic: str = Form(...),
    caption: str = Form(""),
    show_drip_score: bool = Form(True),
    drip_check_id: Optional[str] = Form(None),
    file: Optional[UploadFile] = File(None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if occasion not in OCCASIONS:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=f"Invalid occasion '{occasion}'.",
        )
    if aesthetic not in AESTHETICS:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=f"Invalid aesthetic '{aesthetic}'.",
        )

    cleaned_caption = caption.strip()[:500]
    linked_analysis: DripCheckAnalysis | None = None
    if drip_check_id:
        linked_analysis = (
            db.query(DripCheckAnalysis)
            .filter(
                DripCheckAnalysis.id == drip_check_id,
                DripCheckAnalysis.user_id == current_user.id,
            )
            .first()
        )
        if not linked_analysis:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Linked Drip Check was not found in your account.",
            )

    image_url: str
    image_storage_key: str = ""
    if file is not None and file.filename:
        stored = await save_validated_image(file, subfolder=f"community/{current_user.id}")
        image_url = stored.public_url
        image_storage_key = stored.storage_key
    elif linked_analysis is not None:
        image_url = linked_analysis.image_url
    else:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Please upload an outfit photo or publish from an existing Drip Check.",
        )

    post = CommunityPost(
        user_id=current_user.id,
        drip_check_id=linked_analysis.id if linked_analysis else None,
        image_url=image_url,
        image_storage_key=image_storage_key,
        caption=cleaned_caption,
        occasion=occasion,
        aesthetic=aesthetic,
        show_drip_score=show_drip_score,
        is_hidden=False,
    )
    db.add(post)
    db.commit()
    db.refresh(post)
    return _hydrate_posts(db, [post], current_user)[0]


@router.get("/posts", response_model=CommunityFeedResponse)
def list_community_posts(
    occasion: Optional[str] = Query(None),
    aesthetic: Optional[str] = Query(None),
    saved_only: bool = Query(False),
    username: Optional[str] = Query(None),
    limit: int = Query(24, ge=1, le=50),
    offset: int = Query(0, ge=0),
    viewer: User | None = Depends(get_optional_current_user),
    db: Session = Depends(get_db),
):
    query = (
        db.query(CommunityPost)
        .join(User, CommunityPost.user_id == User.id)
        .join(UserProfile, User.id == UserProfile.user_id)
        .filter(CommunityPost.is_hidden.is_(False), User.is_active.is_(True))
    )

    if viewer:
        query = query.filter(
            or_(UserProfile.is_private.is_(False), CommunityPost.user_id == viewer.id)
        )
        blocked = _blocked_user_ids(db, viewer.id)
        if blocked:
            query = query.filter(~CommunityPost.user_id.in_(blocked))
    else:
        query = query.filter(UserProfile.is_private.is_(False))

    if occasion:
        query = query.filter(CommunityPost.occasion == occasion)
    if aesthetic:
        query = query.filter(CommunityPost.aesthetic == aesthetic)
    if username:
        query = query.filter(func.lower(User.username) == username.strip().lower())

    if saved_only:
        if not viewer:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Sign in to view your saved community outfits.",
            )
        query = query.join(PostSave, PostSave.post_id == CommunityPost.id).filter(
            PostSave.user_id == viewer.id
        )

    total = query.count()
    posts = (
        query.order_by(CommunityPost.created_at.desc())
        .offset(offset)
        .limit(limit)
        .all()
    )
    return CommunityFeedResponse(items=_hydrate_posts(db, posts, viewer), total=total)


@router.get("/posts/{post_id}", response_model=CommunityPostResponse)
def get_community_post(
    post_id: str,
    viewer: User | None = Depends(get_optional_current_user),
    db: Session = Depends(get_db),
):
    post = _get_visible_post_or_404(db, post_id, viewer)
    return _hydrate_posts(db, [post], viewer)[0]


@router.delete("/posts/{post_id}", response_model=MessageResponse)
def delete_community_post(
    post_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    post = (
        db.query(CommunityPost)
        .filter(CommunityPost.id == post_id, CommunityPost.user_id == current_user.id)
        .first()
    )
    if not post:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Post not found.")

    storage_key = post.image_storage_key
    db.delete(post)
    db.commit()
    if storage_key:
        delete_stored_file(storage_key)
    return MessageResponse(message="Post deleted.")


@router.post("/posts/{post_id}/like", response_model=CommunityPostResponse)
@limiter.limit("60/minute")
def toggle_like_post(
    request: Request,
    post_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    post = _get_visible_post_or_404(db, post_id, current_user)
    existing = (
        db.query(PostLike)
        .filter(PostLike.post_id == post.id, PostLike.user_id == current_user.id)
        .first()
    )
    if existing:
        db.delete(existing)
    else:
        # Anti-fraud: self-likes do not count as valid creator ranking engagement
        is_valid_like = post.user_id != current_user.id
        db.add(PostLike(post_id=post.id, user_id=current_user.id, is_valid=is_valid_like))
        if is_valid_like:
            create_notification(
                db,
                user_id=post.user_id,
                kind="post_liked",
                payload={
                    "post_id": post.id,
                    "actor_username": current_user.username,
                    "occasion": post.occasion,
                },
            )
    db.commit()
    return _hydrate_posts(db, [post], current_user)[0]


@router.post("/posts/{post_id}/save", response_model=CommunityPostResponse)
@limiter.limit("60/minute")
def toggle_save_post(
    request: Request,
    post_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    post = _get_visible_post_or_404(db, post_id, current_user)
    existing = (
        db.query(PostSave)
        .filter(PostSave.post_id == post.id, PostSave.user_id == current_user.id)
        .first()
    )
    if existing:
        db.delete(existing)
    else:
        db.add(PostSave(post_id=post.id, user_id=current_user.id))
    db.commit()
    return _hydrate_posts(db, [post], current_user)[0]


@router.post("/posts/{post_id}/vote", response_model=CommunityPostResponse)
@limiter.limit("60/minute")
def vote_on_post(
    request: Request,
    post_id: str,
    body: PostVoteRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    post = _get_visible_post_or_404(db, post_id, current_user)
    existing = (
        db.query(PostVote)
        .filter(PostVote.post_id == post.id, PostVote.user_id == current_user.id)
        .first()
    )
    if existing:
        existing.vote_type = body.vote_type
        existing.reasons = body.reasons
    else:
        db.add(
            PostVote(
                post_id=post.id,
                user_id=current_user.id,
                vote_type=body.vote_type,
                reasons=body.reasons,
            )
        )
        if post.user_id != current_user.id:
            create_notification(
                db,
                user_id=post.user_id,
                kind="post_voted",
                payload={
                    "post_id": post.id,
                    "actor_username": current_user.username,
                    "vote_type": body.vote_type,
                },
            )
    db.commit()
    return _hydrate_posts(db, [post], current_user)[0]


@router.delete("/posts/{post_id}/vote", response_model=CommunityPostResponse)
def remove_vote_on_post(
    post_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    post = _get_visible_post_or_404(db, post_id, current_user)
    existing = (
        db.query(PostVote)
        .filter(PostVote.post_id == post.id, PostVote.user_id == current_user.id)
        .first()
    )
    if existing:
        db.delete(existing)
        db.commit()
    return _hydrate_posts(db, [post], current_user)[0]


@router.post("/posts/{post_id}/report", response_model=MessageResponse, status_code=status.HTTP_201_CREATED)
@limiter.limit("20/hour")
def report_post(
    request: Request,
    post_id: str,
    body: PostReportRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    post = _get_visible_post_or_404(db, post_id, current_user)
    if post.user_id == current_user.id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="You cannot report your own post.",
        )

    duplicate = (
        db.query(Report)
        .filter(Report.post_id == post.id, Report.reporter_id == current_user.id)
        .first()
    )
    if duplicate:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="You have already reported this post.",
        )

    db.add(
        Report(
            reporter_id=current_user.id,
            post_id=post.id,
            reported_user_id=post.user_id,
            reason=body.reason,
            details=body.details.strip(),
            status="pending",
        )
    )
    db.flush()

    report_count = db.query(Report).filter(Report.post_id == post.id).count()
    if report_count >= AUTO_HIDE_REPORT_THRESHOLD:
        post.is_hidden = True

    db.commit()
    return MessageResponse(message="Thank you. Your report has been logged for moderation.")


@router.get("/blocks", response_model=list[BlockedUserResponse])
def list_blocked_users(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    rows = (
        db.query(BlockedUser, User, UserProfile)
        .join(User, BlockedUser.blocked_id == User.id)
        .join(UserProfile, User.id == UserProfile.user_id)
        .filter(BlockedUser.blocker_id == current_user.id)
        .order_by(BlockedUser.created_at.desc())
        .all()
    )
    return [
        BlockedUserResponse(
            id=user.id,
            username=user.username,
            display_name=profile.display_name,
            avatar_url=profile.avatar_url,
            blocked_at=blk.created_at,
        )
        for blk, user, profile in rows
    ]


@router.post("/users/{username}/block", response_model=MessageResponse)
def block_user(
    username: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    target = (
        db.query(User)
        .filter(func.lower(User.username) == username.strip().lower(), User.is_active.is_(True))
        .first()
    )
    if not target:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found.")
    if target.id == current_user.id:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="You cannot block yourself.")

    existing = (
        db.query(BlockedUser)
        .filter(BlockedUser.blocker_id == current_user.id, BlockedUser.blocked_id == target.id)
        .first()
    )
    if not existing:
        db.add(BlockedUser(blocker_id=current_user.id, blocked_id=target.id))
        db.commit()

    return MessageResponse(message=f"Blocked @{target.username}.")


@router.delete("/users/{username}/block", response_model=MessageResponse)
def unblock_user(
    username: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    target = (
        db.query(User)
        .filter(func.lower(User.username) == username.strip().lower())
        .first()
    )
    if not target:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found.")

    existing = (
        db.query(BlockedUser)
        .filter(BlockedUser.blocker_id == current_user.id, BlockedUser.blocked_id == target.id)
        .first()
    )
    if existing:
        db.delete(existing)
        db.commit()

    return MessageResponse(message=f"Unblocked @{target.username}.")


@router.get("/users/{username}", response_model=PublicUserProfileResponse)
def get_public_user_profile(
    username: str,
    viewer: User | None = Depends(get_optional_current_user),
    db: Session = Depends(get_db),
):
    target = (
        db.query(User)
        .options(joinedload(User.profile))
        .filter(func.lower(User.username) == username.strip().lower(), User.is_active.is_(True))
        .first()
    )
    if not target:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found.")

    viewer_blocked_target = False
    target_blocked_viewer = False
    if viewer:
        viewer_blocked_target = (
            db.query(BlockedUser)
            .filter(BlockedUser.blocker_id == viewer.id, BlockedUser.blocked_id == target.id)
            .first()
            is not None
        )
        target_blocked_viewer = (
            db.query(BlockedUser)
            .filter(BlockedUser.blocker_id == target.id, BlockedUser.blocked_id == viewer.id)
            .first()
            is not None
        )

    if target_blocked_viewer:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found.")

    prof = target.profile
    is_private = bool(prof.is_private) if prof else False
    can_view_posts = (not is_private or (viewer is not None and viewer.id == target.id)) and not viewer_blocked_target

    posts: list[CommunityPost] = []
    if can_view_posts:
        posts = (
            db.query(CommunityPost)
            .filter(CommunityPost.user_id == target.id, CommunityPost.is_hidden.is_(False))
            .order_by(CommunityPost.created_at.desc())
            .all()
        )

    received_likes = (
        db.query(PostLike)
        .join(CommunityPost, PostLike.post_id == CommunityPost.id)
        .filter(
            CommunityPost.user_id == target.id,
            CommunityPost.is_hidden.is_(False),
            PostLike.is_valid.is_(True),
        )
        .count()
    )
    published_count = (
        db.query(CommunityPost)
        .filter(CommunityPost.user_id == target.id, CommunityPost.is_hidden.is_(False))
        .count()
    )

    return PublicUserProfileResponse(
        id=target.id,
        username=target.username,
        display_name=prof.display_name if prof else target.username,
        bio=prof.bio if (prof and can_view_posts) else "",
        avatar_url=prof.avatar_url if prof else None,
        is_private=is_private,
        preferred_aesthetics=list(prof.preferred_aesthetics or []) if (prof and can_view_posts) else [],
        published_outfits_count=published_count,
        received_likes_count=received_likes,
        viewer_has_blocked=viewer_blocked_target,
        posts=_hydrate_posts(db, posts, viewer) if can_view_posts else [],
    )
