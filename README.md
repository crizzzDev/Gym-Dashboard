# GymPro — Panel de gestión para gimnasios

[![Pruebas del backend](https://github.com/crizzzDev/Gym-Dashboard/actions/workflows/tests.yml/badge.svg)](https://github.com/crizzzDev/Gym-Dashboard/actions/workflows/tests.yml)

Panel administrativo para un gimnasio: miembros, membresías y pagos, control de acceso, reservas de clases,
turnos del equipo, inventario, alertas y reportes. **Proyecto de portafolio** con frontend en HTML/CSS/JS vanilla y
backend en **FastAPI + SQLAlchemy** (SQLite en local, Postgres en producción). Funciona en escritorio y en móvil.

**▶ Demo en vivo:** https://crizzzdev.github.io/Gym-Dashboard/ (datos simulados en tu navegador, sin backend).
Entra con `admin@gymanalytics.co` / `gympro123` (administrador) o `Trainer646` / `entrena123` (entrenador).

> Las tarjetas "Ingresos de Hoy" y "Nuevas Inscripciones", las gráficas del Dashboard, la actividad reciente y la
> bandeja de mensajes son **datos de ejemplo** a propósito, para mostrar cómo se vería el panel con actividad
> (llevan la etiqueta *Datos de ejemplo*). Todo lo demás sale de la API.

## Capturas

| | |
|---|---|
| ![Miembros](docs/screenshots/escritorio-miembros.png) | ![Pagos](docs/screenshots/escritorio-pagos.png) |
| ![Clases](docs/screenshots/escritorio-clases.png) | ![Acceso](docs/screenshots/escritorio-acceso.png) |
| ![Turnos de la semana](docs/screenshots/escritorio-entrenadores.png) | ![Inventario](docs/screenshots/escritorio-inventario.png) |
| ![Alertas](docs/screenshots/escritorio-alertas.png) | ![Reportes](docs/screenshots/escritorio-reportes.png) |

**En el móvil** las tablas pasan a tarjetas (sin deslizar de lado) y Miembros y Programas se abren en un cuadro de detalle:

| Menú | Miembros | Detalle | Pagos | Turnos |
|---|---|---|---|---|
| <img src="docs/screenshots/movil-menu.png" width="150"> | <img src="docs/screenshots/movil-miembros.png" width="150"> | <img src="docs/screenshots/movil-detalle.png" width="150"> | <img src="docs/screenshots/movil-pagos.png" width="150"> | <img src="docs/screenshots/movil-turnos.png" width="150"> |

## Qué incluye

- **Miembros y membresías**: directorio con buscador en vivo, código por miembro (`GP-0001`), estado de la membresía
  (al día, por vencer, vencida, sin pago) y notas de evolución.
- **Pagos** (administrador): cobros pendientes, pagos de 1 a 12 meses, historial e ingresos del mes.
- **Acceso**: registro de entradas con lector de códigos o a mano, con aviso del estado de la membresía.
- **Clases**: reservas con cupo por área, lista de espera automática y regla de membresía vigente.
- **Equipo**: invitaciones de un solo uso, horario semanal con validación (cobertura y máximo 42 h), cambios de
  turno con aprobación y horas trabajadas.
- **Alertas, inventario y reportes**: equipos dañados o con poco stock, turnos sin cubrir, miembros que dejaron de
  venir, exportación a CSV y registro de cambios.
- **Roles**: administrador y entrenador, con permisos distintos en la interfaz y en la API.
- **Tema claro y oscuro**, y diseño adaptable a móvil.

## Entrar a la demostración

| Rol | Usuario | Contraseña |
|---|---|---|
| Administrador | `admin@gymanalytics.co` | `gympro123` |
| Entrenador | `Trainer646` (también `Trainer214`, `387`, `520`, `733`, `158`, `902`, `471`) | `entrena123` |

Son credenciales de **demostración** de la vista previa simulada (`preview/`); en el backend real el primer uso crea
la cuenta del administrador y los entrenadores entran con una invitación (ver más abajo).

## Decisiones técnicas

- **Contraseñas con scrypt** y sesiones con **token opaco en cookie HttpOnly** (no JWT en `localStorage`); límite de
  intentos de inicio de sesión.
- **Permisos en el servidor**: dependencias `require_staff` / `require_owner` en cada ruta; la interfaz solo oculta,
  nunca es la barrera.
- **Cabeceras de seguridad** en todas las respuestas: `Content-Security-Policy` (solo recursos propios, jsDelivr y Google Fonts), `X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`, `Strict-Transport-Security` bajo https y `Cache-Control: no-store` en la API.
- **Cambio de contraseña** que exige la actual, valida la nueva y cierra las demás sesiones de la cuenta; todo queda en el registro de cambios.
- **Reglas de negocio en un solo lugar**: precios y estado de membresía en `backend/app/billing.py`; horario efectivo
  (turnos fijos + cambios aprobados) en `backend/app/schedule.py`.
- **Registro de cambios** (`audit.py`) guardado en la misma transacción que cada operación.
- **CSV seguros**: BOM para que Excel respete las tildes y escape de celdas que empiezan con `=`, `+`, `-` o `@`.
- **Móvil**: en pantallas pequeñas las filas pasan a tarjetas con la etiqueta de cada dato, los modales atrapan el
  foco y las zonas táctiles miden al menos ~36 px.
- **Vista previa sin backend**: `preview/mock-api.js` replica las reglas del servidor para poder probar la interfaz
  con un solo archivo HTML.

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
| PATCH  | `/api/auth/me`            | Cambia el nombre de la cuenta |
| POST   | `/api/auth/password`      | Cambia la contraseña (pide la actual; cierra las demás sesiones de la cuenta) |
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
| `DEMO_MODE` | `1` carga datos de ejemplo (miembros, programas, pagos, inventario) en una **base nueva**. No vuelve a sembrar si ya hubo un primer uso | desactivado |
| `GYM_TZ_OFFSET` | Zona horaria del gimnasio (desfase respecto a UTC) | `-5` |
| `CORS_ORIGINS` | Orígenes permitidos separados por coma. Solo si sirves el front desde otro dominio | desactivado (mismo origen) |

## Pruebas del backend

```bash
cd backend
pip install -r requirements-dev.txt
pytest -q
```

Cubren el flujo completo (cuentas, invitaciones, permisos por rol, límite de intentos, pagos, clases, turnos, inventario, reportes), el cambio de contraseña, las cabeceras de seguridad y el `DEMO_MODE`. Necesitan Python 3.11.

También se ejecutan solas en **GitHub Actions** en cada subida a `main` (insignia al inicio de este README), así que no hace falta instalar nada para ver si pasan.

## Despliegue en Render

SQLite **no es apto para producción en Render** (el disco es efímero y se borra en cada deploy). Usa Postgres:
el archivo `render.yaml` crea el servicio web y una base Postgres y conecta `DATABASE_URL` automáticamente.

## Persistencia

En local, los datos se guardan en `backend/gympro.db` (SQLite, creado en el primer arranque y excluido de git). Por defecto la base arranca **vacía** y el primer uso crea la cuenta del administrador. Para ver el panel con miembros, programas, pagos e inventario de ejemplo, arranca con `DEMO_MODE=1` (solo se siembra en una base nueva, sin cuentas: si ya usaste el sistema y vacías la lista, un reinicio no la vuelve a llenar). Para resetear la base, elimina el archivo `gympro.db` y reinicia. Todas las variables están en `.env.example`.

## Funcionalidades destacadas

- **Buscador en vivo**: el input del topbar filtra por nombre, email o disciplina y actualiza la tabla en tiempo real. Si estás en otra vista, salta automáticamente a la lista de Miembros.
- **Editar y eliminar miembros**: el enlace "Editar" de la tabla abre un modal para modificar nombre, email, plan, disciplina y estado, o eliminar al miembro. Un email repetido devuelve un error claro (409).
- **Alta de miembros**: el botón "+ Agregar miembro" crea un miembro nuevo en la base de datos. Aparece al instante en la tabla y queda persistido entre recargas.
- **Stats reactivos**: el contador "Miembros Activos" se lee de `/api/stats` y se actualiza con cada alta, edición o baja.

> Nota: las tarjetas "Ingresos de Hoy" y "Nuevas Inscripciones", las gráficas, la actividad reciente y los mensajes del dashboard son datos de ejemplo (llevan la etiqueta *Datos de ejemplo*).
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

## Próximos pasos

- **Portal del miembro** con su código QR de acceso, sus reservas y su estado de membresía.
- **Migraciones con Alembic** en lugar de agregar columnas al arrancar.
- **Pagos en línea** (pasarela) con conciliación automática.
- **Habeas Data** (Ley 1581 de 2012, Colombia): consentimiento, política de privacidad y exportación o borrado de datos.
- **Copias de seguridad** de la base de datos y límite de intentos compartido (Redis) si se corre en varias instancias.
- **Recordatorios por WhatsApp o correo** para membresías por vencer y clases reservadas.
