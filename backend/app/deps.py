"""Dependencias de FastAPI: usuario actual y permisos por rol."""
from fastapi import Depends, HTTPException, Request
from sqlalchemy.orm import Session

from .database import get_db
from .models import ROLE_OWNER, ROLE_TRAINER, SessionToken, User
from .security import hash_token, utcnow

SESSION_COOKIE = "gympro_session"
SESSION_DAYS = 7


def get_current_user(request: Request, db: Session = Depends(get_db)) -> User:
    token = request.cookies.get(SESSION_COOKIE)
    if not token:
        raise HTTPException(status_code=401, detail="Inicia sesión para continuar")
    session = db.query(SessionToken).filter(SessionToken.token_hash == hash_token(token)).first()
    if session is None:
        raise HTTPException(status_code=401, detail="Tu sesión ya no es válida. Inicia sesión de nuevo.")
    if session.expires_at < utcnow():
        db.delete(session)
        db.commit()
        raise HTTPException(status_code=401, detail="Tu sesión venció. Inicia sesión de nuevo.")
    user = db.get(User, session.user_id)
    if user is None or not user.active:
        raise HTTPException(status_code=401, detail="Tu cuenta no está activa.")
    return user


def require_roles(*roles: str):
    def checker(user: User = Depends(get_current_user)) -> User:
        if user.role not in roles:
            raise HTTPException(status_code=403, detail="No tienes permiso para esta acción")
        return user

    return checker


# Administrador y entrenadores usan el panel; solo el administrador administra lo delicado.
require_staff = require_roles(ROLE_OWNER, ROLE_TRAINER)
require_owner = require_roles(ROLE_OWNER)
