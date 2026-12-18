"""Context-aware AI Fashion Assistant service for Phase 5."""

import json
from dataclasses import dataclass

from openai import OpenAI

from app.core.config import get_settings
from app.core.logging import logger
from app.models.drip_check import DripCheckAnalysis
from app.models.growth import AIChatConversation, AIChatMessage
from app.models.user import User
from app.models.wardrobe import WardrobeItem
from app.services.fit_roulette import generate_fit_combinations


@dataclass
class ChatReplyResult:
    content: str
    analysis_mode: str
    referenced_wardrobe_ids: list[str]


def _build_heuristic_reply(
    *,
    user: User,
    question: str,
    wardrobe_items: list[WardrobeItem],
    occasion_context: str | None,
    linked_drip_check: DripCheckAnalysis | None,
) -> ChatReplyResult:
    q = question.lower()
    prefs = user.profile.preferred_aesthetics if user.profile else []
    target_aesthetic = prefs[0] if prefs else (linked_drip_check.aesthetic if linked_drip_check else "Streetwear")
    target_occasion = occasion_context or (linked_drip_check.occasion if linked_drip_check else "Casual Hangout")

    by_cat: dict[str, list[WardrobeItem]] = {}
    for item in wardrobe_items:
        by_cat.setdefault(item.category_name, []).append(item)

    referenced_ids: list[str] = []

    if "shoe" in q or "sneaker" in q or "footwear" in q:
        shoes = by_cat.get("Footwear", [])
        if shoes:
            referenced_ids = [s.id for s in shoes[:3]]
            names = ", ".join(f"{s.name} ({s.main_colour})" for s in shoes[:3])
            reply = (
                f"From your wardrobe, your strongest footwear options for {target_occasion} ({target_aesthetic}) are: {names}. "
                "Keep the cleanest silhouette on foot—match leather/suede formality to your trousers, and balance wide hems with chunkier soles."
            )
        else:
            reply = (
                f"You haven't uploaded footwear to your Wardrobe yet. For {target_occasion} in a {target_aesthetic} lane, "
                "clean monochrome low-top sneakers (white/off-white or black) or minimal leather loafers are your most versatile optional upgrade."
            )
    elif "jacket" in q or "layer" in q or "outerwear" in q:
        jackets = by_cat.get("Jackets", [])
        if jackets:
            referenced_ids = [j.id for j in jackets[:2]]
            names = ", ".join(f"{j.name} ({j.main_colour})" for j in jackets[:2])
            reply = (
                f"You already own {names}. Layering an open jacket adds instant proportion contrast over a fitted tee or hoodie for {target_occasion}."
            )
        else:
            reply = (
                f"Your closet doesn't have a jacket uploaded yet. For {target_aesthetic}, a cropped boxy workwear jacket or structured twill overshirt in charcoal/black "
                "would layer cleanly over your existing tops."
            )
    elif "outfit" in q or "wear" in q or "create" in q or "date" in q or "streetwear" in q:
        occ = "Date" if "date" in q else target_occasion
        aes = "Streetwear" if "streetwear" in q else target_aesthetic
        combos = generate_fit_combinations(
            wardrobe_items=wardrobe_items,
            occasion=occ,
            aesthetic=aes,
            count=1,
            include_outerwear=True,
        )
        if combos:
            combo = combos[0]
            referenced_ids = [i.id for i in combo.items]
            pieces = ", ".join(f"{i.name} ({i.category_name})" for i in combo.items)
            reply = (
                f"Here's a {aes} outfit for {occ} pulled from your closet (est. Drip Score {combo.score.overall_score}/10): {pieces}. "
                f"{combo.explanation}"
            )
        else:
            reply = (
                f"For {occ} with a {aes} direction, build around a clean 2–3 colour palette (e.g., charcoal + off-white + one accent), "
                "define the waist break, and finish with one intentional accessory. Upload a few pieces to your Wardrobe so I can pull exact combos you own!"
            )
    else:
        context_note = ""
        if linked_drip_check:
            context_note = (
                f" Looking at your linked {linked_drip_check.occasion} ({linked_drip_check.aesthetic}) Drip Check "
                f"(scored {linked_drip_check.overall_score}/10), your fastest win is: "
                + (linked_drip_check.quick_fixes[0] if linked_drip_check.quick_fixes else "sharpening proportions.")
            )
        owned_sample = wardrobe_items[:3]
        referenced_ids = [i.id for i in owned_sample]
        closet_note = (
            f" Using your Wardrobe ({', '.join(i.name for i in owned_sample)}), stick to clean tonal contrast and let one statement piece lead."
            if owned_sample
            else " Upload clothes in your Wardrobe tab anytime so I can give exact piece-by-piece pairings."
        )
        reply = (
            f"For a {target_aesthetic} look on {target_occasion}, prioritize silhouette balance (relaxed/structured contrast) and 1–2 cohesive accessories."
            + context_note
            + closet_note
        )

    reply += "\n\n_(Demo/Heuristic Stylist Mode: configure OPENAI_API_KEY for full conversational Vision LLM responses.)_"
    return ChatReplyResult(
        content=reply,
        analysis_mode="demo_heuristic",
        referenced_wardrobe_ids=referenced_ids,
    )


def generate_stylist_reply(
    *,
    user: User,
    conversation: AIChatConversation,
    history: list[AIChatMessage],
    question: str,
    wardrobe_items: list[WardrobeItem],
    linked_drip_check: DripCheckAnalysis | None,
) -> ChatReplyResult:
    settings = get_settings()
    if settings.has_openai_key:
        try:
            client = OpenAI(api_key=settings.OPENAI_API_KEY)
            wardrobe_ctx = [
                {
                    "id": i.id,
                    "name": i.name,
                    "category": i.category_name,
                    "colour": i.main_colour,
                    "formality": i.formality,
                    "aesthetics": i.aesthetic_tags,
                }
                for i in wardrobe_items[:40]
            ]
            drip_ctx = (
                {
                    "occasion": linked_drip_check.occasion,
                    "aesthetic": linked_drip_check.aesthetic,
                    "overall_score": linked_drip_check.overall_score,
                    "whats_working": linked_drip_check.whats_working,
                    "needs_work": linked_drip_check.needs_work,
                    "quick_fixes": linked_drip_check.quick_fixes,
                }
                if linked_drip_check
                else None
            )
            system_prompt = (
                "You are DripCheck's AI fashion stylist. Be honest, constructive, Gen-Z friendly, and never shame the user "
                "or comment on body shape/attractiveness. Use the user's preferred aesthetics, wardrobe items, and linked Drip Check "
                "context when relevant. Only claim items are owned if their ID is in the provided wardrobe list. "
                "Return JSON: {\"reply\": \"...\", \"referenced_wardrobe_ids\": [\"...\"]}."
            )
            messages = [{"role": "system", "content": system_prompt}]
            messages.append(
                {
                    "role": "system",
                    "content": (
                        f"User aesthetics: {user.profile.preferred_aesthetics if user.profile else []}. "
                        f"Occasion context: {conversation.occasion_context}. "
                        f"Linked Drip Check: {json.dumps(drip_ctx)}. "
                        f"Owned Wardrobe: {json.dumps(wardrobe_ctx)}"
                    ),
                }
            )
            for msg in history[-8:]:
                messages.append({"role": msg.role, "content": msg.content})
            messages.append({"role": "user", "content": question})

            resp = client.chat.completions.create(
                model=settings.OPENAI_VISION_MODEL,
                temperature=0.4,
                response_format={"type": "json_object"},
                messages=messages,
            )
            data = json.loads(resp.choices[0].message.content or "{}")
            valid_ids = {i.id for i in wardrobe_items}
            refs = [rid for rid in data.get("referenced_wardrobe_ids", []) if rid in valid_ids]
            return ChatReplyResult(
                content=str(data.get("reply", "")).strip() or "Here is how I'd style that.",
                analysis_mode="openai_vision",
                referenced_wardrobe_ids=refs,
            )
        except Exception as exc:
            logger.warning("OpenAI Chat Stylist failed (%s), using heuristic fallback.", exc)

    return _build_heuristic_reply(
        user=user,
        question=question,
        wardrobe_items=wardrobe_items,
        occasion_context=conversation.occasion_context,
        linked_drip_check=linked_drip_check,
    )
