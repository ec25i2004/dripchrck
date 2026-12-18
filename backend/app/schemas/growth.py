from datetime import datetime
from typing import Any, Optional

from pydantic import BaseModel, Field

from app.schemas.wardrobe import WardrobeItemResponse


class ChatConversationCreateRequest(BaseModel):
    title: Optional[str] = Field(default=None, max_length=160)
    occasion_context: Optional[str] = Field(default=None, max_length=50)
    drip_check_id: Optional[str] = None


class ChatMessageCreateRequest(BaseModel):
    content: str = Field(..., min_length=1, max_length=1200)


class ChatMessageResponse(BaseModel):
    id: str
    conversation_id: str
    role: str
    content: str
    analysis_mode: str
    referenced_items: list[WardrobeItemResponse] = Field(default_factory=list)
    created_at: datetime


class ChatConversationResponse(BaseModel):
    id: str
    title: str
    occasion_context: Optional[str] = None
    drip_check_id: Optional[str] = None
    created_at: datetime
    messages: list[ChatMessageResponse] = Field(default_factory=list)


class ChatConversationSummaryResponse(BaseModel):
    id: str
    title: str
    occasion_context: Optional[str] = None
    drip_check_id: Optional[str] = None
    message_count: int
    last_message_preview: str
    created_at: datetime


class NotificationResponse(BaseModel):
    id: str
    kind: str
    payload: dict[str, Any]
    is_read: bool
    created_at: datetime


class NotificationListResponse(BaseModel):
    items: list[NotificationResponse]
    unread_count: int


class MonetizationFeatureStatus(BaseModel):
    key: str
    title: str
    description: str
    required_tier: str
    available_now: bool
    requires_payment_integration: bool


class MonetizationOverviewResponse(BaseModel):
    current_tier: str
    billing_provider_configured: bool
    notice: str
    chat_messages_used_today: int
    chat_daily_limit_free: int
    features: list[MonetizationFeatureStatus]
