// Aplica el tema guardado antes de pintar nada (evita el parpadeo al recargar).
(function () {
  try {
    const saved = JSON.parse(localStorage.getItem('gympro-settings') || '{}');
    if (saved.theme === 'light') document.body.classList.replace('theme-dark', 'theme-light');
  } catch (_) { /* sin almacenamiento: tema por defecto (oscuro) */ }
})();

// ── HELPERS DE SEGURIDAD ──────────────────────────────────────
// Todo dato que viene del backend (nombres, emails...) debe pasar por aquí
// antes de insertarse con innerHTML, para evitar XSS almacenado.
function esc(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}
function safeColor(c, fallback = '#0891b2') {
  return /^#[0-9a-fA-F]{6}$/.test(c || '') ? c : fallback;
}

// ── DATA (cargada desde el backend) ──────────────────────────
let membersData = [];
let programsData = [];

const actividadData = [
  {icon:'💪',title:'Nueva inscripción Premium — Laura Castro',desc:'HOY 8:15 AM'},
  {icon:'🔄',title:'Renovación plan — Juan Rodríguez',desc:'HOY 7:40 AM'},
  {icon:'🏆',title:'100 asistencias — Valentina Gómez',desc:'AYER 6:30 PM'},
  {icon:'⚠️',title:'Membresía vencida — Diego Ruiz',desc:'AYER 12:00 PM'},
  {icon:'💳',title:'Pago recibido $280,000 — Sofía Martínez',desc:'22 MAY 9:10 AM'},
  {icon:'📋',title:'Nueva clase: Spinning Sáb 7AM',desc:'21 MAY'},
];

const memberColors=['#e94560','#0891b2','#059669','#d97706'];

// ── CHART DATA ────────────────────────────────────────────────
const chartData = {
  users: {
    semanal: {
      data:[142,198,176,231,189,214,162],
      cats:['Lun','Mar','Mié','Jue','Vie','Sáb','Dom'],
      desc:'Visitas esta semana por día',
      footer:'actualizado hace 5 min'
    },
    // El mes se resume en 4 semanas (promedio de asistencias por día): 4 barras claras en vez de 30.
    mensual: (() => {
      const daily = [1820,2100,1960,2340,2210,2580,2430,2700,2560,2890,2740,3010,2950,3200,3100,3380,3210,3460,3310,3580,3450,3700,3550,3820,3680,3940,3800,4060,3920,4200];
      const weeks = [[0,7],[7,14],[14,21],[21,30]];
      return {
        data: weeks.map(([a, b]) => Math.round(daily.slice(a, b).reduce((x, y) => x + y, 0) / (b - a))),
        cats:['Sem 1','Sem 2','Sem 3','Sem 4'],
        desc:'Promedio de asistencias por día, semana a semana',
        footer:'vista mensual'
      };
    })()
  },
  tasks: {
    semanal: {
      name:'Clases',
      data:[34,41,38,46,43,49,28],
      cats:['Lun','Mar','Mié','Jue','Vie','Sáb','Dom'],
      desc:'Clases dictadas esta semana por día',
      footer:'recién actualizado'
    },
    // El mes se resume en 4 semanas (promedio de clases por día) para que no haya 30 números apretados.
    mensual: (() => {
      const daily = [18,22,19,25,28,24,30,27,32,29,35,31,38,34,40,36,42,38,44,40,46,42,48,44,50,46,52,48,54,50];
      const weeks = [[0,7],[7,14],[14,21],[21,30]];
      return {
        name:'Promedio de clases por día',
        data: weeks.map(([a, b]) => Math.round(daily.slice(a, b).reduce((x, y) => x + y, 0) / (b - a))),
        cats:['Sem 1','Sem 2','Sem 3','Sem 4'],
        desc:'Promedio de clases por día, semana a semana',
        footer:'vista mensual'
      };
    })()
  },
  sales: {
    semanal: {
      name:'Ventas (M)',
      data:[1.8,2.1,1.9,2.4,2.2,2.8,1.4],
      cats:['Lun','Mar','Mié','Jue','Vie','Sáb','Dom'],
      desc:'Ingresos de esta semana por día (millones COP)',
      footer:'actualizado hace 4 min'
    },
    // El mes se resume en 4 semanas (promedio de ingresos por día) para que no haya 30 puntos apretados.
    mensual: (() => {
      const daily = [1.2,0.9,1.5,1.1,1.8,2.1,1.4,1.7,1.3,2.0,1.6,1.9,1.5,2.2,1.8,2.4,2.0,2.6,2.2,2.8,2.4,3.0,2.6,3.2,2.8,3.4,3.0,3.6,3.2,3.8];
      const weeks = [[0,7],[7,14],[14,21],[21,30]];
      return {
        name:'Promedio diario (M)',
        data: weeks.map(([x, y]) => +(daily.slice(x, y).reduce((m, n) => m + n, 0) / (y - x)).toFixed(1)),
        cats:['Sem 1','Sem 2','Sem 3','Sem 4'],
        desc:'Promedio de ingresos por día, semana a semana (millones COP)',
        footer:'vista mensual'
      };
    })()
  }
};

// ── CHART INSTANCES ───────────────────────────────────────────
const pages = {home:'Dashboard',profile:'Mi Perfil',tables:'Miembros',notifications:'Alertas',trainers:'Entrenadores',access:'Acceso',classes:'Clases',payments:'Pagos',inventory:'Inventario',reports:'Reportes'};
let chartUsers = null, chartSales = null, chartTasks = null;

const baseOpts = {
  chart:{toolbar:{show:false}},
  grid:{show:false,padding:{top:0,right:4,bottom:0,left:4}},
  dataLabels:{enabled:false},
  legend:{show:false},
  get tooltip(){ return {theme: currentTheme()}; },  // claro/oscuro según el tema activo
};

function buildUsersChart(period) {
  const d = chartData.users[period];
  document.getElementById('desc-users').textContent = d.desc;
  document.getElementById('footer-users').textContent = d.footer;
  const opts = {
    ...baseOpts,
    chart:{...baseOpts.chart,type:'bar',height:160,animations:{speed:400}},
    series:[{name:'Usuarios',data:d.data}],
    colors:['#e94560'],
    plotOptions:{bar:{columnWidth: d.data.length <= 4 ? '38%' : '45%',borderRadius:4}},
    // Sin la banda de altura completa: el resalte lo recibe cada barra con su propia altura.
    xaxis:{categories:d.cats,crosshairs:{show:false},tooltip:{enabled:false},axisBorder:{show:false},axisTicks:{show:false},labels:{style:{fontSize:'10px',colors:Array(d.cats.length).fill('#9ca3af')},rotate:0}},
    states:{hover:{filter:{type:'lighten',value:0.12}},active:{filter:{type:'none'}}},
    yaxis:{show:false},
  };
  if(chartUsers){chartUsers.destroy();}
  chartUsers = new ApexCharts(document.getElementById('chart-users'), opts);
  chartUsers.render();
}

function buildTasksChart(period) {
  const d = chartData.tasks[period];
  document.getElementById('desc-tasks').textContent = d.desc;
  document.getElementById('footer-tasks').textContent = d.footer;
  const opts = {
    ...baseOpts,
    chart:{...baseOpts.chart,type:'line',height:160,animations:{speed:400}},
    series:[{name:d.name,data:d.data}],
    colors:['#059669'],
    // Margen a los lados y puntos hacia adentro: el primer y el último dato (y su globo) no se recortan en el borde del panel.
    grid:{...baseOpts.grid,padding:{top:0,right:18,bottom:0,left:18}},
    stroke:{curve:'smooth',width:3,lineCap:'round'},
    markers:{size: d.data.length <= 12 ? 4 : 0,strokeWidth:0,hover:{size:6}},
    xaxis:{tickPlacement:'between',categories:d.cats,axisBorder:{show:false},axisTicks:{show:false},labels:{style:{fontSize:'10px',colors:Array(d.cats.length).fill('#9ca3af')},rotate:0}},
    yaxis:{show:false},
  };
  if(chartTasks){chartTasks.destroy();}
  chartTasks = new ApexCharts(document.getElementById('chart-tasks'), opts);
  chartTasks.render();
}

function buildSalesChart(period) {
  const d = chartData.sales[period];
  document.getElementById('desc-sales').textContent = d.desc;
  document.getElementById('footer-sales').textContent = d.footer;
  const opts = {
    ...baseOpts,
    chart:{...baseOpts.chart,type:'line',height:160,animations:{speed:400}},
    series:[{name:d.name,data:d.data}],
    colors:['#0891b2'],
    grid:{...baseOpts.grid,padding:{top:0,right:18,bottom:0,left:18}},
    stroke:{curve:'smooth',width:3,lineCap:'round'},
    markers:{size: d.data.length <= 12 ? 4 : 0,strokeWidth:0,hover:{size:6}},
    xaxis:{tickPlacement:'between',categories:d.cats,axisBorder:{show:false},axisTicks:{show:false},labels:{style:{fontSize:'10px',colors:Array(d.cats.length).fill('#9ca3af')},rotate:0}},
    yaxis:{show:false},
  };
  if(chartSales){chartSales.destroy();}
  chartSales = new ApexCharts(document.getElementById('chart-sales'), opts);
  chartSales.render();
}

function switchPeriod(chartId, period, btn) {
  btn.closest('.period-toggle').querySelectorAll('.period-btn').forEach(b => b.classList.remove('active'));
  btn.classList.add('active');
  if(chartId === 'users') buildUsersChart(period);
  else if(chartId === 'sales') buildSalesChart(period);
  else if(chartId === 'tasks') buildTasksChart(period);
}

function initCharts() {
  buildUsersChart('semanal');
  buildSalesChart('semanal');
  buildTasksChart('semanal');
}

// ── RENDER TABLES ─────────────────────────────────────────────
function renderProgramsTable(tbodyId) {
  if (tbodyId === 'projects-table-body') return renderDashPrograms();   // el dashboard muestra instructores y horarios
  const tbody = document.getElementById(tbodyId);
  if (!tbody) return;
  tbody.innerHTML = programsData.map(p => `
    <tr class="row-click" data-program-detail="${Number(p.id)}">
      <td><div class="tbl-company">
        <div style="width:30px;height:30px;border-radius:6px;background:${safeColor(p.color)};display:grid;place-items:center;font-size:11px;font-weight:700;color:white;">${esc(p.logo)}</div>
        ${esc(p.name)}
      </div></td>
      <td class="col-extra"><div class="member-stack">${p.members.map((m,i)=>`<div class="member-placeholder" style="background:${memberColors[i%memberColors.length]}">${esc(m)}</div>`).join('')}</div></td>
      ${isOwner() ? `<td class="col-budget">${esc(p.budget)}</td>` : ''}
      <td class="col-extra"><div class="progress-bar-wrap">
        <span class="progress-pct">${Number(p.completion) || 0}%</span>
        <div class="progress-bar"><div class="progress-bar-fill${p.completion===100?' done':''}" style="width:${Number(p.completion) || 0}%"></div></div>
      </div></td>
    </tr>`).join('');
}

// ── Dashboard: Programas (instructores con horarios) y Planes (Básico vs Premium) ──
const DAY_SHORT = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
// Cada programa se enlaza con el área de los turnos por su nombre; sin área, se muestra "sin instructor".
const PROGRAM_AREA = [['crossfit', 'crossfit'], ['yoga', 'yoga'], ['spinning', 'spinning'], ['pilates', 'pilates'], ['boxeo', 'funcional'], ['funcional', 'funcional'], ['zumba', 'zumba'], ['cardio', 'cardio'], ['pesas', 'pesas']];
const areaOfProgram = (name) => { const n = String(name || '').toLowerCase(); const hit = PROGRAM_AREA.find(([k]) => n.includes(k)); return hit ? hit[1] : null; };

function instructorsOf(area) {
  if (!area) return [];
  const by = new Map();
  scheduleShifts.filter(x => x.post === area).forEach(x => {
    if (!by.has(x.user_id)) by.set(x.user_id, { am: [], pm: [] });
    by.get(x.user_id)[x.block].push(x.weekday);
  });
  return [...by.entries()]
    .map(([id, slots]) => ({ trainer: trainersData.trainers.find(t => t.id === id), slots }))
    .filter(x => x.trainer)
    .sort((a, b) => a.trainer.name.localeCompare(b.trainer.name, 'es'));
}

// Día elegido en el panel de Programas: 'week' (resumen de la semana) o 0..5 (lunes a sábado).
const todayIdx = () => (new Date().getDay() + 6) % 7;            // 0 = lunes ... 6 = domingo (cerrado)
let dashDay = todayIdx() <= 5 ? todayIdx() : 'week';

function renderDayFilter() {
  const box = document.getElementById('dashDayFilter');
  if (!box) return;
  const today = todayIdx();
  box.innerHTML = DAY_SHORT.map((d, i) => `
    <button type="button" class="day-chip${dashDay === i ? ' active' : ''}${today === i ? ' today' : ''}" role="tab" aria-selected="${dashDay === i}" data-dash-day="${i}" title="${today === i ? 'Hoy · ' : ''}${DAY_NAMES[i]}">${d}</button>`).join('')
    + `<button type="button" class="day-chip week${dashDay === 'week' ? ' active' : ''}" role="tab" aria-selected="${dashDay === 'week'}" data-dash-day="week">Semana</button>`;
}

// Entrenadores de un programa en un día y turno concretos.
function whoTeaches(area, day, block) {
  if (!area) return [];
  return scheduleShifts.filter(x => x.post === area && x.weekday === day && x.block === block)
    .map(x => trainersData.trainers.find(t => t.id === x.user_id)).filter(Boolean);
}

function renderDashPrograms() {
  const body = document.getElementById('dashProgramsBody');
  if (!body) return;
  renderDayFilter();
  if (!programsData.length) { body.innerHTML = `<div class="dash-empty">Aún no hay programas.</div>`; return; }
  const rows = programsData.map(p => ({ p, area: areaOfProgram(p.name) }));
  const logo = (p) => `<div class="tbl-company"><div class="prog-logo" style="background:${safeColor(p.color)}">${esc(p.logo)}</div><span>${esc(p.name)}</span></div>`;

  if (dashDay === 'week') {
    // Resumen de la semana: por programa y día, un punto por turno (mañana / tarde).
    body.innerHTML = `
      <table class="data-table dash-week">
        <thead><tr><th>Programa</th>${DAY_SHORT.map(d => `<th>${d}</th>`).join('')}</tr></thead>
        <tbody>${rows.map(({ p, area }) => `
          <tr><td>${logo(p)}</td>${DAY_SHORT.map((_, d) => {
            const marks = ['am', 'pm'].map(b => {
              const who = whoTeaches(area, d, b);
              return who.length ? `<span class="wk-dot ${b}" title="${BLOCK_INFO[b].label} ${BLOCK_INFO[b].hours} · ${esc(who.map(t => t.name).join(', '))}"></span>` : '';
            }).join('');
            return `<td>${marks || '<span class="wk-none">·</span>'}</td>`;
          }).join('')}</tr>`).join('')}
        </tbody>
      </table>
      <div class="dash-legend"><span><i class="wk-dot am"></i> Mañana 06–12</span><span><i class="wk-dot pm"></i> Tarde 12–18</span><span class="author-email">Pasa el cursor por un punto para ver el instructor. Elige un día para ver el detalle.</span></div>`;
    return;
  }

  // Un día: solo los programas activos ese día, con su instructor en cada turno.
  const cell = (area, b) => {
    const who = whoTeaches(area, dashDay, b);
    return who.length ? who.map(t => `
      <div class="inst-row"><div class="inst-av" style="background:${safeColor(memberColors[Number(t.id) % memberColors.length])}">${esc(initialsOf(t.name))}</div><div class="inst-name">${esc(t.name)}</div></div>`).join('')
      : '<span class="wk-none">—</span>';
  };
  const active = rows.filter(({ area }) => ['am', 'pm'].some(b => whoTeaches(area, dashDay, b).length));
  if (!active.length) { body.innerHTML = `<div class="dash-empty">No hay programas con instructor asignado el ${DAY_NAMES[dashDay].toLowerCase()}.</div>`; return; }
  body.innerHTML = `
    <table class="data-table dash-day">
      <thead><tr><th>Programa</th>
        <th><span class="inst-b am">Mañana</span> <span class="th-hours">${BLOCK_INFO.am.hours.replace(/:00/g, '')}</span></th>
        <th><span class="inst-b pm">Tarde</span> <span class="th-hours">${BLOCK_INFO.pm.hours.replace(/:00/g, '')}</span></th></tr></thead>
      <tbody>${active.map(({ p, area }) => `<tr><td>${logo(p)}</td><td>${cell(area, 'am')}</td><td>${cell(area, 'pm')}</td></tr>`).join('')}</tbody>
    </table>`;
}

// Contenido de ejemplo de cada plan: ✓ / texto / false (no incluido). Se puede ajustar aquí.
const PLAN_FEATURES = [
  ['Sala de pesas y cardio', true, true],
  ['Clases grupales', '2 por semana', 'Ilimitadas'],
  ['CrossFit y Spinning', false, true],
  ['Pilates, Yoga, Zumba y Funcional', false, true],
  ['Evaluación física', 'Trimestral', 'Mensual'],
  ['Entrenador asignado', false, true],
  ['Pase de invitado', false, '2 al mes'],
  ['Locker personal', false, true],
];

function renderDashPlans() {
  const box = document.getElementById('dashPlansView');
  if (!box) return;
  const count = (tier) => membersData.filter(m => (m.plan || [])[0] === tier).length;
  const cell = (v) => v === true ? '<span class="plan-yes" aria-label="Incluido">✓</span>'
    : v === false ? '<span class="plan-no" aria-label="No incluido">—</span>' : `<span class="plan-text">${esc(v)}</span>`;
  box.innerHTML = `
    <table class="data-table plan-table">
      <thead><tr>
        <th>Característica</th>
        <th><div class="plan-head">Básico</div><div class="plan-count">${count('Básico')} miembros</div></th>
        <th class="plan-premium"><div class="plan-head">Premium</div><div class="plan-count">${count('Premium')} miembros</div></th>
      </tr></thead>
      <tbody>${PLAN_FEATURES.map(([label, basic, premium]) => `
        <tr><td>${esc(label)}</td><td>${cell(basic)}</td><td class="plan-premium">${cell(premium)}</td></tr>`).join('')}
      </tbody>
    </table>`;
}

function setDashPanel(which, btn) {
  btn.closest('.period-toggle').querySelectorAll('.period-btn').forEach(b => {
    const on = b === btn;
    b.classList.toggle('active', on);
    b.setAttribute('aria-selected', String(on));
  });
  document.getElementById('dashProgramsView').hidden = which !== 'programs';
  document.getElementById('dashPlansView').hidden = which !== 'plans';
  if (which === 'plans') renderDashPlans();
}

document.addEventListener('click', (e) => {
  const chip = e.target.closest('[data-dash-day]');
  if (!chip) return;
  const v = chip.dataset.dashDay;
  dashDay = v === 'week' ? 'week' : Number(v);
  renderDashPrograms();
});

function renderMembersTable(list = membersData) {
  const tbody = document.getElementById('authors-table-body');
  if (!tbody) return;
  if (list.length === 0) {
    tbody.innerHTML = `<tr><td colspan="6" style="text-align:center;padding:24px;color:var(--gray-400);font-size:13px;">Sin resultados</td></tr>`;
    return;
  }
  tbody.innerHTML = list.map(m => `
    <tr class="row-click" data-member-detail="${Number(m.id)}">
      <td><div class="author-cell">
        <div style="width:36px;height:36px;border-radius:8px;background:${safeColor(m.color)};display:grid;place-items:center;font-size:13px;font-weight:700;color:white;flex-shrink:0;">${esc(m.initials)}</div>
        <div class="author-main"><div class="author-name">${esc(m.name)}</div><div class="author-email">${esc(m.email)}</div>
          <div class="author-sub">${membershipChip(m.paid_until)}<span>${esc(memberDueShort(m.paid_until))}</span></div></div>
      </div></td>
      <td class="col-extra"><div class="job-title">${esc(m.plan[0])}</div><div class="job-dept">${esc(m.plan[1] || '')}</div></td>
      <td class="plan-col"><span class="chip ${m.active ? (m.plan[0]==='Premium'?'premium':'basic') : 'inactive'}">${m.active ? esc((m.plan[0] || '').toUpperCase()) : 'INACTIVO'}</span></td>
      <td class="col-extra">${membershipChip(m.paid_until)}<div class="job-dept">${esc(m.code || '')}</div></td>
      <td class="col-extra">${esc(m.date)}</td>
      <td class="tbl-actions col-extra"><a href="#" data-notes-member="${Number(m.id)}">Notas</a><a href="#" data-member-id="${Number(m.id)}">Editar</a></td>
    </tr>`).join('');
}

// ── Cuadros de detalle (Miembros y Programas): fondo borroso hasta cerrar ──
function memberDueShort(paidUntil) {
  const { state, days } = membershipOf(paidUntil);
  if (state === 'sin_pago') return 'nunca ha pagado';
  if (state === 'vencida') return `venció ${fmtIso(paidUntil).slice(0, 5)}`;
  return `vence ${fmtIso(paidUntil).slice(0, 5)}`;
}
function programInstructors(p) {
  const real = instructorsOf(areaOfProgram(p.name)).map(x => x.trainer.name);
  return real.length ? real : (p.members || []);
}
const DETAIL_MODALS = ['memberDetailModal', 'programDetailModal'];
function closeDetail() { DETAIL_MODALS.forEach(id => closeModal(id)); document.body.classList.remove('detail-open'); }
function openDetail(id) { openModal(id); document.body.classList.add('detail-open'); document.querySelector('#' + id + ' .detail-close')?.focus(); }
const kv = (k, v) => `<div class="kv"><span>${k}</span><strong>${v}</strong></div>`;

let detailMemberId = null;
function openMemberDetail(id) {
  const m = membersData.find(x => x.id === id);
  if (!m) return;
  detailMemberId = id;
  const { state, days } = membershipOf(m.paid_until);
  document.getElementById('mdAvatar').textContent = m.initials;
  document.getElementById('mdAvatar').style.background = safeColor(m.color);
  document.getElementById('mdName').textContent = m.name;
  document.getElementById('mdCode').textContent = m.code || '';
  document.getElementById('mdBody').innerHTML = `
    <div class="detail-status ${MSHIP[state].cls}">${membershipChip(m.paid_until)}<span>${esc(m.paid_until ? dueText(days) : 'Nunca ha pagado')}</span></div>
    <div class="kv-grid">
      ${kv('Correo', esc(m.email)).replace('class="kv"','class="kv wide"')}
      ${kv('Plan', esc(m.plan[0] || '—'))}
      ${kv('Disciplina', esc(m.plan[1] || '—'))}
      ${kv('Estado', m.active ? 'Activo' : 'Inactivo')}
      ${kv('Paga hasta', esc(fmtIso(m.paid_until)))}
      ${kv('Inscrito', esc(m.date))}
    </div>`;
  openDetail('memberDetailModal');
}

function openProgramDetail(id) {
  const p = programsData.find(x => x.id === id);
  if (!p) return;
  const area = areaOfProgram(p.name);
  const inst = instructorsOf(area);
  const slotText = (s) => ['am', 'pm'].map(b => s[b].length ? `${BLOCK_INFO[b].label} (${[...new Set(s[b])].sort().map(d => DAY_SHORT[d]).join(', ')})` : '').filter(Boolean).join(' · ');
  const pct = Number(p.completion) || 0;
  document.getElementById('pdLogo').textContent = p.logo;
  document.getElementById('pdLogo').style.background = safeColor(p.color);
  document.getElementById('pdName').textContent = p.name;
  document.getElementById('pdBody').innerHTML = `
    <div class="kv-grid">
      ${isOwner() ? kv('Presupuesto', esc(p.budget || 'No asignado')) : ''}
      ${kv('Instructores', String(inst.length || (p.members || []).length))}
    </div>
    <div class="kv-block"><span>Avance</span>
      <div class="progress-bar-wrap"><span class="progress-pct">${pct}%</span><div class="progress-bar"><div class="progress-bar-fill${pct === 100 ? ' done' : ''}" style="width:${pct}%"></div></div></div></div>
    <div class="kv-block"><span>Instructores y horarios</span>
      ${inst.length ? inst.map(x => `<div class="inst-row"><div class="inst-av" style="background:${safeColor(memberColors[Number(x.trainer.id) % memberColors.length])}">${esc(initialsOf(x.trainer.name))}</div><div><div class="inst-name">${esc(x.trainer.name)}</div><div class="job-dept">${esc(slotText(x.slots))}</div></div></div>`).join('')
        : `<p class="modal-hint" style="margin:6px 0 0;">${(p.members || []).length ? 'Instructores: ' + esc(p.members.join(', ')) + '. Aún sin turnos en el horario.' : 'Sin instructor asignado en el horario.'}</p>`}
    </div>`;
  openDetail('programDetailModal');
}

function attachDetails() {
  document.addEventListener('click', (e) => {
    const nl = e.target.closest('a[data-notes-member]');
    if (nl) { e.preventDefault(); openNotes(Number(nl.dataset.notesMember)); return; }
    const el = e.target.closest('a[data-member-id]');
    if (el) { e.preventDefault(); openEditModal(Number(el.dataset.memberId)); return; }
    const mobile = window.matchMedia('(max-width:768px)').matches;
    const mr = mobile && e.target.closest('[data-member-detail]');
    if (mr) { openMemberDetail(Number(mr.dataset.memberDetail)); return; }
    const pr = mobile && e.target.closest('[data-program-detail]');
    if (pr) { openProgramDetail(Number(pr.dataset.programDetail)); return; }
    if (e.target.closest('.detail-close') || DETAIL_MODALS.includes(e.target.id)) closeDetail();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { closeDetail(); return; }
    if ((e.key === 'Enter' || e.key === ' ') && e.target.matches?.('tr.row-click')) { e.preventDefault(); e.target.click(); }
  });
  document.getElementById('mdEdit').addEventListener('click', () => { const id = detailMemberId; closeDetail(); openEditModal(id); });
  document.getElementById('mdNotes').addEventListener('click', () => { const id = detailMemberId; closeDetail(); openNotes(id); });
}


// ── Tablas en móvil: cada fila pasa a ser una tarjeta (sin deslizamiento horizontal) ──
const STACK_PAGES = '#page-notifications,#page-access,#page-payments,#page-inventory,#page-reports,#page-trainers';
function labelStackTables() {
  document.querySelectorAll(STACK_PAGES.split(',').map(s => `${s} table.data-table:not(.schedule-table):not(.center-cols)`).join(',')).forEach(tbl => {
    tbl.classList.add('tbl-stack');
    const heads = [...tbl.querySelectorAll('thead th')].map(th => th.textContent.trim());
    tbl.querySelectorAll('tbody tr').forEach(tr => {
      if (tr.dataset.stacked) return;
      const cells = [...tr.children];
      if (!cells.length) return;
      tr.dataset.stacked = '1';
      if (cells.length === 1 || cells[0].colSpan > 1) return;      // fila de "sin datos"
      cells.forEach((td, i) => {
        if (i === 0) td.dataset.primary = '1';
        else if (heads[i]) {
          td.dataset.label = heads[i];
          const w = document.createElement('span');
          w.className = 'cell-val';
          while (td.firstChild) w.appendChild(td.firstChild);
          td.appendChild(w);
        }
      });
    });
  });
}
function attachStackTables() {
  let queued = false;
  const run = () => { queued = false; labelStackTables(); };
  new MutationObserver(() => { if (!queued) { queued = true; requestAnimationFrame(run); } })
    .observe(document.body, { childList: true, subtree: true });
  labelStackTables();
}

// ── Modales accesibles: el foco entra, no se escapa con Tab y vuelve al cerrar ──
function attachModalFocus() {
  const FOCUSABLE = 'a[href],button:not([disabled]),input:not([disabled]):not([type=hidden]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';
  const opener = new WeakMap();
  const visible = (el) => !!(el.offsetWidth || el.offsetHeight || el.getClientRects().length);
  const openModals = () => [...document.querySelectorAll('.modal-backdrop.open')];
  document.querySelectorAll('.modal-backdrop').forEach(m => {
    new MutationObserver(() => {
      if (m.classList.contains('open')) {
        if (!opener.has(m)) opener.set(m, document.activeElement);
        if (!m.contains(document.activeElement)) {
          const first = [...m.querySelectorAll(FOCUSABLE)].find(visible);
          (first || m.querySelector('.modal-box'))?.focus?.({ preventScroll: true });
        }
      } else if (opener.has(m)) {
        const back = opener.get(m); opener.delete(m);
        if (back && document.contains(back) && !openModals().length) back.focus?.({ preventScroll: true });
      }
    }).observe(m, { attributes: true, attributeFilter: ['class'] });
  });
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Tab') return;
    const m = openModals().pop();
    if (!m) return;
    const items = [...m.querySelectorAll(FOCUSABLE)].filter(visible);
    if (!items.length) { e.preventDefault(); return; }
    const first = items[0], last = items[items.length - 1];
    if (!m.contains(document.activeElement)) { e.preventDefault(); first.focus(); }
    else if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  });
}

function renderActividad() {
  document.getElementById('orders-timeline').innerHTML = actividadData.map(o => `
    <div class="timeline-item">
      <div class="timeline-icon">${o.icon}</div>
      <div class="timeline-body">
        <div class="timeline-title">${o.title}</div>
        <div class="timeline-desc">${o.desc}</div>
      </div>
    </div>`).join('');
}

// ── DATA LOADERS (backend) ────────────────────────────────────
async function loadMembers() {
  try {
    membersData = await api.members.list();
    refreshMembersView();
    await loadStats();
  } catch (e) {
    console.error('Error cargando miembros:', e);
  }
}

async function loadPrograms() {
  try {
    programsData = await api.programs.list();
    renderProgramsTable('projects-table-body');
    renderProgramsTable('projects-table-body-2');
  } catch (e) {
    console.error('Error cargando programas:', e);
  }
}

// Miembros activos: viene de /api/stats; si falla, se calcula con la lista local.
async function loadStats() {
  const el = document.getElementById('stat-active-members');
  if (!el) return;
  try {
    const stats = await api.stats.get();
    el.textContent = stats.active_members.toLocaleString('es-CO');
  } catch (e) {
    console.error('Error cargando stats:', e);
    el.textContent = membersData.filter(m => m.active).length.toLocaleString('es-CO');
  }
}

// ── SEARCH ────────────────────────────────────────────────────
function filteredMembers() {
  const input = document.getElementById('searchInput');
  const q = input ? input.value.toLowerCase().trim() : '';
  if (!q) return membersData;
  return membersData.filter(m =>
    m.name.toLowerCase().includes(q) ||
    m.email.toLowerCase().includes(q) ||
    (m.plan[0] || '').toLowerCase().includes(q) ||
    (m.plan[1] || '').toLowerCase().includes(q)
  );
}

// Re-pinta la tabla respetando el texto del buscador (útil tras editar/eliminar).
function refreshMembersView() {
  renderMembersTable(filteredMembers());
  renderDashPlans();
}

function attachSearch() {
  const input = document.getElementById('searchInput');
  if (!input) return;
  input.addEventListener('input', () => {
    refreshMembersView();
    if (input.value.trim() && getComputedStyle(document.getElementById('page-tables')).display === 'none') {
      navigate('tables', null);
    }
  });
}

// ── AGREGAR / EDITAR / ELIMINAR MIEMBRO ───────────────────────
let editingMemberId = null;       // id del miembro que se edita
let memberModalCreating = false;  // true: el modal está en modo "agregar"
let deleteArmedTimer = null;

function disarmDelete() {
  clearTimeout(deleteArmedTimer);
  const b = document.getElementById('editDelete');
  b.textContent = 'Eliminar';
  b.dataset.armed = '';
}

function setMemberModalMode(creating) {
  memberModalCreating = creating;
  document.getElementById('editModalTitle').textContent = creating ? 'Agregar miembro' : 'Editar miembro';
  document.getElementById('editSubmit').textContent = creating ? 'Agregar' : 'Guardar';
  // Solo el administrador elimina, y solo tiene sentido al editar.
  document.getElementById('editDelete').hidden = creating || !isOwner();
  disarmDelete();
  const fb = document.getElementById('editFeedback');
  fb.className = 'form-feedback';
  fb.textContent = '';
}

function openCreateModal() {
  editingMemberId = null;
  document.getElementById('editName').value = '';
  document.getElementById('editEmail').value = '';
  document.getElementById('editPlan').selectedIndex = 0;
  document.getElementById('editActivity').selectedIndex = 0;
  document.getElementById('editActive').value = 'true';
  setMemberModalMode(true);
  document.getElementById('editModal').classList.add('open');
  document.getElementById('editName').focus();
}

function openEditModal(id) {
  const m = membersData.find(x => x.id === id);
  if (!m) return;
  editingMemberId = id;
  document.getElementById('editName').value = m.name;
  document.getElementById('editEmail').value = m.email;
  document.getElementById('editPlan').value = m.plan[0] || 'Básico';

  // Si la disciplina guardada no está en la lista, se agrega para no perderla al guardar.
  const actSel = document.getElementById('editActivity');
  const activity = m.plan[1] || '';
  if (activity && ![...actSel.options].some(o => o.value === activity)) {
    actSel.add(new Option(activity, activity));
  }
  actSel.value = activity || actSel.options[0].value;

  document.getElementById('editActive').value = m.active ? 'true' : 'false';
  setMemberModalMode(false);
  document.getElementById('editModal').classList.add('open');
  document.getElementById('editName').focus();
}

function closeEditModal() {
  document.getElementById('editModal').classList.remove('open');
  editingMemberId = null;
  disarmDelete();
}

function attachEditModal() {
  const tbody = document.getElementById('authors-table-body');
  const modal = document.getElementById('editModal');
  const form = document.getElementById('editForm');
  const fb = document.getElementById('editFeedback');
  if (!tbody || !modal || !form) return;

  // Delegación de eventos: funciona aunque la tabla se vuelva a pintar.
  document.getElementById('addMemberBtn').addEventListener('click', openCreateModal);

  modal.addEventListener('click', (e) => { if (e.target === modal) closeEditModal(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeEditModal(); });
  document.getElementById('editCancel').addEventListener('click', closeEditModal);

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!memberModalCreating && editingMemberId === null) return;
    const name = document.getElementById('editName').value.trim();
    const email = document.getElementById('editEmail').value.trim();
    if (!name || !email) {
      fb.className = 'form-feedback err';
      fb.textContent = 'Completa nombre y email.';
      return;
    }
    const payload = {
      name,
      email,
      plan: [document.getElementById('editPlan').value, document.getElementById('editActivity').value],
      active: document.getElementById('editActive').value === 'true',
    };
    try {
      if (memberModalCreating) await api.members.create(payload);
      else await api.members.update(editingMemberId, payload);
      closeEditModal();
      await loadMembers();
    } catch (err) {
      fb.className = 'form-feedback err';
      fb.textContent = err.message || 'Error al guardar los cambios.';
    }
  });

  // Eliminar en dos pasos (sin confirm(): algunos entornos lo bloquean): el segundo clic confirma.
  document.getElementById('editDelete').addEventListener('click', async (e) => {
    if (editingMemberId === null) return;
    const btn = e.currentTarget;
    if (!btn.dataset.armed) {
      btn.dataset.armed = '1';
      btn.textContent = '¿Seguro? Pulsa de nuevo';
      deleteArmedTimer = setTimeout(disarmDelete, 4000);
      return;
    }
    try {
      await api.members.remove(editingMemberId);
      closeEditModal();
      await loadMembers();
    } catch (err) {
      disarmDelete();
      fb.className = 'form-feedback err';
      fb.textContent = err.message || 'Error al eliminar el miembro.';
    }
  });
}

// ── ACCESO: iniciar sesión / registrarse en una sola ventana ──
const AUTH_SIDE = {
  signin: { title: 'Gym Analytics Admin', text: 'Gestiona tu gimnasio desde un solo lugar. Miembros, clases, pagos y más.' },
  signup: { title: 'Únete a Gym Analytics', text: 'El panel administrativo más completo para gestionar tu gimnasio.' },
};
let authMode = 'signin';
let authSwitchToken = 0;

function setAuthMode(mode, immediate) {
  if (!AUTH_SIDE[mode]) return;
  const panels = { signin: document.getElementById('auth-panel-signin'), signup: document.getElementById('auth-panel-signup') };
  const fading = [document.getElementById('authPanels'), document.getElementById('authSide')];
  const token = ++authSwitchToken;
  authMode = mode;

  // El interruptor responde al instante; el contenido cambia con disolvencia.
  document.querySelectorAll('[data-auth-mode]').forEach(b => {
    const on = b.dataset.authMode === mode;
    b.classList.toggle('active', on);
    b.setAttribute('aria-selected', on ? 'true' : 'false');
  });

  const swap = () => {
    if (token !== authSwitchToken) return; // llegó otro cambio mientras se desvanecía
    panels.signin.hidden = mode !== 'signin';
    panels.signup.hidden = mode !== 'signup';
    document.getElementById('authSideTitle').textContent = AUTH_SIDE[mode].title;
    document.getElementById('authSideText').textContent = AUTH_SIDE[mode].text;
    const fb = document.getElementById('signupFeedback'); // no arrastrar mensajes de un registro anterior
    if (fb) { fb.className = 'form-feedback'; fb.textContent = ''; }
    fading.forEach(el => el.classList.remove('auth-leaving'));
  };

  const alreadyShown = !panels[mode].hidden;
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (immediate || alreadyShown || reduceMotion) { swap(); return; }
  fading.forEach(el => el.classList.add('auth-leaving'));
  setTimeout(swap, PAGE_FADE_MS);
}

function attachAuthSwitch() {
  document.querySelectorAll('[data-auth-mode]').forEach(b => {
    b.addEventListener('click', () => setAuthMode(b.dataset.authMode));
  });
}

// ── SESIÓN: ENTRAR, SALIR Y ROLES ─────────────────────────────
const ROLE_LABEL = { owner: 'Administrador', trainer: 'Entrenador', member: 'Miembro' };
let currentUser = null;

function isOwner() { return !!currentUser && currentUser.role === 'owner'; }

// Muestra u oculta lo que depende del rol: [data-roles="owner"] o [data-roles="owner,trainer"].
function applyRole() {
  const role = currentUser ? currentUser.role : null;
  document.querySelectorAll('[data-roles]').forEach(el => {
    el.hidden = !role || !el.dataset.roles.split(',').includes(role);
  });
  const roleEl = document.getElementById('sidebarRole');
  if (roleEl) roleEl.textContent = role ? (ROLE_LABEL[role] || role) : '';
  document.body.classList.toggle('role-trainer', role === 'trainer');
  // El administrador gestiona "Entrenadores"; el entrenador solo consulta el "Equipo".
  const label = role === 'trainer' ? 'Equipo' : 'Entrenadores';
  pages.trainers = label;
  const navLabel = document.getElementById('navTrainersLabel');
  if (navLabel) navLabel.textContent = label;
  const cardTitle = document.getElementById('trainersCardTitle');
  if (cardTitle) cardTitle.textContent = role === 'trainer' ? 'Equipo de entrenadores' : 'Entrenadores';
  renderProgramsTable('projects-table-body');
  renderProgramsTable('projects-table-body-2');
}

function passwordProblem(p) {
  return p.length < 8 ? 'La contraseña debe tener al menos 8 caracteres.' : null;
}

// Acepta el código solo o el enlace completo (?invite=...) pegado desde el mensaje.
function extractInviteToken(raw) {
  const text = String(raw || '').trim();
  try { return new URL(text).searchParams.get('invite') || text; } catch (_) { return text; }
}

function setBusy(btn, busy, busyText) {
  if (!btn) return;
  if (busy) { btn.dataset.idleText = btn.textContent; btn.textContent = busyText; btn.disabled = true; }
  else { btn.textContent = btn.dataset.idleText || btn.textContent; btn.disabled = false; }
}

async function enterApp() {
  document.body.classList.remove('is-guest');
  applyRole();
  loadProfile();
  await Promise.all([loadPrograms(), loadMembers(), loadTrainers(), loadAttendance(), loadAlerts()]);
  navigate('home', document.querySelector('.sidebar-nav .nav-item'));
  document.body.classList.remove('booting');
}

// Sin sesión: solo se ve la pantalla de acceso, a pantalla completa.
async function enterGuest(message) {
  currentUser = null;
  const booting = document.body.classList.contains('booting');
  document.body.classList.add('is-guest');
  applyRole();

  // No dejar en pantalla nada de la sesión anterior.
  membersData = []; programsData = []; trainersData = { trainers: [], invitations: [] }; scheduleShifts = []; schedulePending = {};
  attendanceToday = { count: 0, items: [], by_hour: {} }; paymentsData = { due: [], history: [], summary: null }; classesData = []; classDay = null; swapsData = []; hoursData = null; alertsData = null; invData = []; reportsMonth = '';
  renderAttendance();
  refreshMembersView();
  renderProgramsTable('projects-table-body');
  renderProgramsTable('projects-table-body-2');
  renderTrainers();
  ['editModal', 'authModal', 'profileModal', 'inviteModal', 'specModal', 'payModal', 'classModal', 'swapModal', 'notesModal', 'itemModal'].forEach(closeModal);
  document.getElementById('configPanel').classList.remove('open');
  document.getElementById('searchInput').value = '';
  document.querySelectorAll('#page-auth form').forEach(f => f.reset());
  document.querySelectorAll('#page-auth .form-feedback').forEach(el => setFeedback(el, '', ''));
  if (booting) { // primera carga: sin disolvencia desde el dashboard
    const home = document.getElementById('page-home');
    home.classList.remove('active');
    home.style.display = 'none';
  }

  let needsSetup = false;
  try { needsSetup = (await api.auth.status()).needs_setup; } catch (_) { /* se asume que ya hay administrador */ }
  document.getElementById('signupOwnerBox').hidden = !needsSetup;
  document.getElementById('signupInviteBox').hidden = needsSetup;
  const hint = document.getElementById('loginHint');
  hint.textContent = api.auth.hint || '';
  hint.hidden = !api.auth.hint;

  // Primer uso: abre directo en "Crear tu gimnasio". Enlace de invitación: abre con el código puesto.
  let mode = needsSetup ? 'signup' : 'signin';
  const invite = new URLSearchParams(location.search).get('invite');
  if (invite && !needsSetup) { document.getElementById('inviteCode').value = invite; mode = 'signup'; }
  if (invite) { try { history.replaceState(null, '', location.pathname + location.hash); } catch (_) { /* ignorar */ } }
  navigate(mode, null);
  if (message) setFeedback(document.getElementById('loginFeedback'), 'err', message);
  document.body.classList.remove('booting');
}

async function bootstrapSession() {
  try { currentUser = await api.auth.me(); } catch (_) { currentUser = null; }
  if (currentUser) await enterApp(); else await enterGuest();
}

// Conecta un formulario de acceso: botón ocupado, errores en pantalla y contraseña limpia si falla.
function wireAuthForm(formId, feedbackId, buttonId, busyText, run) {
  const form = document.getElementById(formId);
  const fb = document.getElementById(feedbackId);
  const btn = document.getElementById(buttonId);
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    setFeedback(fb, '', '');
    setBusy(btn, true, busyText);
    try {
      const problem = await run(); // texto de validación, o null si todo salió bien
      if (problem) setFeedback(fb, 'err', problem);
    } catch (err) {
      setFeedback(fb, 'err', err.message || 'No se pudo completar. Inténtalo de nuevo.');
      form.querySelectorAll('input[type=password]').forEach(i => { i.value = ''; });
    } finally {
      setBusy(btn, false);
    }
  });
}

function attachAuthForms() {
  if (!document.getElementById('loginForm')) return;
  const val = (id) => document.getElementById(id).value;

  wireAuthForm('loginForm', 'loginFeedback', 'loginSubmit', 'Entrando…', async () => {
    const ident = val('loginEmail').trim(), password = val('loginPassword');
    if (!ident || !password) return 'Ingresa tu usuario (o correo) y tu contraseña.';
    currentUser = await api.auth.login(ident, password);
    document.getElementById('loginForm').reset();
    await enterApp();
    return null;
  });

  wireAuthForm('ownerSetupForm', 'setupFeedback', 'setupSubmit', 'Creando…', async () => {
    const name = val('setupName').trim(), email = val('setupEmail').trim(), password = val('setupPassword');
    if (!name || !email || !password) return 'Completa todos los campos.';
    const problem = passwordProblem(password);
    if (problem) return problem;
    currentUser = await api.auth.setup({ name, email, password });
    document.getElementById('ownerSetupForm').reset();
    await enterApp();
    return null;
  });

  wireAuthForm('inviteForm', 'inviteFeedback', 'inviteSubmit', 'Creando…', async () => {
    const token = extractInviteToken(val('inviteCode')), name = val('inviteName').trim(), password = val('invitePassword');
    if (!token || !name || !password) return 'Completa todos los campos.';
    const problem = passwordProblem(password);
    if (problem) return problem;
    currentUser = await api.auth.acceptInvite({ token, name, password });
    document.getElementById('inviteForm').reset();
    await enterApp();
    return null;
  });

  document.getElementById('logoutBtn').addEventListener('click', async () => {
    try { await api.auth.logout(); } catch (_) { /* aunque falle, se sale de la pantalla */ }
    await enterGuest();
  });
}

// ── ENTRENADORES (solo administrador) ─────────────────────────────────
let trainersData = { trainers: [], invitations: [] };
let scheduleShifts = [];

const SPECIALTY_LABEL = { pesas: 'Pesas', crossfit: 'CrossFit', pilates: 'Pilates', cardio: 'Cardio', spinning: 'Spinning', yoga: 'Yoga', funcional: 'Funcional', zumba: 'Zumba' };
const postOfSpecialty = (sp) => (sp === 'pesas' || sp === 'crossfit') ? sp : 'clases';
const DAY_NAMES = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
const DAY_LETTERS = ['L', 'M', 'X', 'J', 'V', 'S'];
const BLOCK_INFO = { am: { label: 'Mañana', hours: '06:00–12:00' }, pm: { label: 'Tarde', hours: '12:00–18:00' } };
const POST_LIST = ['pesas', 'crossfit', 'clases'];
const MAX_WEEK_BLOCKS = 7; // 7 turnos de 6 h = 42 h

function fmtDate(iso) {
  if (!iso) return '';
  const d = new Date(/(Z|[+-]\d\d:?\d\d)$/.test(iso) ? iso : iso + 'Z'); // el servidor guarda UTC
  return isNaN(d) ? '' : d.toLocaleDateString('es-CO', { day: 'numeric', month: 'short', year: 'numeric' });
}

async function loadTrainers() {
  if (!currentUser) return;
  try {
    const [list, sched] = await Promise.all([api.trainers.list(), api.trainers.schedule()]);
    trainersData = list;
    scheduleShifts = sched.shifts || [];
    renderTrainers();
    loadShiftExtras();
  } catch (e) {
    console.error('Error cargando entrenadores:', e);
  }
}

function weekStrip(userId) {
  return DAY_LETTERS.map((letter, d) => {
    const blocks = scheduleShifts.filter(x => x.user_id === userId && x.weekday === d).map(x => x.block);
    const am = blocks.includes('am'), pm = blocks.includes('pm');
    const kind = am && pm ? 'full' : am ? 'am' : pm ? 'pm' : 'off';
    const tip = am && pm ? '06:00–18:00' : am ? 'Mañana 06:00–12:00' : pm ? 'Tarde 12:00–18:00' : 'Libre';
    return `<span class="wk-pill ${kind}" title="${DAY_NAMES[d]}: ${tip}">${letter}</span>`;
  }).join('');
}

function renderTrainers() {
  const tb = document.getElementById('trainers-table-body');
  const ib = document.getElementById('invites-table-body');
  if (!tb || !ib) return;
  tb.innerHTML = trainersData.trainers.length ? trainersData.trainers.map(t => {
    const sp = (t.specialties || []).map(k => `<span class="chip spec">${esc(SPECIALTY_LABEL[k] || k)}</span>`).join(' ');
    const hours = scheduleShifts.filter(x => x.user_id === t.id).length * 6;
    return `
    <tr>
      <td><div class="author-cell">
        <div style="width:36px;height:36px;border-radius:8px;background:${safeColor(memberColors[Number(t.id) % memberColors.length])};display:grid;place-items:center;font-size:13px;font-weight:700;color:white;flex-shrink:0;">${esc(initialsOf(t.name))}</div>
        <div><div class="author-name">${esc(t.name)}</div><div class="author-email">${esc(t.username || t.email)}</div></div>
      </div></td>
      <td><div class="spec-cell">${sp || '<span class="author-email">Sin definir</span>'}${isOwner() ? ` <button type="button" class="link-btn" data-spec-edit="${Number(t.id)}">Editar</button>` : ''}</div></td>
      <td>${t.active ? `<div class="wk-strip">${weekStrip(t.id)}</div><div class="author-email">${hours} h / semana</div>` : '<span class="author-email">—</span>'}</td>
      <td><span class="chip ${t.active ? 'ok' : 'inactive'}">${t.active ? 'ACTIVO' : 'INACTIVO'}</span></td>
      <td class="tbl-actions">${isOwner() ? `<button type="button" class="link-btn" data-trainer-id="${Number(t.id)}" data-make-active="${t.active ? 'false' : 'true'}">${t.active ? 'Desactivar' : 'Activar'}</button>` : ''}</td>
    </tr>`;
  }).join('')
    : `<tr class="empty-row"><td colspan="5">${isOwner() ? 'Aún no tienes entrenadores. Invita al primero con el botón de arriba.' : 'Todavía no hay entrenadores en el equipo.'}</td></tr>`;

  renderSchedule();
  renderDashPrograms();   // el dashboard muestra los instructores y sus horarios

  ib.innerHTML = trainersData.invitations.length ? trainersData.invitations.map(i => `
    <tr>
      <td><div class="author-name">${esc(i.name || i.email)}</div>${i.name ? `<div class="author-email">${esc(i.email)}</div>` : ''}</td>
      <td><span class="chip spec">${esc(i.username || '—')}</span></td>
      <td>${i.expired ? '<span class="chip inactive">VENCIDA</span>' : esc(fmtDate(i.expires_at))}</td>
      <td class="tbl-actions"><button type="button" class="link-btn danger" data-invite-revoke="${Number(i.id)}">Revocar</button></td>
    </tr>`).join('')
    : `<tr class="empty-row"><td colspan="4">No hay invitaciones pendientes.</td></tr>`;
}

const CLASS_AREAS = ['pilates', 'yoga', 'cardio', 'spinning', 'funcional', 'zumba'];
const AREA_ORDER = ['pesas', 'crossfit', ...CLASS_AREAS];
const isClassArea = (a) => CLASS_AREAS.includes(a);
let schedulePending = {};   // selecciones a medias (p. ej. ya eligió entrenador pero falta el área)

function renderSchedule() {
  const body = document.getElementById('schedule-body');
  const summary = document.getElementById('coverageSummary');
  if (!body) return;
  const active = trainersData.trainers.filter(t => t.active);
  const areaOptions = (current) => `
    ${current ? '' : '<option value="">— Elige el área —</option>'}
    <option value="pesas"${current === 'pesas' ? ' selected' : ''}>${SPECIALTY_LABEL.pesas}</option>
    <option value="crossfit"${current === 'crossfit' ? ' selected' : ''}>${SPECIALTY_LABEL.crossfit}</option>
    <optgroup label="Clases">${CLASS_AREAS.map(a => `<option value="${a}"${current === a ? ' selected' : ''}>${SPECIALTY_LABEL[a]}</option>`).join('')}</optgroup>`;
  const trainerOptions = (area, current) => {
    const fits = (t) => (t.specialties || []).some(k => area ? k === area : isClassArea(k));
    const own = active.filter(fits), rest = active.filter(t => !fits(t));
    const opt = (t) => `<option value="${Number(t.id)}"${t.id === current ? ' selected' : ''}>${esc(t.name)}</option>`;
    return `<option value="">— Sin asignar —</option>`
      + (own.length ? `<optgroup label="Especialistas">${own.map(opt).join('')}</optgroup>` : '')
      + (rest.length ? `<optgroup label="Apoyo de otra área">${rest.map(opt).join('')}</optgroup>` : '');
  };

  // Filas de cada turno: los turnos ya asignados + una fila vacía por cada zona obligatoria sin cubrir.
  let covered = 0, total = 0;
  const rowsHtml = [];
  DAY_NAMES.forEach((day, d) => {
    const perBlock = ['am', 'pm'].map(b => {
      const mine = scheduleShifts.filter(x => x.weekday === d && x.block === b)
        .sort((x, y) => AREA_ORDER.indexOf(x.post) - AREA_ORDER.indexOf(y.post));
      const rows = mine.map(x => ({ key: x.post, user: x.user_id, area: x.post, saved: true }));
      const need = [['pesas', 'pesas'], ['crossfit', 'crossfit'], ['clases', '']];
      need.forEach(([zone, preset]) => {
        total++;
        const has = mine.some(x => zone === 'clases' ? isClassArea(x.post) : x.post === zone);
        if (has) { covered++; return; }
        const pend = schedulePending[`${d}|${b}|${zone}`] || {};
        rows.push({ key: `gap-${zone}`, zone, user: pend.user || null, area: pend.area !== undefined ? pend.area : preset, saved: false });
      });
      return { b, rows };
    });
    const dayRows = perBlock.reduce((n, x) => n + x.rows.length, 0);
    let first = true;
    perBlock.forEach(({ b, rows }) => rows.forEach((r, ri) => {
      const gap = !r.saved;
      rowsHtml.push(`<tr class="d${d % 2} ${first ? 'day-start' : ri === 0 ? 'block-start' : ''}">
        ${first ? `<td rowspan="${dayRows}" class="sch-day">${day}</td>` : ''}
        ${ri === 0 ? `<td rowspan="${rows.length}" class="sch-block ${b}"><strong>${BLOCK_INFO[b].label}</strong><div class="author-email">${BLOCK_INFO[b].hours}</div></td>` : ''}
        <td><select class="sch-select sch-who${gap ? ' gap' : ''}" data-role="who" data-day="${d}" data-block="${b}" data-key="${esc(r.key)}" aria-label="${day} ${BLOCK_INFO[b].label}: entrenador">${trainerOptions(r.area, r.user)}</select></td>
        <td><div class="sch-area-cell"><select class="sch-select${gap ? ' gap' : ''}" data-role="area" data-area="${esc(r.area || '')}" data-day="${d}" data-block="${b}" data-key="${esc(r.key)}" aria-label="${day} ${BLOCK_INFO[b].label}: área">${areaOptions(r.area)}</select>${r.saved ? `<button type="button" class="sch-remove" data-remove-day="${d}" data-remove-block="${b}" data-remove-area="${esc(r.key)}" title="Quitar este turno" aria-label="Quitar turno">×</button>` : ''}</div></td>
      </tr>`);
      first = false;
    }));
  });
  body.innerHTML = rowsHtml.join('');
  if (summary) {
    const gaps = total - covered;
    summary.className = 'schedule-summary ' + (gaps ? 'warn' : 'ok');
    summary.textContent = gaps
      ? `${covered} de ${total} turnos cubiertos · ${gaps} sin cubrir (en rojo). Elige entrenador y área, o suma un entrenador.`
      : `✓ Los ${total} turnos de la semana están cubiertos.`;
  }
}

function attachSchedule() {
  const body = document.getElementById('schedule-body');
  if (!body) return;
  const fb = document.getElementById('scheduleFeedback');
  const save = async (shifts) => {
    setFeedback(fb, '', '');
    try {
      const res = await api.trainers.saveSchedule(shifts);
      scheduleShifts = res.shifts || [];
      schedulePending = {};
    } catch (err) {
      setFeedback(fb, 'err', err.message || 'No se pudo guardar el turno.');
    }
    renderTrainers(); // en ambos casos se vuelve a mostrar lo que sí quedó guardado
  };
  body.addEventListener('change', (e) => {
    const sel = e.target.closest('.sch-select');
    if (!sel) return;
    const d = Number(sel.dataset.day), b = sel.dataset.block, key = sel.dataset.key;
    const tr = sel.closest('tr');
    const who = Number(tr.querySelector('[data-role="who"]').value) || null;
    const area = tr.querySelector('[data-role="area"]').value;
    const isGap = key.startsWith('gap-');
    const rest = scheduleShifts.filter(x => !(x.weekday === d && x.block === b && x.post === key));
    if (isGap) {
      const zone = key.slice(4);
      if (who && area) { save([...rest, { user_id: who, weekday: d, block: b, post: area }]); return; }
      schedulePending[`${d}|${b}|${zone}`] = { user: who, area };
      renderSchedule();
      return;
    }
    // turno ya guardado: sin entrenador = se libera; si no, se actualiza entrenador y/o área
    save(who ? [...rest, { user_id: who, weekday: d, block: b, post: area }] : rest);
  });
  body.addEventListener('click', (e) => {
    const rm = e.target.closest('.sch-remove');
    if (!rm) return;
    const d = Number(rm.dataset.removeDay), b = rm.dataset.removeBlock, a = rm.dataset.removeArea;
    save(scheduleShifts.filter(x => !(x.weekday === d && x.block === b && x.post === a)));
  });
}

// Especialidades de un entrenador
let specEditId = null;
function attachSpecialties() {
  const form = document.getElementById('specForm');
  const grid = document.getElementById('specGrid');
  if (!form) return;
  const fb = document.getElementById('specFeedback');
  grid.innerHTML = Object.entries(SPECIALTY_LABEL).map(([k, label]) =>
    `<label class="spec-opt"><input type="checkbox" value="${k}"/> ${esc(label)}</label>`).join('');
  document.getElementById('page-trainers').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-spec-edit]');
    if (!btn || !isOwner()) return;
    const t = trainersData.trainers.find(x => x.id === Number(btn.dataset.specEdit));
    if (!t) return;
    specEditId = t.id;
    document.getElementById('specTarget').textContent = t.name;
    grid.querySelectorAll('input').forEach(i => { i.checked = (t.specialties || []).includes(i.value); });
    setFeedback(fb, '', '');
    openModal('specModal');
  });
  document.getElementById('specCancel').addEventListener('click', () => closeModal('specModal'));
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const chosen = [...grid.querySelectorAll('input:checked')].map(i => i.value);
    const btn = document.getElementById('specSubmit');
    setBusy(btn, true, 'Guardando…');
    try {
      await api.trainers.setSpecialties(specEditId, chosen);
      closeModal('specModal');
      await loadTrainers();
    } catch (err) {
      setFeedback(fb, 'err', err.message || 'No se pudo guardar.');
    } finally {
      setBusy(btn, false);
    }
  });
}

async function copyField(input, fb) {
  try {
    await navigator.clipboard.writeText(input.value);
    setFeedback(fb, 'ok', '✓ Copiado.');
  } catch (_) {
    input.focus(); input.select();
    setFeedback(fb, 'err', 'No se pudo copiar solo: el texto quedó seleccionado, pulsa Ctrl+C.');
  }
}

// ── ACCESO Y PAGOS ────────────────────────────────────────────
const MSHIP = {
  vigente:    { cls: 'ok',   label: 'AL DÍA' },
  por_vencer: { cls: 'warn', label: 'POR VENCER' },
  vencida:    { cls: 'bad',  label: 'VENCIDA' },
  sin_pago:   { cls: 'bad',  label: 'SIN PAGO' },
};
// Misma regla que el servidor (backend/app/billing.py).
function membershipOf(paidUntil) {
  if (!paidUntil) return { state: 'sin_pago', days: null };
  const [y, m, d] = String(paidUntil).split('-').map(Number);
  const t = new Date(); t.setHours(0, 0, 0, 0);
  const days = Math.round((new Date(y, m - 1, d) - t) / 864e5);
  return { state: days < 0 ? 'vencida' : days <= 7 ? 'por_vencer' : 'vigente', days };
}
function membershipChip(paidUntil, state) {
  const st = state || membershipOf(paidUntil).state;
  const c = MSHIP[st] || MSHIP.sin_pago;
  return `<span class="chip ${c.cls}">${c.label}</span>`;
}
const fmtMoney = (n) => '$' + Number(n || 0).toLocaleString('es-CO');
function fmtIso(iso) {
  if (!iso) return '—';
  const [y, m, d] = iso.split('-');
  return `${d}/${m}/${y}`;
}
function dueText(days) {
  if (days === null || days === undefined) return 'Nunca ha pagado';
  if (days < 0) return `Venció hace ${-days} ${days === -1 ? 'día' : 'días'}`;
  if (days === 0) return 'Vence hoy';
  return `Vence en ${days} ${days === 1 ? 'día' : 'días'}`;
}

let attendanceToday = { count: 0, items: [], by_hour: {} };
async function loadAttendance() {
  if (!currentUser) return;
  try {
    attendanceToday = await api.attendance.today();
    renderAttendance();
  } catch (e) { console.error('Error cargando asistencias:', e); }
}
function renderAttendance() {
  const stat = document.getElementById('statAttendance');
  if (stat) stat.textContent = attendanceToday.count;
  const cnt = document.getElementById('accessCount');
  if (cnt) cnt.textContent = attendanceToday.count;
  const hours = document.getElementById('accessHours');
  if (hours) {
    const seen = Object.keys(attendanceToday.by_hour).map(Number);
    const from = Math.min(6, ...seen), to = Math.max(17, ...seen);   // horario del gimnasio, más cualquier entrada fuera de él
    const open = Array.from({ length: to - from + 1 }, (_, i) => from + i);
    const max = Math.max(1, ...open.map(h => attendanceToday.by_hour[h] || 0));
    hours.innerHTML = open.map(h => {
      const n = attendanceToday.by_hour[h] || 0;
      return `<div class="hr-col" title="${n} ${n === 1 ? 'entrada' : 'entradas'} a las ${String(h).padStart(2, '0')}:00"><div class="hr-bar${n ? '' : ' empty'}" style="height:${Math.max(4, Math.round(n / max * 52))}px"></div><span>${h}</span></div>`;
    }).join('');
  }
  const body = document.getElementById('access-table-body');
  if (!body) return;
  body.innerHTML = attendanceToday.items.length ? attendanceToday.items.map(a => `
    <tr>
      <td><strong>${esc(a.time)}</strong></td>
      <td><div class="author-cell">
        <div class="mini-avatar" style="background:${safeColor(a.color)}">${esc(a.initials)}</div>
        <div><div class="author-name">${esc(a.name)}</div><div class="author-email">${esc(a.code)}</div></div>
      </div></td>
      <td><div class="job-title">${esc(a.plan[0])}</div><div class="job-dept">${esc(a.plan[1] || '')}</div></td>
      <td>${membershipChip(a.paid_until, a.membership)}</td>
    </tr>`).join('')
    : `<tr><td colspan="4" class="empty-cell">Aún no hay entradas hoy</td></tr>`;
}

let checkinClearTimer = null;
function showCheckin(kind, html) {
  const box = document.getElementById('checkinResult');
  box.className = 'checkin-result show ' + kind;
  box.innerHTML = html;
  clearTimeout(checkinClearTimer);
  checkinClearTimer = setTimeout(() => { box.className = 'checkin-result'; box.innerHTML = ''; }, 9000);
}
function attachAccess() {
  const form = document.getElementById('checkinForm');
  if (!form) return;
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const input = document.getElementById('checkinInput');
    const code = input.value.trim();
    if (!code) { input.focus(); return; }
    const btn = document.getElementById('checkinBtn');
    btn.disabled = true;
    try {
      const { member: m, already } = await api.attendance.checkin(code);
      const kind = m.membership === 'vigente' ? 'ok' : m.membership === 'por_vencer' ? 'warn' : 'bad';
      let note;
      if (m.membership === 'vigente') note = `Membresía al día · vence el ${fmtIso(m.paid_until)}`;
      else if (m.membership === 'por_vencer') note = `${dueText(m.days_left)} (${fmtIso(m.paid_until)}). Avísale que renueve.`;
      else if (m.membership === 'vencida') note = `Membresía vencida el ${fmtIso(m.paid_until)}. Pídele que renueve.`;
      else note = 'Aún no tiene pagos registrados. Pídele que se ponga al día.';
      showCheckin(kind, `
        <div class="mini-avatar big" style="background:${safeColor(m.color)}">${esc(m.initials)}</div>
        <div><div class="checkin-name">${esc(m.name)} <span>${esc(m.code)}</span></div>
        <div class="checkin-note">${already ? 'Ya estaba registrado hace un momento. ' : '✓ Entrada registrada. '}${esc(note)}</div></div>`);
      input.value = '';
      loadAttendance();
    } catch (err) {
      showCheckin('bad', `<div><div class="checkin-name">No se registró</div><div class="checkin-note">${esc(err.message)}</div></div>`);
    } finally {
      btn.disabled = false;
      input.focus();
    }
  });
}

let paymentsData = { due: [], history: [], summary: null };
async function loadPayments() {
  if (!currentUser || currentUser.role !== 'owner') return;
  try {
    const [due, history, summary] = await Promise.all([api.payments.due(), api.payments.history(), api.payments.summary()]);
    paymentsData = { due, history, summary };
    renderPayments();
  } catch (e) {
    console.error('Error cargando pagos:', e);
    setFeedback(document.getElementById('paymentsFeedback'), 'err', e.message);
  }
}
function renderPayments() {
  const sm = paymentsData.summary;
  const box = document.getElementById('paySummary');
  if (box && sm) {
    box.innerHTML = [
      ['Ingresos del mes', fmtMoney(sm.month_income), `${sm.month_payments} ${sm.month_payments === 1 ? 'pago' : 'pagos'}`, 'blue'],
      ['Vencidas', sm.overdue, 'membresías por cobrar', sm.overdue ? 'red' : 'green'],
      ['Por vencer', sm.due_soon, `en los próximos ${sm.due_soon_days} días`, sm.due_soon ? 'amber' : 'green'],
    ].map(([t, v, sub, c]) => `<div class="pay-tile ${c}"><div class="pay-tile-title">${t}</div><div class="pay-tile-value">${esc(v)}</div><div class="pay-tile-sub">${esc(sub)}</div></div>`).join('');
  }
  const due = document.getElementById('due-table-body');
  if (due) {
    due.innerHTML = paymentsData.due.length ? paymentsData.due.map(d => {
      const subject = encodeURIComponent('Tu membresía en GymPro');
      const bodyTxt = encodeURIComponent(`Hola ${d.name.split(' ')[0]}, te escribimos de GymPro. ${d.paid_until ? `Tu membresía ${d.days_left < 0 ? 'venció' : 'vence'} el ${fmtIso(d.paid_until)}` : 'Aún no tenemos un pago registrado de tu membresía'}. Renovar el plan ${d.plan[0]} cuesta ${fmtMoney(d.price)} al mes. ¡Te esperamos!`);
      return `<tr>
        <td><div class="author-cell"><div class="mini-avatar" style="background:${safeColor(d.color)}">${esc(d.initials)}</div>
          <div><div class="author-name">${esc(d.name)}</div><div class="author-email">${esc(d.code)}</div></div></div></td>
        <td><div class="job-title">${esc(d.plan[0])}</div><div class="job-dept">${fmtMoney(d.price)} / mes</div></td>
        <td><div class="job-title">${esc(fmtIso(d.paid_until))}</div><div class="job-dept">${esc(dueText(d.days_left))}</div></td>
        <td>${membershipChip(d.paid_until, d.state)}</td>
        <td class="tbl-actions"><a href="mailto:${encodeURIComponent(d.email)}?subject=${subject}&body=${bodyTxt}">Recordar</a><a href="#" data-pay-member="${Number(d.id)}">Registrar pago</a></td>
      </tr>`;
    }).join('') : `<tr><td colspan="5" class="empty-cell">Todas las membresías activas están al día 🎉</td></tr>`;
  }
  const hist = document.getElementById('pay-history-body');
  if (hist) {
    hist.innerHTML = paymentsData.history.length ? paymentsData.history.map(p => `
      <tr><td>${esc(p.paid_on)}</td><td><strong>${esc(p.member)}</strong></td><td>${Number(p.months)}</td>
      <td style="text-transform:capitalize">${esc(p.method)}</td><td>${fmtMoney(p.amount)}</td><td>${esc(fmtIso(p.covers_until))}</td></tr>`).join('')
      : `<tr><td colspan="6" class="empty-cell">Aún no hay pagos registrados</td></tr>`;
  }
}

function updatePayHint() {
  const m = membersData.find(x => x.id === Number(document.getElementById('payMember').value));
  const months = Number(document.getElementById('payMonths').value);
  const price = m ? ({ 'Básico': 90000, 'Premium': 150000 }[m.plan[0]] || 90000) : 0;
  const amount = document.getElementById('payAmount');
  amount.value = price * months;
  const info = m ? membershipOf(m.paid_until) : null;
  document.getElementById('payHint').textContent = m
    ? `Plan ${m.plan[0]}: ${fmtMoney(price)} al mes. ${info.state === 'vigente' || info.state === 'por_vencer' ? 'Los meses se suman al final de su membresía actual.' : 'La membresía cuenta desde hoy.'}`
    : '';
}
function openPayModal(memberId) {
  const sel = document.getElementById('payMember');
  const active = membersData.filter(m => m.active);
  sel.innerHTML = active.map(m => `<option value="${Number(m.id)}">${esc(m.name)} · ${esc(m.code || '')}</option>`).join('');
  if (memberId && active.some(m => m.id === memberId)) sel.value = String(memberId);
  document.getElementById('payMonths').value = '1';
  document.getElementById('payMethod').value = 'efectivo';
  setFeedback(document.getElementById('payFeedback'), '', '');
  updatePayHint();
  openModal('payModal');
}
function attachPayments() {
  const page = document.getElementById('page-payments');
  if (!page) return;
  document.getElementById('newPaymentBtn').addEventListener('click', () => openPayModal(null));
  page.addEventListener('click', (e) => {
    const a = e.target.closest('[data-pay-member]');
    if (!a) return;
    e.preventDefault();
    openPayModal(Number(a.dataset.payMember));
  });
  document.getElementById('payMember').addEventListener('change', updatePayHint);
  document.getElementById('payMonths').addEventListener('change', updatePayHint);
  document.getElementById('payCancel').addEventListener('click', () => closeModal('payModal'));
  document.getElementById('payForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const fb = document.getElementById('payFeedback');
    const btn = document.getElementById('paySubmit');
    const amountRaw = document.getElementById('payAmount').value;
    const memberId = Number(document.getElementById('payMember').value);
    if (!memberId) { setFeedback(fb, 'err', 'Elige un miembro.'); return; }
    setBusy(btn, true, 'Guardando…');
    try {
      const r = await api.payments.register({
        member_id: memberId,
        months: Number(document.getElementById('payMonths').value),
        method: document.getElementById('payMethod').value,
        amount: amountRaw === '' ? null : Math.round(Number(amountRaw)),
      });
      const m = membersData.find(x => x.id === memberId);
      if (m) m.paid_until = r.paid_until;
      closeModal('payModal');
      refreshMembersView();
      await loadPayments();
      setFeedback(document.getElementById('paymentsFeedback'), 'ok', `Pago registrado: ${r.payment.member} queda al día hasta el ${fmtIso(r.paid_until)}.`);
    } catch (err) {
      setFeedback(fb, 'err', err.message);
    } finally {
      setBusy(btn, false);
    }
  });
}

// ── CLASES: reservas con cupo y lista de espera ───────────────
let classesData = [];
let classDay = null; // fecha AAAA-MM-DD seleccionada
const WD_SHORT = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
const WD_LONG = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
async function loadClasses() {
  if (!currentUser) return;
  try {
    classesData = await api.classes.list(7);
    const dates = [...new Set(classesData.map(c => c.date))];
    if (!dates.includes(classDay)) classDay = dates[0] || null;
    renderClasses();
  } catch (e) {
    console.error('Error cargando clases:', e);
    setFeedback(document.getElementById('classesFeedback'), 'err', e.message);
  }
}
function dayLabel(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  const wd = (dt.getDay() + 6) % 7;
  const t = new Date(); t.setHours(0, 0, 0, 0);
  const diff = Math.round((dt - t) / 864e5);
  return { wd, num: d, today: diff === 0, tomorrow: diff === 1 };
}
function renderClasses() {
  const dates = [...new Set(classesData.map(c => c.date))];
  const chips = document.getElementById('classDays');
  if (!chips) return;
  chips.innerHTML = dates.map(iso => {
    const l = dayLabel(iso);
    return `<button type="button" class="day-chip${iso === classDay ? ' active' : ''}${l.today ? ' today' : ''}" data-class-day="${esc(iso)}">${WD_SHORT[l.wd]} ${l.num}</button>`;
  }).join('') || '<span class="modal-hint">Aún no hay turnos de clases en el horario.</span>';
  const grid = document.getElementById('classGrid');
  const list = classesData.filter(c => c.date === classDay);
  if (!list.length) {
    grid.innerHTML = '<div class="card"><p class="empty-cell">No hay clases ese día. Asigna turnos en Entrenadores.</p></div>';
    return;
  }
  grid.innerHTML = list.map(c => {
    const full = c.confirmed >= c.capacity;
    const pct = Math.min(100, Math.round(c.confirmed / c.capacity * 100));
    const people = c.people.map(p => `
      <li class="cl-person ${p.status}">
        <span class="mini-avatar" style="background:${safeColor(p.color)}">${esc(p.initials)}</span>
        <span class="cl-name">${esc(p.name)}</span>
        ${p.status === 'waitlist' ? `<span class="chip warn">ESPERA #${Number(p.position)}</span>` : ''}
        <button type="button" class="cl-x" data-cancel-res="${Number(p.id)}" title="Cancelar reserva" aria-label="Cancelar reserva de ${esc(p.name)}">×</button>
      </li>`).join('');
    return `<div class="card class-card${c.finished ? ' finished' : ''}">
      <div class="cl-head">
        <div><div class="cl-title">${esc(SPECIALTY_LABEL[c.area] || c.area)}</div>
          <div class="cl-sub"><span class="inst-b ${c.block}">${BLOCK_INFO[c.block].label}</span> ${esc(BLOCK_INFO[c.block].hours)}</div></div>
        <span class="chip ${full ? 'bad' : pct >= 75 ? 'warn' : 'ok'}">${full ? 'LLENA' : (c.capacity - c.confirmed) + ' CUPOS'}</span>
      </div>
      <div class="cl-instr">Instructor: <strong>${esc(c.instructor || 'Sin asignar')}</strong></div>
      <div class="cl-bar" aria-label="${c.confirmed} de ${c.capacity}"><div class="cl-fill${full ? ' full' : ''}" style="width:${pct}%"></div></div>
      <div class="cl-count">${c.confirmed} / ${c.capacity} inscritos${c.waitlist ? ` · ${c.waitlist} en espera` : ''}</div>
      <ul class="cl-people">${people || '<li class="cl-empty">Nadie inscrito todavía</li>'}</ul>
      <button type="button" class="btn-border cl-add" data-class-add="${esc(c.date)}|${esc(c.block)}|${esc(c.area)}"${c.finished ? ' disabled' : ''}>${c.finished ? 'Clase terminada' : full ? '+ Lista de espera' : '+ Reservar'}</button>
    </div>`;
  }).join('');
}
let classTarget = null;
function openClassModal(key) {
  const [date, block, area] = key.split('|');
  classTarget = { date, block, area };
  const c = classesData.find(x => x.date === date && x.block === block && x.area === area);
  const booked = new Set(classesData.filter(x => x.date === date && x.block === block).flatMap(x => x.people.map(p => p.member_id)));
  const sel = document.getElementById('classMember');
  const options = membersData.filter(m => m.active && !booked.has(m.id));
  sel.innerHTML = options.map(m => {
    const st = membershipOf(m.paid_until).state;
    const bad = st === 'vencida' || st === 'sin_pago';
    return `<option value="${Number(m.id)}">${esc(m.name)} · ${esc(m.code || '')}${bad ? ' (membresía vencida)' : ''}</option>`;
  }).join('');
  const l = dayLabel(date);
  document.getElementById('classModalInfo').textContent = `${SPECIALTY_LABEL[area]} · ${WD_LONG[l.wd]} ${l.num}, ${BLOCK_INFO[block].label.toLowerCase()} ${BLOCK_INFO[block].hours}` + (c && c.confirmed >= c.capacity ? ' · Clase llena: quedará en lista de espera.' : '');
  setFeedback(document.getElementById('classFeedback'), '', '');
  openModal('classModal');
}
function attachClasses() {
  const page = document.getElementById('page-classes');
  if (!page) return;
  page.addEventListener('click', async (e) => {
    const chip = e.target.closest('[data-class-day]');
    if (chip) { classDay = chip.dataset.classDay; renderClasses(); return; }
    const add = e.target.closest('[data-class-add]');
    if (add) { openClassModal(add.dataset.classAdd); return; }
    const x = e.target.closest('[data-cancel-res]');
    if (x) {
      x.disabled = true;
      try {
        const r = await api.classes.cancel(Number(x.dataset.cancelRes));
        await loadClasses();
        setFeedback(document.getElementById('classesFeedback'), 'ok', r.promoted ? `Reserva cancelada. ${r.promoted} sale de la lista de espera y queda confirmado.` : 'Reserva cancelada.');
      } catch (err) { x.disabled = false; setFeedback(document.getElementById('classesFeedback'), 'err', err.message); }
    }
  });
  document.getElementById('classCancel').addEventListener('click', () => closeModal('classModal'));
  document.getElementById('classForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const fb = document.getElementById('classFeedback');
    const btn = document.getElementById('classSubmit');
    const memberId = Number(document.getElementById('classMember').value);
    if (!memberId || !classTarget) { setFeedback(fb, 'err', 'Elige un miembro.'); return; }
    setBusy(btn, true, 'Reservando…');
    try {
      const r = await api.classes.reserve({ member_id: memberId, ...classTarget });
      closeModal('classModal');
      await loadClasses();
      setFeedback(document.getElementById('classesFeedback'), 'ok', r.status === 'waitlist' ? `${r.member} quedó en lista de espera.` : `Reserva confirmada para ${r.member}.`);
    } catch (err) {
      setFeedback(fb, 'err', err.message);
    } finally { setBusy(btn, false); }
  });
}

// ── CAMBIOS DE TURNO, HORAS Y NOTAS ───────────────────────────
let swapsData = [];
let hoursData = null;
const todayIso = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const SWAP_STATUS = { pending: ['warn', 'PENDIENTE'], approved: ['ok', 'APROBADO'], rejected: ['bad', 'RECHAZADO'], cancelled: ['inactive', 'CANCELADO'] };
function isoLabel(iso) {
  const l = dayLabel(iso);
  return `${WD_SHORT[l.wd]} ${l.num}`;
}
async function loadShiftExtras() {
  if (!currentUser) return;
  try {
    [swapsData, hoursData] = await Promise.all([api.shifts.swaps(), api.shifts.hours()]);
    renderSwaps();
    renderHours();
  } catch (e) { console.error('Error cargando cambios de turno:', e); }
}
function coverCandidates(exceptId) {
  return (trainersData.trainers || []).filter(t => t.active && t.id !== exceptId);
}
function renderSwaps() {
  const body = document.getElementById('swaps-table-body');
  if (!body) return;
  const isOwner = currentUser && currentUser.role === 'owner';
  const today = todayIso();
  body.innerHTML = swapsData.length ? swapsData.map(s => {
    const [cls, label] = SWAP_STATUS[s.status] || SWAP_STATUS.pending;
    const open = s.date >= today;
    let coverCell = s.cover ? esc(s.cover) : '<span class="job-dept">Sin elegir</span>';
    const actions = [];
    if (isOwner && s.status === 'pending') {
      coverCell = `<select class="sch-select swap-cover-sel" data-swap-id="${Number(s.id)}" aria-label="Quién cubre">
        <option value="">Elegir…</option>${coverCandidates(s.requester_id).map(t => `<option value="${Number(t.id)}"${t.id === s.cover_id ? ' selected' : ''}>${esc(t.name)}</option>`).join('')}</select>`;
      actions.push(`<a href="#" data-swap-act="approve" data-swap-id="${Number(s.id)}">Aprobar</a>`, `<a href="#" data-swap-act="reject" data-swap-id="${Number(s.id)}">Rechazar</a>`);
    } else if (open && ['pending', 'approved'].includes(s.status) && (isOwner || (currentUser && currentUser.id === s.requester_id))) {
      actions.push(`<a href="#" data-swap-act="cancel" data-swap-id="${Number(s.id)}">Cancelar</a>`);
    }
    return `<tr>
      <td><strong>${esc(isoLabel(s.date))}</strong><div class="job-dept">${esc(fmtIso(s.date))}</div></td>
      <td><div class="job-title">${esc(SPECIALTY_LABEL[s.post] || s.post)}</div><div class="job-dept">${esc(BLOCK_INFO[s.block].label)} ${esc(BLOCK_INFO[s.block].hours)}</div></td>
      <td>${esc(s.requester)}${s.reason ? `<div class="job-dept">${esc(s.reason)}</div>` : ''}</td>
      <td>${coverCell}</td>
      <td><span class="chip ${cls}">${label}</span></td>
      <td class="tbl-actions">${actions.join('')}</td>
    </tr>`;
  }).join('') : '<tr><td colspan="6" class="empty-cell">No hay cambios de turno pedidos</td></tr>';
}
function renderHours() {
  const body = document.getElementById('hours-table-body');
  if (!body || !hoursData) return;
  const max = hoursData.max_week_hours;
  body.innerHTML = hoursData.trainers.length ? hoursData.trainers.map(t => {
    const pct = Math.min(100, Math.round(t.week_hours / max * 100));
    return `<tr>
      <td><strong>${esc(t.name)}</strong></td>
      <td><div class="hrs-cell"><div class="cl-bar hrs-bar"><div class="cl-fill${t.week_hours >= max ? ' full' : ''}" style="width:${pct}%"></div></div>
        <span><strong>${Number(t.week_hours)} h</strong> · ${Number(t.week_blocks)} ${t.week_blocks === 1 ? 'turno' : 'turnos'} <span class="job-dept" style="display:inline">de ${max} h</span></span></div></td>
      <td><strong>${Number(t.month_hours)} h</strong> <span class="job-dept" style="display:inline">· ${Number(t.month_blocks)} ${t.month_blocks === 1 ? 'turno' : 'turnos'}</span></td>
    </tr>`;
  }).join('') : '<tr><td colspan="3" class="empty-cell">Sin entrenadores activos</td></tr>';
}
function openSwapModal() {
  const me = currentUser;
  const now = new Date();
  const opts = [];
  const openKeys = new Set(swapsData.filter(s => ['pending', 'approved'].includes(s.status)).map(s => `${s.date}|${s.block}|${s.post}`));
  for (let i = 0; i <= 14; i++) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i, 12);
    if (d.getDay() === 0) continue;
    const wd = (d.getDay() + 6) % 7;
    const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    scheduleShifts.filter(x => x.user_id === me.id && x.weekday === wd).sort((x, y) => x.block.localeCompare(y.block)).forEach(x => {
      if (i === 0 && now.getHours() >= (x.block === 'am' ? 12 : 18)) return;
      if (openKeys.has(`${iso}|${x.block}|${x.post}`)) return;
      opts.push(`<option value="${iso}|${x.block}|${esc(x.post)}">${esc(WD_SHORT[wd])} ${d.getDate()} · ${esc(BLOCK_INFO[x.block].label)} ${esc(BLOCK_INFO[x.block].hours)} · ${esc(SPECIALTY_LABEL[x.post] || x.post)}</option>`);
    });
  }
  const fb = document.getElementById('swapFeedback');
  document.getElementById('swapSlot').innerHTML = opts.join('');
  document.getElementById('swapCover').innerHTML = '<option value="">Que el administrador elija</option>' +
    coverCandidates(me.id).map(t => `<option value="${Number(t.id)}">${esc(t.name)}${t.specialties && t.specialties.length ? ' · ' + esc(t.specialties.map(k => SPECIALTY_LABEL[k] || k).join(', ')) : ''}</option>`).join('');
  document.getElementById('swapReason').value = '';
  setFeedback(fb, opts.length ? '' : 'err', opts.length ? '' : 'No tienes turnos próximos disponibles para cambiar.');
  document.getElementById('swapSubmit').disabled = !opts.length;
  openModal('swapModal');
}
function attachSwaps() {
  const body = document.getElementById('swaps-table-body');
  if (!body) return;
  document.getElementById('newSwapBtn').addEventListener('click', openSwapModal);
  document.getElementById('swapCancel').addEventListener('click', () => closeModal('swapModal'));
  document.getElementById('swapForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const [date, block, post] = document.getElementById('swapSlot').value.split('|');
    const cover = document.getElementById('swapCover').value;
    const btn = document.getElementById('swapSubmit');
    setBusy(btn, true, 'Enviando…');
    try {
      await api.shifts.requestSwap({ date, block, post, cover_id: cover ? Number(cover) : null, reason: document.getElementById('swapReason').value.trim() || null });
      closeModal('swapModal');
      await loadShiftExtras();
      setFeedback(document.getElementById('swapsFeedback'), 'ok', 'Solicitud enviada. El administrador la revisará.');
    } catch (err) { setFeedback(document.getElementById('swapFeedback'), 'err', err.message); }
    finally { setBusy(btn, false); }
  });
  body.addEventListener('click', async (e) => {
    const a = e.target.closest('[data-swap-act]');
    if (!a) return;
    e.preventDefault();
    const id = Number(a.dataset.swapId);
    const action = a.dataset.swapAct;
    const sel = body.querySelector(`.swap-cover-sel[data-swap-id="${id}"]`);
    const fb = document.getElementById('swapsFeedback');
    try {
      const r = await api.shifts.decide(id, { action, cover_id: action === 'approve' && sel && sel.value ? Number(sel.value) : null });
      await loadShiftExtras();
      const msg = { approve: `Aprobado: ${r.cover} cubre ese turno.`, reject: 'Solicitud rechazada.', cancel: 'Solicitud cancelada.' }[action];
      setFeedback(fb, 'ok', msg);
    } catch (err) { setFeedback(fb, 'err', err.message); }
  });
}

const NOTE_KIND = { evolucion: ['ok', 'EVOLUCIÓN'], medidas: ['basic', 'MEDIDAS'], lesion: ['bad', 'LESIÓN'], nota: ['inactive', 'NOTA'] };
let notesMemberId = null;
function renderNotes(list) {
  const box = document.getElementById('notesList');
  const isOwner = currentUser && currentUser.role === 'owner';
  box.innerHTML = list.length ? list.map(n => {
    const [cls, label] = NOTE_KIND[n.kind] || NOTE_KIND.nota;
    const canDel = isOwner || (currentUser && currentUser.id === n.author_id);
    return `<div class="note-item">
      <div class="note-top"><span class="chip ${cls}">${label}</span>${n.weight_kg ? `<span class="note-w">${Number(n.weight_kg)} kg</span>` : ''}
        <span class="note-meta">${esc(n.author)} · ${esc(n.created_at)}</span>
        ${canDel ? `<button type="button" class="cl-x" data-del-note="${Number(n.id)}" title="Borrar nota" aria-label="Borrar nota">×</button>` : ''}</div>
      <div class="note-text">${esc(n.text)}</div></div>`;
  }).join('') : '<p class="empty-cell" style="padding:14px;">Aún no hay notas de este miembro.</p>';
}
async function openNotes(memberId) {
  const m = membersData.find(x => x.id === memberId);
  if (!m) return;
  notesMemberId = memberId;
  document.getElementById('notesModalTitle').textContent = `Notas · ${m.name}`;
  document.getElementById('notesMemberInfo').textContent = `${m.code || ''} · Plan ${m.plan[0]} · ${m.plan[1] || ''}${m.plan[0] === 'Premium' ? ' · incluye evaluación mensual' : ''}`;
  document.getElementById('noteText').value = '';
  document.getElementById('noteWeight').value = '';
  setFeedback(document.getElementById('notesFeedback'), '', '');
  document.getElementById('notesList').innerHTML = '<p class="empty-cell" style="padding:14px;">Cargando…</p>';
  openModal('notesModal');
  try { renderNotes(await api.notes.list(memberId)); }
  catch (e) { setFeedback(document.getElementById('notesFeedback'), 'err', e.message); }
}
function attachNotes() {
  const tbody = document.getElementById('authors-table-body');
  if (!tbody) return;
  document.getElementById('notesClose').addEventListener('click', () => closeModal('notesModal'));
  document.getElementById('notesList').addEventListener('click', async (e) => {
    const x = e.target.closest('[data-del-note]');
    if (!x) return;
    try {
      await api.notes.remove(notesMemberId, Number(x.dataset.delNote));
      renderNotes(await api.notes.list(notesMemberId));
    } catch (err) { setFeedback(document.getElementById('notesFeedback'), 'err', err.message); }
  });
  document.getElementById('notesForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const fb = document.getElementById('notesFeedback');
    const text = document.getElementById('noteText').value.trim();
    if (!text) { setFeedback(fb, 'err', 'Escribe la nota.'); return; }
    const w = document.getElementById('noteWeight').value;
    const btn = document.getElementById('notesSubmit');
    setBusy(btn, true, 'Guardando…');
    try {
      await api.notes.add(notesMemberId, { kind: document.getElementById('noteKind').value, text, weight_kg: w === '' ? null : Number(w) });
      document.getElementById('noteText').value = '';
      document.getElementById('noteWeight').value = '';
      setFeedback(fb, 'ok', 'Nota guardada.');
      renderNotes(await api.notes.list(notesMemberId));
    } catch (err) { setFeedback(fb, 'err', err.message); }
    finally { setBusy(btn, false); }
  });
}

// ── ALERTAS, INVENTARIO Y REPORTES ────────────────────────────
let alertsData = null;
async function loadAlerts() {
  if (!currentUser) return;
  const sel = document.getElementById('alertDays');
  try {
    alertsData = await api.alerts.get(sel ? Number(sel.value) : 14);
    renderAlertsPage();
  } catch (e) { console.error('Error cargando alertas:', e); }
}
function renderAlertsPage() {
  const d = alertsData;
  if (!d) return;
  const dot = document.querySelector('.icon-btn[aria-label="Alertas"] .badge-dot');
  if (dot) dot.style.display = (d.equipment.length + d.gaps.length + d.inactive.length) ? '' : 'none';
  const eq = document.getElementById('alert-equipment-body');
  if (eq) {
    const REASON = { danado: ['bad', 'DAÑADO'], mantenimiento: ['warn', 'EN MANTENIMIENTO'], stock: ['warn', 'STOCK BAJO'] };
    eq.innerHTML = d.equipment.length ? d.equipment.map(x => {
      const [cls, label] = REASON[x.reason] || REASON.stock;
      return `<tr><td><strong>${esc(x.name)}</strong></td><td><span class="chip ${cls}">${label}</span></td>
        <td>${x.reason === 'stock' ? `${Number(x.qty)} <span class="job-dept" style="display:inline">(mínimo ${Number(x.min_qty)})</span>` : Number(x.qty)}</td></tr>`;
    }).join('') : '<tr><td colspan="3" class="empty-cell">Todo el equipo y el stock están bien ✔</td></tr>';
  }
  const gp = document.getElementById('alert-gaps-body');
  if (gp) {
    gp.innerHTML = d.gaps.length ? d.gaps.map(g => {
      const l = dayLabel(g.date);
      return `<tr><td><strong>${esc(WD_SHORT[l.wd])} ${l.num}</strong>${l.today ? ' <span class="chip ok">HOY</span>' : ''}</td>
        <td><span class="inst-b ${esc(g.block)}">${esc(BLOCK_INFO[g.block].label)}</span> <span class="job-dept" style="display:inline">${esc(BLOCK_INFO[g.block].hours)}</span></td>
        <td>${g.missing.map(m => `<span class="chip bad" style="margin-right:4px">${esc(m === 'clase' ? 'UNA CLASE' : (SPECIALTY_LABEL[m] || m).toUpperCase())}</span>`).join('')}</td></tr>`;
    }).join('') : '<tr><td colspan="3" class="empty-cell">Todos los turnos de la semana están cubiertos ✔</td></tr>';
  }
  const ia = document.getElementById('alert-inactive-body');
  if (ia) {
    ia.innerHTML = d.inactive.length ? d.inactive.map(m => {
      const subject = encodeURIComponent('Te extrañamos en GymPro');
      const body = encodeURIComponent(`Hola ${m.name.split(' ')[0]}, hace un tiempo no te vemos por GymPro. ¿Todo bien? Aquí te esperamos para retomar tu rutina de ${m.plan[1] || m.plan[0]}.`);
      const last = m.last_visit ? `${fmtIso(m.last_visit)} <span class="job-dept" style="display:inline">· hace ${Number(m.days_away)} días</span>` : '<span class="job-dept" style="display:inline">Nunca ha venido</span>';
      return `<tr><td><div class="author-cell"><div class="mini-avatar" style="background:${safeColor(m.color)}">${esc(m.initials)}</div>
        <div><div class="author-name">${esc(m.name)}</div><div class="author-email">${esc(m.code)}</div></div></div></td>
        <td><div class="job-title">${esc(m.plan[0])}</div><div class="job-dept">${esc(m.plan[1] || '')}</div></td>
        <td>${last}</td>
        <td class="tbl-actions"><a href="mailto:${encodeURIComponent(m.email)}?subject=${subject}&body=${body}">Escribirle</a></td></tr>`;
    }).join('') : `<tr><td colspan="4" class="empty-cell">Nadie lleva ${Number(d.inactive_days)}+ días sin venir ✔</td></tr>`;
  }
}

let invData = [];
let invCat = 'all';
const INV_CAT = { maquina: 'Máquina', accesorio: 'Accesorio', suplemento: 'Suplemento' };
const INV_STATUS = { ok: 'Funciona', mantenimiento: 'En mantenimiento', danado: 'Dañado' };
async function loadInventory() {
  if (!currentUser) return;
  try { invData = await api.inventory.list(); renderInventory(); }
  catch (e) { setFeedback(document.getElementById('inventoryFeedback'), 'err', e.message); }
}
function renderInventory() {
  const filter = document.getElementById('invFilter');
  if (!filter) return;
  const cats = [['all', 'Todo'], ['maquina', 'Máquinas'], ['accesorio', 'Accesorios'], ['suplemento', 'Suplementos']];
  filter.innerHTML = cats.map(([k, l]) => `<button type="button" class="day-chip${k === invCat ? ' active' : ''}" data-inv-cat="${k}">${l}</button>`).join('');
  const isOwner = currentUser && currentUser.role === 'owner';
  const list = invData.filter(i => invCat === 'all' || i.category === invCat);
  document.getElementById('inventory-table-body').innerHTML = list.length ? list.map(i => `
    <tr>
      <td><strong>${esc(i.name)}</strong>${i.notes ? `<div class="job-dept">${esc(i.notes)}</div>` : ''}</td>
      <td>${esc(INV_CAT[i.category] || i.category)}</td>
      <td><div class="qty-step"><button type="button" data-inv-qty="${Number(i.id)}|-1" aria-label="Quitar uno de ${esc(i.name)}">−</button><strong>${Number(i.qty)}</strong><button type="button" data-inv-qty="${Number(i.id)}|1" aria-label="Agregar uno de ${esc(i.name)}">+</button></div>
        ${i.low ? `<span class="chip warn" style="margin-left:6px">BAJO</span>` : ''}</td>
      <td><select class="sch-select inv-status" data-inv-status="${Number(i.id)}" aria-label="Estado de ${esc(i.name)}">${Object.entries(INV_STATUS).map(([k, l]) => `<option value="${k}"${k === i.status ? ' selected' : ''}>${l}</option>`).join('')}</select></td>
      <td class="tbl-actions">${isOwner ? `<a href="#" data-inv-del="${Number(i.id)}">Borrar</a>` : ''}</td>
    </tr>`).join('') : '<tr><td colspan="5" class="empty-cell">Sin artículos en esta categoría</td></tr>';
}
function attachInventory() {
  const page = document.getElementById('page-inventory');
  if (!page) return;
  const fbEl = () => document.getElementById('inventoryFeedback');
  const patch = async (id, data) => {
    try {
      const upd = await api.inventory.update(id, data);
      invData = invData.map(i => i.id === id ? upd : i);
      renderInventory();
      loadAlerts();
    } catch (err) { setFeedback(fbEl(), 'err', err.message); renderInventory(); }
  };
  page.addEventListener('click', async (e) => {
    const cat = e.target.closest('[data-inv-cat]');
    if (cat) { invCat = cat.dataset.invCat; renderInventory(); return; }
    const q = e.target.closest('[data-inv-qty]');
    if (q) {
      const [id, delta] = q.dataset.invQty.split('|').map(Number);
      const item = invData.find(i => i.id === id);
      if (item) patch(id, { qty: Math.max(0, item.qty + delta) });
      return;
    }
    const del = e.target.closest('[data-inv-del]');
    if (del) {
      e.preventDefault();
      const id = Number(del.dataset.invDel);
      const item = invData.find(i => i.id === id);
      if (!item || !window.confirm(`¿Borrar "${item.name}" del inventario?`)) return;
      try { await api.inventory.remove(id); invData = invData.filter(i => i.id !== id); renderInventory(); loadAlerts(); }
      catch (err) { setFeedback(fbEl(), 'err', err.message); }
    }
  });
  page.addEventListener('change', (e) => {
    const s = e.target.closest('[data-inv-status]');
    if (s) patch(Number(s.dataset.invStatus), { status: s.value });
  });
  document.getElementById('newItemBtn').addEventListener('click', () => {
    document.getElementById('itemForm').reset();
    document.getElementById('itemQty').value = 1;
    document.getElementById('itemMin').value = 0;
    setFeedback(document.getElementById('itemFeedback'), '', '');
    openModal('itemModal');
    setTimeout(() => document.getElementById('itemName').focus(), 100);
  });
  document.getElementById('itemCancel').addEventListener('click', () => closeModal('itemModal'));
  document.getElementById('itemForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const fb = document.getElementById('itemFeedback');
    const name = document.getElementById('itemName').value.trim();
    if (!name) { setFeedback(fb, 'err', 'Escribe el nombre del artículo.'); return; }
    const btn = document.getElementById('itemSubmit');
    setBusy(btn, true, 'Guardando…');
    try {
      await api.inventory.create({
        name, category: document.getElementById('itemCategory').value,
        qty: Number(document.getElementById('itemQty').value) || 0, min_qty: Number(document.getElementById('itemMin').value) || 0,
        notes: document.getElementById('itemNotes').value.trim() || null,
      });
      closeModal('itemModal');
      await loadInventory();
      loadAlerts();
      setFeedback(fbEl(), 'ok', `"${name}" agregado al inventario.`);
    } catch (err) { setFeedback(fb, 'err', err.message); }
    finally { setBusy(btn, false); }
  });
  const days = document.getElementById('alertDays');
  if (days) days.addEventListener('change', loadAlerts);
}

const AUDIT_LABEL = {
  'miembro.crear': 'Alta de miembro', 'miembro.editar': 'Edición de miembro', 'miembro.borrar': 'Miembro borrado',
  'pago.registrar': 'Pago registrado', 'programa.crear': 'Programa creado', 'programa.editar': 'Programa editado', 'programa.borrar': 'Programa borrado',
  'entrenador.invitar': 'Invitación a entrenador', 'entrenador.revocar': 'Invitación revocada', 'entrenador.activar': 'Entrenador activado',
  'entrenador.desactivar': 'Entrenador desactivado', 'entrenador.cambiar-estado': 'Estado de entrenador', 'entrenador.especialidades': 'Especialidades editadas',
  'horario.guardar': 'Horario guardado', 'turno.aprobar': 'Cambio de turno aprobado', 'turno.rechazar': 'Cambio de turno rechazado',
  'turno.cancelar': 'Cambio de turno cancelado', 'turno.decisión': 'Cambio de turno',
  'inventario.crear': 'Artículo agregado', 'inventario.editar': 'Inventario editado', 'inventario.borrar': 'Artículo borrado',
};
let reportsMonth = '';
async function loadReports() {
  if (!currentUser || currentUser.role !== 'owner') return;
  const input = document.getElementById('reportMonth');
  if (!reportsMonth) reportsMonth = todayIso().slice(0, 7);
  input.value = reportsMonth;
  try {
    const [sm, audit] = await Promise.all([api.reports.summary(reportsMonth), api.reports.audit()]);
    document.getElementById('repSummary').innerHTML = [
      ['Ingresos', fmtMoney(sm.income), `${sm.payments} ${sm.payments === 1 ? 'pago' : 'pagos'}`, 'blue'],
      ['Visitas', sm.visits, `${sm.visitors} ${sm.visitors === 1 ? 'miembro distinto' : 'miembros distintos'}`, 'blue'],
      ['Miembros nuevos', sm.new_members, `${sm.members_active} activos · ${sm.members_inactive} inactivos`, 'green'],
      ['Por cobrar', sm.overdue, 'membresías vencidas o sin pago', sm.overdue ? 'red' : 'green'],
    ].map(([t, v, sub, c]) => `<div class="pay-tile ${c}"><div class="pay-tile-title">${t}</div><div class="pay-tile-value">${esc(v)}</div><div class="pay-tile-sub">${esc(sub)}</div></div>`).join('');
    document.getElementById('audit-table-body').innerHTML = audit.length ? audit.map(r => `
      <tr><td style="white-space:nowrap">${esc(r.at)}</td><td><strong>${esc(r.user)}</strong></td><td>${esc(AUDIT_LABEL[r.action] || r.action)}</td><td>${esc(r.detail || '')}</td></tr>`).join('')
      : '<tr><td colspan="4" class="empty-cell">Aún no hay cambios registrados</td></tr>';
  } catch (e) { setFeedback(document.getElementById('reportsFeedback'), 'err', e.message); }
}
// Guarda un CSV. En la vista previa publicada (claude.ai) el visor no deja descargar directo,
// así que se usa la capacidad "downloads"; en la app normal se usa un enlace de descarga.
async function downloadCsv(filename, text) {
  const body = '\ufeff' + text.replace(/^\ufeff/, ''); // BOM: Excel respeta las tildes
  try {
    const dl = window.claude && typeof window.claude.use === 'function' ? await window.claude.use('downloads') : null;
    if (dl) {
      try { await dl.save({ filename, data: body }); return true; }
      catch (err) { if (err && err.code === 'declined') return false; throw err; }
    }
  } catch (err) { console.error('Descarga por capacidad no disponible:', err); }
  const blob = new Blob([body], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return true;
}
function attachReports() {
  const page = document.getElementById('page-reports');
  if (!page) return;
  document.getElementById('reportMonth').addEventListener('change', (e) => {
    if (/^\d{4}-\d{2}$/.test(e.target.value)) { reportsMonth = e.target.value; loadReports(); }
  });
  document.getElementById('exportGrid').addEventListener('click', async (e) => {
    const b = e.target.closest('[data-export]');
    if (!b) return;
    const fb = document.getElementById('reportsFeedback');
    b.disabled = true;
    try {
      const { filename, text } = await api.reports.exportCsv(b.dataset.export, reportsMonth);
      const saved = await downloadCsv(filename, text);
      setFeedback(fb, saved ? 'ok' : '', saved ? `Descargado: ${filename}. Ábrelo con Excel.` : '');
    } catch (err) { setFeedback(fb, 'err', err.message); }
    finally { b.disabled = false; }
  });
}

function attachTrainers() {
  const page = document.getElementById('page-trainers');
  if (!page) return;
  const pageFb = document.getElementById('trainersFeedback');
  const form = document.getElementById('inviteTrainerForm');
  const result = document.getElementById('inviteResult');
  const invFb = document.getElementById('invFeedback');
  const copyFb = document.getElementById('invCopyFeedback');
  const closeInvite = () => closeModal('inviteModal');

  page.addEventListener('click', async (e) => {
    const toggle = e.target.closest('[data-trainer-id]');
    const revoke = e.target.closest('[data-invite-revoke]');
    if ((!toggle && !revoke) || !isOwner()) return;
    setFeedback(pageFb, '', '');
    try {
      if (toggle) await api.trainers.setActive(Number(toggle.dataset.trainerId), toggle.dataset.makeActive === 'true');
      else await api.trainers.revokeInvitation(Number(revoke.dataset.inviteRevoke));
      await loadTrainers();
    } catch (err) {
      setFeedback(pageFb, 'err', err.message || 'No se pudo completar la acción.');
    }
  });

  document.getElementById('inviteTrainerBtn').addEventListener('click', () => {
    form.reset();
    document.getElementById('invUserPreview').textContent = 'Trainer___';
    setFeedback(invFb, '', ''); setFeedback(copyFb, '', '');
    form.hidden = false; result.hidden = true;
    document.getElementById('inviteModalTitle').textContent = 'Invitar entrenador';
    openModal('inviteModal');
    document.getElementById('invEmail').focus();
  });

  const cedulaInput = document.getElementById('invCedula');
  cedulaInput.addEventListener('input', () => {
    cedulaInput.value = cedulaInput.value.replace(/\D/g, '').slice(0, 3);   // solo 3 dígitos
    document.getElementById('invUserPreview').textContent = 'Trainer' + (cedulaInput.value.padEnd(3, '_'));
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const cedula = cedulaInput.value.trim();
    const email = document.getElementById('invEmail').value.trim();
    const name = document.getElementById('invName').value.trim();
    if (!email) { setFeedback(invFb, 'err', 'Escribe el correo del entrenador.'); return; }
    if (!/^\d{3}$/.test(cedula)) { setFeedback(invFb, 'err', 'Escribe los últimos 3 dígitos de la cédula.'); return; }
    const btn = document.getElementById('invSubmit');
    setBusy(btn, true, 'Creando…');
    try {
      const inv = await api.trainers.invite({ email, name: name || null, cedula });
      const url = new URL(location.href);
      url.search = ''; url.hash = '';
      url.searchParams.set('invite', inv.token);
      document.getElementById('invTarget').textContent = inv.name || inv.email;
      document.getElementById('invUser').textContent = inv.username;
      document.getElementById('invLink').value = url.toString();
      document.getElementById('invCode').value = inv.token;
      form.hidden = true; result.hidden = false;
      document.getElementById('inviteModalTitle').textContent = 'Invitación lista';
      loadTrainers();
    } catch (err) {
      setFeedback(invFb, 'err', err.message || 'No se pudo crear la invitación.');
    } finally {
      setBusy(btn, false);
    }
  });

  document.getElementById('invCopyLink').addEventListener('click', () => copyField(document.getElementById('invLink'), copyFb));
  document.getElementById('invCopyCode').addEventListener('click', () => copyField(document.getElementById('invCode'), copyFb));
  document.getElementById('invCancel').addEventListener('click', closeInvite);
  document.getElementById('invDone').addEventListener('click', closeInvite);
  const modal = document.getElementById('inviteModal');
  modal.addEventListener('click', (e) => { if (e.target === modal) closeInvite(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeInvite(); });
}

// ── PERFIL: PESTAÑAS Y MENSAJES ───────────────────────────────
// Mensajes de ejemplo (aún no vienen de la API). El texto siempre pasa por esc().
const messagesData = [
  {id:1, name:'Laura Castro',    initials:'LC', color:'#e94560', email:'laura@gmail.com',  time:'Hoy · 8:15 AM',  subject:'Cambio de horario de clase',
   body:'Hola, buen día. Estoy inscrita en CrossFit de las 6:00 PM pero por mi trabajo ya no alcanzo a llegar. ¿Puedo cambiar mi horario de clase a las 7:30 PM? Quedo atenta.\n\nGracias, Laura.'},
  {id:2, name:'Juan Rodríguez',  initials:'JR', color:'#0891b2', email:'juan@gmail.com',   time:'Hoy · 7:40 AM',  subject:'Renovación de plan anual',
   body:'Buenas. Quiero renovar mi plan anual antes de que venza el 30 de este mes. ¿Hay algún descuento por pago de contado? ¿Puedo pagar por transferencia?\n\nQuedo pendiente, Juan.'},
  {id:3, name:'Andrés Mejía',    initials:'AM', color:'#059669', email:'andres@gmail.com', time:'Ayer · 6:30 PM', subject:'Clases de spinning los sábados',
   body:'Hola. ¿Tienen clases de spinning los sábados en la mañana? Vi en el panel una clase a las 7 AM pero no sé si hay cupos. Me gustaría volver a entrenar con ustedes.'},
  {id:4, name:'Valentina Gómez', initials:'VG', color:'#d97706', email:'vale@gmail.com',   time:'Ayer · 12:10 PM', subject:'Casillero 14 dañado',
   body:'Les escribo para avisar que el casillero 14 del vestier de mujeres está dañado: la puerta no cierra bien y el candado se sale. Por favor revisarlo, ya que varias personas lo usan.\n\nGracias, Valentina.'},
  {id:5, name:'Diego Ruiz',      initials:'DR', color:'#7c3aed', email:'diego@gmail.com',  time:'22 may · 9:20 AM', subject:'Membresía vencida',
   body:'Buenos días. Me llegó el aviso de que mi membresía está vencida. Quiero reactivarla con el plan Básico de Cardio. ¿Qué necesito para hacerlo?'},
  {id:6, name:'Sofía Martínez',  initials:'SM', color:'#be123c', email:'sofia@gmail.com',  time:'21 may · 4:05 PM', subject:'Comprobante de pago',
   body:'Hola, ¿me pueden enviar el comprobante del pago de $280,000 que hice el 22 de mayo? Lo necesito para mi empresa. Mil gracias.'},
];

const MSG_READ_KEY = 'gympro-msgs-read';
let readMessages = new Set(messagesData.filter(m => m.id >= 5).map(m => m.id)); // los más viejos ya vienen leídos
try {
  const saved = JSON.parse(localStorage.getItem(MSG_READ_KEY) || 'null');
  if (Array.isArray(saved)) readMessages = new Set(saved);
} catch (_) { /* sin almacenamiento: el estado vive solo en esta sesión */ }
function persistRead() {
  try { localStorage.setItem(MSG_READ_KEY, JSON.stringify([...readMessages])); } catch (_) { /* ignorar */ }
}

let activeMessageId = null;
let inboxFilter = 'all';
const isUnread = (m) => !readMessages.has(m.id);

function avatarHtml(m, size) {
  return `<div class="msg-avatar" style="width:${size}px;height:${size}px;background:${safeColor(m.color)};font-size:${Math.round(size * 0.35)}px;">${esc(m.initials)}</div>`;
}

function renderUnreadBadge() {
  const badge = document.getElementById('msgUnreadBadge');
  if (!badge) return;
  const n = messagesData.filter(isUnread).length;
  badge.textContent = n;
  badge.hidden = n === 0;
  badge.setAttribute('aria-label', `${n} sin leer`);
}

// Columna "Últimos Mensajes" de la pestaña Todo: abre el mensaje en la pestaña Mensajes.
function renderLatestMessages() {
  const box = document.getElementById('latest-messages');
  if (!box) return;
  box.innerHTML = messagesData.slice(0, 4).map(m => `
    <button type="button" class="msg-item msg-link${isUnread(m) ? ' unread' : ''}" data-msg-id="${m.id}">
      ${avatarHtml(m, 40)}
      <div class="msg-text"><div class="msg-name">${esc(m.name)}</div><div class="msg-preview">${esc(m.subject)}</div></div>
      <span class="btn-text">Leer</span>
    </button>`).join('');
}

function renderInbox() {
  const box = document.getElementById('inbox-items');
  if (!box) return;
  const list = inboxFilter === 'unread' ? messagesData.filter(isUnread) : messagesData;
  if (list.length === 0) {
    box.innerHTML = `<div class="inbox-empty">No tienes mensajes sin leer.</div>`;
    return;
  }
  box.innerHTML = list.map(m => `
    <button type="button" class="inbox-row${isUnread(m) ? ' unread' : ''}${m.id === activeMessageId ? ' selected' : ''}" data-msg-id="${m.id}">
      ${avatarHtml(m, 38)}
      <div class="inbox-row-text">
        <div class="inbox-row-top"><span class="msg-name">${esc(m.name)}</span><span class="inbox-time">${esc(m.time)}</span></div>
        <div class="inbox-subject">${esc(m.subject)}</div>
        <div class="msg-preview inbox-snippet">${esc(m.body.replace(/\s+/g, ' '))}</div>
      </div>
      ${isUnread(m) ? '<span class="unread-dot" aria-label="Sin leer"></span>' : ''}
    </button>`).join('');
}

function renderMessageView() {
  const view = document.getElementById('inbox-view');
  if (!view) return;
  const m = messagesData.find(x => x.id === activeMessageId);
  if (!m) {
    view.innerHTML = `<div class="inbox-empty inbox-empty-view">Selecciona un mensaje de la lista para leerlo.</div>`;
    return;
  }
  const mailto = `mailto:${encodeURIComponent(m.email)}?subject=${encodeURIComponent('Re: ' + m.subject)}`;
  view.innerHTML = `
    <div class="inbox-view-head">
      ${avatarHtml(m, 44)}
      <div class="msg-text"><div class="msg-name" style="font-size:14px;">${esc(m.name)}</div><div class="msg-preview">${esc(m.email)} · ${esc(m.time)}</div></div>
    </div>
    <h4 class="inbox-view-subject">${esc(m.subject)}</h4>
    <div class="inbox-view-body">${esc(m.body)}</div>
    <div class="inbox-view-actions">
      <a class="btn-reply" href="${esc(mailto)}">Responder por email</a>
      <button type="button" class="btn-text" data-mark-unread="${m.id}">Marcar como no leído</button>
    </div>`;
}

function openMessage(id) {
  const m = messagesData.find(x => x.id === id);
  if (!m) return;
  activeMessageId = id;
  readMessages.add(id);
  persistRead();
  switchProfileTab('messages');
  renderUnreadBadge(); renderLatestMessages(); renderInbox(); renderMessageView();
  if (window.matchMedia('(max-width:768px)').matches) {
    document.getElementById('inbox-view').scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }
}

function switchProfileTab(tab) {
  const showMessages = tab === 'messages';
  document.getElementById('profile-panel-all').hidden = showMessages;
  document.getElementById('profile-panel-messages').hidden = !showMessages;
  document.querySelectorAll('.profile-tab').forEach(b => {
    const on = b.dataset.profileTab === tab;
    b.classList.toggle('active', on);
    b.setAttribute('aria-selected', on ? 'true' : 'false');
  });
  if (showMessages) { renderInbox(); renderMessageView(); }
}

function attachProfile() {
  renderUnreadBadge(); renderLatestMessages(); renderInbox(); renderMessageView();
  const page = document.getElementById('page-profile');
  if (!page) return;
  page.addEventListener('click', (e) => {
    const tab = e.target.closest('[data-profile-tab]');
    if (tab) { switchProfileTab(tab.dataset.profileTab); return; }
    const filter = e.target.closest('[data-inbox-filter]');
    if (filter) {
      inboxFilter = filter.dataset.inboxFilter;
      page.querySelectorAll('.inbox-filter').forEach(b => b.classList.toggle('active', b === filter));
      renderInbox();
      return;
    }
    const unreadBtn = e.target.closest('[data-mark-unread]');
    if (unreadBtn) {
      readMessages.delete(Number(unreadBtn.dataset.markUnread));
      persistRead();
      renderUnreadBadge(); renderLatestMessages(); renderInbox();
      return;
    }
    const row = e.target.closest('[data-msg-id]');
    if (row) openMessage(Number(row.dataset.msgId));
  });
}

// ── EDITAR PERFIL (protegido con la contraseña de la cuenta) ───
// El botón de Configuración pide primero la contraseña de quien tiene la sesión abierta
// (se comprueba en el servidor: POST /api/auth/verify). Solo si es correcta se abre el formulario.
// Los datos se guardan en este navegador, por usuario (todavía no hay API de perfil).
const PROFILE_KEY = 'gympro-profile';
const PROFILE_GYM_DEFAULTS = {
  gymName: 'Gym Analytics Bogotá', phone: '(+57) 310 555 0192', gymEmail: 'admin@gymanalytics.co',
  venue: 'Chapinero, Bogotá', hours: '5 AM – 11 PM · Todos los días',
};
const PROFILE_FIELDS = { name: 'pfName', role: 'pfRole', gymName: 'pfGymName', phone: 'pfPhone', gymEmail: 'pfGymEmail', venue: 'pfVenue', hours: 'pfHours' };
let profileDefaults = { name: '', role: '', ...PROFILE_GYM_DEFAULTS };
let profileData = { ...profileDefaults };

// Se llama al entrar: nombre y cargo salen de la cuenta; lo editado se recupera por usuario.
function loadProfile() {
  profileDefaults = { ...PROFILE_GYM_DEFAULTS, name: currentUser.name, role: ROLE_LABEL[currentUser.role] || '' };
  profileData = { ...profileDefaults };
  try {
    const saved = JSON.parse(localStorage.getItem(`${PROFILE_KEY}:${currentUser.id}`) || 'null');
    if (saved && typeof saved === 'object') {
      Object.keys(profileDefaults).forEach(k => { if (typeof saved[k] === 'string') profileData[k] = saved[k].slice(0, 160); });
    }
  } catch (_) { /* sin almacenamiento: valores por defecto */ }
  profileData.name = currentUser.name; // el nombre vive en la cuenta (servidor), no en este navegador
  applyProfile();
}

function initialsOf(name) {
  // Solo letras: así "<b>" u otros símbolos no acaban como iniciales.
  const parts = String(name).split(/\s+/).map(w => w.replace(/[^\p{L}]/gu, '')).filter(Boolean);
  if (!parts.length) return '??';
  return (parts.length === 1 ? parts[0].slice(0, 2) : parts[0][0] + parts[1][0]).toUpperCase();
}
// textContent (nunca innerHTML): lo escrito por el usuario no puede inyectar HTML.
function applyProfile() {
  document.querySelectorAll('[data-profile]').forEach(el => {
    const k = el.dataset.profile;
    el.textContent = k === 'initials' ? initialsOf(profileData.name) : (profileData[k] || '—');
  });
}

function openModal(id) { document.getElementById(id).classList.add('open'); }
function closeModal(id) { document.getElementById(id).classList.remove('open'); }
function setFeedback(el, kind, text) { el.className = 'form-feedback' + (kind ? ' ' + kind : ''); el.textContent = text; }

function fillProfileForm(values) {
  Object.entries(PROFILE_FIELDS).forEach(([k, id]) => { document.getElementById(id).value = values[k] || ''; });
}

function attachProfileEdit() {
  const btn = document.getElementById('editProfileBtn');
  const authForm = document.getElementById('authForm');
  const profileForm = document.getElementById('profileForm');
  if (!btn || !authForm || !profileForm) return;
  const authFb = document.getElementById('authFeedback');
  const profileFb = document.getElementById('profileFeedback');
  const submit = document.getElementById('authSubmit');

  // 1) Candado: pedir la contraseña
  btn.addEventListener('click', () => {
    authForm.reset();
    setFeedback(authFb, '', '');
    openModal('authModal');
    document.getElementById('authPassword').focus();
  });

  authForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const password = document.getElementById('authPassword').value;
    if (!password) { setFeedback(authFb, 'err', 'Escribe tu contraseña.'); return; }
    setBusy(submit, true, 'Verificando…');
    try {
      await api.auth.verify(password);
      closeModal('authModal');
      authForm.reset();
      // 2) Contraseña correcta: abrir el formulario de edición
      document.getElementById('configPanel').classList.remove('open');
      fillProfileForm(profileData);
      setFeedback(profileFb, '', '');
      openModal('profileModal');
      document.getElementById('pfName').focus();
    } catch (err) {
      setFeedback(authFb, 'err', err.message || 'No se pudo verificar. Inténtalo de nuevo.');
      document.getElementById('authPassword').value = '';
      document.getElementById('authPassword').focus();
    } finally {
      setBusy(submit, false);
    }
  });

  profileForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const next = {};
    Object.entries(PROFILE_FIELDS).forEach(([k, id]) => { next[k] = document.getElementById(id).value.trim(); });
    if (!next.name) { setFeedback(profileFb, 'err', 'El nombre no puede estar vacío.'); return; }
    if (next.gymEmail && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(next.gymEmail)) {
      setFeedback(profileFb, 'err', 'El email debe tener formato nombre@dominio.com.'); return;
    }
    if (next.name !== currentUser.name) {  // el nombre se guarda en el servidor
      try {
        const updated = await api.auth.updateMe(next.name);
        currentUser.name = updated.name;
        profileDefaults.name = updated.name;
        next.name = updated.name;
      } catch (err) { setFeedback(profileFb, 'err', err.message || 'No se pudo guardar el nombre.'); return; }
    }
    profileData = next;
    const { name: _n, ...localOnly } = profileData;  // el resto (gimnasio, teléfono…) sigue en este navegador
    try { localStorage.setItem(`${PROFILE_KEY}:${currentUser.id}`, JSON.stringify(localOnly)); } catch (_) { /* ignorar */ }
    applyProfile();
    closeModal('profileModal');
  });

  document.getElementById('pfReset').addEventListener('click', () => { fillProfileForm(profileDefaults); setFeedback(profileFb, '', ''); });
  document.getElementById('authCancel').addEventListener('click', () => closeModal('authModal'));
  document.getElementById('pfCancel').addEventListener('click', () => closeModal('profileModal'));
  ['authModal', 'profileModal'].forEach(id => {
    const m = document.getElementById(id);
    m.addEventListener('click', (e) => { if (e.target === m) closeModal(id); });
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { closeModal('authModal'); closeModal('profileModal'); }
  });
}

// ── CAMBIAR CONTRASEÑA ─────────────────────────────────────────
function attachPasswordChange() {
  const btn = document.getElementById('changePasswordBtn');
  const form = document.getElementById('passwordForm');
  if (!btn || !form) return;
  const fb = document.getElementById('passwordFeedback');
  const submit = document.getElementById('pwSubmit');
  btn.addEventListener('click', () => {
    form.reset();
    setFeedback(fb, '', '');
    document.getElementById('configPanel').classList.remove('open');
    openModal('passwordModal');
    document.getElementById('pwCurrent').focus();
  });
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const cur = document.getElementById('pwCurrent').value;
    const next = document.getElementById('pwNew').value;
    const again = document.getElementById('pwConfirm').value;
    if (!cur) { setFeedback(fb, 'err', 'Escribe tu contraseña actual.'); return; }
    if (next.length < 8) { setFeedback(fb, 'err', 'La contraseña nueva debe tener al menos 8 caracteres.'); return; }
    if (next !== again) { setFeedback(fb, 'err', 'Las contraseñas nuevas no coinciden.'); return; }
    if (next === cur) { setFeedback(fb, 'err', 'La nueva contraseña debe ser distinta de la actual.'); return; }
    setBusy(submit, true, 'Guardando…');
    try {
      await api.auth.changePassword(cur, next);
      form.reset();
      setFeedback(fb, 'ok', 'Contraseña actualizada.');
      setTimeout(() => closeModal('passwordModal'), 1200);
    } catch (err) {
      setFeedback(fb, 'err', err.message || 'No se pudo cambiar la contraseña.');
    } finally {
      setBusy(submit, false);
    }
  });
  document.getElementById('pwCancel').addEventListener('click', () => closeModal('passwordModal'));
  const m = document.getElementById('passwordModal');
  m.addEventListener('click', (e) => { if (e.target === m) closeModal('passwordModal'); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeModal('passwordModal'); });
}

// ── NAVIGATION ────────────────────────────────────────────────
// Cambio de página con disolvencia: la actual se desvanece y luego entra la nueva.
const PAGE_FADE_MS = 140;
let pageSwitchToken = 0;
function showPage(id) {
  const next = document.getElementById('page-' + id);
  const all = [...document.querySelectorAll('.page')];
  const visible = all.filter(p => getComputedStyle(p).display !== 'none');
  const token = ++pageSwitchToken;

  const reveal = () => {
    if (token !== pageSwitchToken) return; // llegó otra navegación mientras se desvanecía
    all.forEach(p => { p.classList.remove('active', 'page-leaving'); p.style.display = 'none'; });
    next.style.display = 'block';
    next.classList.add('active'); // dispara la animación de entrada
  };

  const alreadyShown = visible.length === 1 && visible[0] === next;
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (alreadyShown) { reveal(); return; }
  if (visible.length === 0 || reduceMotion) { reveal(); return; }
  visible.forEach(p => p.classList.add('page-leaving'));
  setTimeout(reveal, PAGE_FADE_MS);
}

// En el celular el menú es un panel que se abre sobre la pantalla: se cierra al elegir, al tocar fuera o con Escape.
function closeSidebar() {
  const sb = document.getElementById('sidebar');
  if (sb) sb.classList.remove('open');
}
document.addEventListener('click', (e) => { if (e.target && e.target.id === 'sidebarBackdrop') closeSidebar(); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeSidebar(); });

function navigate(id, btn) {
  const homeBtn = document.querySelector('.sidebar-nav .nav-item');
  const wantsAuth = id === 'signin' || id === 'signup';
  if (!currentUser && !wantsAuth) return navigate('signin', null);          // sin sesión, solo el acceso
  if (currentUser && wantsAuth) return navigate('home', homeBtn);            // con sesión, no hay acceso
  document.querySelectorAll('.nav-item').forEach(n=>n.classList.remove('active'));
  const isAuth = id === 'signin' || id === 'signup'; // las dos viven en la página "auth"
  showPage(isAuth ? 'auth' : id);
  if (isAuth) setAuthMode(id, true);
  if (id === 'trainers') loadTrainers();
  if (id === 'access') { loadAttendance(); setTimeout(() => { const i = document.getElementById('checkinInput'); if (i) i.focus(); }, 200); }
  if (id === 'classes') loadClasses();
  if (id === 'payments') loadPayments();
  if (id === 'notifications') loadAlerts();
  if (id === 'inventory') loadInventory();
  if (id === 'reports') loadReports();
  if(btn) btn.classList.add('active');
  closeSidebar();
  document.getElementById('topbar').style.display = isAuth ? 'none' : 'flex';
  document.getElementById('main-footer').style.display = isAuth ? 'none' : 'flex';
  // Sin sesión iniciada (login / registro) no se pueden cambiar los ajustes.
  const cfg = document.getElementById('configPanel');
  if (cfg) { if (isAuth) cfg.classList.remove('open'); cfg.style.display = isAuth ? 'none' : ''; }
  document.getElementById('breadcrumb').innerHTML = `gympro / <span>${id}</span>`;
  document.getElementById('topbar-title').textContent = pages[id] || id;
}

// ── CONFIGURADOR (tema + color del menú) ─────────────────────
const SETTINGS_KEY = 'gympro-settings';

function currentTheme() {
  return document.body.classList.contains('theme-light') ? 'light' : 'dark';
}
function saveSettings(patch) {
  try {
    const old = JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}');
    localStorage.setItem(SETTINGS_KEY, JSON.stringify({ ...old, ...patch }));
  } catch (_) { /* ignorar */ }
}

// Oscuro = toda la interfaz oscura. Claro = interfaz clara con menú blanco y texto oscuro.
function applyTheme(type, persist = true) {
  const theme = type === 'light' ? 'light' : 'dark';
  const swap = () => {
    document.body.classList.toggle('theme-light', theme === 'light');
    document.body.classList.toggle('theme-dark', theme === 'dark');
    const sb = document.getElementById('sidebar');
    sb.classList.remove('tinted');
    sb.style.background = '';
    document.querySelectorAll('.swatch').forEach((s, i) => s.classList.toggle('selected', theme === 'dark' && i === 0));
    document.querySelectorAll('.config-btn').forEach(b => b.classList.toggle('active', b.dataset.theme === theme));
  };
  const animate = persist && theme !== currentTheme() && !matchMedia('(prefers-reduced-motion: reduce)').matches;
  let done = Promise.resolve();
  if (animate && document.startViewTransition) {
    // Fundido de toda la pantalla compuesto por el navegador (GPU): sin animar cada elemento, sin tirones.
    const vt = document.startViewTransition(swap);
    vt.ready.catch(() => {});   // un cambio nuevo cancela el anterior: no es un error
    done = vt.finished.catch(() => {});
  } else if (animate) {
    // Respaldo para navegadores sin View Transitions: transición por CSS, que se quita al terminar.
    document.body.classList.add('theme-fade');
    clearTimeout(applyTheme._t);
    applyTheme._t = setTimeout(() => document.body.classList.remove('theme-fade'), 500);
    swap();
  } else {
    swap();
  }
  // Los gráficos se actualizan cuando el fundido terminó (y sin redibujar ni animar), para no competir con él.
  done.then(() => [chartUsers, chartSales, chartTasks].forEach(c => { if (c) c.updateOptions({ tooltip: { theme } }, false, false); }));
  if (persist) saveSettings({ theme, tint: null });
}
function setSidenavType(btn, type) { applyTheme(type); }

// Un color de menú pinta el menú con ese degradado (texto blanco) en cualquiera de los dos temas.
function setSidenavColor(el, dark, light) {
  const swatches = [...document.querySelectorAll('.swatch')];
  swatches.forEach(s => s.classList.remove('selected'));
  el.classList.add('selected');
  const sb = document.getElementById('sidebar');
  sb.classList.add('tinted');
  sb.style.background = `linear-gradient(195deg,${light},${dark})`;
  saveSettings({ tint: swatches.indexOf(el) });
}

function restoreSettings() {
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}'); } catch (_) { /* ignorar */ }
  applyTheme(saved.theme, false);
  if (Number.isInteger(saved.tint)) {
    const sw = document.querySelectorAll('.swatch')[saved.tint];
    if (sw) sw.click();
  }
}
// ── INIT ──────────────────────────────────────────────────────
document.body.classList.add('booting'); // oculta el panel hasta saber si hay sesión
document.addEventListener('DOMContentLoaded', async () => {
  restoreSettings();
  renderActividad();
  // Si el CDN de ApexCharts no carga, el resto del panel debe seguir funcionando.
  try { initCharts(); } catch (e) { console.error('Gráficas no disponibles:', e); }
  attachSearch();
  attachEditModal();
  attachAuthSwitch();
  attachAuthForms();
  attachTrainers();
  attachAccess();
  attachClasses();
  attachSwaps();
  attachInventory();
  attachReports();
  attachNotes();
  attachDetails();
  attachStackTables();
  attachModalFocus();
  attachPayments();
  attachSchedule();
  attachSpecialties();
  attachProfile();
  attachProfileEdit();
  attachPasswordChange();
  // Si el servidor responde 401 en cualquier llamada, la sesión terminó: volver al acceso.
  window.addEventListener('gympro:unauthorized', () => {
    if (currentUser) enterGuest('Tu sesión venció. Inicia sesión de nuevo.');
  });
  await bootstrapSession();
});
