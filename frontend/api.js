// ── API CLIENT ────────────────────────────────────────────────
// Thin wrapper around fetch for the GymPro backend.
const API_BASE = "/api";

// Estas rutas devuelven 401 cuando las credenciales son incorrectas; eso no significa "sesión vencida".
const _NO_SESSION_EVENT = ["/auth/login", "/auth/setup", "/auth/accept-invite", "/auth/me", "/auth/status"];

async function _request(path, opts = {}) {
  const res = await fetch(`${API_BASE}${path}`, {
    headers: { "Content-Type": "application/json" },
    credentials: "same-origin", // la sesión viaja en una cookie HttpOnly
    ...opts,
  });
  if (!res.ok) {
    let detail = `HTTP ${res.status}`;
    try {
      const body = await res.json();
      if (body && typeof body.detail === 'string') {
        detail = body.detail;
      } else if (res.status === 422) {
        // FastAPI devuelve una lista de errores técnicos; mostramos un mensaje claro.
        detail = 'Datos inválidos: revisa los campos y que el correo tenga formato nombre@dominio.com';
      }
    } catch (_) { /* ignore */ }
    if (res.status === 401 && !_NO_SESSION_EVENT.includes(path)) {
      window.dispatchEvent(new Event("gympro:unauthorized"));
    }
    throw new Error(detail);
  }
  if (res.status === 204) return null;
  return res.json();
}

// Descarga un archivo de texto (CSV) con la sesión actual. Devuelve { filename, text }.
async function _download(path) {
  const res = await fetch(`${API_BASE}${path}`, { credentials: "same-origin" });
  if (!res.ok) {
    let detail = `HTTP ${res.status}`;
    try { const b = await res.json(); if (b && typeof b.detail === "string") detail = b.detail; } catch (_) { /* ignore */ }
    if (res.status === 401) window.dispatchEvent(new Event("gympro:unauthorized"));
    throw new Error(detail);
  }
  const m = /filename="([^"]+)"/.exec(res.headers.get("Content-Disposition") || "");
  return { filename: m ? m[1] : "reporte.csv", text: await res.text() };
}

const _json = (method, body) => ({ method, body: JSON.stringify(body) });

window.api = {
  members: {
    list:   (q = "") => _request(`/members${q ? `?q=${encodeURIComponent(q)}` : ""}`),
    create: (data)  => _request(`/members`, { method: "POST", body: JSON.stringify(data) }),
    update: (id, data) => _request(`/members/${id}`, { method: "PUT", body: JSON.stringify(data) }),
    remove: (id)    => _request(`/members/${id}`, { method: "DELETE" }),
  },
  programs: {
    list:   ()      => _request(`/programs`),
    create: (data)  => _request(`/programs`, { method: "POST", body: JSON.stringify(data) }),
    update: (id, data) => _request(`/programs/${id}`, { method: "PUT", body: JSON.stringify(data) }),
    remove: (id)    => _request(`/programs/${id}`, { method: "DELETE" }),
  },
  attendance: {
    checkin: (code) => _request(`/attendance/checkin`, _json("POST", { code })),
    today:   ()     => _request(`/attendance/today`),
  },
  inventory: {
    list:   ()         => _request(`/inventory`),
    create: (data)     => _request(`/inventory`, _json("POST", data)),
    update: (id, data) => _request(`/inventory/${id}`, _json("PATCH", data)),
    remove: (id)       => _request(`/inventory/${id}`, { method: "DELETE" }),
  },
  alerts: {
    get: (days = 14) => _request(`/alerts?days=${days}`),
  },
  reports: {
    summary:   (month = "") => _request(`/reports/summary?month=${encodeURIComponent(month)}`),
    exportCsv: (kind, month = "") => _download(`/reports/export/${kind}?month=${encodeURIComponent(month)}`),
    audit:     ()           => _request(`/reports/audit`),
  },
  shifts: {
    swaps:       ()         => _request(`/shifts/swaps`),
    requestSwap: (data)     => _request(`/shifts/swaps`, _json("POST", data)),
    decide:      (id, data) => _request(`/shifts/swaps/${id}`, _json("PATCH", data)),
    hours:       ()         => _request(`/shifts/hours`),
  },
  notes: {
    list:   (memberId)         => _request(`/members/${memberId}/notes`),
    add:    (memberId, data)   => _request(`/members/${memberId}/notes`, _json("POST", data)),
    remove: (memberId, noteId) => _request(`/members/${memberId}/notes/${noteId}`, { method: "DELETE" }),
  },
  classes: {
    list:    (days = 7) => _request(`/classes?days=${days}`),
    reserve: (data)     => _request(`/classes/reservations`, _json("POST", data)),
    cancel:  (id)       => _request(`/classes/reservations/${id}`, { method: "DELETE" }),
  },
  payments: {
    due:      ()  => _request(`/payments/due`),
    history:  ()  => _request(`/payments`),
    summary:  ()  => _request(`/payments/summary`),
    register: (data) => _request(`/payments`, _json("POST", data)),
  },
  stats: {
    get: () => _request(`/stats`),
  },
  auth: {
    status:       ()  => _request(`/auth/status`),
    me:           ()  => _request(`/auth/me`),
    login:        (identifier, password) => _request(`/auth/login`, _json("POST", { identifier, password })),
    logout:       ()  => _request(`/auth/logout`, { method: "POST" }),
    setup:        (data) => _request(`/auth/setup`, _json("POST", data)),
    acceptInvite: (data) => _request(`/auth/accept-invite`, _json("POST", data)),
    // Reconfirma la contraseña de quien ya tiene sesión (candado de "Editar perfil").
    verify:       (password) => _request(`/auth/verify`, _json("POST", { password })),
    updateMe:     (name) => _request(`/auth/me`, _json("PATCH", { name })),
    changePassword: (current_password, new_password) => _request(`/auth/password`, _json("POST", { current_password, new_password })),
  },
  trainers: {
    list:             ()  => _request(`/trainers`),
    invite:           (data) => _request(`/trainers/invitations`, _json("POST", data)),
    revokeInvitation: (id) => _request(`/trainers/invitations/${id}`, { method: "DELETE" }),
    setActive:        (id, active) => _request(`/trainers/${id}`, _json("PATCH", { active })),
    setSpecialties:   (id, specialties) => _request(`/trainers/${id}`, _json("PATCH", { specialties })),
    schedule:         ()  => _request(`/trainers/schedule`),
    saveSchedule:     (shifts) => _request(`/trainers/schedule`, _json("PUT", { shifts })),
  },
};
