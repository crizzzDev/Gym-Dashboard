"""Registro de cambios importantes. Se llama antes del commit de la operación para que queden juntos."""
from sqlalchemy.orm import Session

from .models import AuditLog, User


def record(db: Session, user: User, action: str, detail: str = "") -> None:
    db.add(AuditLog(user_id=user.id, user_name=user.name, action=action[:40], detail=(detail or "")[:300]))
