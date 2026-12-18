from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from slowapi import _rate_limit_exceeded_handler
from slowapi.errors import RateLimitExceeded

from app.api.routes import (
    auth,
    chat,
    community,
    drip_check,
    drip_duel,
    dripfluencer,
    fit_roulette,
    health,
    monetization,
    notifications,
    profile,
    wardrobe,
)
from app.core.config import get_settings
from app.core.logging import logger
from app.core.rate_limit import limiter


def create_app() -> FastAPI:
    settings = get_settings()
    settings.upload_path.mkdir(parents=True, exist_ok=True)

    app = FastAPI(
        title="DripCheck API",
        description="AI-powered fashion styling, outfit evaluation, wardrobe & community platform.",
        version="0.5.0",
    )

    app.state.limiter = limiter
    app.add_exception_handler(RateLimitExceeded, _rate_limit_exceeded_handler)

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins_list,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    app.mount("/uploads", StaticFiles(directory=str(settings.upload_path)), name="uploads")

    app.include_router(health.router, prefix="/api")
    app.include_router(auth.router, prefix="/api")
    app.include_router(profile.router, prefix="/api")
    app.include_router(drip_check.router, prefix="/api")
    app.include_router(wardrobe.router, prefix="/api")
    app.include_router(fit_roulette.router, prefix="/api")
    app.include_router(community.router, prefix="/api")
    app.include_router(drip_duel.router, prefix="/api")
    app.include_router(dripfluencer.router, prefix="/api")
    app.include_router(chat.router, prefix="/api")
    app.include_router(notifications.router, prefix="/api")
    app.include_router(monetization.router, prefix="/api")

    logger.info(
        "DripCheck API initialized (env=%s, ai_mode=%s, phase=phase_5_growth)",
        settings.APP_ENV,
        "openai_vision" if settings.has_openai_key else "demo_heuristic",
    )
    return app


app = create_app()
