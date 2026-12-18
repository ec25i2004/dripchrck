from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.core.database import get_db
from app.models.growth import AIChatConversation, AIChatMessage
from app.models.user import User
from app.schemas.growth import (
    MonetizationFeatureStatus,
    MonetizationOverviewResponse,
)

router = APIRouter(prefix="/monetization", tags=["monetization"])

FREE_DAILY_CHAT_LIMIT = 25


@router.get("/overview", response_model=MonetizationOverviewResponse)
def get_monetization_overview(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    since = datetime.now(timezone.utc) - timedelta(days=1)
    used_today = (
        db.query(AIChatMessage)
        .join(AIChatConversation, AIChatMessage.conversation_id == AIChatConversation.id)
        .filter(
            AIChatConversation.user_id == current_user.id,
            AIChatMessage.role == "user",
            AIChatMessage.created_at >= since,
        )
        .count()
    )

    tier = current_user.subscription_tier or "free"
    is_pro = tier == "pro"

    features = [
        MonetizationFeatureStatus(
            key="core_drip_check",
            title="AI Drip Check & Drip Score",
            description="Full-body outfit scoring, breakdown, and saved history.",
            required_tier="free",
            available_now=True,
            requires_payment_integration=False,
        ),
        MonetizationFeatureStatus(
            key="advanced_drip_checks",
            title="Advanced AI Drip Checks",
            description="High-resolution multi-angle comparison and seasonal fabric audits.",
            required_tier="pro",
            available_now=is_pro,
            requires_payment_integration=not is_pro,
        ),
        MonetizationFeatureStatus(
            key="expanded_ai_chat",
            title="Expanded AI Stylist Chat",
            description="Unlimited daily AI stylist sessions beyond the Free tier daily allowance.",
            required_tier="pro",
            available_now=is_pro,
            requires_payment_integration=not is_pro,
        ),
        MonetizationFeatureStatus(
            key="exclusive_aesthetic_packs",
            title="Exclusive Aesthetic Packs",
            description="Curated niche aesthetic rubrics (Gorpcore, Avant-Garde, Archive).",
            required_tier="pro",
            available_now=is_pro,
            requires_payment_integration=not is_pro,
        ),
        MonetizationFeatureStatus(
            key="affiliate_shopping",
            title="Affiliate Product Recommendations",
            description="Shoppable gap-filling garment links from verified retail partners.",
            required_tier="partner",
            available_now=False,
            requires_payment_integration=True,
        ),
        MonetizationFeatureStatus(
            key="sponsored_challenges",
            title="Sponsored Fashion Challenges & Creator Partnerships",
            description="Brand-hosted Drip Duels and monetized Dripfluencer creator drops.",
            required_tier="partner",
            available_now=False,
            requires_payment_integration=True,
        ),
    ]

    return MonetizationOverviewResponse(
        current_tier=tier,
        billing_provider_configured=False,
        notice=(
            "Monetization architecture is prepared with tier entitlements, but no payment processor "
            "(Stripe / App Store billing) is integrated yet. Paid features are clearly marked as unavailable until billing is connected."
        ),
        chat_messages_used_today=used_today,
        chat_daily_limit_free=FREE_DAILY_CHAT_LIMIT,
        features=features,
    )
