"""Reportes del administrador: resumen del mes, exportación a CSV y registro de cambios."""
import csv
import io
import re
from datetime import date, datetime, timedelta

from fastapi import APIRouter, Depends, HTTPException, Query, Response
from sqlalchemy.orm import Session

from ..billing import member_code, membership_state, to_local, today_local
from ..database import get_db
from ..deps import require_owner
from ..models import ROLE_TRAINER, Attendance, AuditLog, Member, Payment, User
from ..schedule import HOURS_PER_BLOCK, blocks_by_user, effective_slots

router = APIRouter(prefix="/reports", tags=["reports"], dependencies=[Depends(require_owner)])

KINDS = ("miembros", "pagos", "asistencias", "horas")
MEMBERSHIP_LABEL = {"vigente": "Al día", "por_vencer": "Por vencer", "vencida": "Vencida", "sin_pago": "Sin pago"}


def _month(raw: str) -> date:
    if not raw:
        return today_local().replace(day=1)
    if not re.fullmatch(r"\d{4}-(0[1-9]|1[0-2])", raw):
        raise HTTPException(status_code=422, detail="Mes no válido (usa AAAA-MM)")
    return date(int(raw[:4]), int(raw[5:7]), 1)


def _month_end(first: date) -> date:
    nxt = date(first.year + (first.month == 12), first.month % 12 + 1, 1)
    return nxt - timedelta(days=1)


def _utc_bounds(first: date):
    """Inicio y fin del mes en hora del gimnasio, expresados en UTC sin zona (como se guarda)."""
    from ..billing import GYM_TZ
    from datetime import timezone
    start = datetime.combine(first, datetime.min.time(), tzinfo=GYM_TZ).astimezone(timezone.utc).replace(tzinfo=None)
    nxt = _month_end(first) + timedelta(days=1)
    end = datetime.combine(nxt, datetime.min.time(), tzinfo=GYM_TZ).astimezone(timezone.utc).replace(tzinfo=None)
    return start, end


def _safe(v) -> str:
    """Evita inyección de fórmulas al abrir el CSV en Excel: las celdas que empiezan con = + - @ se escapan."""
    text = "" if v is None else str(v)
    return "'" + text if text[:1] in ("=", "+", "-", "@", "\t", "\r") else text


@router.get("/summary")
def summary(month: str = Query(""), db: Session = Depends(get_db)):
    first = _month(month)
    start, end = _utc_bounds(first)
    pays = db.query(Payment).filter(Payment.paid_on >= start, Payment.paid_on < end).all()
    atts = db.query(Attendance).filter(Attendance.checked_in_at >= start, Attendance.checked_in_at < end).all()
    members = db.query(Member).all()
    new_members = 0
    for m in members:
        try:
            d, mo, y = (int(x) for x in m.date.split("/"))
            if (2000 + y if y < 100 else y, mo) == (first.year, first.month):
                new_members += 1
        except (ValueError, AttributeError):
            pass
    active = [m for m in members if m.active]
    overdue = sum(1 for m in active if membership_state(m.paid_until)[0] in ("vencida", "sin_pago"))
    return {
        "month": first.strftime("%Y-%m"), "income": sum(p.amount for p in pays), "payments": len(pays),
        "visits": len(atts), "visitors": len({a.member_id for a in atts}),
        "members_total": len(members), "members_active": len(active), "members_inactive": len(members) - len(active),
        "new_members": new_members, "overdue": overdue,
    }


@router.get("/export/{kind}")
def export_csv(kind: str, month: str = Query(""), db: Session = Depends(get_db)):
    if kind not in KINDS:
        raise HTTPException(status_code=404, detail="Reporte no encontrado")
    first = _month(month)
    start, end = _utc_bounds(first)
    out = io.StringIO()
    w = csv.writer(out)
    names = {m.id: m for m in db.query(Member).all()}
    if kind == "miembros":
        w.writerow(["Código", "Nombre", "Correo", "Plan", "Disciplina", "Estado", "Inscrito", "Membresía hasta", "Membresía"])
        for m in sorted(names.values(), key=lambda x: x.id):
            state, _ = membership_state(m.paid_until)
            w.writerow([_safe(x) for x in (member_code(m.id), m.name, m.email, m.plan_tier, m.plan_activity,
                                           "Activo" if m.active else "Inactivo", m.date, m.paid_until or "", MEMBERSHIP_LABEL[state])])
    elif kind == "pagos":
        w.writerow(["Fecha", "Miembro", "Código", "Meses", "Método", "Monto (COP)", "Cubre hasta"])
        for p in db.query(Payment).filter(Payment.paid_on >= start, Payment.paid_on < end).order_by(Payment.paid_on).all():
            m = names.get(p.member_id)
            w.writerow([_safe(x) for x in (to_local(p.paid_on).strftime("%Y-%m-%d %H:%M"), m.name if m else "(eliminado)",
                                           member_code(p.member_id), p.months, p.method, p.amount, p.covers_until)])
    elif kind == "asistencias":
        w.writerow(["Fecha", "Hora", "Miembro", "Código"])
        for a in db.query(Attendance).filter(Attendance.checked_in_at >= start, Attendance.checked_in_at < end).order_by(Attendance.checked_in_at).all():
            m = names.get(a.member_id)
            local = to_local(a.checked_in_at)
            w.writerow([_safe(x) for x in (local.strftime("%Y-%m-%d"), local.strftime("%H:%M"), m.name if m else "(eliminado)", member_code(a.member_id))])
    else:  # horas
        upto = min(_month_end(first), today_local())
        w.writerow(["Entrenador", "Turnos del mes", "Horas del mes"])
        counts = blocks_by_user(effective_slots(db, first, upto)) if upto >= first else {}
        for t in db.query(User).filter(User.role == ROLE_TRAINER).order_by(User.name).all():
            n = counts.get(t.id, 0)
            if n or t.active:
                w.writerow([_safe(t.name), n, n * HOURS_PER_BLOCK])
    data = "﻿" + out.getvalue()  # BOM para que Excel respete las tildes
    return Response(content=data, media_type="text/csv; charset=utf-8",
                    headers={"Content-Disposition": f'attachment; filename="gympro-{kind}-{first.strftime("%Y-%m")}.csv"'})


@router.get("/audit")
def audit_log(limit: int = Query(100, ge=1, le=500), db: Session = Depends(get_db)):
    rows = db.query(AuditLog).order_by(AuditLog.id.desc()).limit(limit).all()
    return [{"id": r.id, "user": r.user_name, "action": r.action, "detail": r.detail,
             "at": to_local(r.created_at).strftime("%d/%m/%Y %H:%M")} for r in rows]
