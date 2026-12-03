"""Cuenta y seguridad: cambiar nombre y contraseña, cierre de otras sesiones y cabeceras HTTP."""
import os
import tempfile

import pytest

_tmp = tempfile.NamedTemporaryFile(suffix=".db", delete=False)
_tmp.close()
os.environ.setdefault("DATABASE_URL", f"sqlite:///{_tmp.name}")

from fastapi.testclient import TestClient  # noqa: E402
from sqlalchemy import create_engine  # noqa: E402
from sqlalchemy.orm import sessionmaker  # noqa: E402
from sqlalchemy.pool import StaticPool  # noqa: E402

from app import models, ratelimit  # noqa: E402,F401  (models registra las tablas)
from app.database import Base, get_db  # noqa: E402
from app.main import app  # noqa: E402

EMAIL = "seguridad@gym.co"
PASSWORD = "ClaveSegura1"
NEW_PASSWORD = "NuevaClave456"


@pytest.fixture(scope="module")
def client():
    """Aplicación con su propia base en memoria: no depende de las demás pruebas ni las afecta."""
    engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
    Base.metadata.create_all(bind=engine)
    maker = sessionmaker(bind=engine)

    def _db():
        db = maker()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = _db
    c = TestClient(app)
    r = c.post("/api/auth/setup", json={"name": "Admin Seguridad", "email": EMAIL, "password": PASSWORD})
    assert r.status_code == 200
    yield c
    app.dependency_overrides.pop(get_db, None)


@pytest.fixture(autouse=True)
def _clear_limits():
    ratelimit._hits.clear()


@pytest.fixture()
def session(client):
    return client


def test_cabeceras_de_seguridad(client):
    r = client.get("/api/auth/status")
    assert r.headers["x-content-type-options"] == "nosniff"
    assert r.headers["x-frame-options"] == "DENY"
    assert "referrer-policy" in r.headers and "permissions-policy" in r.headers
    assert r.headers["cache-control"] == "no-store"
    csp = r.headers["content-security-policy"]
    assert "frame-ancestors 'none'" in csp and "object-src 'none'" in csp
    assert "strict-transport-security" not in r.headers  # http: sin HSTS


def test_hsts_solo_con_https(client):
    r = client.get("/api/auth/status", headers={"x-forwarded-proto": "https"})
    assert "max-age=" in r.headers["strict-transport-security"]


def test_docs_sin_csp(client):
    r = client.get("/docs")
    if r.status_code == 200:  # /docs solo existe en local
        assert "content-security-policy" not in r.headers


def test_cambiar_nombre(session):
    assert session.patch("/api/auth/me", json={"name": "   "}).status_code in (400, 422)
    r = session.patch("/api/auth/me", json={"name": "  Admin Renombrado "})
    assert r.status_code == 200 and r.json()["name"] == "Admin Renombrado"
    assert session.get("/api/auth/me").json()["name"] == "Admin Renombrado"
    assert any(e["action"] == "perfil.editar" for e in session.get("/api/reports/audit").json())


def test_nombre_requiere_sesion(client):
    anon = TestClient(app)  # sin cookie de sesión
    assert anon.patch("/api/auth/me", json={"name": "X"}).status_code == 401
    assert anon.post("/api/auth/password", json={"current_password": "a", "new_password": "bbbbbbbb"}).status_code == 401


def test_cambiar_password(session):
    url = "/api/auth/password"
    # contraseña actual incorrecta -> 403; nueva débil -> 422; igual a la actual -> 422
    assert session.post(url, json={"current_password": "mala", "new_password": NEW_PASSWORD}).status_code == 403
    assert session.post(url, json={"current_password": PASSWORD, "new_password": "corta"}).status_code == 422
    assert session.post(url, json={"current_password": PASSWORD, "new_password": PASSWORD}).status_code == 422

    # Otra sesión de la misma cuenta (otro dispositivo)
    other = TestClient(app)
    assert other.post("/api/auth/login", json={"identifier": EMAIL, "password": PASSWORD}).status_code == 200
    assert other.get("/api/auth/me").status_code == 200

    assert session.post(url, json={"current_password": PASSWORD, "new_password": NEW_PASSWORD}).json() == {"ok": True}
    assert session.get("/api/auth/me").status_code == 200       # esta sesión sigue abierta
    assert other.get("/api/auth/me").status_code == 401          # la otra se cerró

    # La clave vieja ya no entra; la nueva sí
    fresh = TestClient(app)
    assert fresh.post("/api/auth/login", json={"identifier": EMAIL, "password": PASSWORD}).status_code == 401
    assert fresh.post("/api/auth/login", json={"identifier": EMAIL, "password": NEW_PASSWORD}).status_code == 200
    assert any(e["action"] == "cuenta.password" for e in session.get("/api/reports/audit").json())

    # Deja la cuenta como estaba para no afectar a otras pruebas
    assert session.post(url, json={"current_password": NEW_PASSWORD, "new_password": PASSWORD}).status_code == 200


def test_password_con_limite_de_intentos(session):
    codes = [session.post("/api/auth/password", json={"current_password": "mala", "new_password": NEW_PASSWORD}).status_code for _ in range(7)]
    assert codes[:5] == [403] * 5 and 429 in codes[5:]
