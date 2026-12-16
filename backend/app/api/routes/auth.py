from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy import func, or_
from sqlalchemy.orm import Session

from app.api.deps import AuthContext, get_auth_context
from app.core.config import get_settings
from app.core.database import get_db
from app.core.rate_limit import limiter
from app.core.security import (
    create_access_token,
    generate_reset_token,
    hash_password,
    hash_reset_token,
    verify_password,
)
from app.models.user import PasswordResetToken, RevokedToken, User, UserProfile
from app.schemas.auth import (
    LoginRequest,
    MessageResponse,
    PasswordResetConfirmRequest,
    PasswordResetRequest,
    PasswordResetResponse,
    RegisterRequest,
    TokenResponse,
)

router = APIRouter(prefix="/auth", tags=["auth"])


def _ensure_utc(dt: datetime) -> datetime:
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt


@router.post("/register", response_model=TokenResponse, status_code=status.HTTP_201_CREATED)
@limiter.limit(lambda: get_settings().RATE_LIMIT_AUTH)
def register(request: Request, body: RegisterRequest, db: Session = Depends(get_db)):
    normalized_email = body.email.strip().lower()
    normalized_username = body.username.strip().lower()

    existing = (
        db.query(User)
        .filter(
            or_(
                func.lower(User.email) == normalized_email,
                func.lower(User.username) == normalized_username,
            )
        )
        .first()
    )
    if existing:
        if existing.email.lower() == normalized_email:
            raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Email is already registered.")
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Username is already taken.")

    user = User(
        email=normalized_email,
        username=normalized_username,
        hashed_password=hash_password(body.password),
        onboarding_completed=False,
    )
    profile = UserProfile(
        user=user,
        display_name=(body.display_name or body.username).strip(),
        preferred_aesthetics=[],
        style_preferences={},
    )
    db.add(user)
    db.add(profile)
    db.commit()
    db.refresh(user)

    token, _ = create_access_token(user.id)
    return TokenResponse(access_token=token, onboarding_completed=user.onboarding_completed)


@router.post("/login", response_model=TokenResponse)
@limiter.limit(lambda: get_settings().RATE_LIMIT_AUTH)
def login(request: Request, body: LoginRequest, db: Session = Depends(get_db)):
    ident = body.identifier.strip().lower()
    user = (
        db.query(User)
        .filter(or_(func.lower(User.email) == ident, func.lower(User.username) == ident))
        .first()
    )
    if not user or not verify_password(body.password, user.hashed_password):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email/username or password.",
        )

    if not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Account is deactivated.",
        )

    token, _ = create_access_token(user.id)
    return TokenResponse(access_token=token, onboarding_completed=user.onboarding_completed)


@router.post("/logout", response_model=MessageResponse)
def logout(auth: AuthContext = Depends(get_auth_context), db: Session = Depends(get_db)):
    jti = auth.token_payload.get("jti")
    exp_ts = auth.token_payload.get("exp")
    if jti and db.get(RevokedToken, jti) is None:
        expires_at = (
            datetime.fromtimestamp(exp_ts, tz=timezone.utc)
            if exp_ts
            else datetime.now(timezone.utc) + timedelta(days=7)
        )
        db.add(RevokedToken(jti=jti, expires_at=expires_at))
        db.commit()
    return MessageResponse(message="Logged out successfully.")


@router.post("/password-reset/request", response_model=PasswordResetResponse)
@limiter.limit(lambda: get_settings().RATE_LIMIT_AUTH)
def request_password_reset(
    request: Request, body: PasswordResetRequest, db: Session = Depends(get_db)
):
    settings = get_settings()
    normalized_email = body.email.strip().lower()
    user = db.query(User).filter(func.lower(User.email) == normalized_email).first()

    dev_token: str | None = None
    if user and user.is_active:
        raw_token, token_hash = generate_reset_token()
        expires_at = datetime.now(timezone.utc) + timedelta(
            minutes=settings.RESET_TOKEN_EXPIRE_MINUTES
        )
        db.add(PasswordResetToken(user_id=user.id, token_hash=token_hash, expires_at=expires_at))
        db.commit()
        if settings.APP_ENV.lower() == "development":
            dev_token = raw_token

    return PasswordResetResponse(
        message="If an account matches that email, password reset instructions have been generated.",
        dev_reset_token=dev_token,
    )


@router.post("/password-reset/confirm", response_model=MessageResponse)
@limiter.limit(lambda: get_settings().RATE_LIMIT_AUTH)
def confirm_password_reset(
    request: Request, body: PasswordResetConfirmRequest, db: Session = Depends(get_db)
):
    token_hash = hash_reset_token(body.token.strip())
    reset_record = (
        db.query(PasswordResetToken)
        .filter(PasswordResetToken.token_hash == token_hash)
        .first()
    )
    if not reset_record or reset_record.used_at is not None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid or already-used password reset token.",
        )

    if _ensure_utc(reset_record.expires_at) < datetime.now(timezone.utc):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Password reset token has expired.",
        )

    user = db.get(User, reset_record.user_id)
    if not user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found.")

    user.hashed_password = hash_password(body.new_password)
    reset_record.used_at = datetime.now(timezone.utc)
    db.commit()
    return MessageResponse(message="Password updated successfully. You can now log in.")
