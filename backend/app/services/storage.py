import io
import uuid
from dataclasses import dataclass
from pathlib import Path

from fastapi import HTTPException, UploadFile, status
from PIL import Image, ImageOps, UnidentifiedImageError

from app.core.config import get_settings

ALLOWED_PIL_FORMATS = {
    "JPEG": ("jpg", "image/jpeg"),
    "PNG": ("png", "image/png"),
    "WEBP": ("webp", "image/webp"),
}

MAX_DIMENSION = 1400


@dataclass
class StoredImageResult:
    storage_key: str
    public_url: str
    width: int
    height: int
    normalized_bytes: bytes
    mime_type: str


async def save_validated_image(file: UploadFile, subfolder: str) -> StoredImageResult:
    """Validate uploaded image bytes, strip EXIF, resize safely, and persist."""
    settings = get_settings()
    raw_bytes = await file.read()

    if not raw_bytes:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Uploaded file is empty.",
        )

    if len(raw_bytes) > settings.max_upload_bytes:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail=f"Image exceeds maximum allowed size of {settings.MAX_UPLOAD_MB} MB.",
        )

    try:
        with Image.open(io.BytesIO(raw_bytes)) as img_verify:
            img_verify.verify()
    except (UnidentifiedImageError, OSError, ValueError) as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid or corrupted image file. Upload a valid JPEG, PNG, or WebP photo.",
        ) from exc

    with Image.open(io.BytesIO(raw_bytes)) as img:
        fmt = (img.format or "").upper()
        if fmt not in ALLOWED_PIL_FORMATS:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Unsupported image format. Please upload JPEG, PNG, or WebP.",
            )

        ext, mime_type = ALLOWED_PIL_FORMATS[fmt]
        # Auto-orient from EXIF then drop metadata by re-encoding
        transposed = ImageOps.exif_transpose(img)
        if fmt == "JPEG" and transposed.mode not in ("RGB", "L"):
            transposed = transposed.convert("RGB")
        elif fmt in ("PNG", "WEBP") and transposed.mode not in ("RGB", "RGBA"):
            transposed = transposed.convert("RGBA")

        transposed.thumbnail((MAX_DIMENSION, MAX_DIMENSION), Image.Resampling.LANCZOS)
        width, height = transposed.size

        out_buf = io.BytesIO()
        save_kwargs: dict = {}
        if fmt == "JPEG":
            save_kwargs = {"quality": 88, "optimize": True}
        elif fmt == "WEBP":
            save_kwargs = {"quality": 88}
        elif fmt == "PNG":
            save_kwargs = {"optimize": True}

        transposed.save(out_buf, format=fmt, **save_kwargs)
        normalized_bytes = out_buf.getvalue()

    safe_folder = subfolder.strip("/").replace("..", "")
    filename = f"{uuid.uuid4().hex}.{ext}"
    storage_key = f"{safe_folder}/{filename}"
    dest_dir = settings.upload_path / safe_folder
    dest_dir.mkdir(parents=True, exist_ok=True)
    dest_path = dest_dir / filename
    dest_path.write_bytes(normalized_bytes)

    return StoredImageResult(
        storage_key=storage_key,
        public_url=f"/uploads/{storage_key}",
        width=width,
        height=height,
        normalized_bytes=normalized_bytes,
        mime_type=mime_type,
    )


def delete_stored_file(storage_key: str | None) -> None:
    if not storage_key:
        return
    settings = get_settings()
    base = settings.upload_path
    target = (base / storage_key).resolve()
    # Prevent path traversal outside UPLOAD_DIR
    if base in target.parents and target.is_file():
        target.unlink(missing_ok=True)
