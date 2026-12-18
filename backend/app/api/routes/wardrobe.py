from typing import Optional

from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile, status
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.core.database import get_db
from app.models.user import User
from app.models.wardrobe import ClothingCategory, WardrobeItem
from app.schemas.auth import MessageResponse
from app.schemas.wardrobe import (
    WARDROBE_CATEGORIES,
    ClothingCategoryResponse,
    WardrobeGapResponse,
    WardrobeItemListResponse,
    WardrobeItemResponse,
    WardrobeItemUpdateRequest,
)
from app.services.fit_roulette import analyze_wardrobe_gaps
from app.services.storage import delete_stored_file, save_validated_image
from app.services.wardrobe_ai import analyze_clothing_image

router = APIRouter(prefix="/wardrobe", tags=["wardrobe"])


def _slugify(name: str) -> str:
    return name.strip().lower().replace(" ", "-")


def ensure_categories(db: Session) -> dict[str, ClothingCategory]:
    existing = {c.name: c for c in db.query(ClothingCategory).all()}
    created = False
    for name in WARDROBE_CATEGORIES:
        if name not in existing:
            cat = ClothingCategory(slug=_slugify(name), name=name)
            db.add(cat)
            existing[name] = cat
            created = True
    if created:
        db.commit()
        for cat in existing.values():
            db.refresh(cat)
    return existing


def to_wardrobe_response(item: WardrobeItem) -> WardrobeItemResponse:
    return WardrobeItemResponse(
        id=item.id,
        user_id=item.user_id,
        category_name=item.category_name,
        name=item.name,
        image_url=item.image_url,
        main_colour=item.main_colour,
        secondary_colours=item.secondary_colours or [],
        style=item.style,
        formality=item.formality,
        aesthetic_tags=item.aesthetic_tags or [],
        ai_tagged=item.ai_tagged,
        analysis_mode=item.analysis_mode,
        created_at=item.created_at,
        updated_at=item.updated_at,
    )


@router.get("/categories", response_model=list[ClothingCategoryResponse])
def list_categories(db: Session = Depends(get_db)):
    cats = ensure_categories(db)
    return [ClothingCategoryResponse(slug=cats[name].slug, name=name) for name in WARDROBE_CATEGORIES]


@router.post("/items", response_model=WardrobeItemResponse, status_code=status.HTTP_201_CREATED)
async def upload_wardrobe_item(
    file: UploadFile = File(...),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    stored = await save_validated_image(file, subfolder=f"wardrobe/{current_user.id}")
    try:
        ai_tags = analyze_clothing_image(
            image_bytes=stored.normalized_bytes,
            mime_type=stored.mime_type,
            filename=file.filename,
        )
    except Exception:
        delete_stored_file(stored.storage_key)
        raise

    cats = ensure_categories(db)
    cat_row = cats.get(ai_tags.category_name)

    item = WardrobeItem(
        user_id=current_user.id,
        category_id=cat_row.id if cat_row else None,
        category_name=ai_tags.category_name,
        name=ai_tags.name,
        image_url=stored.public_url,
        image_storage_key=stored.storage_key,
        main_colour=ai_tags.main_colour,
        secondary_colours=ai_tags.secondary_colours,
        style=ai_tags.style,
        formality=ai_tags.formality,
        aesthetic_tags=ai_tags.aesthetic_tags,
        ai_tagged=True,
        analysis_mode=ai_tags.analysis_mode,
    )
    db.add(item)
    db.commit()
    db.refresh(item)
    return to_wardrobe_response(item)


@router.get("/items", response_model=WardrobeItemListResponse)
def list_wardrobe_items(
    category: Optional[str] = Query(None),
    aesthetic: Optional[str] = Query(None),
    search: Optional[str] = Query(None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    query = db.query(WardrobeItem).filter(WardrobeItem.user_id == current_user.id)
    if category:
        query = query.filter(WardrobeItem.category_name == category)
    items = query.order_by(WardrobeItem.created_at.desc()).all()

    if aesthetic:
        items = [i for i in items if aesthetic in (i.aesthetic_tags or [])]
    if search:
        q = search.strip().lower()
        items = [
            i
            for i in items
            if q in i.name.lower() or q in i.main_colour.lower() or q in i.style.lower()
        ]

    return WardrobeItemListResponse(
        items=[to_wardrobe_response(i) for i in items],
        total=len(items),
    )


@router.patch("/items/{item_id}", response_model=WardrobeItemResponse)
def update_wardrobe_item(
    item_id: str,
    body: WardrobeItemUpdateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    item = (
        db.query(WardrobeItem)
        .filter(WardrobeItem.id == item_id, WardrobeItem.user_id == current_user.id)
        .first()
    )
    if not item:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Wardrobe item not found.")

    if body.name is not None:
        item.name = body.name.strip()
    if body.category_name is not None:
        cats = ensure_categories(db)
        item.category_name = body.category_name
        item.category_id = cats[body.category_name].id if body.category_name in cats else None
    if body.main_colour is not None:
        item.main_colour = body.main_colour.strip()
    if body.secondary_colours is not None:
        item.secondary_colours = [c.strip() for c in body.secondary_colours if c.strip()]
    if body.style is not None:
        item.style = body.style.strip()
    if body.formality is not None:
        item.formality = body.formality.strip()
    if body.aesthetic_tags is not None:
        item.aesthetic_tags = body.aesthetic_tags

    item.ai_tagged = False
    db.commit()
    db.refresh(item)
    return to_wardrobe_response(item)


@router.delete("/items/{item_id}", response_model=MessageResponse)
def delete_wardrobe_item(
    item_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    item = (
        db.query(WardrobeItem)
        .filter(WardrobeItem.id == item_id, WardrobeItem.user_id == current_user.id)
        .first()
    )
    if not item:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Wardrobe item not found.")

    storage_key = item.image_storage_key or (
        item.image_url.removeprefix("/uploads/") if item.image_url.startswith("/uploads/") else None
    )
    db.delete(item)
    db.commit()
    delete_stored_file(storage_key)
    return MessageResponse(message="Wardrobe item deleted.")


@router.get("/gaps", response_model=WardrobeGapResponse)
def get_wardrobe_gap_analysis(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    items = db.query(WardrobeItem).filter(WardrobeItem.user_id == current_user.id).all()
    gap_data = analyze_wardrobe_gaps(items)
    return WardrobeGapResponse(**gap_data)
