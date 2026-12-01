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
| GET    | `/api/auth/status`        | ¿Falta crear la cuenta del administrador? (`needs_setup`) |
| POST   | `/api/auth/setup`         | Crea al administrador (solo si aún no hay usuarios) |
| POST   | `/api/auth/login`         | Inicia sesión (cookie HttpOnly) |
| POST   | `/api/auth/logout`        | Cierra la sesión |
| GET    | `/api/auth/me`            | Usuario de la sesión actual |
| POST   | `/api/auth/verify`        | Reconfirma la contraseña de quien tiene sesión (candado de "Editar perfil") |
| POST   | `/api/auth/accept-invite` | Un entrenador crea su cuenta con una invitación |
| GET    | `/api/trainers`           | Entrenadores e invitaciones pendientes (solo administrador) |
| POST   | `/api/trainers/invitations` | Invitar a un entrenador; devuelve el código una sola vez (solo administrador) |
| DELETE | `/api/trainers/invitations/{id}` | Revocar una invitación (solo administrador) |
| PATCH  | `/api/trainers/{id}`      | Activar/desactivar a un entrenador o cambiar sus especialidades (solo administrador; al desactivarlo se liberan sus turnos) |
| GET    | `/api/trainers/schedule`  | Turnos de la semana (todo el personal) |
| PUT    | `/api/trainers/schedule`  | Reemplaza los turnos; valida choques, entrenadores activos y máximo 42 h/semana (solo administrador) |

### Roles y permisos

| Acción | Administrador | Entrenador |
| --- | :---: | :---: |
| Ver miembros, programas y stats | ✅ | ✅ |
| Crear y editar miembros | ✅ | ✅ |
| Eliminar miembros | ✅ | ❌ |
| Crear, editar y eliminar programas | ✅ | ❌ |
| Ver el equipo (lista de entrenadores, especialidades y semana) | ✅ | ✅ (pestaña *Equipo*, solo lectura) |
| Invitar, desactivar, editar especialidades y asignar turnos | ✅ | ❌ |
| Ver presupuestos, Ingresos y Ventas | ✅ | ❌ |

El **primer uso** del sistema crea la cuenta del administrador (la pestaña *Registrarse* pide nombre, correo y contraseña). A partir de ahí el registro público se cierra: los entrenadores entran solo con una **invitación** del administrador (enlace o código de un solo uso que vence a los 7 días). Los miembros del gimnasio no tienen cuenta todavía (segunda parte del proyecto).

**Cómo entra cada uno:** el administrador, con su **correo**; los entrenadores, con su **usuario `Trainer` + 3 últimos dígitos de la cédula** (por ejemplo `Trainer646`) y su contraseña. Al invitar, el administrador escribe esos 3 dígitos; si el usuario ya existe o está reservado por otra invitación, el sistema pide otros dígitos. El correo del entrenador queda como dato de contacto y ya no sirve para iniciar sesión. Si tu base de datos ya existía, al arrancar se agrega sola la columna `username`.

📘 **Documentación interactiva**: http://127.0.0.1:8000/docs (Swagger UI generado automáticamente).

## Variables de entorno

| Variable | Para qué sirve | Por defecto |
|---|---|---|
| `PORT` | Puerto del servidor (Render lo define solo) | `8000` |
| `DATABASE_URL` | Base de datos. Con Postgres los datos sobreviven a los redeploys | SQLite local (`backend/gympro.db`) |
| `ENABLE_DOCS` | Pon `1` para mostrar `/docs` en producción. En local siempre está activo | desactivado con `DATABASE_URL` |
| `FORWARDED_ALLOW_IPS` | Proxies de confianza para leer `X-Forwarded-*` (IP real y https) | `*` |
| `CORS_ORIGINS` | Orígenes permitidos separados por coma. Solo si sirves el front desde otro dominio | desactivado (mismo origen) |

## Pruebas del backend

```bash
cd backend
pip install -r requirements-dev.txt
pytest -q
```

Cubre el flujo completo: crear al administrador, login, invitaciones, permisos por rol y límite de intentos.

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

## Turnos y datos de demostración

El gimnasio abre 12 h (mañana 06:00–12:00, tarde 12:00–18:00, lunes a sábado). En cada turno debe haber **una persona por zona**: pesas, crossfit y clases (pilates, cardio, spinning, yoga… un solo entrenador que alterna sus clases). El administrador asigna los turnos en *Entrenadores → Turnos de la semana*; los huecos aparecen en rojo.

Para ver el panel con 5 entrenadores de ejemplo y su horario rotativo (solo en desarrollo; cada contraseña aleatoria se muestra una vez):

```bash
cd backend
python seed_demo.py --confirmar
```

Las reglas (horas, máximo semanal, quién cubre a quién) están en `backend/roster.py`.

## Acceso y pagos

- **Acceso** (administrador y entrenadores): registra la entrada de un miembro con su código (`GP-0007`), nombre o correo. Funciona con un lector de códigos tipo teclado. Avisa si la membresía está al día, por vencer (≤ 7 días), vencida o sin pagos. Un segundo registro en 10 minutos no cuenta como otra visita. La tarjeta "Asistencias Hoy" del dashboard usa estos datos reales.
- **Pagos** (solo administrador): cobros pendientes, botón "Recordar" (abre un correo prellenado al miembro), registro de pagos de 1 a 12 meses (suma al final de la membresía vigente o cuenta desde hoy si venció), historial e ingresos del mes. Precios en `backend/app/billing.py` (`PLAN_PRICES`). La zona horaria del gimnasio es `GYM_TZ_OFFSET` (por defecto -5, Colombia).
- Las bases ya creadas reciben la columna `paid_until` al arrancar; los miembros antiguos aparecen "sin pago" hasta registrar su primer pago.

## Clases y reservas

- **Clases** (administrador y entrenadores): cada turno del horario en un área con cupo es una clase (fecha + mañana/tarde + área); el instructor sale de "Turnos de la semana". Pesas es de uso libre y no se reserva. Cupos en `backend/app/routes/classes.py` (`CAPACITY`).
- Reglas: hasta 14 días antes, solo con la membresía vigente en la fecha de la clase, un miembro no puede tener dos clases en el mismo turno. Si la clase está llena queda en **lista de espera** y el primero sube solo cuando alguien cancela.

## Equipo: cambios de turno, horas y notas

- **Cambios de turno** (pestaña Entrenadores/Equipo): un entrenador pide que lo cubran en uno de sus turnos de los próximos 30 días (puede proponer a quien lo cubra). El administrador aprueba (elige o confirma el reemplazo) o rechaza. Al aprobar, ese día el instructor de la clase y las horas pasan al reemplazo (`backend/app/schedule.py`); si se cancela, el turno vuelve a su titular. Se rechaza si el reemplazo ya tiene turno en ese horario o pasaría de 42 h esa semana. Si el administrador reasigna el horario fijo, los reemplazos que ya no aplican se ignoran. Al desactivar a un entrenador se cancelan sus cambios abiertos.
- **Horas trabajadas**: turnos y horas de la semana (con tope de 42 h) y del mes hasta hoy; el administrador ve a todos y cada entrenador solo las suyas.
- **Notas por miembro** (botón "Notas" en Miembros): evolución, medidas, lesión u otra nota, con peso opcional. Las escribe cualquiera del equipo; las borra su autor o el administrador.

## Alertas, inventario, reportes y registro

- **Alertas** (administrador y entrenadores): equipos dañados, en mantenimiento o con stock bajo; turnos de los próximos 7 días sin cubrir (falta pesas, CrossFit o una clase); y miembros con la membresía al día que llevan 7, 14 o 30+ días sin venir, con un botón que abre un correo prellenado. Reemplazan las alertas de ejemplo de la plantilla.
- **Inventario** (administrador y entrenadores): máquinas, accesorios y suplementos con cantidad (botones + y −), mínimo para avisar y estado (funciona / en mantenimiento / dañado). Borrar es solo del administrador.
- **Reportes** (solo administrador): resumen del mes (ingresos, visitas, miembros nuevos, por cobrar) y exportación a CSV de miembros, pagos, asistencias y horas del equipo. Los CSV llevan BOM para que Excel respete las tildes y escapan celdas que empiezan con `=`, `+`, `-` o `@` (inyección de fórmulas).
- **Registro de cambios** (solo administrador): quién creó, editó o borró miembros, pagos, programas, turnos, entrenadores e inventario (`backend/app/audit.py`). Se guarda junto con cada operación.
