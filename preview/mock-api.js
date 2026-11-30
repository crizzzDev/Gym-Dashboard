// ── API SIMULADA (solo para la vista previa) ──────────────────
// Reemplaza a frontend/api.js: mismos métodos, pero los datos viven en el navegador.
// Replica las reglas del backend: email único (409), validación y 404.
(function () {
  const KEY = 'gympro-preview-v1-c';
  const PALETTE = ['#e94560', '#0891b2', '#059669', '#d97706', '#7c3aed', '#be123c'];
  const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
  const INVALID = 'Datos inválidos: revisa el nombre y que el correo tenga formato nombre@dominio.com';

  const SEED = {
    members: [
      { id: 1, initials: 'LC', color: '#e94560', name: 'Laura Castro',    email: 'laura@gmail.com',  plan: ['Premium', 'CrossFit'], active: true,  date: '12/01/25' },
      { id: 2, initials: 'JR', color: '#0891b2', name: 'Juan Rodríguez',  email: 'juan@gmail.com',   plan: ['Básico',  'Pesas'],    active: true,  date: '03/03/25' },
      { id: 3, initials: 'AM', color: '#059669', name: 'Andrés Mejía',    email: 'andres@gmail.com', plan: ['Premium', 'Spinning'], active: false, date: '18/11/24' },
      { id: 4, initials: 'VG', color: '#d97706', name: 'Valentina Gómez', email: 'vale@gmail.com',   plan: ['Premium', 'Yoga'],     active: true,  date: '05/02/25' },
      { id: 5, initials: 'DR', color: '#7c3aed', name: 'Diego Ruiz',      email: 'diego@gmail.com',  plan: ['Básico',  'Cardio'],   active: false, date: '22/09/24' },
      { id: 6, initials: 'SM', color: '#be123c', name: 'Sofía Martínez',  email: 'sofia@gmail.com',  plan: ['Premium', 'Pilates'],  active: true,  date: '30/04/25' },
      { id: 7, initials: 'CT', color: '#e94560', name: 'Camilo Torres', email: 'camilo@gmail.com', plan: ['Básico', 'Pesas'], active: true, date: '14/02/25' },
      { id: 8, initials: 'DP', color: '#0891b2', name: 'Daniela Parra', email: 'daniela@gmail.com', plan: ['Premium', 'Zumba'], active: true, date: '09/03/25' },
      { id: 9, initials: 'MV', color: '#059669', name: 'Mateo Vargas', email: 'mateo@gmail.com', plan: ['Básico', 'Funcional'], active: true, date: '21/01/25' },
      { id: 10, initials: 'IC', color: '#d97706', name: 'Isabella Cano', email: 'isabella@gmail.com', plan: ['Premium', 'Pilates'], active: true, date: '02/05/25' },
      { id: 11, initials: 'SR', color: '#7c3aed', name: 'Santiago Rojas', email: 'santiago@gmail.com', plan: ['Premium', 'CrossFit'], active: true, date: '17/12/24' },
      { id: 12, initials: 'MD', color: '#be123c', name: 'Mariana Duque', email: 'mariana@gmail.com', plan: ['Básico', 'Yoga'], active: false, date: '11/08/24' },
      { id: 13, initials: 'FO', color: '#e94560', name: 'Felipe Ospina', email: 'felipe@gmail.com', plan: ['Premium', 'Spinning'], active: true, date: '28/02/25' },
      { id: 14, initials: 'NH', color: '#0891b2', name: 'Natalia Herrera', email: 'natalia@gmail.com', plan: ['Básico', 'Cardio'], active: true, date: '06/04/25' },
      { id: 15, initials: 'EG', color: '#059669', name: 'Esteban Giraldo', email: 'esteban@gmail.com', plan: ['Premium', 'Pesas'], active: true, date: '19/03/25' },
      { id: 16, initials: 'PZ', color: '#d97706', name: 'Paula Zapata', email: 'paula@gmail.com', plan: ['Básico', 'Zumba'], active: true, date: '25/05/25' },
      { id: 17, initials: 'NA', color: '#7c3aed', name: 'Nicolás Arango', email: 'nicolas@gmail.com', plan: ['Premium', 'Funcional'], active: false, date: '03/10/24' },
      { id: 18, initials: 'JM', color: '#be123c', name: 'Juliana Mesa', email: 'juliana@gmail.com', plan: ['Premium', 'Yoga'], active: true, date: '13/04/25' },
      { id: 19, initials: 'KS', color: '#e94560', name: 'Kevin Salazar', email: 'kevin@gmail.com', plan: ['Básico', 'CrossFit'], active: true, date: '08/02/25' },
      { id: 20, initials: 'CB', color: '#0891b2', name: 'Carolina Betancur', email: 'carolina@gmail.com', plan: ['Premium', 'Pilates'], active: true, date: '20/05/25' },
    ],
    programs: [
      { id: 1, logo: 'CF', color: '#e94560', name: 'CrossFit Élite',    members: ['A', 'B', 'C'], budget: '$2,800,000', completion: 80 },
      { id: 2, logo: 'YO', color: '#059669', name: 'Yoga & Meditación', members: ['D', 'E'],      budget: '$950,000',   completion: 60 },
      { id: 3, logo: 'SP', color: '#0891b2', name: 'Spinning Pro',      members: ['F', 'G', 'H'], budget: '$1,200,000', completion: 100 },
      { id: 4, logo: 'PL', color: '#7c3aed', name: 'Pilates Reforma',   members: ['I', 'J'],      budget: '$800,000',   completion: 45 },
      { id: 5, logo: 'BO', color: '#d97706', name: 'Boxeo Funcional',   members: ['K'],           budget: '$1,500,000', completion: 30 },
      { id: 6, logo: 'NA', color: '#0891b2', name: 'Natación Adultos',  members: ['L', 'M'],      budget: 'No asignado', completion: 10 },
    ],
  };

  const clone = (o) => JSON.parse(JSON.stringify(o));

  function load() {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) return JSON.parse(raw);
    } catch (_) { /* sin almacenamiento: se trabaja en memoria */ }
    return clone(SEED);
  }
  const db = load();
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(db)); } catch (_) { /* ignorar */ }
  }

  const nextId = (list) => list.reduce((mx, x) => Math.max(mx, x.id), 0) + 1;
  const pad = (n) => String(n).padStart(2, '0');
  // ── Cobros y asistencia (mismas reglas que backend/app/billing.py) ──
  const PLAN_PRICES = { 'Básico': 90000, 'Premium': 150000 };
  const DAYS_LEFT = [20, 4, -12, 18, -35, 9, 2, 26, 15, 22, -3, 11, 6, 28, 13, -8, 17, 24, 1, 30];
  const isoDate = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const addDays = (n) => { const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() + n); return d; };
  const codeOf = (id) => 'GP-' + String(id).padStart(4, '0');
  const priceOf = (m) => PLAN_PRICES[m.plan[0]] || 90000;
  function addMonthsIso(iso, n) {
    const [y, mo, da] = iso.split('-').map(Number);
    const idx = mo - 1 + n; const yy = y + Math.floor(idx / 12); const mm = idx % 12;
    const last = new Date(yy, mm + 1, 0).getDate();
    return isoDate(new Date(yy, mm, Math.min(da, last)));
  }
  function membershipState(iso) {
    if (!iso) return ['sin_pago', null];
    const [y, mo, da] = iso.split('-').map(Number);
    const t = new Date(); t.setHours(0, 0, 0, 0);
    const days = Math.round((new Date(y, mo - 1, da) - t) / 864e5);
    return [days < 0 ? 'vencida' : days <= 7 ? 'por_vencer' : 'vigente', days];
  }
  if (!db.attendance) db.attendance = [];
  if (!db.reservations) db.reservations = [];
  if (!db.payments) {
    db.payments = [];
    db.members.forEach((m, i) => {
      if (!m.paid_until) m.paid_until = isoDate(addDays(DAYS_LEFT[i % DAYS_LEFT.length]));
      const left = DAYS_LEFT[i % DAYS_LEFT.length];
      db.payments.push({ id: i + 1, member_id: m.id, amount: priceOf(m), months: 1, method: 'efectivo', paid_on: addDays(-Math.max(0, 30 - left)).toISOString(), covers_until: m.paid_until });
    });
  }
  const memberOut = (m) => ({ ...m, code: codeOf(m.id), paid_until: m.paid_until || null });
  const brief = (m) => { const [st, days] = membershipState(m.paid_until); return { id: m.id, name: m.name, initials: m.initials, color: m.color, code: codeOf(m.id), plan: m.plan, paid_until: m.paid_until || null, membership: st, days_left: days }; };
  const today = () => { const d = new Date(); return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${pad(d.getFullYear() % 100)}`; };
  const initialsFrom = (name) => {
    const parts = name.trim().split(/\s+/).filter(Boolean);
    if (!parts.length) return '??';
    return (parts.length === 1 ? parts[0].slice(0, 2) : parts[0][0] + parts[1][0]).toUpperCase();
  };
  const emailTaken = (email, exceptId) => db.members.some((m) => m.email === email && m.id !== exceptId);
  const reply = (v) => new Promise((resolve) => setTimeout(() => resolve(v === undefined ? v : clone(v)), 60));
  const fail = (msg) => new Promise((_, reject) => setTimeout(() => reject(new Error(msg)), 60));

  // ── Cuentas: usuarios, invitaciones y sesión (en el sistema real viven en el servidor) ──
  const ACCT_KEY = 'gympro-preview-accounts-v5';
  const DEMO_TRAINERS = [
    ['Andrés Ruiz', 'andres@gymanalytics.co', ['pesas']],
    ['Valentina Mora', 'valentina@gymanalytics.co', ['pesas']],
    ['Sebastián Cruz', 'sebastian@gymanalytics.co', ['crossfit']],
    ['Camila Herrera', 'camila@gymanalytics.co', ['pilates', 'yoga']],
    ['Julián Vargas', 'julian@gymanalytics.co', ['cardio', 'spinning']],
    ['Daniela Ortiz', 'daniela@gymanalytics.co', ['pesas']],
    ['Mateo Rojas', 'mateo@gymanalytics.co', ['crossfit']],
    ['Laura Gómez', 'laura@gymanalytics.co', ['funcional', 'zumba']],
  ];
  const DEMO_USERNAMES = ['Trainer214', 'Trainer387', 'Trainer520', 'Trainer646', 'Trainer733', 'Trainer158', 'Trainer902', 'Trainer471'];
  const DEMO_SHIFTS = [{"user_id":4,"weekday":0,"block":"am","post":"crossfit"},{"user_id":2,"weekday":0,"block":"am","post":"pesas"},{"user_id":6,"weekday":0,"block":"am","post":"cardio"},{"user_id":8,"weekday":0,"block":"pm","post":"crossfit"},{"user_id":3,"weekday":0,"block":"pm","post":"pesas"},{"user_id":5,"weekday":0,"block":"pm","post":"yoga"},{"user_id":4,"weekday":1,"block":"am","post":"crossfit"},{"user_id":7,"weekday":1,"block":"am","post":"pesas"},{"user_id":9,"weekday":1,"block":"am","post":"zumba"},{"user_id":8,"weekday":1,"block":"pm","post":"crossfit"},{"user_id":2,"weekday":1,"block":"pm","post":"pesas"},{"user_id":6,"weekday":1,"block":"pm","post":"cardio"},{"user_id":4,"weekday":2,"block":"am","post":"crossfit"},{"user_id":3,"weekday":2,"block":"am","post":"pesas"},{"user_id":5,"weekday":2,"block":"am","post":"pilates"},{"user_id":8,"weekday":2,"block":"pm","post":"crossfit"},{"user_id":7,"weekday":2,"block":"pm","post":"pesas"},{"user_id":9,"weekday":2,"block":"pm","post":"zumba"},{"user_id":4,"weekday":3,"block":"am","post":"crossfit"},{"user_id":3,"weekday":3,"block":"am","post":"pesas"},{"user_id":5,"weekday":3,"block":"am","post":"yoga"},{"user_id":8,"weekday":3,"block":"pm","post":"crossfit"},{"user_id":2,"weekday":3,"block":"pm","post":"pesas"},{"user_id":6,"weekday":3,"block":"pm","post":"cardio"},{"user_id":4,"weekday":4,"block":"am","post":"crossfit"},{"user_id":7,"weekday":4,"block":"am","post":"pesas"},{"user_id":9,"weekday":4,"block":"am","post":"funcional"},{"user_id":8,"weekday":4,"block":"pm","post":"crossfit"},{"user_id":3,"weekday":4,"block":"pm","post":"pesas"},{"user_id":5,"weekday":4,"block":"pm","post":"yoga"},{"user_id":4,"weekday":5,"block":"am","post":"crossfit"},{"user_id":7,"weekday":5,"block":"am","post":"pesas"},{"user_id":9,"weekday":5,"block":"am","post":"zumba"},{"user_id":8,"weekday":5,"block":"pm","post":"crossfit"},{"user_id":2,"weekday":5,"block":"pm","post":"pesas"},{"user_id":6,"weekday":5,"block":"pm","post":"cardio"}];
  const ACCT_SEED = {
    session: null,
    users: [
      { id: 1, name: 'Cristian Montoya', email: 'admin@gymanalytics.co', password: 'gympro123', role: 'owner', active: true, created_at: new Date().toISOString() },
      ...DEMO_TRAINERS.map(([name, email, specialties], i) => ({
        id: i + 2, name, email, username: DEMO_USERNAMES[i], password: 'entrena123', role: 'trainer', active: true, specialties,
        created_at: new Date(Date.now() - (75 - i * 9) * 864e5).toISOString(),
      })),
    ],
    invitations: [],
    shifts: DEMO_SHIFTS,
  };
  function loadAcct() {
    try { const raw = localStorage.getItem(ACCT_KEY); if (raw) return JSON.parse(raw); } catch (_) { /* memoria */ }
    return clone(ACCT_SEED);
  }
  const acct = loadAcct();
  if (!acct.shifts) acct.shifts = [];
  function saveAcct() { try { localStorage.setItem(ACCT_KEY, JSON.stringify(acct)); } catch (_) { /* ignorar */ } }
  const currentAcct = () => acct.users.find((u) => u.id === acct.session && u.active) || null;
  const userOut = (u) => ({ id: u.id, name: u.name, email: u.email, username: u.username || null, role: u.role });
  const unauthorized = () => { window.dispatchEvent(new Event('gympro:unauthorized')); return fail('Inicia sesión para continuar'); };
  const forbidden = () => fail('No tienes permiso para esta acción');
  // Igual que el servidor: sin sesión 401; con sesión pero sin el rol, 403.
  const guard = (roles, fn) => (...args) => {
    const u = currentAcct();
    if (!u) return unauthorized();
    if (!roles.includes(u.role)) return forbidden();
    return fn(...args);
  };
  const STAFF = ['owner', 'trainer'];
  const OWNER = ['owner'];
  const pwProblem = (p) => (String(p || '').length < 8 ? 'La contraseña debe tener al menos 8 caracteres.' : null);
  const newToken = () => Array.from(crypto.getRandomValues(new Uint8Array(24)), (b) => b.toString(16).padStart(2, '0')).join('');
  const startSession = (u) => { acct.session = u.id; saveAcct(); return reply(userOut(u)); };
  const trainerOut = (u) => ({ id: u.id, name: u.name, email: u.email, username: u.username || null, active: u.active, created_at: u.created_at, specialties: u.specialties || [] });
  const inviteOut = (i) => ({ id: i.id, email: i.email, name: i.name, username: i.username || null, created_at: i.created_at, expires_at: i.expires_at, expired: new Date(i.expires_at) < new Date() });

  window.api = {
    members: {
      list: (q = '') => {
        const s = q.trim().toLowerCase();
        const list = s ? db.members.filter((m) => m.name.toLowerCase().includes(s) || m.email.toLowerCase().includes(s)) : db.members;
        return reply([...list].sort((a, b) => a.id - b.id).map(memberOut));
      },
      create: (data) => {
        const name = String(data.name || '').trim();
        const email = String(data.email || '').trim().toLowerCase();
        if (!name || name.length > 120 || !EMAIL_RE.test(email) || email.length > 160) return fail(INVALID);
        if (emailTaken(email)) return fail('Ya existe un miembro con ese email');
        const plan = Array.isArray(data.plan) && data.plan.length ? data.plan : ['Básico', 'General'];
        const member = {
          id: nextId(db.members),
          initials: initialsFrom(name),
          color: PALETTE[db.members.length % PALETTE.length],
          name, email,
          plan: [plan[0] || 'Básico', plan[1] || 'General'],
          active: data.active !== false,
          date: today(),
          paid_until: null,
        };
        db.members.push(member);
        save();
        return reply(memberOut(member));
      },
      update: (id, data) => {
        const m = db.members.find((x) => x.id === id);
        if (!m) return fail('Miembro no encontrado');
        if (data.name !== undefined) {
          const name = String(data.name).trim();
          if (!name) return fail(INVALID);
          m.name = name;
          m.initials = initialsFrom(name);
        }
        if (data.email !== undefined) {
          const email = String(data.email).trim().toLowerCase();
          if (!EMAIL_RE.test(email)) return fail(INVALID);
          if (emailTaken(email, id)) return fail('Ya existe un miembro con ese email');
          m.email = email;
        }
        if (Array.isArray(data.plan) && data.plan.length) {
          m.plan = [data.plan[0], data.plan[1] !== undefined ? data.plan[1] : m.plan[1]];
        }
        if (data.active !== undefined) m.active = !!data.active;
        save();
        return reply(memberOut(m));
      },
      remove: (id) => {
        const i = db.members.findIndex((x) => x.id === id);
        if (i < 0) return fail('Miembro no encontrado');
        db.members.splice(i, 1);
        db.attendance = db.attendance.filter((a) => a.member_id !== id);
        db.payments = db.payments.filter((p) => p.member_id !== id);
        db.reservations = db.reservations.filter((r) => r.member_id !== id);
        save();
        return reply(null);
      },
    },
    programs: {
      list: () => reply([...db.programs].sort((a, b) => a.id - b.id)),
      create: (data) => {
        const name = String(data.name || '').trim();
        if (!name) return fail('Datos inválidos: el programa necesita un nombre');
        const p = {
          id: nextId(db.programs),
          logo: String(data.logo || name.slice(0, 2)).toUpperCase(),
          color: data.color || '#0891b2',
          name,
          members: data.members || [],
          budget: data.budget || 'No asignado',
          completion: Math.min(100, Math.max(0, Number(data.completion) || 0)),
        };
        db.programs.push(p);
        save();
        return reply(p);
      },
      update: (id, data) => {
        const p = db.programs.find((x) => x.id === id);
        if (!p) return fail('Programa no encontrado');
        Object.keys(data).forEach((k) => { if (data[k] !== undefined && k in p && k !== 'id') p[k] = data[k]; });
        p.completion = Math.min(100, Math.max(0, Number(p.completion) || 0));
        save();
        return reply(p);
      },
      remove: (id) => {
        const i = db.programs.findIndex((x) => x.id === id);
        if (i < 0) return fail('Programa no encontrado');
        db.programs.splice(i, 1);
        save();
        return reply(null);
      },
    },
    auth: {
      // Solo vista previa: pista que se muestra en el login.
      hint: 'Vista previa · administrador: admin@gymanalytics.co / gympro123 · entrenador: Trainer646 / entrena123',
      status: () => reply({ needs_setup: acct.users.length === 0 }),
      me: () => { const u = currentAcct(); return u ? reply(userOut(u)) : fail('Inicia sesión para continuar'); },
      login: (identifier, password) => {
        const id = String(identifier).trim().toLowerCase();
        // El correo es solo del administrador; el usuario TrainerNNN, solo de entrenadores.
        const u = id.includes('@')
          ? acct.users.find((x) => x.role === 'owner' && x.email === id)
          : acct.users.find((x) => x.role === 'trainer' && String(x.username || '').toLowerCase() === id);
        if (!u || !u.active || u.password !== password) return fail('Usuario o contraseña incorrectos');
        return startSession(u);
      },
      logout: () => { acct.session = null; saveAcct(); return reply({ ok: true }); },
      setup: (data) => {
        const name = String(data.name || '').trim();
        const email = String(data.email || '').trim().toLowerCase();
        const problem = pwProblem(data.password);
        if (problem) return fail(problem);
        if (acct.users.length > 0) return fail('Este gimnasio ya tiene un administrador. Pide una invitación para unirte.');
        if (!name || !EMAIL_RE.test(email)) return fail(INVALID);
        const u = { id: 1, name, email, password: data.password, role: 'owner', active: true, created_at: new Date().toISOString() };
        acct.users.push(u);
        return startSession(u);
      },
      acceptInvite: (data) => {
        const problem = pwProblem(data.password);
        if (problem) return fail(problem);
        const inv = acct.invitations.find((i) => i.token === String(data.token || '').trim());
        if (!inv || inv.accepted_at || new Date(inv.expires_at) < new Date()) return fail('La invitación no es válida o ya venció.');
        if (!inv.username) return fail('Esta invitación es antigua: pide una nueva al administrador.');
        if (acct.users.some((x) => x.email === inv.email)) return fail('Ya existe una cuenta con ese correo.');
        if (acct.users.some((x) => String(x.username || '').toLowerCase() === inv.username.toLowerCase())) return fail('Ese usuario ya está en uso. Pide una nueva invitación.');
        const name = String(data.name || '').trim();
        if (!name) return fail(INVALID);
        const u = { id: nextId(acct.users), name, email: inv.email, username: inv.username, password: data.password, role: 'trainer', active: true, created_at: new Date().toISOString() };
        acct.users.push(u);
        inv.accepted_at = new Date().toISOString();
        return startSession(u);
      },
      // Reconfirma la contraseña de quien tiene la sesión (403 si es incorrecta, como el servidor).
      verify: (password) => {
        const u = currentAcct();
        if (!u) return unauthorized();
        return u.password === password ? reply({ ok: true }) : fail('Contraseña incorrecta');
      },
    },
    trainers: {
      list: () => reply({
        trainers: acct.users.filter((u) => u.role === 'trainer').map(trainerOut),
        invitations: acct.invitations.filter((i) => !i.accepted_at).sort((x, y) => y.id - x.id).map(inviteOut),
      }),
      schedule: () => reply({ shifts: acct.shifts }),
      saveSchedule: (shifts) => {
        const activeIds = new Set(acct.users.filter((u) => u.role === 'trainer' && u.active).map((u) => u.id));
        const slots = new Set(); const busy = new Set(); const per = {};
        for (const sh of shifts) {
          if (!['am', 'pm'].includes(sh.block) || !['pesas', 'crossfit', 'pilates', 'cardio', 'spinning', 'yoga', 'funcional', 'zumba'].includes(sh.post) || !(sh.weekday >= 0 && sh.weekday <= 5)) return fail('Turno no válido.');
          if (!activeIds.has(sh.user_id)) return fail('Solo puedes asignar entrenadores activos.');
          const slot = `${sh.weekday}|${sh.block}|${sh.post}`;
          if (slots.has(slot)) return fail('Esa área ya tiene entrenador en ese turno.');
          const who = `${sh.user_id}|${sh.weekday}|${sh.block}`;
          if (busy.has(who)) return fail('Un entrenador no puede estar en dos áreas a la vez.');
          slots.add(slot); busy.add(who);
          per[sh.user_id] = (per[sh.user_id] || 0) + 1;
          if (per[sh.user_id] > 7) return fail('Un entrenador no puede superar 42 horas a la semana.');
        }
        acct.shifts = shifts.map((x) => ({ user_id: x.user_id, weekday: x.weekday, block: x.block, post: x.post }));
        saveAcct();
        return reply({ shifts: acct.shifts });
      },
      invite: (data) => {
        const email = String(data.email || '').trim().toLowerCase();
        if (!EMAIL_RE.test(email) || email.length > 160) return fail(INVALID);
        if (!/^\d{3}$/.test(String(data.cedula || ''))) return fail(INVALID);
        const username = 'Trainer' + data.cedula;
        if (acct.users.some((u) => u.email === email)) return fail('Ya existe una cuenta con ese correo.');
        if (acct.users.some((u) => String(u.username || '').toLowerCase() === username.toLowerCase())) return fail(`Ya existe el usuario ${username}. Usa otros tres dígitos de la cédula.`);
        acct.invitations = acct.invitations.filter((i) => !(i.email === email && !i.accepted_at)); // la nueva reemplaza a la anterior
        if (acct.invitations.some((i) => !i.accepted_at && String(i.username || '').toLowerCase() === username.toLowerCase())) return fail(`Ya hay una invitación pendiente para ${username}. Usa otros tres dígitos de la cédula.`);
        const inv = {
          id: nextId(acct.invitations), email, name: String(data.name || '').trim() || null, username, token: newToken(),
          created_at: new Date().toISOString(), expires_at: new Date(Date.now() + 7 * 864e5).toISOString(), accepted_at: null,
        };
        acct.invitations.push(inv);
        saveAcct();
        return reply({ ...inviteOut(inv), token: inv.token }); // el código solo se entrega aquí
      },
      revokeInvitation: (id) => {
        const i = acct.invitations.findIndex((x) => x.id === id && !x.accepted_at);
        if (i < 0) return fail('Invitación no encontrada');
        acct.invitations.splice(i, 1);
        saveAcct();
        return reply(null);
      },
      setActive: (id, active) => {
        const u = acct.users.find((x) => x.id === id && x.role === 'trainer');
        if (!u) return fail('Entrenador no encontrado');
        u.active = !!active;
        if (!u.active) acct.shifts = acct.shifts.filter((x) => x.user_id !== u.id); // libera sus turnos
        saveAcct();
        return reply(trainerOut(u));
      },
      setSpecialties: (id, specialties) => {
        const u = acct.users.find((x) => x.id === id && x.role === 'trainer');
        if (!u) return fail('Entrenador no encontrado');
        const valid = ['pesas', 'crossfit', 'pilates', 'cardio', 'spinning', 'yoga', 'funcional', 'zumba'];
        const wanted = [];
        for (const raw of specialties || []) {
          const k = String(raw).trim().toLowerCase();
          if (!valid.includes(k)) return fail('Especialidad no válida: ' + raw);
          if (!wanted.includes(k)) wanted.push(k);
        }
        u.specialties = wanted;
        saveAcct();
        return reply(trainerOut(u));
      },
    },
    attendance: {
      checkin: (code) => {
        const raw = String(code || '').trim();
        const num = raw.toUpperCase().replace(/\s/g, '').replace(/^GP-?/, '');
        let m = /^\d{1,9}$/.test(num) ? db.members.find((x) => x.id === Number(num)) : null;
        if (!m) {
          const q = raw.toLowerCase();
          const found = q ? db.members.filter((x) => x.name.toLowerCase().includes(q) || x.email.toLowerCase().includes(q)) : [];
          if (found.length > 1) return fail('Hay varios miembros con ese dato. Usa el código (GP-0001).');
          m = found[0] || null;
        }
        if (!m) return fail('No encontré ese miembro');
        if (!m.active) return fail(`${m.name} está inactivo`);
        const now = Date.now();
        const recent = db.attendance.some((a) => a.member_id === m.id && now - new Date(a.at).getTime() < 10 * 60000);
        if (!recent) { db.attendance.push({ id: nextId(db.attendance), member_id: m.id, at: new Date(now).toISOString() }); save(); }
        return reply({ member: brief(m), already: recent });
      },
      today: () => {
        const t0 = new Date(); t0.setHours(0, 0, 0, 0);
        const rows = db.attendance.filter((a) => new Date(a.at) >= t0).sort((a, b) => b.at.localeCompare(a.at));
        const by_hour = {}; const items = [];
        rows.forEach((a) => {
          const m = db.members.find((x) => x.id === a.member_id); if (!m) return;
          const d = new Date(a.at); by_hour[d.getHours()] = (by_hour[d.getHours()] || 0) + 1;
          items.push({ id: a.id, time: `${pad(d.getHours())}:${pad(d.getMinutes())}`, ...brief(m) });
        });
        return reply({ count: items.length, items, by_hour });
      },
    },
    classes: {
      list: (days = 7) => {
        if (!db.resSeeded) {  // datos de ejemplo la primera vez: algunas reservas en las clases de los próximos días
          db.resSeeded = true;
          const ok = db.members.filter((m) => m.active && m.paid_until && m.paid_until >= isoDate(addDays(6)));
          let k = 0;
          for (let i = 0; i < 4; i++) {
            const d = addDays(i); if (d.getDay() === 0) continue;
            const wd = (d.getDay() + 6) % 7;
            acct.shifts.filter((sh) => sh.weekday === wd && sh.post !== 'pesas').forEach((sh, j) => {
              const n = 2 + ((i + j) % 5);
              for (let q = 0; q < n && q < ok.length; q++) {
                const m = ok[(k + q) % ok.length];
                if (db.reservations.some((r) => r.member_id === m.id && r.class_date === isoDate(d) && r.block === sh.block)) continue;
                db.reservations.push({ id: nextId(db.reservations), member_id: m.id, class_date: isoDate(d), block: sh.block, area: sh.post, status: 'confirmed' });
              }
              k += 3;
            });
          }
          save();
        }
        const CAP = { crossfit: 12, pilates: 10, yoga: 15, cardio: 20, spinning: 15, funcional: 15, zumba: 25 };
        const now = new Date(); const hour = now.getHours();
        const dates = []; for (let i = 0; i < days; i++) { const d = addDays(i); if (d.getDay() !== 0) dates.push(d); }
        const out = [];
        dates.forEach((d) => {
          const wd = (d.getDay() + 6) % 7; const iso = isoDate(d);
          acct.shifts.filter((sh) => sh.weekday === wd && CAP[sh.post]).forEach((sh) => {
            const res = db.reservations.filter((r) => r.class_date === iso && r.block === sh.block && r.area === sh.post).sort((a, b) => a.id - b.id);
            const conf = res.filter((r) => r.status === 'confirmed'); const wait = res.filter((r) => r.status === 'waitlist');
            const person = (r, pos) => { const m = db.members.find((x) => x.id === r.member_id); return { id: r.id, member_id: r.member_id, status: r.status, position: pos, name: m ? m.name : '(miembro eliminado)', initials: m ? m.initials : '?', color: m ? m.color : '#64748b' }; };
            const ins = acct.users.find((u) => u.id === sh.user_id);
            out.push({ date: iso, weekday: wd, block: sh.block, area: sh.post, instructor: ins ? ins.name : null, capacity: CAP[sh.post], confirmed: conf.length, waitlist: wait.length,
              people: [...conf.map((r) => person(r, null)), ...wait.map((r, i) => person(r, i + 1))], finished: iso === isoDate(now) && hour >= (sh.block === 'am' ? 12 : 18) });
          });
        });
        out.sort((a, b) => a.date.localeCompare(b.date) || (a.block === b.block ? a.area.localeCompare(b.area) : a.block === 'am' ? -1 : 1));
        return reply(out);
      },
      reserve: (data) => {
        const CAP = { crossfit: 12, pilates: 10, yoga: 15, cardio: 20, spinning: 15, funcional: 15, zumba: 25 };
        if (!/^\d{4}-\d{2}-\d{2}$/.test(data.date || '')) return fail('Fecha no válida');
        if (!['am', 'pm'].includes(data.block) || !CAP[data.area]) return fail('Clase no válida');
        const [y, mo, da] = data.date.split('-').map(Number); const d = new Date(y, mo - 1, da);
        const t0 = new Date(); t0.setHours(0, 0, 0, 0);
        const diff = Math.round((d - t0) / 864e5);
        if (diff < 0 || diff > 14) return fail('Solo se reserva de hoy a 14 días');
        if (diff === 0 && new Date().getHours() >= (data.block === 'am' ? 12 : 18)) return fail('Esa clase ya terminó');
        const wd = (d.getDay() + 6) % 7;
        if (!acct.shifts.some((sh) => sh.weekday === wd && sh.block === data.block && sh.post === data.area)) return fail('Esa clase no se dicta ese día');
        const m = db.members.find((x) => x.id === data.member_id);
        if (!m) return fail('Miembro no encontrado');
        if (!m.active) return fail(`${m.name} está inactivo`);
        const [st] = membershipState(m.paid_until);
        const covers = m.paid_until && m.paid_until >= data.date;
        if (st === 'sin_pago' || !covers) return fail(`La membresía de ${m.name} no cubre esa fecha. Registra su pago primero.`);
        const mine = db.reservations.find((r) => r.member_id === m.id && r.class_date === data.date && r.block === data.block);
        if (mine) return fail(`${m.name} ya ` + (mine.area === data.area ? 'está en esa clase' : 'tiene otra clase en ese turno'));
        const taken = db.reservations.filter((r) => r.class_date === data.date && r.block === data.block && r.area === data.area && r.status === 'confirmed').length;
        const status = taken < CAP[data.area] ? 'confirmed' : 'waitlist';
        const r = { id: nextId(db.reservations), member_id: m.id, class_date: data.date, block: data.block, area: data.area, status };
        db.reservations.push(r); save();
        return reply({ id: r.id, status, member: m.name });
      },
      cancel: (id) => {
        const i = db.reservations.findIndex((r) => r.id === id);
        if (i < 0) return fail('Reserva no encontrada');
        const [r] = db.reservations.splice(i, 1);
        let promoted = null;
        if (r.status === 'confirmed') {
          const nxt = db.reservations.filter((x) => x.class_date === r.class_date && x.block === r.block && x.area === r.area && x.status === 'waitlist' && (db.members.find((m) => m.id === x.member_id) || {}).active).sort((a, b) => a.id - b.id)[0];
          if (nxt) { nxt.status = 'confirmed'; promoted = db.members.find((m) => m.id === nxt.member_id).name; }
        }
        save();
        return reply({ cancelled: true, promoted });
      },
    },
    payments: {
      due: () => {
        const out = [];
        db.members.filter((m) => m.active).forEach((m) => {
          const [st, days] = membershipState(m.paid_until);
          if (st === 'vigente') return;
          out.push({ id: m.id, name: m.name, initials: m.initials, color: m.color, email: m.email, code: codeOf(m.id), plan: m.plan, paid_until: m.paid_until || null, state: st, days_left: days, price: priceOf(m) });
        });
        out.sort((a, b) => ((a.days_left ?? -1e6) - (b.days_left ?? -1e6)) || (a.id - b.id));
        return reply(out);
      },
      history: () => reply([...db.payments].sort((a, b) => b.paid_on.localeCompare(a.paid_on) || b.id - a.id).slice(0, 50).map((p) => {
        const m = db.members.find((x) => x.id === p.member_id); const d = new Date(p.paid_on);
        return { ...p, member: m ? m.name : '(miembro eliminado)', paid_on: `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}` };
      })),
      summary: () => {
        const ym = isoDate(new Date()).slice(0, 7);
        const mine = db.payments.filter((p) => isoDate(new Date(p.paid_on)).slice(0, 7) === ym);
        let overdue = 0; let soon = 0;
        db.members.filter((m) => m.active).forEach((m) => { const [st] = membershipState(m.paid_until); if (st === 'vencida' || st === 'sin_pago') overdue++; else if (st === 'por_vencer') soon++; });
        return reply({ month_income: mine.reduce((s, p) => s + p.amount, 0), month_payments: mine.length, overdue, due_soon: soon, due_soon_days: 7 });
      },
      register: (data) => {
        const m = db.members.find((x) => x.id === data.member_id);
        if (!m) return fail('Miembro no encontrado');
        if (!['efectivo', 'tarjeta', 'transferencia'].includes(data.method || 'efectivo')) return fail('Método de pago no válido');
        const months = Math.min(12, Math.max(1, Number(data.months) || 1));
        const [st] = membershipState(m.paid_until);
        const start = m.paid_until && st !== 'vencida' ? m.paid_until : isoDate(new Date());
        const covers = addMonthsIso(start, months);
        const amount = data.amount != null && data.amount !== '' ? Math.max(0, Number(data.amount) || 0) : priceOf(m) * months;
        m.paid_until = covers;
        const p = { id: nextId(db.payments), member_id: m.id, amount, months, method: data.method || 'efectivo', paid_on: new Date().toISOString(), covers_until: covers };
        db.payments.push(p); save();
        const d = new Date(p.paid_on);
        return reply({ payment: { ...p, member: m.name, paid_on: `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}` }, paid_until: covers });
      },
    },
    stats: {
      get: () => {
        const total = db.members.length;
        const active = db.members.filter((m) => m.active).length;
        const avg = db.programs.length ? db.programs.reduce((s, p) => s + p.completion, 0) / db.programs.length : 0;
        return reply({
          total_members: total,
          active_members: active,
          inactive_members: total - active,
          total_programs: db.programs.length,
          avg_completion: Math.round(avg * 10) / 10,
        });
      },
    },
  };

  // Permisos por rol (iguales a los del servidor).
  ['list', 'create', 'update'].forEach((k) => { window.api.members[k] = guard(STAFF, window.api.members[k]); });
  window.api.members.remove = guard(OWNER, window.api.members.remove);
  const programsList = window.api.programs.list;
  window.api.programs.list = guard(STAFF, () => programsList().then((r) => (currentAcct().role === 'owner' ? r : r.map((p) => ({ ...p, budget: null })))));
  ['create', 'update', 'remove'].forEach((k) => { window.api.programs[k] = guard(OWNER, window.api.programs[k]); });
  window.api.stats.get = guard(STAFF, window.api.stats.get);
  Object.keys(window.api.attendance).forEach((k) => { window.api.attendance[k] = guard(STAFF, window.api.attendance[k]); });
  Object.keys(window.api.classes).forEach((k) => { window.api.classes[k] = guard(STAFF, window.api.classes[k]); });
  Object.keys(window.api.payments).forEach((k) => { window.api.payments[k] = guard(OWNER, window.api.payments[k]); });
  // El equipo puede consultar la lista y los turnos; administrar es solo del administrador.
  const trainersList = window.api.trainers.list;
  Object.keys(window.api.trainers).forEach((k) => { window.api.trainers[k] = guard(OWNER, window.api.trainers[k]); });
  window.api.trainers.list = guard(STAFF, () => trainersList().then((r) => (currentAcct().role === 'owner' ? r : { ...r, invitations: [] })));
  window.api.trainers.schedule = guard(STAFF, () => reply({ shifts: acct.shifts }));
})();
