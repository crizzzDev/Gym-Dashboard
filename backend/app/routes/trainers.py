from datetime import timedelta
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, Response
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from ..database import get_db
from ..deps import require_owner
from ..models import ROLE_TRAINER, Invitation, SessionToken, User
from ..security import hash_token, new_token, utcnow

# Todo este módulo es solo para el dueño.
router = APIRouter(prefix="/trainers", tags=["trainers"])

INVITE_DAYS = 7
EMAIL_PATTERN = r"^[^@\s]+@[^@\s]+\.[^@\s]+$"


class InviteIn(BaseModel):
    email: str = Field(..., max_length=160, pattern=EMAIL_PATTERN)
    name: Optional[str] = Field(None, max_length=120)


class ActiveIn(BaseModel):
    active: bool


def _trainer_out(u: User) -> dict:
    return {
        "id": u.id,
        "name": u.name,
        "email": u.email,
        "active": u.active,
        "created_at": u.created_at.isoformat(),
    }


def _invite_out(i: Invitation) -> dict:
    return {
        "id": i.id,
        "email": i.email,
        "name": i.name,
        "created_at": i.created_at.isoformat(),
        "expires_at": i.expires_at.isoformat(),
        "expired": i.expires_at < utcnow(),
    }


@router.get("")
def list_trainers(owner: User = Depends(require_owner), db: Session = Depends(get_db)):
    trainers = db.query(User).filter(User.role == ROLE_TRAINER).order_by(User.id.asc()).all()
    pending = (
        db.query(Invitation)
        .filter(Invitation.accepted_at.is_(None))
        .order_by(Invitation.id.desc())
        .all()
    )
    return {"trainers": [_trainer_out(t) for t in trainers], "invitations": [_invite_out(i) for i in pending]}


@router.post("/invitations", status_code=201)
def invite_trainer(payload: InviteIn, owner: User = Depends(require_owner), db: Session = Depends(get_db)):
    email = payload.email.strip().lower()
    if db.query(User).filter(User.email == email).first():
        raise HTTPException(status_code=409, detail="Ya existe una cuenta con ese correo.")
    # Una sola invitación pendiente por correo: la nueva reemplaza a la anterior.
    db.query(Invitation).filter(Invitation.email == email, Invitation.accepted_at.is_(None)).delete()
    token = new_token()
    invite = Invitation(
        email=email,
        name=(payload.name or "").strip() or None,
        role=ROLE_TRAINER,
        token_hash=hash_token(token),
        invited_by=owner.id,
        expires_at=utcnow() + timedelta(days=INVITE_DAYS),
    )
    db.add(invite)
    db.commit()
    db.refresh(invite)
    # El token solo se devuelve aquí, una vez; en la base de datos queda únicamente su hash.
    return {**_invite_out(invite), "token": token}


@router.delete("/invitations/{invitation_id}", status_code=204)
def revoke_invitation(invitation_id: int, owner: User = Depends(require_owner), db: Session = Depends(get_db)):
    invite = (
        db.query(Invitation)
        .filter(Invitation.id == invitation_id, Invitation.accepted_at.is_(None))
        .first()
    )
    if invite is None:
        raise HTTPException(status_code=404, detail="Invitación no encontrada")
    db.delete(invite)
    db.commit()
    return Response(status_code=204)


@router.patch("/{trainer_id}")
def set_trainer_active(
    trainer_id: int, payload: ActiveIn, owner: User = Depends(require_owner), db: Session = Depends(get_db)
):
    trainer = db.query(User).filter(User.id == trainer_id, User.role == ROLE_TRAINER).first()
    if trainer is None:
        raise HTTPException(status_code=404, detail="Entrenador no encontrado")
    trainer.active = payload.active
    if not payload.active:
        # Al desactivarlo se cierran todas sus sesiones abiertas.
        db.query(SessionToken).filter(SessionToken.user_id == trainer.id).delete()
    db.commit()
    db.refresh(trainer)
    return _trainer_out(trainer)
