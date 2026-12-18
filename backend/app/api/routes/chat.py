from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.api.routes.wardrobe import to_wardrobe_response
from app.core.database import get_db
from app.core.rate_limit import limiter
from app.models.drip_check import DripCheckAnalysis
from app.models.growth import AIChatConversation, AIChatMessage
from app.models.user import User
from app.models.wardrobe import WardrobeItem
from app.schemas.auth import MessageResponse
from app.schemas.growth import (
    ChatConversationCreateRequest,
    ChatConversationResponse,
    ChatConversationSummaryResponse,
    ChatMessageCreateRequest,
    ChatMessageResponse,
)
from app.services.chat_stylist import generate_stylist_reply

router = APIRouter(prefix="/chat", tags=["ai-chat"])


def _hydrate_message(
    msg: AIChatMessage, wardrobe_map: dict[str, WardrobeItem]
) -> ChatMessageResponse:
    refs = [
        to_wardrobe_response(wardrobe_map[wid])
        for wid in (msg.referenced_wardrobe_ids or [])
        if wid in wardrobe_map
    ]
    return ChatMessageResponse(
        id=msg.id,
        conversation_id=msg.conversation_id,
        role=msg.role,
        content=msg.content,
        analysis_mode=msg.analysis_mode,
        referenced_items=refs,
        created_at=msg.created_at,
    )


@router.get("/conversations", response_model=list[ChatConversationSummaryResponse])
def list_conversations(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    convs = (
        db.query(AIChatConversation)
        .filter(AIChatConversation.user_id == current_user.id)
        .order_by(AIChatConversation.created_at.desc())
        .all()
    )
    out: list[ChatConversationSummaryResponse] = []
    for conv in convs:
        msgs = (
            db.query(AIChatMessage)
            .filter(AIChatMessage.conversation_id == conv.id)
            .order_by(AIChatMessage.created_at.asc())
            .all()
        )
        preview = msgs[-1].content[:90] if msgs else "No messages yet"
        out.append(
            ChatConversationSummaryResponse(
                id=conv.id,
                title=conv.title,
                occasion_context=conv.occasion_context,
                drip_check_id=conv.drip_check_id,
                message_count=len(msgs),
                last_message_preview=preview,
                created_at=conv.created_at,
            )
        )
    return out


@router.post("/conversations", response_model=ChatConversationResponse, status_code=status.HTTP_201_CREATED)
def create_conversation(
    body: ChatConversationCreateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    linked_id = None
    if body.drip_check_id:
        dc = (
            db.query(DripCheckAnalysis)
            .filter(
                DripCheckAnalysis.id == body.drip_check_id,
                DripCheckAnalysis.user_id == current_user.id,
            )
            .first()
        )
        if not dc:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Linked Drip Check not found.",
            )
        linked_id = dc.id

    conv = AIChatConversation(
        user_id=current_user.id,
        title=(body.title or "AI Stylist Chat").strip(),
        occasion_context=body.occasion_context,
        drip_check_id=linked_id,
    )
    db.add(conv)
    db.commit()
    db.refresh(conv)

    return ChatConversationResponse(
        id=conv.id,
        title=conv.title,
        occasion_context=conv.occasion_context,
        drip_check_id=conv.drip_check_id,
        created_at=conv.created_at,
        messages=[],
    )


@router.get("/conversations/{conversation_id}", response_model=ChatConversationResponse)
def get_conversation(
    conversation_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    conv = (
        db.query(AIChatConversation)
        .filter(
            AIChatConversation.id == conversation_id,
            AIChatConversation.user_id == current_user.id,
        )
        .first()
    )
    if not conv:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Conversation not found.")

    msgs = (
        db.query(AIChatMessage)
        .filter(AIChatMessage.conversation_id == conv.id)
        .order_by(AIChatMessage.created_at.asc())
        .all()
    )
    wardrobe_items = db.query(WardrobeItem).filter(WardrobeItem.user_id == current_user.id).all()
    wardrobe_map = {w.id: w for w in wardrobe_items}

    return ChatConversationResponse(
        id=conv.id,
        title=conv.title,
        occasion_context=conv.occasion_context,
        drip_check_id=conv.drip_check_id,
        created_at=conv.created_at,
        messages=[_hydrate_message(m, wardrobe_map) for m in msgs],
    )


@router.post("/conversations/{conversation_id}/messages", response_model=ChatConversationResponse)
@limiter.limit("30/minute")
def send_chat_message(
    request: Request,
    conversation_id: str,
    body: ChatMessageCreateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    conv = (
        db.query(AIChatConversation)
        .filter(
            AIChatConversation.id == conversation_id,
            AIChatConversation.user_id == current_user.id,
        )
        .first()
    )
    if not conv:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Conversation not found.")

    history = (
        db.query(AIChatMessage)
        .filter(AIChatMessage.conversation_id == conv.id)
        .order_by(AIChatMessage.created_at.asc())
        .all()
    )
    wardrobe_items = db.query(WardrobeItem).filter(WardrobeItem.user_id == current_user.id).all()
    wardrobe_map = {w.id: w for w in wardrobe_items}

    linked_dc = None
    if conv.drip_check_id:
        linked_dc = (
            db.query(DripCheckAnalysis)
            .filter(
                DripCheckAnalysis.id == conv.drip_check_id,
                DripCheckAnalysis.user_id == current_user.id,
            )
            .first()
        )

    cleaned_q = body.content.strip()
    user_msg = AIChatMessage(
        conversation_id=conv.id,
        role="user",
        content=cleaned_q,
        analysis_mode="user",
        referenced_wardrobe_ids=[],
    )
    db.add(user_msg)

    if len(history) == 0 and conv.title in ("AI Stylist Chat", "Stylist Chat"):
        conv.title = cleaned_q[:60]

    reply = generate_stylist_reply(
        user=current_user,
        conversation=conv,
        history=history,
        question=cleaned_q,
        wardrobe_items=wardrobe_items,
        linked_drip_check=linked_dc,
    )

    assistant_msg = AIChatMessage(
        conversation_id=conv.id,
        role="assistant",
        content=reply.content,
        analysis_mode=reply.analysis_mode,
        referenced_wardrobe_ids=reply.referenced_wardrobe_ids,
    )
    db.add(assistant_msg)
    db.commit()

    updated_msgs = (
        db.query(AIChatMessage)
        .filter(AIChatMessage.conversation_id == conv.id)
        .order_by(AIChatMessage.created_at.asc())
        .all()
    )
    return ChatConversationResponse(
        id=conv.id,
        title=conv.title,
        occasion_context=conv.occasion_context,
        drip_check_id=conv.drip_check_id,
        created_at=conv.created_at,
        messages=[_hydrate_message(m, wardrobe_map) for m in updated_msgs],
    )


@router.delete("/conversations/{conversation_id}", response_model=MessageResponse)
def delete_conversation(
    conversation_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    conv = (
        db.query(AIChatConversation)
        .filter(
            AIChatConversation.id == conversation_id,
            AIChatConversation.user_id == current_user.id,
        )
        .first()
    )
    if not conv:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Conversation not found.")
    db.delete(conv)
    db.commit()
    return MessageResponse(message="Conversation deleted.")
