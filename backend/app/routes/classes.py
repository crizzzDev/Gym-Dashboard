"""Reservas de clases con cupo y lista de espera.

Una clase es un turno de entrenador en un área con cupo (todas menos pesas, que es libre):
fecha + bloque (mañana/tarde) + área. El instructor sale del horario de turnos.
"""
from datetime import date, datetime, timedelta
from typing import Dict, List, Optional, Tuple

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel
from sqlalchemy.orm import Session

from ..billing import membership_state, today_local, GYM_TZ
from ..database import get_db
from ..deps import require_staff
from ..models import Member, Reservation, Shift, User
from ..schedule import effective_slots

router = APIRouter(prefix="/classes", tags=["classes"])

# Cupo por clase. Pesas no se reserva (uso libre).
CAPACITY = {"crossfit": 12, "pilates": 10, "yoga": 15, "cardio": 20, "spinning": 15, "funcional": 15, "zumba": 25}
BLOCKS = ("am", "pm")
BLOCK_END_HOUR = {"am": 12, "pm": 18}
MAX_DAYS_AHEAD = 14


class ReservationIn(BaseModel):
    member_id: int
    date: str
    block: str
    area: str


def _parse_date(raw: str) -> date:
    try:
        return date.fromisoformat(raw)
    except ValueError:
        raise HTTPException(status_code=422, detail="Fecha no válida")


def _shift_for(db: Session, d: date, block: str, area: str) -> Optional[Shift]:
    return db.query(Shift).filter(Shift.weekday == d.weekday(), Shift.block == block, Shift.post == area).first()


def _brief(r: Reservation, m: Optional[Member], position: Optional[int] = None) -> dict:
    return {
        "id": r.id, "member_id": r.member_id, "status": r.status, "position": position,
        "name": m.name if m else "(miembro eliminado)", "initials": m.initials if m else "?",
        "color": m.color if m else "#64748b",
    }


@router.get("")
def list_classes(days: int = Query(7, ge=1, le=MAX_DAYS_AHEAD), db: Session = Depends(get_db), _user: User = Depends(require_staff)):
    today = today_local()
    dates = [today + timedelta(days=i) for i in range(days)]
    dates = [d for d in dates if d.weekday() < 6]  # el gimnasio no abre los domingos
    # Horario efectivo: incluye los reemplazos aprobados (quien da la clase ese día).
    slots = [s for s in effective_slots(db, dates[0], dates[-1]) if s[2] in CAPACITY] if dates else []
    names = {u.id: u.name for u in db.query(User).filter(User.id.in_({s[3] for s in slots})).all()} if slots else {}
    iso = [d.isoformat() for d in dates]
    rows = db.query(Reservation).filter(Reservation.class_date.in_(iso)).order_by(Reservation.id).all() if iso else []
    members = {m.id: m for m in db.query(Member).filter(Member.id.in_({r.member_id for r in rows})).all()} if rows else {}
    grouped: Dict[Tuple[str, str, str], List[Reservation]] = {}
    for r in rows:
        grouped.setdefault((r.class_date, r.block, r.area), []).append(r)
    now_h = datetime.now(GYM_TZ).hour
    out = []
    for d, sh_block, sh_post, sh_user in slots:
        res = grouped.get((d.isoformat(), sh_block, sh_post), [])
        confirmed = [r for r in res if r.status == "confirmed"]
        wait = [r for r in res if r.status == "waitlist"]
        people = [_brief(r, members.get(r.member_id)) for r in confirmed]
        people += [_brief(r, members.get(r.member_id), i + 1) for i, r in enumerate(wait)]
        out.append({
            "date": d.isoformat(), "weekday": d.weekday(), "block": sh_block, "area": sh_post,
            "instructor": names.get(sh_user), "capacity": CAPACITY[sh_post],
            "confirmed": len(confirmed), "waitlist": len(wait), "people": people,
            "finished": d == today and now_h >= BLOCK_END_HOUR[sh_block],
        })
    out.sort(key=lambda c: (c["date"], BLOCKS.index(c["block"]), c["area"]))
    return out


@router.post("/reservations", status_code=201)
def reserve(payload: ReservationIn, db: Session = Depends(get_db), user: User = Depends(require_staff)):
    d = _parse_date(payload.date)
    today = today_local()
    if payload.block not in BLOCKS or payload.area not in CAPACITY:
        raise HTTPException(status_code=422, detail="Clase no válida")
    if d < today or d > today + timedelta(days=MAX_DAYS_AHEAD):
        raise HTTPException(status_code=422, detail=f"Solo se reserva de hoy a {MAX_DAYS_AHEAD} días")
    if d == today and datetime.now(GYM_TZ).hour >= BLOCK_END_HOUR[payload.block]:
        raise HTTPException(status_code=409, detail="Esa clase ya terminó")
    if _shift_for(db, d, payload.block, payload.area) is None:
        raise HTTPException(status_code=404, detail="Esa clase no se dicta ese día")
    member = db.get(Member, payload.member_id)
    if member is None:
        raise HTTPException(status_code=404, detail="Miembro no encontrado")
    if not member.active:
        raise HTTPException(status_code=409, detail=f"{member.name} está inactivo")
    state, _ = membership_state(member.paid_until, d)
    if state in ("vencida", "sin_pago"):
        raise HTTPException(status_code=409, detail=f"La membresía de {member.name} no cubre esa fecha. Registra su pago primero.")
    iso = d.isoformat()
    mine = db.query(Reservation).filter(Reservation.member_id == member.id, Reservation.class_date == iso, Reservation.block == payload.block).first()
    if mine is not None:
        same = mine.area == payload.area
        raise HTTPException(status_code=409, detail=f"{member.name} ya " + ("está en esa clase" if same else "tiene otra clase en ese turno"))
    taken = db.query(Reservation).filter(
        Reservation.class_date == iso, Reservation.block == payload.block, Reservation.area == payload.area,
        Reservation.status == "confirmed",
    ).count()
    status = "confirmed" if taken < CAPACITY[payload.area] else "waitlist"
    res = Reservation(member_id=member.id, class_date=iso, block=payload.block, area=payload.area, status=status, by_user_id=user.id)
    db.add(res)
    db.commit()
    db.refresh(res)
    return {"id": res.id, "status": status, "member": member.name}


@router.delete("/reservations/{reservation_id}")
def cancel(reservation_id: int, db: Session = Depends(get_db), _user: User = Depends(require_staff)):
    res = db.get(Reservation, reservation_id)
    if res is None:
        raise HTTPException(status_code=404, detail="Reserva no encontrada")
    was_confirmed = res.status == "confirmed"
    key = (res.class_date, res.block, res.area)
    db.delete(res)
    db.flush()
    promoted = None
    if was_confirmed:  # el primero de la lista de espera sube a confirmado
        for nxt in db.query(Reservation).filter(
            Reservation.class_date == key[0], Reservation.block == key[1], Reservation.area == key[2],
            Reservation.status == "waitlist",
        ).order_by(Reservation.id).all():
            m = db.get(Member, nxt.member_id)
            if m is not None and m.active:
                nxt.status = "confirmed"
                promoted = m.name
                break
    db.commit()
    return {"cancelled": True, "promoted": promoted}
