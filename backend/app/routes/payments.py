"""Pagos de membresía y vencimientos (solo administrador)."""
from datetime import date, timedelta
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from .. import audit
from ..billing import (
    DUE_SOON_DAYS, add_months, member_code, membership_state, price_for, to_local, today_local,
)
from ..database import get_db
from ..deps import require_owner
from ..models import Member, Payment, User

router = APIRouter(prefix="/payments", tags=["payments"], dependencies=[Depends(require_owner)])

METHODS = {"efectivo", "tarjeta", "transferencia"}


class PaymentIn(BaseModel):
    member_id: int
    months: int = Field(1, ge=1, le=12)
    method: str = "efectivo"
    amount: Optional[int] = Field(None, ge=0, le=100_000_000)


def _payment_out(p: Payment, m: Optional[Member]) -> dict:
    return {
        "id": p.id, "member_id": p.member_id,
        "member": m.name if m else "(miembro eliminado)",
        "amount": p.amount, "months": p.months, "method": p.method,
        "paid_on": to_local(p.paid_on).strftime("%d/%m/%Y %H:%M"),
        "covers_until": p.covers_until,
    }


@router.post("", status_code=201)
def register_payment(payload: PaymentIn, db: Session = Depends(get_db), user: User = Depends(require_owner)):
    if payload.method not in METHODS:
        raise HTTPException(status_code=422, detail="Método de pago no válido")
    member = db.get(Member, payload.member_id)
    if member is None:
        raise HTTPException(status_code=404, detail="Miembro no encontrado")
    today = today_local()
    # Si aún está vigente, los meses nuevos se suman al final; si venció, cuentan desde hoy.
    try:
        current = date.fromisoformat(member.paid_until) if member.paid_until else today
    except ValueError:
        current = today
    start = current if current >= today else today
    covers = add_months(start, payload.months).isoformat()
    amount = payload.amount if payload.amount is not None else price_for(member.plan_tier) * payload.months
    pay = Payment(member_id=member.id, amount=amount, months=payload.months, method=payload.method,
                  covers_until=covers, by_user_id=user.id)
    member.paid_until = covers
    db.add(pay)
    audit.record(db, user, "pago.registrar", f"{member.name}: {amount} COP, {payload.months} mes(es), {payload.method}")
    db.commit()
    db.refresh(pay)
    return {"payment": _payment_out(pay, member), "paid_until": covers}


@router.get("")
def history(limit: int = Query(50, ge=1, le=200), db: Session = Depends(get_db)):
    rows = db.query(Payment).order_by(Payment.paid_on.desc(), Payment.id.desc()).limit(limit).all()
    members = {m.id: m for m in db.query(Member).filter(Member.id.in_({r.member_id for r in rows})).all()} if rows else {}
    return [_payment_out(p, members.get(p.member_id)) for p in rows]


@router.get("/due")
def due(db: Session = Depends(get_db)):
    """Miembros activos con la membresía vencida o por vencer, los más urgentes primero."""
    out = []
    for m in db.query(Member).filter(Member.active.is_(True)).all():
        state, days = membership_state(m.paid_until)
        if state == "vigente":
            continue
        out.append({
            "id": m.id, "name": m.name, "initials": m.initials, "color": m.color, "email": m.email,
            "code": member_code(m.id), "plan": [m.plan_tier, m.plan_activity],
            "paid_until": m.paid_until, "state": state, "days_left": days, "price": price_for(m.plan_tier),
        })
    out.sort(key=lambda r: (r["days_left"] if r["days_left"] is not None else -10**6, r["id"]))
    return out


@router.get("/summary")
def summary(db: Session = Depends(get_db)):
    today = today_local()
    month_prefix = today.strftime("%Y-%m")
    income = count = 0
    for p in db.query(Payment).order_by(Payment.paid_on.desc()).limit(2000).all():
        if to_local(p.paid_on).strftime("%Y-%m") == month_prefix:
            income += p.amount
            count += 1
    overdue = soon = 0
    for m in db.query(Member).filter(Member.active.is_(True)).all():
        state, _ = membership_state(m.paid_until, today)
        overdue += state in ("vencida", "sin_pago")
        soon += state == "por_vencer"
    return {"month_income": income, "month_payments": count, "overdue": overdue, "due_soon": soon,
            "due_soon_days": DUE_SOON_DAYS}
