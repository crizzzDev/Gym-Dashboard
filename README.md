# GymPro — Panel Administrativo Full-Stack

Panel administrativo para gimnasios con frontend en HTML/CSS/JS vanilla + ApexCharts y backend en **FastAPI + SQLite**.

```
gym-dashboard-fullstack/
├── backend/
│   ├── app/             # FastAPI app: rutas, modelos, esquemas, seed
│   ├── requirements.txt
│   └── run.py           # entrypoint (uvicorn)
└── frontend/
    ├── index.html       # markup
    ├── styles.css       # estilos
    ├── app.js           # lógica del dashboard
    └── api.js           # cliente fetch
```

## Cómo correrlo

Requisitos: **Python 3.10+**

```powershell
cd backend
pip install -r requirements.txt
python run.py
```

Luego abrir **http://127.0.0.1:8000** en el navegador.

## Vista previa sin backend

```bash
python tools/build_preview.py
```

Genera `preview/gympro-preview.html`: el frontend en un solo archivo con una API simulada (los datos viven en el
navegador), para abrirlo con doble clic. Vuelve a ejecutarlo cada vez que edites `frontend/`.

## Endpoints (FastAPI)

| Método | Ruta | Descripción |
|---|---|---|
| GET    | `/api/members?q=`         | Listar miembros (filtro por nombre/email) |
| POST   | `/api/members`            | Crear miembro |
| PUT    | `/api/members/{id}`       | Actualizar miembro |
| DELETE | `/api/members/{id}`       | Eliminar miembro |
| GET    | `/api/programs`           | Listar programas |
| POST   | `/api/programs`           | Crear programa |
| PUT    | `/api/programs/{id}`      | Actualizar programa |
| DELETE | `/api/programs/{id}`      | Eliminar programa |
| GET    | `/api/stats`              | Totales: miembros, activos, programas |
| POST   | `/api/auth/verify`        | Verifica credenciales de administrador (para "Editar perfil") |

📘 **Documentación interactiva**: http://127.0.0.1:8000/docs (Swagger UI generado automáticamente).

## Variables de entorno

| Variable | Para qué sirve | Por defecto |
|---|---|---|
| `PORT` | Puerto del servidor (Render lo define solo) | `8000` |
| `DATABASE_URL` | Base de datos. Con Postgres los datos sobreviven a los redeploys | SQLite local (`backend/gympro.db`) |
| `ADMIN_EMAIL` / `ADMIN_PASSWORD` | Credenciales que pide el botón "Editar perfil". **Obligatorias en producción** (sin ellas `/api/auth/verify` responde 503) | En local (SQLite): `admin@gymanalytics.co` / `gympro123` |
| `CORS_ORIGINS` | Orígenes permitidos separados por coma. Solo si sirves el front desde otro dominio | desactivado (mismo origen) |

## Despliegue en Render

SQLite **no es apto para producción en Render** (el disco es efímero y se borra en cada deploy). Usa Postgres:
el archivo `render.yaml` crea el servicio web y una base Postgres y conecta `DATABASE_URL` automáticamente.

## Persistencia

En local, los datos se guardan en `backend/gympro.db` (SQLite, creado en el primer arranque y excluido de git). En el primer inicio se cargan **6 miembros y 6 programas de ejemplo** (seed). Para resetear la base, eliminá el archivo `gympro.db` y reiniciá.

## Funcionalidades destacadas

- **Buscador en vivo**: el input del topbar filtra por nombre, email o disciplina y actualiza la tabla en tiempo real. Si estás en otra vista, salta automáticamente a la lista de Miembros.
- **Editar y eliminar miembros**: el enlace "Editar" de la tabla abre un modal para modificar nombre, email, plan, disciplina y estado, o eliminar al miembro. Un email repetido devuelve un error claro (409).
- **Registro de miembros**: el formulario "Registrarse" (lateral izquierdo → Acceso → Registrarse) crea un miembro nuevo en la base de datos. Aparece al instante en la tabla y queda persistido entre recargas.
- **Stats reactivos**: el contador "Miembros Activos" se lee de `/api/stats` y se actualiza con cada alta, edición o baja.

> Nota: el resto de tarjetas, gráficas, actividad y alertas del dashboard son datos de ejemplo (aún no vienen de la API). El panel tampoco tiene autenticación todavía.
- **Sección "Mi Perfil"**: ajustada para que el banner y el avatar no se superpongan con la barra superior.

## Stack

- **Backend**: FastAPI 0.115, SQLAlchemy 2.0, Pydantic 2, SQLite, Uvicorn.
- **Frontend**: HTML + CSS + JS vanilla, ApexCharts (CDN), Plus Jakarta Sans.
