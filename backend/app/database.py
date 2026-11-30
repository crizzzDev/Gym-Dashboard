import os
from pathlib import Path

from sqlalchemy import create_engine, inspect, text
from sqlalchemy.orm import sessionmaker, declarative_base

DB_PATH = Path(__file__).resolve().parent.parent / "gympro.db"

# En producción define DATABASE_URL (p. ej. la URL de Postgres de Render).
# Sin ella se usa SQLite local, útil para desarrollo.
DATABASE_URL = os.environ.get("DATABASE_URL", f"sqlite:///{DB_PATH}")

# Render/Heroku entregan "postgres://", pero SQLAlchemy 2 exige "postgresql://".
if DATABASE_URL.startswith("postgres://"):
    DATABASE_URL = DATABASE_URL.replace("postgres://", "postgresql://", 1)

connect_args = {"check_same_thread": False} if DATABASE_URL.startswith("sqlite") else {}

engine = create_engine(DATABASE_URL, connect_args=connect_args, pool_pre_ping=True)
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
Base = declarative_base()


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def ensure_columns() -> None:
    """Agrega la columna `username` si la base ya existía sin ella (create_all no modifica tablas existentes)."""
    insp = inspect(engine)
    tables = set(insp.get_table_names())
    with engine.begin() as conn:
        for table in ("users", "invitations"):
            if table in tables and "username" not in {c["name"] for c in insp.get_columns(table)}:
                conn.execute(text(f"ALTER TABLE {table} ADD COLUMN username VARCHAR(20)"))
        if "members" in tables and "paid_until" not in {c["name"] for c in insp.get_columns("members")}:
            conn.execute(text("ALTER TABLE members ADD COLUMN paid_until VARCHAR(10)"))
        if "users" in tables:
            conn.execute(text("CREATE UNIQUE INDEX IF NOT EXISTS ix_users_username ON users (username)"))
