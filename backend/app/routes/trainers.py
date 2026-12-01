from datetime import timedelta
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, Response
from pydantic import BaseModel, Field
from sqlalchemy import func
from sqlalchemy.orm import Session

from .. import audit
from ..database import get_db
from ..deps import require_owner, require_staff
from ..models import ROLE_OWNER, ROLE_TRAINER, Invitation, SessionToken, Shift, SwapRequest, TrainerProfile, User
from ..security import hash_token, new_token, utcnow

# Administrar (invitar, activar, especialidades, turnos) es solo del administrador.
# El equipo puede consultar la lista de entrenadores y los turnos.
router = APIRouter(prefix="/trainers", tags=["trainers"])

INVITE_DAYS = 7
SPECIALTIES = ("pesas", "crossfit", "pilates", "cardio", "spinning", "yoga", "funcional", "zumba")
AREAS = SPECIALTIES  # el área de un turno es una de las especialidades (pesas, yoga, spinning...)
BLOCKS = ("am", "pm")
WEEKDAYS = range(6)  # lunes a sábado
MAX_BLOCKS_PER_WEEK = 7  # 7 turnos de 6 h = 42 h
EMAIL_PATTERN = r"^[^@\s]+@[^@\s]+\.[^@\s]+$"


class InviteIn(BaseModel):
    email: str = Field(..., max_length=160, pattern=EMAIL_PATTERN)
    name: Optional[str] = Field(None, max_length=120)
    cedula: str = Field(..., pattern=r"^\d{3}$")  # últimos 3 dígitos de la cédula → usuario Trainer646


class TrainerPatch(BaseModel):
    active: Optional[bool] = None
    specialties: Optional[List[str]] = None


class ShiftIn(BaseModel):
    user_id: int
    weekday: int = Field(..., ge=0, le=5)
    block: str
    post: str


class ScheduleIn(BaseModel):
    shifts: List[ShiftIn] = Field(..., max_length=100)


def _specialties_of(db: Session, user_id: int) -> List[str]:
    profile = db.get(TrainerProfile, user_id)
    return [x for x in (profile.specialties.split(",") if profile else []) if x]


def _trainer_out(u: User, specialties: List[str]) -> dict:
    return {
        "id": u.id,
        "name": u.name,
        "email": u.email,
        "username": u.username,
        "active": u.active,
        "created_at": u.created_at.isoformat(),
        "specialties": specialties,
    }


def _invite_out(i: Invitation) -> dict:
    return {
        "id": i.id,
        "email": i.email,
        "name": i.name,
        "username": i.username,
        "created_at": i.created_at.isoformat(),
        "expires_at": i.expires_at.isoformat(),
        "expired": i.expires_at < utcnow(),
    }


@router.get("")
def list_trainers(user: User = Depends(require_staff), db: Session = Depends(get_db)):
    trainers = db.query(User).filter(User.role == ROLE_TRAINER).order_by(User.id.asc()).all()
    profiles = {p.user_id: [x for x in p.specialties.split(",") if x] for p in db.query(TrainerProfile).all()}
    is_owner = user.role == ROLE_OWNER
    pending = []
    if is_owner:  # las invitaciones solo las ve el administrador
        pending = (
            db.query(Invitation)
            .filter(Invitation.accepted_at.is_(None))
            .order_by(Invitation.id.desc())
            .all()
        )
    return {
        "trainers": [_trainer_out(t, profiles.get(t.id, [])) for t in trainers],
        "invitations": [_invite_out(i) for i in pending],
    }


def _shift_out(s: Shift) -> dict:
    return {"user_id": s.user_id, "weekday": s.weekday, "block": s.block, "post": s.post}


@router.get("/schedule")
def get_schedule(user: User = Depends(require_staff), db: Session = Depends(get_db)):
    """Turnos de la semana (los puede consultar todo el personal)."""
    shifts = db.query(Shift).order_by(Shift.weekday, Shift.block, Shift.post).all()
    return {"shifts": [_shift_out(s) for s in shifts]}


@router.put("/schedule")
def put_schedule(payload: ScheduleIn, owner: User = Depends(require_owner), db: Session = Depends(get_db)):
    """Reemplaza todos los turnos. Valida zonas, bloques, choques y el máximo de 42 h semanales."""
    active_ids = {
        u.id for u in db.query(User).filter(User.role == ROLE_TRAINER, User.active.is_(True)).all()
    }
    slots, busy, per_trainer = set(), set(), {}
    for sh in payload.shifts:
        if sh.block not in BLOCKS or sh.post not in AREAS:
            raise HTTPException(status_code=422, detail="Turno no válido.")
        if sh.user_id not in active_ids:
            raise HTTPException(status_code=422, detail="Solo puedes asignar entrenadores activos.")
        slot = (sh.weekday, sh.block, sh.post)
        if slot in slots:
            raise HTTPException(status_code=422, detail="Esa área ya tiene entrenador en ese turno.")
        if (sh.user_id, sh.weekday, sh.block) in busy:
            raise HTTPException(status_code=422, detail="Un entrenador no puede estar en dos áreas a la vez.")
        slots.add(slot)
        busy.add((sh.user_id, sh.weekday, sh.block))
        per_trainer[sh.user_id] = per_trainer.get(sh.user_id, 0) + 1
        if per_trainer[sh.user_id] > MAX_BLOCKS_PER_WEEK:
            raise HTTPException(status_code=422, detail="Un entrenador no puede superar 42 horas a la semana.")
    db.query(Shift).delete()
    db.add_all(Shift(user_id=s.user_id, weekday=s.weekday, block=s.block, post=s.post) for s in payload.shifts)
    audit.record(db, owner, "horario.guardar", f"{len(payload.shifts)} turnos")
    db.commit()
    return get_schedule(owner, db)


@router.post("/invitations", status_code=201)
def invite_trainer(payload: InviteIn, owner: User = Depends(require_owner), db: Session = Depends(get_db)):
    email = payload.email.strip().lower()
    if db.query(User).filter(User.email == email).first():
        raise HTTPException(status_code=409, detail="Ya existe una cuenta con ese correo.")
    username = f"Trainer{payload.cedula}"
    if db.query(User).filter(func.lower(User.username) == username.lower()).first():
        raise HTTPException(
            status_code=409,
            detail=f"Ya existe el usuario {username}. Usa otros tres dígitos de la cédula.",
        )
    # Una sola invitación pendiente por correo: la nueva reemplaza a la anterior.
    db.query(Invitation).filter(Invitation.email == email, Invitation.accepted_at.is_(None)).delete()
    if (
        db.query(Invitation)
        .filter(func.lower(Invitation.username) == username.lower(), Invitation.accepted_at.is_(None))
        .first()
    ):
        raise HTTPException(
            status_code=409,
            detail=f"Ya hay una invitación pendiente para {username}. Usa otros tres dígitos de la cédula.",
        )
    token = new_token()
    invite = Invitation(
        email=email,
        name=(payload.name or "").strip() or None,
        username=username,
        role=ROLE_TRAINER,
        token_hash=hash_token(token),
        invited_by=owner.id,
        expires_at=utcnow() + timedelta(days=INVITE_DAYS),
    )
    db.add(invite)
    audit.record(db, owner, "entrenador.invitar", f"{email} → {username}")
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
    audit.record(db, owner, "entrenador.revocar", invite.email)
    db.delete(invite)
    db.commit()
    return Response(status_code=204)


@router.patch("/{trainer_id}")
def update_trainer(
    trainer_id: int, payload: TrainerPatch, owner: User = Depends(require_owner), db: Session = Depends(get_db)
):
    trainer = db.query(User).filter(User.id == trainer_id, User.role == ROLE_TRAINER).first()
    if trainer is None:
        raise HTTPException(status_code=404, detail="Entrenador no encontrado")
    if payload.active is not None:
        trainer.active = payload.active
        if not payload.active:
            # Al desactivarlo se cierran sus sesiones y se liberan sus turnos.
            db.query(SessionToken).filter(SessionToken.user_id == trainer.id).delete()
            db.query(Shift).filter(Shift.user_id == trainer.id).delete()
            # Sus cambios de turno abiertos se cancelan (si cubría a alguien, ese turno vuelve a su dueño).
            db.query(SwapRequest).filter(
                SwapRequest.status.in_(("pending", "approved")),
                (SwapRequest.requester_id == trainer.id) | (SwapRequest.cover_id == trainer.id),
            ).update({"status": "cancelled"}, synchronize_session=False)
    if payload.specialties is not None:
        wanted = []
        for item in payload.specialties:
            key = item.strip().lower()
            if key not in SPECIALTIES:
                raise HTTPException(status_code=422, detail=f"Especialidad no válida: {item}")
            if key not in wanted:
                wanted.append(key)
        profile = db.get(TrainerProfile, trainer.id)
        if profile is None:
            db.add(TrainerProfile(user_id=trainer.id, specialties=",".join(wanted)))
        else:
            profile.specialties = ",".join(wanted)
        audit.record(db, owner, "entrenador.especialidades", f"{trainer.name}: {', '.join(wanted) or 'ninguna'}")
    if payload.active is not None:
        audit.record(db, owner, "entrenador.activar" if payload.active else "entrenador.desactivar", trainer.name)
    db.commit()
    db.refresh(trainer)
    return _trainer_out(trainer, _specialties_of(db, trainer.id))
