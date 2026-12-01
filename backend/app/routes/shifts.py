"""Reemplazos de turno y horas trabajadas."""
from datetime import date, datetime, timedelta
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from .. import audit
from ..billing import GYM_TZ, today_local
from ..database import get_db
from ..deps import require_owner, require_staff
from ..models import ROLE_OWNER, ROLE_TRAINER, Shift, SwapRequest, User
from ..schedule import (
    HOURS_PER_BLOCK, MAX_BLOCKS_PER_WEEK, blocks_by_user, effective_slots, is_busy, week_blocks, week_bounds,
)
from ..security import utcnow

router = APIRouter(prefix="/shifts", tags=["shifts"])

MAX_DAYS_AHEAD = 30
BLOCK_END_HOUR = {"am": 12, "pm": 18}


class SwapIn(BaseModel):
    date: str
    block: str
    post: str
    cover_id: Optional[int] = None
    reason: Optional[str] = Field(None, max_length=200)


class SwapDecision(BaseModel):
    action: str  # approve | reject | cancel
    cover_id: Optional[int] = None


def _user_name(db: Session, uid: Optional[int]) -> Optional[str]:
    u = db.get(User, uid) if uid else None
    return u.name if u else None


def _swap_out(db: Session, s: SwapRequest) -> dict:
    return {
        "id": s.id, "requester_id": s.requester_id, "requester": _user_name(db, s.requester_id) or "(eliminado)",
        "date": s.class_date, "block": s.block, "post": s.post,
        "cover_id": s.cover_id, "cover": _user_name(db, s.cover_id),
        "reason": s.reason, "status": s.status,
        "created_at": s.created_at.strftime("%d/%m/%Y"),
    }


def _check_cover(db: Session, cover_id: int, requester_id: int, d: date, block: str) -> User:
    cover = db.query(User).filter(User.id == cover_id, User.role == ROLE_TRAINER).first()
    if cover is None or not cover.active:
        raise HTTPException(status_code=422, detail="El reemplazo debe ser un entrenador activo")
    if cover.id == requester_id:
        raise HTTPException(status_code=422, detail="No puedes ser tu propio reemplazo")
    if is_busy(db, cover.id, d, block):
        raise HTTPException(status_code=409, detail=f"{cover.name} ya tiene turno ese día en ese horario")
    if week_blocks(db, cover.id, d) + 1 > MAX_BLOCKS_PER_WEEK:
        raise HTTPException(status_code=409, detail=f"{cover.name} pasaría de {MAX_BLOCKS_PER_WEEK} turnos (42 h) esa semana")
    return cover


@router.get("/swaps")
def list_swaps(user: User = Depends(require_staff), db: Session = Depends(get_db)):
    q = db.query(SwapRequest)
    if user.role != ROLE_OWNER:  # el entrenador ve solo lo suyo y donde lo proponen como reemplazo
        q = q.filter((SwapRequest.requester_id == user.id) | (SwapRequest.cover_id == user.id))
    rows = q.order_by(SwapRequest.class_date.desc(), SwapRequest.id.desc()).limit(100).all()
    return [_swap_out(db, s) for s in rows]


@router.post("/swaps", status_code=201)
def request_swap(payload: SwapIn, user: User = Depends(require_staff), db: Session = Depends(get_db)):
    if user.role != ROLE_TRAINER:
        raise HTTPException(status_code=403, detail="Solo un entrenador pide cambios de sus propios turnos")
    try:
        d = date.fromisoformat(payload.date)
    except ValueError:
        raise HTTPException(status_code=422, detail="Fecha no válida")
    today = today_local()
    if d < today or d > today + timedelta(days=MAX_DAYS_AHEAD):
        raise HTTPException(status_code=422, detail=f"Solo se piden cambios de hoy a {MAX_DAYS_AHEAD} días")
    if d == today and datetime.now(GYM_TZ).hour >= BLOCK_END_HOUR.get(payload.block, 0):
        raise HTTPException(status_code=409, detail="Ese turno ya terminó")
    mine = db.query(Shift).filter(
        Shift.user_id == user.id, Shift.weekday == d.weekday(), Shift.block == payload.block, Shift.post == payload.post,
    ).first()
    if mine is None:
        raise HTTPException(status_code=404, detail="Ese no es uno de tus turnos")
    open_req = db.query(SwapRequest).filter(
        SwapRequest.class_date == d.isoformat(), SwapRequest.block == payload.block, SwapRequest.post == payload.post,
        SwapRequest.status.in_(("pending", "approved")),
    ).first()
    if open_req is not None:
        raise HTTPException(status_code=409, detail="Ese turno ya tiene un cambio pedido o aprobado")
    if payload.cover_id is not None:
        _check_cover(db, payload.cover_id, user.id, d, payload.block)
    swap = SwapRequest(requester_id=user.id, class_date=d.isoformat(), block=payload.block, post=payload.post,
                       cover_id=payload.cover_id, reason=(payload.reason or "").strip() or None)
    db.add(swap)
    db.commit()
    db.refresh(swap)
    return _swap_out(db, swap)


@router.patch("/swaps/{swap_id}")
def decide_swap(swap_id: int, payload: SwapDecision, user: User = Depends(require_staff), db: Session = Depends(get_db)):
    swap = db.get(SwapRequest, swap_id)
    if swap is None:
        raise HTTPException(status_code=404, detail="Solicitud no encontrada")
    if payload.action not in ("approve", "reject", "cancel"):
        raise HTTPException(status_code=422, detail="Acción no válida")
    if payload.action == "cancel":
        if user.id != swap.requester_id and user.role != ROLE_OWNER:
            raise HTTPException(status_code=403, detail="No tienes permiso para esta acción")
        if swap.status not in ("pending", "approved"):
            raise HTTPException(status_code=409, detail="Esta solicitud ya está cerrada")
        swap.status = "cancelled"
    else:
        if user.role != ROLE_OWNER:
            raise HTTPException(status_code=403, detail="No tienes permiso para esta acción")
        if swap.status != "pending":
            raise HTTPException(status_code=409, detail="Esta solicitud ya fue decidida")
        if payload.action == "reject":
            swap.status = "rejected"
        else:
            d = date.fromisoformat(swap.class_date)
            if d < today_local():
                raise HTTPException(status_code=409, detail="Ese turno ya pasó")
            owns = db.query(Shift).filter(
                Shift.user_id == swap.requester_id, Shift.weekday == d.weekday(), Shift.block == swap.block, Shift.post == swap.post,
            ).first()
            if owns is None:
                raise HTTPException(status_code=409, detail="Ese turno ya no es de quien lo pidió (cambió el horario)")
            cover_id = payload.cover_id or swap.cover_id
            if not cover_id:
                raise HTTPException(status_code=422, detail="Elige quién cubre el turno")
            _check_cover(db, cover_id, swap.requester_id, d, swap.block)
            swap.cover_id = cover_id
            swap.status = "approved"
        swap.decided_by = user.id
        swap.decided_at = utcnow()
    audit.record(db, user, "turno." + {"approve": "aprobar", "reject": "rechazar", "cancel": "cancelar"}[payload.action],
                 f"{_user_name(db, swap.requester_id)} · {swap.class_date} {swap.block} {swap.post}" + (f" → {_user_name(db, swap.cover_id)}" if swap.cover_id else ""))
    db.commit()
    db.refresh(swap)
    return _swap_out(db, swap)


@router.get("/hours")
def hours(user: User = Depends(require_staff), db: Session = Depends(get_db)):
    """Turnos y horas por entrenador: esta semana (programados) y el mes hasta hoy (cumplidos)."""
    today = today_local()
    monday, saturday = week_bounds(today)
    week = blocks_by_user(effective_slots(db, monday, saturday))
    month_start = today.replace(day=1)
    done = [s for s in effective_slots(db, month_start, today)
            if s[0] < today or datetime.now(GYM_TZ).hour >= BLOCK_END_HOUR[s[1]]]
    month = blocks_by_user(done)
    q = db.query(User).filter(User.role == ROLE_TRAINER, User.active.is_(True))
    if user.role != ROLE_OWNER:
        q = q.filter(User.id == user.id)
    rows = []
    for t in q.order_by(User.name).all():
        wb, mb = week.get(t.id, 0), month.get(t.id, 0)
        rows.append({"user_id": t.id, "name": t.name, "week_blocks": wb, "week_hours": wb * HOURS_PER_BLOCK,
                     "month_blocks": mb, "month_hours": mb * HOURS_PER_BLOCK})
    return {"week_start": monday.isoformat(), "max_week_hours": MAX_BLOCKS_PER_WEEK * HOURS_PER_BLOCK, "trainers": rows}
