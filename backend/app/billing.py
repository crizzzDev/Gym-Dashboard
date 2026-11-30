"""Reglas de cobro y fechas compartidas por asistencia y pagos."""
import calendar
import os
from datetime import date, datetime, timedelta, timezone
from typing import Optional

# Precio mensual por plan, en pesos colombianos.
PLAN_PRICES = {"Básico": 90_000, "Premium": 150_000}
DEFAULT_PRICE = 90_000
DUE_SOON_DAYS = 7  # "por vencer": faltan 7 días o menos

# Zona horaria del gimnasio (Colombia = UTC-5). Cambia con GYM_TZ_OFFSET si hace falta.
try:
    _OFFSET = float(os.environ.get("GYM_TZ_OFFSET", "-5"))
except ValueError:
    _OFFSET = -5.0
GYM_TZ = timezone(timedelta(hours=_OFFSET))


def member_code(member_id: int) -> str:
    return f"GP-{member_id:04d}"


def parse_code(raw: str) -> Optional[int]:
    """Acepta 'GP-0012', 'gp12' o '12'. Devuelve None si no parece un código."""
    text = (raw or "").strip().upper().replace(" ", "")
    if text.startswith("GP"):
        text = text[2:].lstrip("-")
    return int(text) if text.isdigit() and len(text) <= 9 else None


def to_local(dt: datetime) -> datetime:
    """Las fechas se guardan en UTC sin zona; aquí se pasan a hora del gimnasio."""
    return dt.replace(tzinfo=timezone.utc).astimezone(GYM_TZ)


def today_local() -> date:
    return datetime.now(GYM_TZ).date()


def add_months(d: date, months: int) -> date:
    idx = d.month - 1 + months
    year, month = d.year + idx // 12, idx % 12 + 1
    return date(year, month, min(d.day, calendar.monthrange(year, month)[1]))


def membership_state(paid_until: Optional[str], today: Optional[date] = None):
    """('vigente' | 'por_vencer' | 'vencida' | 'sin_pago', días restantes o None)."""
    today = today or today_local()
    if not paid_until:
        return "sin_pago", None
    try:
        days = (date.fromisoformat(paid_until) - today).days
    except ValueError:
        return "sin_pago", None
    if days < 0:
        return "vencida", days
    return ("por_vencer" if days <= DUE_SOON_DAYS else "vigente"), days


def price_for(plan_tier: str) -> int:
    return PLAN_PRICES.get(plan_tier, DEFAULT_PRICE)
