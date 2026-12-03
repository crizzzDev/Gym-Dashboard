import os
from pathlib import Path
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from .database import Base, engine, SessionLocal, ensure_columns
from .routes import alerts, attendance, auth, classes, inventory, notes, reports, shifts, members, payments, programs, stats, trainers
from .seed import seed_demo_if_fresh


FRONTEND_DIR = Path(__file__).resolve().parent.parent.parent / "frontend"


@asynccontextmanager
async def lifespan(app: FastAPI):
    Base.metadata.create_all(bind=engine)
    ensure_columns()
    db = SessionLocal()
    try:
        seed_demo_if_fresh(db)
    finally:
        db.close()
    yield


# La documentación interactiva (/docs) solo está activa en local, o con ENABLE_DOCS=1.
_docs_on = os.environ.get("ENABLE_DOCS") == "1" or not os.environ.get("DATABASE_URL")

app = FastAPI(
    title="GymPro API",
    description="Backend del panel administrativo GymPro — CRUD de miembros y programas.",
    version="1.0.0",
    lifespan=lifespan,
    docs_url="/docs" if _docs_on else None,
    redoc_url="/redoc" if _docs_on else None,
    openapi_url="/openapi.json" if _docs_on else None,
)

# El frontend se sirve desde este mismo origen, así que CORS no hace falta.
# Solo se activa si defines CORS_ORIGINS="https://mi-sitio.com,https://otro.com".
_origins = [o.strip() for o in os.environ.get("CORS_ORIGINS", "").split(",") if o.strip()]
if _origins:
    app.add_middleware(
        CORSMiddleware,
        allow_origins=_origins,
        allow_methods=["*"],
        allow_headers=["*"],
    )

app.include_router(members.router, prefix="/api")
app.include_router(programs.router, prefix="/api")
app.include_router(stats.router, prefix="/api")
app.include_router(auth.router, prefix="/api")
app.include_router(trainers.router, prefix="/api")
app.include_router(attendance.router, prefix="/api")
app.include_router(classes.router, prefix="/api")
app.include_router(shifts.router, prefix="/api")
app.include_router(notes.router, prefix="/api")
app.include_router(inventory.router, prefix="/api")
app.include_router(alerts.router, prefix="/api")
app.include_router(reports.router, prefix="/api")
app.include_router(payments.router, prefix="/api")

app.mount("/", StaticFiles(directory=str(FRONTEND_DIR), html=True), name="frontend")
