"""Transparent, anti-fraud Dripfluencer leaderboard & badge computation service."""

from collections import Counter, defaultdict
from datetime import datetime, timedelta, timezone

from sqlalchemy.orm import Session, joinedload

from app.models.community import CommunityPost, PostLike, PostVote
from app.models.competition import (
    AchievementBadge,
    AllTimeLeaderboard,
    CreatorStats,
    DripDuel,
    UserBadge,
    WeeklyLeaderboard,
)
from app.models.user import User, UserProfile
from app.schemas.competition import (
    BadgeResponse,
    CreatorHighlightsResponse,
    DripfluencerLeaderboardResponse,
    LeaderboardEntryResponse,
)
from app.services.notifications import create_notification

BADGE_CATALOG = (
    ("first_fit_drop", "First Fit Drop", "Published your first outfit to the DripCheck community."),
    ("crowd_favorite", "Crowd Favorite", "Earned 5+ valid community likes across your outfits."),
    ("drip_icon", "Drip Icon", "Earned 20+ valid lifetime likes from the community."),
    ("fire_magnet", "Fire Magnet", "Received 5+ Fire community votes on your outfits."),
    ("duel_host", "Duel Host", "Launched a Fit A vs Fit B Drip Duel for community voting."),
    ("multi_aesthetic", "Style Chameleon", "Published fits across 2 or more distinct aesthetics."),
)


def current_week_key(now: datetime | None = None) -> str:
    dt = now or datetime.now(timezone.utc)
    iso = dt.isocalendar()
    return f"{iso.year}-W{iso.week:02d}"


def _ensure_utc(dt: datetime) -> datetime:
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt


def ensure_badges(db: Session) -> dict[str, AchievementBadge]:
    existing = {b.slug: b for b in db.query(AchievementBadge).all()}
    created = False
    for slug, name, desc in BADGE_CATALOG:
        if slug not in existing:
            badge = AchievementBadge(slug=slug, name=name, description=desc)
            db.add(badge)
            existing[slug] = badge
            created = True
    if created:
        db.commit()
        for b in existing.values():
            db.refresh(b)
    return existing


def recompute_and_fetch_leaderboards(
    db: Session,
    *,
    category: str = "weekly",
    aesthetic_filter: str | None = None,
) -> DripfluencerLeaderboardResponse:
    now = datetime.now(timezone.utc)
    week_key = current_week_key(now)
    week_start = now - timedelta(days=7)
    prior_week_start = now - timedelta(days=14)

    badge_catalog = ensure_badges(db)

    # Public, active creators only (respects privacy settings)
    public_users = (
        db.query(User)
        .options(joinedload(User.profile))
        .join(UserProfile, User.id == UserProfile.user_id)
        .filter(User.is_active.is_(True), UserProfile.is_private.is_(False))
        .all()
    )
    user_map = {u.id: u for u in public_users}

    posts = (
        db.query(CommunityPost)
        .filter(CommunityPost.is_hidden.is_(False), CommunityPost.user_id.in_(list(user_map.keys()) or [""]))
        .all()
    )
    post_by_id = {p.id: p for p in posts}

    likes = (
        db.query(PostLike)
        .filter(
            PostLike.post_id.in_(list(post_by_id.keys()) or [""]),
            PostLike.is_valid.is_(True),
        )
        .all()
    )
    fire_votes = (
        db.query(PostVote)
        .filter(
            PostVote.post_id.in_(list(post_by_id.keys()) or [""]),
            PostVote.vote_type == "fire",
        )
        .all()
    )
    duels_by_user = Counter(
        row[0]
        for row in db.query(DripDuel.creator_id)
        .filter(DripDuel.creator_id.in_(list(user_map.keys()) or [""]))
        .all()
    )

    posts_per_user: dict[str, list[CommunityPost]] = defaultdict(list)
    aesthetics_per_user: dict[str, set[str]] = defaultdict(set)
    for p in posts:
        posts_per_user[p.user_id].append(p)
        aesthetics_per_user[p.user_id].add(p.aesthetic)

    total_likes_by_user: Counter[str] = Counter()
    weekly_likes_by_user: Counter[str] = Counter()
    prior_likes_by_user: Counter[str] = Counter()
    aesthetic_likes_by_user: Counter[str] = Counter()
    fire_by_user: Counter[str] = Counter()

    for lk in likes:
        post = post_by_id.get(lk.post_id)
        if not post:
            continue
        # Anti-fraud guard: never count self-likes toward creator rankings
        if lk.user_id == post.user_id:
            continue
        total_likes_by_user[post.user_id] += 1
        created = _ensure_utc(lk.created_at)
        if created >= week_start:
            weekly_likes_by_user[post.user_id] += 1
        elif created >= prior_week_start:
            prior_likes_by_user[post.user_id] += 1
        if aesthetic_filter and post.aesthetic == aesthetic_filter:
            aesthetic_likes_by_user[post.user_id] += 1

    for vt in fire_votes:
        post = post_by_id.get(vt.post_id)
        if post and vt.user_id != post.user_id:
            fire_by_user[post.user_id] += 1

    # Sync CreatorStats + Award Achievement Badges deterministically
    existing_badges = defaultdict(dict)
    for ub in db.query(UserBadge).all():
        existing_badges[ub.user_id][ub.badge_id] = ub

    rising_scores: dict[str, float] = {}
    for uid in user_map:
        total_lk = total_likes_by_user[uid]
        weekly_lk = weekly_likes_by_user[uid]
        prior_lk = prior_likes_by_user[uid]
        pub_cnt = len(posts_per_user[uid])

        # Rising growth score rewards recent momentum over prior week + engagement per outfit
        recent_delta = max(0, weekly_lk - prior_lk)
        velocity = weekly_lk / max(1, pub_cnt)
        rising = round(weekly_lk * 1.5 + recent_delta * 1.2 + velocity * 0.5, 2)
        rising_scores[uid] = rising

        stats = db.get(CreatorStats, uid)
        if stats is None:
            stats = CreatorStats(user_id=uid)
            db.add(stats)
        stats.total_valid_likes = total_lk
        stats.weekly_valid_likes = weekly_lk
        stats.published_outfits_count = pub_cnt
        stats.rising_growth_score = rising

        earned_slugs: list[str] = []
        if pub_cnt >= 1:
            earned_slugs.append("first_fit_drop")
        if total_lk >= 5:
            earned_slugs.append("crowd_favorite")
        if total_lk >= 20:
            earned_slugs.append("drip_icon")
        if fire_by_user[uid] >= 5:
            earned_slugs.append("fire_magnet")
        if duels_by_user[uid] >= 1:
            earned_slugs.append("duel_host")
        if len(aesthetics_per_user[uid]) >= 2:
            earned_slugs.append("multi_aesthetic")

        for slug in earned_slugs:
            badge_obj = badge_catalog[slug]
            if badge_obj.id not in existing_badges[uid]:
                ub = UserBadge(user_id=uid, badge_id=badge_obj.id)
                db.add(ub)
                existing_badges[uid][badge_obj.id] = ub
                create_notification(
                    db,
                    user_id=uid,
                    kind="badge_earned",
                    payload={"slug": badge_obj.slug, "name": badge_obj.name},
                )

    # Persist Weekly & All-Time leaderboard snapshots for creators with >= 1 post or like
    eligible_uids = [
        uid
        for uid in user_map
        if len(posts_per_user[uid]) > 0 or total_likes_by_user[uid] > 0
    ]

    weekly_sorted = sorted(
        eligible_uids,
        key=lambda u: (weekly_likes_by_user[u], total_likes_by_user[u], len(posts_per_user[u])),
        reverse=True,
    )
    all_time_sorted = sorted(
        eligible_uids,
        key=lambda u: (total_likes_by_user[u], len(posts_per_user[u])),
        reverse=True,
    )

    db.query(WeeklyLeaderboard).filter(WeeklyLeaderboard.week_key == week_key).delete()
    for idx, uid in enumerate(weekly_sorted, start=1):
        db.add(
            WeeklyLeaderboard(
                week_key=week_key,
                user_id=uid,
                rank=idx,
                valid_likes=weekly_likes_by_user[uid],
            )
        )

    db.query(AllTimeLeaderboard).delete()
    for idx, uid in enumerate(all_time_sorted, start=1):
        db.add(
            AllTimeLeaderboard(
                user_id=uid,
                rank=idx,
                valid_likes=total_likes_by_user[uid],
            )
        )
    db.commit()

    badge_by_id = {b.id: b for b in badge_catalog.values()}

    def _build_entry(uid: str, rank: int, primary_likes: int, note: str) -> LeaderboardEntryResponse:
        u = user_map[uid]
        prof = u.profile
        user_badge_rows = list(existing_badges[uid].values())
        badges = [
            BadgeResponse(
                slug=badge_by_id[ub.badge_id].slug,
                name=badge_by_id[ub.badge_id].name,
                description=badge_by_id[ub.badge_id].description,
                awarded_at=ub.awarded_at,
            )
            for ub in user_badge_rows
            if ub.badge_id in badge_by_id
        ]
        return LeaderboardEntryResponse(
            rank=rank,
            user_id=u.id,
            username=u.username,
            display_name=prof.display_name if prof else u.username,
            avatar_url=prof.avatar_url if prof else None,
            preferred_aesthetics=list(prof.preferred_aesthetics or []) if prof else [],
            valid_likes=primary_likes,
            weekly_valid_likes=weekly_likes_by_user[uid],
            published_outfits_count=len(posts_per_user[uid]),
            rising_growth_score=rising_scores[uid],
            badges=badges,
            highlight_note=note,
        )

    if category == "weekly":
        ordered_uids = weekly_sorted
        entries = [
            _build_entry(
                uid,
                idx,
                weekly_likes_by_user[uid],
                f"{weekly_likes_by_user[uid]} valid likes this week",
            )
            for idx, uid in enumerate(ordered_uids, start=1)
        ]
    elif category == "all_time":
        ordered_uids = all_time_sorted
        entries = [
            _build_entry(
                uid,
                idx,
                total_likes_by_user[uid],
                f"{total_likes_by_user[uid]} lifetime valid likes",
            )
            for idx, uid in enumerate(ordered_uids, start=1)
        ]
    elif category == "aesthetic":
        aes_eligible = [
            uid
            for uid in eligible_uids
            if any(p.aesthetic == aesthetic_filter for p in posts_per_user[uid])
        ]
        ordered_uids = sorted(
            aes_eligible,
            key=lambda u: (aesthetic_likes_by_user[u], total_likes_by_user[u]),
            reverse=True,
        )
        entries = [
            _build_entry(
                uid,
                idx,
                aesthetic_likes_by_user[uid],
                f"Top in {aesthetic_filter}",
            )
            for idx, uid in enumerate(ordered_uids, start=1)
        ]
    else:  # rising
        ordered_uids = sorted(
            eligible_uids,
            key=lambda u: (rising_scores[u], weekly_likes_by_user[u]),
            reverse=True,
        )
        entries = [
            _build_entry(
                uid,
                idx,
                weekly_likes_by_user[uid],
                f"Momentum score {rising_scores[uid]:.1f}",
            )
            for idx, uid in enumerate(ordered_uids, start=1)
        ]

    # Featured creators: top 2 overall or rising highlights
    featured: list[LeaderboardEntryResponse] = []
    if entries:
        featured.append(entries[0])
    rising_top = sorted(
        eligible_uids,
        key=lambda u: (rising_scores[u], weekly_likes_by_user[u]),
        reverse=True,
    )
    for uid in rising_top:
        if entries and uid == entries[0].user_id:
            continue
        featured.append(
            _build_entry(
                uid,
                1,
                weekly_likes_by_user[uid],
                "Rising Dripfluencer Spotlight",
            )
        )
        break

    return DripfluencerLeaderboardResponse(
        category=category,  # type: ignore[arg-type]
        week_key=week_key if category == "weekly" else None,
        aesthetic_filter=aesthetic_filter if category == "aesthetic" else None,
        featured_creators=featured,
        entries=entries,
        anti_fraud_note=(
            "Rankings use verified valid likes only—duplicate likes and self-likes are excluded, and scores are never manually altered."
        ),
    )


def get_creator_highlights(db: Session, username: str) -> CreatorHighlightsResponse | None:
    target = (
        db.query(User)
        .options(joinedload(User.profile))
        .filter(User.username == username.strip().lower(), User.is_active.is_(True))
        .first()
    )
    if not target:
        return None

    # Refresh rankings & badges deterministically
    recompute_and_fetch_leaderboards(db, category="weekly")

    week_key = current_week_key()
    weekly_row = (
        db.query(WeeklyLeaderboard)
        .filter(WeeklyLeaderboard.week_key == week_key, WeeklyLeaderboard.user_id == target.id)
        .first()
    )
    all_time_row = db.get(AllTimeLeaderboard, target.id)
    stats = db.get(CreatorStats, target.id)

    user_badges = (
        db.query(UserBadge, AchievementBadge)
        .join(AchievementBadge, UserBadge.badge_id == AchievementBadge.id)
        .filter(UserBadge.user_id == target.id)
        .all()
    )

    return CreatorHighlightsResponse(
        username=target.username,
        display_name=target.profile.display_name if target.profile else target.username,
        weekly_rank=weekly_row.rank if weekly_row else None,
        all_time_rank=all_time_row.rank if all_time_row else None,
        total_valid_likes=stats.total_valid_likes if stats else 0,
        weekly_valid_likes=stats.weekly_valid_likes if stats else 0,
        published_outfits_count=stats.published_outfits_count if stats else 0,
        rising_growth_score=stats.rising_growth_score if stats else 0.0,
        badges=[
            BadgeResponse(
                slug=b.slug,
                name=b.name,
                description=b.description,
                awarded_at=ub.awarded_at,
            )
            for ub, b in user_badges
        ],
    )
