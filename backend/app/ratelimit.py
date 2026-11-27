"""Freno simple contra fuerza bruta, en memoria (válido para un solo proceso)."""
import threading
import time
from collections import defaultdict, deque

from fastapi import HTTPException

_lock = threading.Lock()
_hits = defaultdict(deque)


def check(key: str, limit: int, window_seconds: int) -> None:
    """Registra un intento para `key`; si supera `limit` en la ventana, responde 429."""
    now = time.monotonic()
    with _lock:
        window = _hits[key]
        while window and now - window[0] > window_seconds:
            window.popleft()
        if len(window) >= limit:
            raise HTTPException(
                status_code=429,
                detail="Demasiados intentos. Espera un minuto e inténtalo de nuevo.",
            )
        window.append(now)


def reset(key: str) -> None:
    with _lock:
        _hits.pop(key, None)
