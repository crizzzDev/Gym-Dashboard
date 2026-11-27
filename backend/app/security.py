"""Utilidades de seguridad sin dependencias externas (solo biblioteca estándar)."""
import base64
import hashlib
import hmac
import os
import secrets
from datetime import datetime, timezone

# scrypt: 2**14 * 8 bytes ≈ 16 MB de memoria por hash, dentro del límite por defecto de hashlib.
_N, _R, _P, _DKLEN = 2**14, 8, 1, 32

MIN_PASSWORD_LENGTH = 8
MAX_PASSWORD_LENGTH = 128


def utcnow() -> datetime:
    """Fecha/hora UTC sin zona (así la guardan SQLite y Postgres en este proyecto)."""
    return datetime.now(timezone.utc).replace(tzinfo=None)


def _b64(raw: bytes) -> str:
    return base64.b64encode(raw).decode("ascii")


def hash_password(password: str) -> str:
    salt = os.urandom(16)
    digest = hashlib.scrypt(password.encode("utf-8"), salt=salt, n=_N, r=_R, p=_P, dklen=_DKLEN)
    return f"scrypt${_N}${_R}${_P}${_b64(salt)}${_b64(digest)}"


def verify_password(password: str, stored: str) -> bool:
    try:
        scheme, n, r, p, salt_b64, digest_b64 = stored.split("$")
        if scheme != "scrypt":
            return False
        salt = base64.b64decode(salt_b64)
        expected = base64.b64decode(digest_b64)
        digest = hashlib.scrypt(
            password.encode("utf-8"), salt=salt, n=int(n), r=int(r), p=int(p), dklen=len(expected)
        )
        return hmac.compare_digest(digest, expected)
    except Exception:  # hash corrupto o parámetros inválidos: nunca se acepta
        return False


# Hash de relleno: cuando el correo no existe se verifica contra este, así la respuesta
# tarda lo mismo y no se puede averiguar qué correos tienen cuenta.
_DUMMY_HASH = hash_password(secrets.token_hex(16))


def verify_dummy(password: str) -> None:
    verify_password(password, _DUMMY_HASH)


def new_token() -> str:
    return secrets.token_urlsafe(32)


def hash_token(token: str) -> str:
    """En la base de datos solo se guarda el hash del token: si se filtra la BD, no sirve para entrar."""
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


def password_problem(password: str):
    """Devuelve un mensaje si la contraseña no es válida, o None si está bien."""
    if len(password) < MIN_PASSWORD_LENGTH:
        return f"La contraseña debe tener al menos {MIN_PASSWORD_LENGTH} caracteres."
    if len(password) > MAX_PASSWORD_LENGTH:
        return f"La contraseña no puede superar {MAX_PASSWORD_LENGTH} caracteres."
    return None
