"""Horario efectivo: los turnos fijos de cada semana con los reemplazos aprobados aplicados."""
from datetime import date, timedelta
from typing import Dict, Iterable, List, Optional, Tuple

from sqlalchemy.orm import Session

from .models import Shift, SwapRequest

HOURS_PER_BLOCK = 6
MAX_BLOCKS_PER_WEEK = 7

Slot = Tuple[date, str, str, int]  # (fecha, bloque, área, user_id)


def week_bounds(d: date) -> Tuple[date, date]:
    monday = d - timedelta(days=d.weekday())
    return monday, monday + timedelta(days=5)


def effective_slots(db: Session, start: date, end: date) -> List[Slot]:
    """Todos los turnos entre dos fechas (incluidas). Un reemplazo aprobado solo vale si el turno
    sigue siendo de quien lo pidió (si el administrador reasignó el horario, el reemplazo se ignora)."""
    shifts = db.query(Shift).all()
    swaps = db.query(SwapRequest).filter(
        SwapRequest.status == "approved",
        SwapRequest.class_date >= start.isoformat(),
        SwapRequest.class_date <= end.isoformat(),
    ).all()
    cover: Dict[Tuple[str, str, str], SwapRequest] = {(s.class_date, s.block, s.post): s for s in swaps}
    out: List[Slot] = []
    d = start
    while d <= end:
        if d.weekday() < 6:
            for sh in shifts:
                if sh.weekday != d.weekday():
                    continue
                uid = sh.user_id
                sw = cover.get((d.isoformat(), sh.block, sh.post))
                if sw is not None and sw.requester_id == sh.user_id and sw.cover_id:
                    uid = sw.cover_id
                out.append((d, sh.block, sh.post, uid))
        d += timedelta(days=1)
    return out


def instructor_of(db: Session, d: date, block: str, post: str) -> Optional[int]:
    for sd, sb, sp, uid in effective_slots(db, d, d):
        if sb == block and sp == post:
            return uid
    return None


def blocks_by_user(slots: Iterable[Slot]) -> Dict[int, int]:
    counts: Dict[int, int] = {}
    for _d, _b, _p, uid in slots:
        counts[uid] = counts.get(uid, 0) + 1
    return counts


def is_busy(db: Session, user_id: int, d: date, block: str) -> bool:
    return any(uid == user_id and sb == block for _d, sb, _p, uid in effective_slots(db, d, d))


def week_blocks(db: Session, user_id: int, d: date) -> int:
    monday, saturday = week_bounds(d)
    return blocks_by_user(effective_slots(db, monday, saturday)).get(user_id, 0)
