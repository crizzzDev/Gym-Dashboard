"""DEMO_MODE: los datos de ejemplo solo se cargan a propósito y una sola vez."""
import os
import tempfile

_tmp = tempfile.NamedTemporaryFile(suffix=".db", delete=False)
_tmp.close()
os.environ.setdefault("DATABASE_URL", f"sqlite:///{_tmp.name}")

from sqlalchemy import create_engine  # noqa: E402
from sqlalchemy.orm import sessionmaker  # noqa: E402

from app import models  # noqa: E402,F401  (registra las tablas)
from app.database import Base  # noqa: E402
from app.models import Member, User  # noqa: E402
from app.seed import demo_mode, seed_demo_if_fresh  # noqa: E402


def _session():
    engine = create_engine("sqlite://")
    Base.metadata.create_all(bind=engine)
    return sessionmaker(bind=engine)()


def test_sin_demo_mode_no_siembra(monkeypatch):
    monkeypatch.delenv("DEMO_MODE", raising=False)
    assert demo_mode() is False
    db = _session()
    seed_demo_if_fresh(db)
    assert db.query(Member).count() == 0


def test_con_demo_mode_siembra_una_vez(monkeypatch):
    monkeypatch.setenv("DEMO_MODE", "1")
    db = _session()
    seed_demo_if_fresh(db)
    assert db.query(Member).count() > 0


def test_no_vuelve_a_sembrar_si_ya_hubo_un_primer_uso(monkeypatch):
    monkeypatch.setenv("DEMO_MODE", "1")
    db = _session()
    seed_demo_if_fresh(db)
    db.add(User(name="Admin", email="a@gym.co", password_hash="x", role="owner"))
    db.query(Member).delete()
    db.commit()
    seed_demo_if_fresh(db)  # simula un reinicio con la lista de miembros vacía
    assert db.query(Member).count() == 0
