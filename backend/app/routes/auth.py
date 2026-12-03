import threading

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from pydantic import BaseModel, Field
from sqlalchemy import func
from sqlalchemy.orm import Session

from .. import ratelimit
from .. import audit
from ..database import get_db
from ..deps import SESSION_COOKIE, SESSION_DAYS, get_current_user
from ..models import ROLE_OWNER, ROLE_TRAINER, Invitation, SessionToken, User
from ..security import (
    hash_password,
    hash_token,
    new_token,
    password_problem,
    utcnow,
    verify_dummy,
    verify_password,
)
from datetime import timedelta

router = APIRouter(prefix="/auth", tags=["auth"])

EMAIL_PATTERN = r"^[^@\s]+@[^@\s]+\.[^@\s]+$"
_setup_lock = threading.Lock()


class LoginIn(BaseModel):
    # Administrador: su correo. Entrenador: su usuario (Trainer + 3 dígitos de la cédula).
    identifier: str = Field(..., min_length=1, max_length=160)
    password: str = Field(..., min_length=1, max_length=200)


class SetupIn(BaseModel):
    name: str = Field(..., min_length=1, max_length=120)
    email: str = Field(..., max_length=160, pattern=EMAIL_PATTERN)
    password: str = Field(..., min_length=1, max_length=200)


class AcceptIn(BaseModel):
    token: str = Field(..., min_length=10, max_length=200)
    name: str = Field(..., min_length=1, max_length=120)
    password: str = Field(..., min_length=1, max_length=200)


class VerifyIn(BaseModel):
    password: str = Field(..., min_length=1, max_length=200)


class ProfileIn(BaseModel):
    name: str = Field(..., min_length=1, max_length=120)


class PasswordChangeIn(BaseModel):
    current_password: str = Field(..., min_length=1, max_length=200)
    new_password: str = Field(..., min_length=1, max_length=200)


def _client(request: Request) -> str:
    return request.client.host if request.client else "unknown"


def _user_out(user: User) -> dict:
    return {"id": user.id, "name": user.name, "email": user.email, "username": user.username, "role": user.role}


def _start_session(response: Response, request: Request, db: Session, user: User) -> None:
    token = new_token()
    db.add(
        SessionToken(
            token_hash=hash_token(token),
            user_id=user.id,
            expires_at=utcnow() + timedelta(days=SESSION_DAYS),
        )
    )
    db.commit()
    forwarded = request.headers.get("x-forwarded-proto", "").split(",")[0].strip()
    secure = request.url.scheme == "https" or forwarded == "https"
    response.set_cookie(
        SESSION_COOKIE,
        token,
        max_age=SESSION_DAYS * 86400,
        httponly=True,   # el JavaScript de la página no puede leer la cookie
        samesite="lax",  # no se envía en peticiones POST desde otros sitios
        secure=secure,
        path="/",
    )


@router.get("/status")
def auth_status(db: Session = Depends(get_db)):
    """Indica si falta crear la cuenta del administrador (primer uso del sistema)."""
    return {"needs_setup": db.query(User).count() == 0}


@router.post("/setup")
def setup_owner(payload: SetupIn, request: Request, response: Response, db: Session = Depends(get_db)):
    """Crea la cuenta del administrador. Solo funciona mientras no exista ningún usuario."""
    ratelimit.check(f"setup:{_client(request)}", 10, 60)
    problem = password_problem(payload.password)
    if problem:
        raise HTTPException(status_code=422, detail=problem)
    with _setup_lock:
        if db.query(User).count() > 0:
            raise HTTPException(
                status_code=403,
                detail="Este gimnasio ya tiene un administrador. Pide una invitación para unirte.",
            )
        user = User(
            name=payload.name.strip(),
            email=payload.email.strip().lower(),
            password_hash=hash_password(payload.password),
            role=ROLE_OWNER,
        )
        db.add(user)
        db.commit()
        db.refresh(user)
    _start_session(response, request, db, user)
    return _user_out(user)


@router.post("/login")
def login(payload: LoginIn, request: Request, response: Response, db: Session = Depends(get_db)):
    ident = payload.identifier.strip().lower()
    ratelimit.check(f"login-ip:{_client(request)}", 20, 60)
    ratelimit.check(f"login-id:{ident}", 5, 60)
    if "@" in ident:  # el correo es solo para el administrador
        user = db.query(User).filter(User.email == ident, User.role == ROLE_OWNER).first()
    else:             # el usuario "TrainerNNN" es solo para entrenadores
        user = db.query(User).filter(func.lower(User.username) == ident, User.role == ROLE_TRAINER).first()
    if user is None or not user.active:
        verify_dummy(payload.password)  # mismo tiempo de respuesta exista o no la cuenta
        raise HTTPException(status_code=401, detail="Usuario o contraseña incorrectos")
    if not verify_password(payload.password, user.password_hash):
        raise HTTPException(status_code=401, detail="Usuario o contraseña incorrectos")
    ratelimit.reset(f"login-id:{ident}")
    _start_session(response, request, db, user)
    return _user_out(user)


@router.post("/logout")
def logout(request: Request, response: Response, db: Session = Depends(get_db)):
    token = request.cookies.get(SESSION_COOKIE)
    if token:
        db.query(SessionToken).filter(SessionToken.token_hash == hash_token(token)).delete()
        db.commit()
    response.delete_cookie(SESSION_COOKIE, path="/")
    return {"ok": True}


@router.get("/me")
def me(user: User = Depends(get_current_user)):
    return _user_out(user)


@router.patch("/me")
def update_me(payload: ProfileIn, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Cambia el nombre visible de la cuenta (el correo y el usuario no se editan aquí)."""
    name = payload.name.strip()
    if not name:
        raise HTTPException(status_code=422, detail="El nombre no puede estar vacío.")
    if name != user.name:
        old = user.name
        user.name = name
        audit.record(db, user, "perfil.editar", f"{old} → {name}")
        db.commit()
        db.refresh(user)
    return _user_out(user)


@router.post("/password")
def change_password(payload: PasswordChangeIn, request: Request, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Cambia la contraseña de quien tiene la sesión abierta.

    Pide la contraseña actual (403 si es incorrecta), exige que la nueva cumpla las reglas y sea
    distinta, y cierra todas las demás sesiones de la cuenta; la actual sigue abierta.
    """
    ratelimit.check(f"password:{user.id}", 5, 60)
    if not verify_password(payload.current_password, user.password_hash):
        raise HTTPException(status_code=403, detail="La contraseña actual es incorrecta")
    problem = password_problem(payload.new_password)
    if problem:
        raise HTTPException(status_code=422, detail=problem)
    if payload.new_password == payload.current_password:
        raise HTTPException(status_code=422, detail="La nueva contraseña debe ser distinta de la actual.")
    user.password_hash = hash_password(payload.new_password)
    current = request.cookies.get(SESSION_COOKIE)
    keep = hash_token(current) if current else ""
    db.query(SessionToken).filter(SessionToken.user_id == user.id, SessionToken.token_hash != keep).delete()
    audit.record(db, user, "cuenta.password", "Cambió su contraseña")
    db.commit()
    ratelimit.reset(f"password:{user.id}")
    return {"ok": True}


@router.post("/verify")
def verify_password_again(payload: VerifyIn, user: User = Depends(get_current_user)):
    """Confirma la contraseña de quien tiene la sesión abierta (para acciones sensibles).

    Responde 403 (no 401) si es incorrecta, para no confundirlo con una sesión vencida.
    """
    ratelimit.check(f"verify:{user.id}", 5, 60)
    if not verify_password(payload.password, user.password_hash):
        raise HTTPException(status_code=403, detail="Contraseña incorrecta")
    ratelimit.reset(f"verify:{user.id}")
    return {"ok": True}


@router.post("/accept-invite")
def accept_invite(payload: AcceptIn, request: Request, response: Response, db: Session = Depends(get_db)):
    """Crea la cuenta de un entrenador a partir de una invitación válida (de un solo uso)."""
    ratelimit.check(f"accept:{_client(request)}", 10, 60)
    problem = password_problem(payload.password)
    if problem:
        raise HTTPException(status_code=422, detail=problem)
    invite = (
        db.query(Invitation)
        .filter(Invitation.token_hash == hash_token(payload.token.strip()))
        .first()
    )
    if invite is None or invite.accepted_at is not None or invite.expires_at < utcnow():
        raise HTTPException(status_code=400, detail="La invitación no es válida o ya venció.")
    if not invite.username:
        raise HTTPException(status_code=400, detail="Esta invitación es antigua: pide una nueva al administrador.")
    if db.query(User).filter(User.email == invite.email).first():
        raise HTTPException(status_code=409, detail="Ya existe una cuenta con ese correo.")
    if db.query(User).filter(func.lower(User.username) == invite.username.lower()).first():
        raise HTTPException(status_code=409, detail="Ese usuario ya está en uso. Pide una nueva invitación.")
    user = User(
        name=payload.name.strip(),
        email=invite.email,
        username=invite.username,
        password_hash=hash_password(payload.password),
        role=invite.role,
    )
    invite.accepted_at = utcnow()
    db.add(user)
    db.commit()
    db.refresh(user)
    _start_session(response, request, db, user)
    return _user_out(user)
