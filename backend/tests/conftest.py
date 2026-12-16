import io
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from PIL import Image
from sqlalchemy import create_engine, event
from sqlalchemy.orm import sessionmaker

from app.core.config import get_settings
from app.core.database import Base, get_db
from app.main import app


@pytest.fixture()
def test_env(tmp_path: Path, monkeypatch):
    db_file = tmp_path / "test_dripcheck.db"
    upload_dir = tmp_path / "uploads"
    upload_dir.mkdir(parents=True, exist_ok=True)

    monkeypatch.setenv("DATABASE_URL", f"sqlite:///{db_file}")
    monkeypatch.setenv("UPLOAD_DIR", str(upload_dir))
    monkeypatch.setenv("SECRET_KEY", "test-secret-key-for-dripcheck-unit-tests")
    monkeypatch.setenv("APP_ENV", "development")
    monkeypatch.setenv("OPENAI_API_KEY", "")
    monkeypatch.setenv("ALLOW_DEMO_AI_FALLBACK", "true")
    monkeypatch.setenv("RATE_LIMIT_AUTH", "1000/minute")
    monkeypatch.setenv("RATE_LIMIT_ANALYZE", "1000/hour")

    get_settings.cache_clear()

    engine = create_engine(f"sqlite:///{db_file}", connect_args={"check_same_thread": False})

    @event.listens_for(engine, "connect")
    def _set_sqlite_pragma(dbapi_connection, _connection_record):
        cursor = dbapi_connection.cursor()
        cursor.execute("PRAGMA foreign_keys=ON")
        cursor.close()

    TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
    Base.metadata.create_all(bind=engine)

    def override_get_db():
        db = TestingSessionLocal()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override_get_db
    with TestClient(app) as client:
        yield client, upload_dir

    app.dependency_overrides.clear()
    engine.dispose()
    get_settings.cache_clear()


def make_test_image_bytes(width: int = 400, height: int = 720, upper_rgb=(30, 30, 30), lower_rgb=(210, 210, 200)) -> bytes:
    img = Image.new("RGB", (width, height), upper_rgb)
    for y in range(height // 2, height):
        for x in range(width):
            img.putpixel((x, y), lower_rgb)
    buf = io.BytesIO()
    img.save(buf, format="JPEG", quality=85)
    return buf.getvalue()
