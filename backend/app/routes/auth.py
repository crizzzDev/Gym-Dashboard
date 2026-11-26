import hmac
import os
import time
from collections import defaultdict, deque

from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel, Field

router = APIRouter(prefix="/auth", tags=["auth"])

# Credenciales solo para desarrollo local (SQLite, sin DATABASE_URL). En producción
# hay que definir ADMIN_EMAIL y ADMIN_PASSWORD; si no existen, el endpoint responde 503.
_DEV_EMAIL = "admin@gymanalytics.co"
_DEV_PASSWORD = "gympro123"

# Freno simple contra fuerza bruta: máximo de intentos por ventana, por cliente.
_MAX_ATTEMPTS = 5
_WINDOW_SECONDS = 60
_attempts: dict = defaultdict(deque)


class VerifyIn(BaseModel):
    email: str = Field(..., min_length=1, max_length=160)
    password: str = Field(..., min_length=1, max_length=200)


def _expected_credentials():
    email = os.environ.get("ADMIN_EMAIL", "").strip().lower()
    password = os.environ.get("ADMIN_PASSWORD", "")
    if email and password:
        return email, password
    if not os.environ.get("DATABASE_URL"):  # desarrollo local
        return _DEV_EMAIL, _DEV_PASSWORD
    return None


def _check_rate_limit(key: str) -> None:
    now = time.monotonic()
    window = _attempts[key]
    while window and now - window[0] > _WINDOW_SECONDS:
        window.popleft()
    if len(window) >= _MAX_ATTEMPTS:
        raise HTTPException(status_code=429, detail="Demasiados intentos. Espera un minuto e inténtalo de nuevo.")
    window.append(now)


@router.post("/verify")
def verify_credentials(payload: VerifyIn, request: Request):
    """Comprueba las credenciales de administrador. No crea sesión ni token."""
    expected = _expected_credentials()
    if expected is None:
        raise HTTPException(
            status_code=503,
            detail="Las credenciales de administrador no están configuradas en el servidor.",
        )

    client = request.client.host if request.client else "unknown"
    _check_rate_limit(client)

    exp_email, exp_password = expected
    # compare_digest evita filtrar información por tiempos de respuesta; se evalúan ambos.
    email_ok = hmac.compare_digest(payload.email.strip().lower().encode(), exp_email.encode())
    password_ok = hmac.compare_digest(payload.password.encode(), exp_password.encode())
    if not (email_ok and password_ok):
        raise HTTPException(status_code=401, detail="Credenciales incorrectas")

    _attempts.pop(client, None)  # un acierto reinicia el contador
    return {"ok": True}
