"""Check-in en recepción y asistencias del día."""
from datetime import datetime, timedelta, timezone
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from ..billing import GYM_TZ, member_code, membership_state, parse_code, to_local, today_local
from ..database import get_db
from ..deps import require_staff
from ..models import Attendance, Member, User
from ..security import utcnow

router = APIRouter(prefix="/attendance", tags=["attendance"])

DUPLICATE_WINDOW_MIN = 10  # un segundo escaneo seguido no cuenta como otra visita


class CheckinIn(BaseModel):
    code: str = Field(..., min_length=1, max_length=120)


def _member_brief(m: Member) -> dict:
    state, days = membership_state(m.paid_until)
    return {
        "id": m.id, "name": m.name, "initials": m.initials, "color": m.color,
        "code": member_code(m.id), "plan": [m.plan_tier, m.plan_activity],
        "paid_until": m.paid_until, "membership": state, "days_left": days,
    }


def _find_member(db: Session, raw: str) -> Member:
    mid = parse_code(raw)
    member = db.get(Member, mid) if mid is not None else None
    if member is None:  # también se acepta nombre o correo si hay una sola coincidencia
        like = f"%{raw.strip()}%"
        found = db.query(Member).filter((Member.name.ilike(like)) | (Member.email.ilike(like))).limit(2).all()
        if len(found) > 1:
            raise HTTPException(status_code=409, detail="Hay varios miembros con ese dato. Usa el código (GP-0001).")
        member = found[0] if found else None
    if member is None:
        raise HTTPException(status_code=404, detail="No encontré ese miembro")
    return member


@router.post("/checkin")
def checkin(payload: CheckinIn, db: Session = Depends(get_db), user: User = Depends(require_staff)):
    member = _find_member(db, payload.code)
    if not member.active:
        raise HTTPException(status_code=409, detail=f"{member.name} está inactivo")
    now = utcnow()
    recent = (
        db.query(Attendance)
        .filter(Attendance.member_id == member.id, Attendance.checked_in_at >= now - timedelta(minutes=DUPLICATE_WINDOW_MIN))
        .first()
    )
    if recent is None:
        db.add(Attendance(member_id=member.id, checked_in_at=now, by_user_id=user.id))
        db.commit()
    return {"member": _member_brief(member), "already": recent is not None}


def _today_bounds_utc():
    start_local = datetime.combine(today_local(), datetime.min.time(), tzinfo=GYM_TZ)
    start = start_local.astimezone(timezone.utc).replace(tzinfo=None)
    return start, start + timedelta(days=1)


@router.get("/today")
def today(db: Session = Depends(get_db), _user: User = Depends(require_staff)):
    start, end = _today_bounds_utc()
    rows = (
        db.query(Attendance, Member)
        .join(Member, Member.id == Attendance.member_id)
        .filter(Attendance.checked_in_at >= start, Attendance.checked_in_at < end)
        .order_by(Attendance.checked_in_at.desc())
        .all()
    )
    by_hour = {}
    items = []
    for att, m in rows:
        local = to_local(att.checked_in_at)
        by_hour[local.hour] = by_hour.get(local.hour, 0) + 1
        brief = _member_brief(m)
        items.append({"id": att.id, "time": local.strftime("%H:%M"), **brief})
    return {"count": len(items), "items": items, "by_hour": {str(h): n for h, n in sorted(by_hour.items())}}
