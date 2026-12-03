import os
from pathlib import Path
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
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

# Cabeceras de seguridad en todas las respuestas. La política de contenido (CSP) permite lo que el
# front usa hoy: sus propios archivos, ApexCharts desde jsDelivr y las fuentes de Google. Se omite en
# /docs y /redoc, que cargan Swagger/ReDoc desde otro CDN con scripts propios.
_CSP = "; ".join([
    "default-src 'self'",
    "script-src 'self' 'unsafe-inline' https://cdn.jsdelivr.net",
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' https://fonts.gstatic.com data:",
    "img-src 'self' data: blob:",
    "connect-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
])
_NO_CSP_PATHS = ("/docs", "/redoc", "/openapi.json")


@app.middleware("http")
async def security_headers(request: Request, call_next):
    response = await call_next(request)
    h = response.headers
    h.setdefault("X-Content-Type-Options", "nosniff")
    h.setdefault("X-Frame-Options", "DENY")
    h.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
    h.setdefault("Permissions-Policy", "camera=(), microphone=(), geolocation=(), payment=()")
    if not request.url.path.startswith(_NO_CSP_PATHS):
        h.setdefault("Content-Security-Policy", _CSP)
    forwarded = request.headers.get("x-forwarded-proto", "").split(",")[0].strip()
    if request.url.scheme == "https" or forwarded == "https":
        h.setdefault("Strict-Transport-Security", "max-age=31536000; includeSubDomains")
    if request.url.path.startswith("/api/"):
        h.setdefault("Cache-Control", "no-store")  # los datos de la API no se guardan en cachés
    return response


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
