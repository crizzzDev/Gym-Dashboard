"""Alertas del día: miembros que dejaron de venir, turnos sin cubrir y equipos que requieren atención."""
from datetime import date, datetime, timedelta

from fastapi import APIRouter, Depends, Query
from sqlalchemy import func
from sqlalchemy.orm import Session

from ..billing import GYM_TZ, member_code, membership_state, to_local, today_local
from ..database import get_db
from ..deps import require_staff
from ..models import Attendance, InventoryItem, Member, User
from ..schedule import effective_slots

router = APIRouter(prefix="/alerts", tags=["alerts"])

REQUIRED = ("pesas", "crossfit")  # además de una clase (cualquier otra área) en cada turno
BLOCK_END_HOUR = {"am": 12, "pm": 18}


def _enrolled_on(m: Member):
    try:  # el alta se guarda como dd/mm/aa
        d, mo, y = (int(x) for x in m.date.split("/"))
        return date(2000 + y if y < 100 else y, mo, d)
    except (ValueError, AttributeError):
        return None


@router.get("")
def alerts(days: int = Query(14, ge=3, le=90), db: Session = Depends(get_db), _user: User = Depends(require_staff)):
    today = today_local()
    last_rows = dict(db.query(Attendance.member_id, func.max(Attendance.checked_in_at)).group_by(Attendance.member_id).all())
    at_risk = []
    for m in db.query(Member).filter(Member.active.is_(True)).all():
        state, _ = membership_state(m.paid_until)
        if state not in ("vigente", "por_vencer"):
            continue  # a quien no ha pagado se le cobra; el aviso de "dejó de venir" es para quienes sí pagan
        enrolled = _enrolled_on(m)
        if enrolled and (today - enrolled).days < days:
            continue
        last = last_rows.get(m.id)
        last_day = to_local(last).date() if last else None
        away = (today - last_day).days if last_day else None
        if last_day is None or away >= days:
            at_risk.append({
                "id": m.id, "name": m.name, "initials": m.initials, "color": m.color, "code": member_code(m.id),
                "plan": [m.plan_tier, m.plan_activity], "email": m.email,
                "last_visit": last_day.isoformat() if last_day else None, "days_away": away,
            })
    at_risk.sort(key=lambda r: (r["days_away"] is not None, -(r["days_away"] or 0), r["id"]))

    gaps = []
    now_h = datetime.now(GYM_TZ).hour
    slots = effective_slots(db, today, today + timedelta(days=6))
    by_block = {}
    for d, block, post, _uid in slots:
        by_block.setdefault((d, block), set()).add(post)
    d = today
    while d <= today + timedelta(days=6):
        if d.weekday() < 6:
            for block in ("am", "pm"):
                if d == today and now_h >= BLOCK_END_HOUR[block]:
                    continue
                posts = by_block.get((d, block), set())
                missing = [p for p in REQUIRED if p not in posts]
                if not any(p not in REQUIRED for p in posts):
                    missing.append("clase")
                if missing:
                    gaps.append({"date": d.isoformat(), "block": block, "missing": missing})
        d += timedelta(days=1)

    equipment = [
        {"id": i.id, "name": i.name, "category": i.category, "qty": i.qty, "min_qty": i.min_qty, "status": i.status,
         "reason": "danado" if i.status == "danado" else "mantenimiento" if i.status == "mantenimiento" else "stock"}
        for i in db.query(InventoryItem).order_by(InventoryItem.name).all()
        if i.status != "ok" or (i.category != "maquina" and i.qty <= i.min_qty)
    ]
    return {"inactive_days": days, "inactive": at_risk[:50], "gaps": gaps, "equipment": equipment}
