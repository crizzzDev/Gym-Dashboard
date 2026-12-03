"""Prueba de humo del flujo de cuentas y permisos.

Ejecutar desde la carpeta backend:
    pip install -r requirements-dev.txt
    pytest -q
Usa una base SQLite temporal; no toca gympro.db.
"""
import os
import tempfile

import pytest

_tmp = tempfile.NamedTemporaryFile(suffix=".db", delete=False)
_tmp.close()
os.environ["DATABASE_URL"] = f"sqlite:///{_tmp.name}"

from fastapi.testclient import TestClient  # noqa: E402

from app import ratelimit  # noqa: E402
from app.main import app  # noqa: E402

OWNER = {"name": "Admin Prueba", "email": "admin@gym.co", "password": "ClaveSegura1"}
TRAINER = {"name": "Entrenador Prueba", "password": "OtraClave123"}


@pytest.fixture(scope="module")
def client():
    with TestClient(app) as c:  # el contexto ejecuta el lifespan (crea tablas)
        yield c


@pytest.fixture(autouse=True)
def _clear_limits():
    ratelimit._hits.clear()


def test_flow(client):
    # Sin sesión no se puede usar la API y el sistema pide crear al administrador
    assert client.get("/api/auth/status").json() == {"needs_setup": True}
    assert client.get("/api/members").status_code == 401

    # Crear al administrador: contraseña corta rechazada, correcta aceptada, segunda vez prohibida
    assert client.post("/api/auth/setup", json={**OWNER, "password": "corta"}).status_code == 422
    r = client.post("/api/auth/setup", json=OWNER)
    assert r.status_code == 200 and r.json()["role"] == "owner"
    assert "httponly" in r.headers["set-cookie"].lower()
    assert client.post("/api/auth/setup", json={**OWNER, "email": "otro@gym.co"}).status_code == 403
    assert client.get("/api/auth/status").json() == {"needs_setup": False}

    # El administrador ve datos y confirma su contraseña
    assert client.get("/api/members").status_code == 200
    assert client.post("/api/auth/verify", json={"password": "mala"}).status_code == 403
    assert client.post("/api/auth/verify", json={"password": OWNER["password"]}).status_code == 200
    # Sin DEMO_MODE la base arranca vacía (nada de datos de ejemplo); el administrador crea un programa con presupuesto
    assert client.get("/api/members").json() == []
    assert client.post("/api/programs", json={"name": "Yoga Flow", "logo": "YF", "color": "#7c3aed", "budget": "$1.200.000"}).status_code in (200, 201)

    # Invitar a un entrenador (el token solo se devuelve una vez)
    r = client.post("/api/trainers/invitations", json={"email": "Trainer@Gym.co", "name": "Entrenador", "cedula": "646"})
    assert r.status_code == 201
    token = r.json()["token"]
    listing = client.get("/api/trainers").json()
    assert len(listing["invitations"]) == 1 and "token" not in listing["invitations"][0]

    # Cédula inválida y usuario ya reservado por otra invitación pendiente
    assert client.post("/api/trainers/invitations", json={"email": "z@gym.co", "cedula": "12"}).status_code == 422
    assert client.post("/api/trainers/invitations", json={"email": "z@gym.co", "cedula": "646"}).status_code == 409

    # Cerrar sesión invalida la cookie
    assert client.post("/api/auth/logout").status_code == 200
    assert client.get("/api/auth/me").status_code == 401

    # El entrenador acepta la invitación (token inválido y de un solo uso)
    assert client.post("/api/auth/accept-invite", json={**TRAINER, "token": "x" * 20}).status_code == 400
    r = client.post("/api/auth/accept-invite", json={**TRAINER, "token": token})
    assert r.status_code == 200 and r.json()["role"] == "trainer" and r.json()["email"] == "trainer@gym.co" and r.json()["username"] == "Trainer646"
    client.post("/api/auth/logout")
    assert client.post("/api/auth/accept-invite", json={**TRAINER, "token": token}).status_code == 400

    # Permisos del entrenador: ve miembros y el equipo, pero no borra, no crea programas, no ve presupuestos ni administra
    assert client.post("/api/auth/login", json={"identifier": "Trainer646", "password": TRAINER["password"]}).status_code == 200
    assert client.get("/api/members").status_code == 200
    assert client.get("/api/stats").status_code == 200
    created = client.post("/api/members", json={"name": "Socio Uno", "email": "socio@gym.co", "plan": ["Premium", "Yoga"]})
    assert created.status_code == 201
    member_id = created.json()["id"]
    assert client.delete(f"/api/members/{member_id}").status_code == 403
    # Asistencia: el entrenador hace check-in (por código o nombre); el segundo escaneo seguido no duplica
    code = created.json()["code"]
    r = client.post("/api/attendance/checkin", json={"code": code})
    assert r.status_code == 200 and r.json()["already"] is False and r.json()["member"]["membership"] == "sin_pago"
    assert client.post("/api/attendance/checkin", json={"code": code.lower()}).json()["already"] is True
    assert client.post("/api/attendance/checkin", json={"code": "GP-9999"}).status_code == 404
    assert client.get("/api/attendance/today").json()["count"] == 1
    # Notas del miembro: el equipo las escribe; solo el autor o el administrador las borra
    assert client.post(f"/api/members/{member_id}/notes", json={"kind": "xx", "text": "a"}).status_code == 422
    n1 = client.post(f"/api/members/{member_id}/notes", json={"kind": "lesion", "text": "Molestia en rodilla izquierda", "weight_kg": 71.5})
    assert n1.status_code == 201 and n1.json()["author"] == "Entrenador Prueba"
    n2 = client.post(f"/api/members/{member_id}/notes", json={"kind": "medidas", "text": "Cintura 82 cm"}).json()
    assert len(client.get(f"/api/members/{member_id}/notes").json()) == 2
    assert client.delete(f"/api/members/{member_id}/notes/{n2['id']}").status_code == 204
    # Inventario y alertas: el equipo los ve y edita; borrar es del administrador
    it = client.post("/api/inventory", json={"name": "Colchonetas", "category": "accesorio", "qty": 2, "min_qty": 5})
    assert it.status_code == 201 and it.json()["low"] is True
    assert client.post("/api/inventory", json={"name": "X", "category": "otra"}).status_code == 422
    item_id = it.json()["id"]
    assert client.patch(f"/api/inventory/{item_id}", json={"qty": 20}).json()["low"] is False
    assert client.delete(f"/api/inventory/{item_id}").status_code == 403
    al = client.get("/api/alerts")
    assert al.status_code == 200 and {"inactive", "gaps", "equipment"} <= set(al.json())
    assert client.get("/api/reports/summary").status_code == 403 and client.get("/api/reports/audit").status_code == 403
    # Reemplazos de turno: un entrenador no pide cambios de turnos ajenos
    assert client.post("/api/shifts/swaps", json={"date": "2030-01-01", "block": "am", "post": "yoga"}).status_code == 422
    # Los pagos son solo del administrador
    assert client.get("/api/payments/due").status_code == 403
    assert client.post("/api/payments", json={"member_id": member_id}).status_code == 403
    assert client.post("/api/programs", json={"name": "Nuevo"}).status_code == 403
    # El entrenador solo entra con su usuario TrainerNNN: el correo ya no sirve para él
    client.post("/api/auth/logout")
    assert client.post("/api/auth/login", json={"identifier": "trainer@gym.co", "password": TRAINER["password"]}).status_code == 401
    assert client.post("/api/auth/login", json={"identifier": "trainer646", "password": TRAINER["password"]}).status_code == 200  # sin distinguir mayúsculas
    # Equipo en solo lectura: ve la lista y los turnos, sin invitaciones, y no puede administrar
    team = client.get("/api/trainers")
    assert team.status_code == 200 and team.json()["invitations"] == [] and team.json()["trainers"]
    assert client.get("/api/trainers/schedule").status_code == 200
    assert client.post("/api/trainers/invitations", json={"email": "otro@gym.co", "cedula": "123"}).status_code == 403
    assert client.put("/api/trainers/schedule", json={"shifts": []}).status_code == 403
    assert client.patch(f"/api/trainers/{team.json()['trainers'][0]['id']}", json={"specialties": ["yoga"]}).status_code == 403
    # El presupuesto de los programas no llega a los entrenadores
    progs = client.get("/api/programs").json()
    assert progs and all(p["budget"] is None for p in progs)
    client.post("/api/auth/logout")

    # Login con contraseña incorrecta o correo inexistente: mismo mensaje
    bad1 = client.post("/api/auth/login", json={"identifier": "Trainer646", "password": "incorrecta"})
    bad2 = client.post("/api/auth/login", json={"identifier": "Trainer999", "password": "incorrecta"})
    assert bad1.status_code == bad2.status_code == 401 and bad1.json() == bad2.json()

    # El administrador puede borrar y desactivar al entrenador (se cierran sus sesiones)
    client.post("/api/auth/login", json={"identifier": OWNER["email"], "password": OWNER["password"]})
    # Pagos: sin pagar aparece como pendiente; al pagar 2 meses queda vigente y el historial lo registra
    assert any(d["id"] == member_id and d["state"] == "sin_pago" for d in client.get("/api/payments/due").json())
    assert client.post("/api/payments", json={"member_id": member_id, "method": "bitcoin"}).status_code == 422
    r = client.post("/api/payments", json={"member_id": member_id, "months": 2, "method": "tarjeta"})
    assert r.status_code == 201 and r.json()["payment"]["amount"] == 300_000 and r.json()["paid_until"]
    assert all(d["id"] != member_id for d in client.get("/api/payments/due").json())
    assert client.get("/api/payments").json()[0]["member_id"] == member_id
    assert client.get("/api/payments/summary").json()["month_income"] >= 300_000
    # Reservas de clases: cupo de 1 (para probar), lista de espera y ascenso al cancelar
    from datetime import date, timedelta
    from app.routes import classes as classes_mod
    classes_mod.CAPACITY["crossfit"] = 1
    tid = client.get("/api/trainers").json()["trainers"][0]["id"]
    day = next(d for d in (date.today() + timedelta(days=i) for i in range(1, 8)) if d.weekday() < 6)
    assert client.put("/api/trainers/schedule", json={"shifts": [{"user_id": tid, "weekday": day.weekday(), "block": "am", "post": "crossfit"}]}).status_code == 200
    second = client.post("/api/members", json={"name": "Socio Dos", "email": "dos@gym.co", "plan": ["Básico", "Yoga"]}).json()["id"]
    client.post("/api/payments", json={"member_id": second, "months": 3})
    slot = {"date": day.isoformat(), "block": "am", "area": "crossfit"}
    assert client.get("/api/classes").json()[0]["instructor"] == "Entrenador Prueba"
    assert client.post("/api/classes/reservations", json={**slot, "member_id": member_id}).json()["status"] == "confirmed"
    r2 = client.post("/api/classes/reservations", json={**slot, "member_id": second})
    assert r2.json()["status"] == "waitlist"
    assert client.post("/api/classes/reservations", json={**slot, "member_id": second}).status_code == 409  # repetida
    assert client.post("/api/classes/reservations", json={**slot, "area": "yoga", "member_id": second}).status_code == 404  # esa clase no se dicta
    assert client.post("/api/classes/reservations", json={**slot, "date": "2020-01-01", "member_id": second}).status_code == 422
    first_id = next(p["id"] for c in client.get("/api/classes").json() for p in c["people"] if p["member_id"] == member_id)
    assert client.delete(f"/api/classes/reservations/{first_id}").json()["promoted"] == "Socio Dos"
    assert client.get("/api/classes").json()[0]["confirmed"] == 1
    client.delete(f"/api/members/{second}")
    # Reemplazo de turno: el entrenador pide, el administrador aprueba y el instructor de la clase cambia
    client.post("/api/auth/logout")
    inv2 = client.post("/api/auth/login", json={"identifier": OWNER["email"], "password": OWNER["password"]})
    inv2 = client.post("/api/trainers/invitations", json={"email": "t2@gym.co", "name": "Zeta Cobertura", "cedula": "777"}).json()
    client.post("/api/auth/logout")
    t2 = client.post("/api/auth/accept-invite", json={"name": "Zeta Cobertura", "password": "ClaveCobertura1", "token": inv2["token"]}).json()
    client.post("/api/auth/logout")
    client.post("/api/auth/login", json={"identifier": "Trainer646", "password": TRAINER["password"]})
    swap_body = {"date": day.isoformat(), "block": "am", "post": "crossfit", "cover_id": t2["id"], "reason": "Cita médica"}
    assert client.post("/api/shifts/swaps", json={**swap_body, "post": "yoga"}).status_code == 404  # no es su turno
    sw = client.post("/api/shifts/swaps", json=swap_body)
    assert sw.status_code == 201 and sw.json()["status"] == "pending"
    assert client.post("/api/shifts/swaps", json=swap_body).status_code == 409  # ya hay uno abierto
    assert client.patch(f"/api/shifts/swaps/{sw.json()['id']}", json={"action": "approve"}).status_code == 403
    assert len(client.get("/api/shifts/hours").json()["trainers"]) == 1  # el entrenador solo ve sus horas
    client.post("/api/auth/logout")
    client.post("/api/auth/login", json={"identifier": OWNER["email"], "password": OWNER["password"]})
    assert client.patch(f"/api/shifts/swaps/{sw.json()['id']}", json={"action": "approve"}).json()["status"] == "approved"
    crossfit = next(c for c in client.get("/api/classes").json() if c["date"] == day.isoformat() and c["area"] == "crossfit")
    assert crossfit["instructor"] == "Zeta Cobertura"
    assert len(client.get("/api/shifts/hours").json()["trainers"]) == 2
    # (el entrenador de prueba vuelve a ser el titular si se cancela)
    assert client.patch(f"/api/shifts/swaps/{sw.json()['id']}", json={"action": "cancel"}).json()["status"] == "cancelled"
    crossfit = next(c for c in client.get("/api/classes").json() if c["date"] == day.isoformat() and c["area"] == "crossfit")
    assert crossfit["instructor"] == "Entrenador Prueba"
    # Reportes: resumen, CSV (con BOM y sin inyección de fórmulas) y registro de cambios
    assert client.get("/api/reports/summary").json()["payments"] >= 1
    csv_r = client.get("/api/reports/export/pagos")
    assert csv_r.status_code == 200 and csv_r.headers["content-type"].startswith("text/csv") and csv_r.text.startswith("\ufeff")
    assert "Fecha,Miembro" in csv_r.text and "300000" in csv_r.text
    assert client.get("/api/reports/export/secretos").status_code == 404
    assert client.get("/api/reports/export/miembros?month=2026-13").status_code == 422
    from app.routes.reports import _safe
    assert _safe("=1+1") == "'=1+1" and _safe("Laura") == "Laura"
    assert any(a["action"] == "pago.registrar" for a in client.get("/api/reports/audit").json())
    assert client.delete(f"/api/inventory/{item_id}").status_code == 204
    assert client.delete(f"/api/members/{member_id}").status_code == 204
    trainer_id = client.get("/api/trainers").json()["trainers"][0]["id"]
    assert client.patch(f"/api/trainers/{trainer_id}", json={"active": False}).status_code == 200
    client.post("/api/auth/logout")
    assert client.post("/api/auth/login", json={"identifier": "Trainer646", "password": TRAINER["password"]}).status_code == 401


def test_login_rate_limit(client):
    for _ in range(5):
        assert client.post("/api/auth/login", json={"identifier": "x@gym.co", "password": "mala"}).status_code == 401
    assert client.post("/api/auth/login", json={"identifier": "x@gym.co", "password": "mala"}).status_code == 429
