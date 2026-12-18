from typing import Any

from sqlalchemy.orm import Session

from app.models.growth import Notification


def create_notification(
    db: Session,
    *,
    user_id: str,
    kind: str,
    payload: dict[str, Any],
) -> Notification:
    note = Notification(
        user_id=user_id,
        kind=kind,
        payload=payload,
        is_read=False,
    )
    db.add(note)
    return note
