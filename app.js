// StudyQuest — estudo e trabalho. Tudo fica salvo no navegador (localStorage).
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, x => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[x]));
const fmtDate = d => [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-');
const now = new Date(), today = fmtDate(now);
const dateLabel = d => d ? new Date(d + 'T12:00:00').toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' }) : 'sem data';
const fromToday = n => { const d = new Date(now); d.setDate(d.getDate() + n); return fmtDate(d); };
const id = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

// Chave nova: a versão anterior (studyquest-v1) trazia dados de demonstração. Esta começa vazia.
const KEY = 'studyquest-v2';
const AREAS = { estudo: 'Estudo', trabalho: 'Trabalho' };
const STATUS = [['todo', 'A fazer'], ['doing', 'Em andamento'], ['done', 'Concluído']];
const PRIORITY = { alta: 'Alta', media: 'Média', baixa: 'Baixa' };

const defaults = {
  name: 'Nicoly', theme: 'light', xp: 0, coins: 0,
  daily: 60, dailyWork: 240,
  durations: { focus: 25, short: 5, long: 15 },
  tasks: [], goals: [], trails: [], sessions: [], projects: [], owned: [], timer: null
};
let state;
try { state = { ...structuredClone(defaults), ...JSON.parse(localStorage.getItem(KEY) || '{}') }; }
catch { state = structuredClone(defaults); }

let page = 'inicio', selectedDate = today, month = new Date(now.getFullYear(), now.getMonth(), 1), period = 7;
let heatMonth = new Date(now.getFullYear(), now.getMonth(), 1), heatSelected = today, boardProject = 'todos', toastTimeout;
let timer = { mode: 'focus', total: 1500, left: 1500, running: false, deadline: 0, area: 'estudo', subject: '', project: '', task: '', ...(state.timer || {}) };

const nav = [
  ['GERAL', [['inicio', '⌂', 'Visão geral'], ['calendario', '▦', 'Calendário'], ['pomodoro', '◷', 'Modo foco'], ['estatisticas', '▥', 'Estatísticas'], ['conquistas', '✧', 'Conquistas']]],
  ['ESTUDOS', [['metas', '◎', 'Minhas metas'], ['trilhas', '≋', 'Trilhas de aprendizado']]],
  ['TRABALHO', [['trabalho', '☷', 'Quadro de tarefas'], ['projetos', '▣', 'Projetos']]]
];
const pages = nav.flatMap(g => g[1]);

const save = () => { state.timer = timer; localStorage.setItem(KEY, JSON.stringify(state)); };
function toast(msg) { $('#toast').textContent = msg; $('#toast').classList.add('show'); clearTimeout(toastTimeout); toastTimeout = setTimeout(() => $('#toast').classList.remove('show'), 2800); }
const reward = (xp, coins) => { state.xp += xp; state.coins += coins; };
const unreward = (xp, coins) => { state.xp = Math.max(0, state.xp - xp); state.coins = Math.max(0, state.coins - coins); };
const timeLabel = m => m >= 60 ? Math.floor(m / 60) + 'h ' + String(m % 60).padStart(2, '0') + 'min' : m + ' min';
const studied = (d, area) => state.sessions.filter(s => s.date === d && (!area || (s.area || 'estudo') === area)).reduce((a, s) => a + s.minutes, 0);
const streak = () => { let n = 0, i = studied(today) > 0 ? 0 : -1; while (studied(fromToday(i)) > 0) { n++; i--; } return n; };
const percent = g => Math.min(100, Math.round(g.current / g.target * 100));
const level = () => Math.floor(state.xp / 500) + 1;
const levelTitle = l => l <= 1 ? 'Iniciante' : l <= 3 ? 'Aprendiz' : l <= 6 ? 'Exploradora' : l <= 10 ? 'Dedicada' : 'Mestre';
const subjectIcon = s => (String(s || '').trim()[0] || '✦').toUpperCase();
const subjects = () => [...new Set([...state.goals, ...state.trails, ...state.tasks.filter(t => t.area !== 'trabalho')].map(x => x.subject).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'pt-BR'));
const project = pid => state.projects.find(p => p.id === pid);
const projectName = pid => project(pid)?.title || '';
const projectTasks = p => state.tasks.filter(t => t.area === 'trabalho' && t.project === p.id);
const isLate = t => !t.done && t.date && t.date < today;
const btn = (label, action, cls = 'primary', extra = '') => '<button type="button" class="' + cls + '" data-action="' + action + '" ' + extra + '>' + label + '</button>';
const progress = p => '<div class="progress"><span style="width:' + Math.max(0, Math.min(100, p || 0)) + '%"></span></div>';
const heading = (name, desc, action = '') => '<div class="section-head"><div><h1>' + name + '</h1><p class="desc">' + desc + '</p></div>' + action + '</div>';
const panelHead = (name, desc = '', action = '') => '<div class="between panel-head"><div><h2>' + name + '</h2>' + (desc ? '<small>' + desc + '</small>' : '') + '</div>' + action + '</div>';
const areaPill = a => '<span class="pill area-' + (a || 'estudo') + '">' + AREAS[a || 'estudo'] + '</span>';
const stat = (glyph, color, label, value, sub, p) => '<div class="stat"><div class="stat-icon ' + color + '">' + glyph + '</div><span class="label">' + label + '</span><strong>' + value + '</strong><small>' + sub + '</small>' + (p !== undefined ? progress(p) : '') + '</div>';

// ---------- Tarefas (estudo e trabalho) ----------
const taskRow = t => '<div class="task"><button type="button" class="check ' + (t.done ? 'done' : '') + '" aria-label="' + (t.done ? 'Reabrir' : 'Concluir') + ' tarefa" data-action="toggle-task" data-id="' + t.id + '">' + (t.done ? '✓' : '') + '</button><div class="task-text ' + (t.done ? 'done-text' : '') + '">' + esc(t.title) + '<small>' + (t.area === 'trabalho' ? esc(projectName(t.project) || 'Sem projeto') + ' · ' + (isLate(t) ? '<span class="late">atrasada · ' + dateLabel(t.date) + '</span>' : dateLabel(t.date)) : esc(t.subject) + ' · ' + dateLabel(t.date)) + '</small></div>' + areaPill(t.area) + '<span class="minutes">' + t.minutes + ' min</span><button type="button" class="icon-btn" data-action="edit-task" data-id="' + t.id + '" aria-label="Editar tarefa">⋯</button></div>';
const taskList = (tasks, empty = 'Nenhuma tarefa por aqui. Adicione uma para começar.') => tasks.length ? tasks.map(taskRow).join('') : '<div class="empty">' + empty + '</div>';
const goalLine = g => '<div class="goal-line"><div class="between"><div class="subject-icon">' + esc(subjectIcon(g.subject)) + '</div><div class="goal-name">' + esc(g.title) + '<small>' + g.current + ' de ' + g.target + ' ' + esc(g.unit) + '</small></div><strong class="purple">' + percent(g) + '%</strong></div>' + progress(percent(g)) + '</div>';

function setDone(t, done) {
  if (t.done === done) return;
  t.done = done;
  if (t.area === 'trabalho') t.status = done ? 'done' : (t.status === 'done' ? 'todo' : t.status);
  if (done) { reward(20, 5); toast('Tarefa concluída! +20 XP'); } else { unreward(20, 5); toast('Tarefa reaberta.'); }
}

// ---------- Gráfico: estudo e trabalho empilhados ----------
function chart(days = 7) {
  const vals = Array.from({ length: days }, (_, i) => { const date = fromToday(i - days + 1); return { date, e: studied(date, 'estudo'), w: studied(date, 'trabalho') }; });
  const max = Math.max(60, ...vals.map(v => v.e + v.w));
  return '<div class="chart-legend"><span><i class="dot dot-estudo"></i>Estudo</span><span><i class="dot dot-trabalho"></i>Trabalho</span></div><div class="chart">' + vals.map(v => {
    const total = v.e + v.w, label = days === 7 ? new Date(v.date + 'T12:00:00').toLocaleDateString('pt-BR', { weekday: 'short' }).replace('.', '') : new Date(v.date + 'T12:00:00').getDate();
    return '<div class="bar-col' + (v.date === today ? ' current' : '') + '"><strong>' + total + 'm</strong><div class="bar-stack" title="' + dateLabel(v.date) + ' — estudo ' + timeLabel(v.e) + ', trabalho ' + timeLabel(v.w) + '">' +
      (v.w ? '<div class="bar bar-trabalho" style="height:' + (v.w / max * 135) + 'px"></div>' : '') +
      (v.e ? '<div class="bar bar-estudo" style="height:' + (v.e / max * 135) + 'px"></div>' : '') +
      (total ? '' : '<div class="bar bar-vazia"></div>') + '</div><small>' + label + '</small></div>';
  }).join('') + '</div>';
}

// ---------- Mapa de constância (estudo + trabalho) ----------
const heatLevel = m => m === 0 ? 0 : m < 30 ? 1 : m < 60 ? 2 : m < 90 ? 3 : 4;
function heatMap() {
  const y = heatMonth.getFullYear(), m = heatMonth.getMonth(), start = (new Date(y, m, 1).getDay() + 6) % 7, count = new Date(y, m + 1, 0).getDate();
  const days = Array.from({ length: count }, (_, i) => { const date = fmtDate(new Date(y, m, i + 1)); return { date, minutes: studied(date), day: i + 1 }; });
  const total = days.reduce((a, d) => a + d.minutes, 0), active = days.filter(d => d.minutes > 0).length;
  const detail = days.find(d => d.date === heatSelected);
  let cells = '<div class="heat-spacer" aria-hidden="true"></div>'.repeat(start);
  cells += days.map(d => '<button type="button" class="heat-cell heat-' + heatLevel(d.minutes) + (d.date === heatSelected ? ' heat-selected' : '') + '" data-action="heat-day" data-date="' + d.date + '" title="' + dateLabel(d.date) + ' — ' + timeLabel(d.minutes) + ' de foco" aria-label="' + dateLabel(d.date) + ', ' + timeLabel(d.minutes) + ' de foco" aria-pressed="' + (d.date === heatSelected) + '">' + d.day + '</button>').join('');
  const det = detail ? '<strong>' + dateLabel(detail.date) + '</strong><span>estudo ' + timeLabel(studied(detail.date, 'estudo')) + ' · trabalho ' + timeLabel(studied(detail.date, 'trabalho')) + '</span>' : '<span>Selecione um dia para ver o tempo de foco.</span>';
  return '<section class="panel heat-panel">' + panelHead('Constância', 'Cada quadrado é um dia (estudo + trabalho)') +
    '<div class="between heat-month"><strong>' + heatMonth.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' }) + '</strong><div class="heat-nav">' + btn('‹', 'heat-prev', 'icon-btn', 'aria-label="Mês anterior"') + btn('›', 'heat-next', 'icon-btn', 'aria-label="Próximo mês"') + '</div></div>' +
    '<div class="heat-grid">' + ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'].map(d => '<span class="heat-weekday">' + d + '</span>').join('') + cells + '</div>' +
    '<div class="heat-legend"><small>Menos</small>' + [0, 1, 2, 3, 4].map((l, i) => '<span title="' + ['0 min', '1–29 min', '30–59 min', '60–89 min', '90+ min'][i] + '" class="heat-key heat-' + l + '"></span>').join('') + '<small>Mais</small></div>' +
    '<div class="heat-summary"><div><strong>' + active + ' ' + (active === 1 ? 'dia' : 'dias') + '</strong><small>com foco no mês</small></div><div><strong>' + timeLabel(total) + '</strong><small>tempo total</small></div></div>' +
    '<div class="heat-detail" aria-live="polite">' + det + '</div></section>';
}

// ---------- Páginas ----------
function dashboard() {
  const tasks = state.tasks.filter(t => t.date === today), completed = tasks.filter(t => t.done).length;
  const mE = studied(today, 'estudo'), mW = studied(today, 'trabalho'), active = state.goals.filter(g => percent(g) < 100);
  const deadlines = state.tasks.filter(t => t.area === 'trabalho' && !t.done && t.date && t.date <= fromToday(7)).sort((a, b) => a.date.localeCompare(b.date));
  return heading('Olá' + (state.name ? ', ' + esc(state.name) : '') + '! <button type="button" class="icon-btn name-edit" data-action="edit-name" aria-label="Mudar nome">✎</button>', 'Organize seu dia de estudo e de trabalho.', btn('＋ Nova tarefa', 'new-task')) +
    '<section class="hero"><div><div class="hero-label">SEU DIA COMEÇA AQUI</div><h2>Todo progresso conta.</h2><p>O importante não é passar horas, mas continuar aparecendo. Que tal uma sessão de foco agora?</p>' + btn('▷ Iniciar foco', 'go-focus') + '</div><div class="hero-art" aria-hidden="true"><div class="orb"><span class="hero-star">✦</span></div><span class="spark s1">✧</span><span class="spark s2">✧</span></div></section>' +
    '<div class="stats">' + stat('◷', '', 'Estudo hoje', timeLabel(mE), 'Meta diária: ' + timeLabel(state.daily), mE / state.daily * 100) + stat('☷', 'blue', 'Trabalho hoje', timeLabel(mW), 'Meta diária: ' + timeLabel(state.dailyWork), mW / state.dailyWork * 100) + stat('◎', 'green', 'Tarefas de hoje', completed + '/' + tasks.length, 'Tarefas concluídas', tasks.length ? completed / tasks.length * 100 : 0) + stat('↗', 'orange', 'Sequência', streak() + (streak() === 1 ? ' dia' : ' dias'), 'Dias seguidos com foco') + '</div>' +
    '<div class="dashboard-grid"><div class="stack"><section class="panel">' + panelHead('Plano de hoje', completed + ' de ' + tasks.length + ' concluídas', btn('＋ Adicionar', 'new-task', 'text-btn')) + taskList(tasks) + '</section>' +
    '<section class="panel">' + panelHead('Atividade semanal', 'Minutos de foco por dia', btn('Ver relatório', 'go-stats', 'text-btn')) + chart() + '</section></div>' +
    '<div class="stack"><section class="panel">' + panelHead('Prazos do trabalho', 'Atrasadas e próximos 7 dias', btn('Abrir quadro', 'go-board', 'text-btn')) + taskList(deadlines.slice(0, 5), 'Nenhum prazo de trabalho para os próximos dias.') + '</section>' +
    '<section class="panel">' + panelHead('Metas de estudo', active.length + (active.length === 1 ? ' meta ativa' : ' metas ativas'), btn('Ver todas', 'go-goals', 'text-btn')) + (active.length ? active.slice(0, 3).map(goalLine).join('') : '<div class="empty">Crie sua primeira meta.</div>') + '</section>' +
    heatMap() + '</div></div>';
}

function goals() {
  return heading('Minhas metas', 'Crie objetivos de estudo claros e acompanhe cada avanço.', btn('＋ Nova meta', 'new-goal')) + '<div class="cards-grid">' + (state.goals.length ? state.goals.map(g => '<article class="panel goal-card"><div class="between"><span class="subject-icon">' + esc(subjectIcon(g.subject)) + '</span><span class="pill">' + (percent(g) === 100 ? 'Concluída' : 'Em andamento') + '</span></div><div class="spacer"></div><h2>' + esc(g.title) + '</h2><p class="desc">' + esc(g.subject) + ' · ' + g.current + ' de ' + g.target + ' ' + esc(g.unit) + '</p>' + progress(percent(g)) + '<div class="between"><small>Progresso</small><strong class="purple">' + percent(g) + '%</strong></div><p class="meta">Prazo: ' + dateLabel(g.date) + '</p><div class="actions">' + btn('＋ Registrar avanço', 'advance-goal', 'primary', 'data-id="' + g.id + '" ' + (percent(g) === 100 ? 'disabled' : '')) + btn('Editar', 'edit-goal', 'secondary', 'data-id="' + g.id + '"') + '</div></article>').join('') : '<div class="panel empty">Nenhuma meta criada ainda.</div>') + '</div>';
}

function trails() {
  return heading('Trilhas de aprendizado', 'Divida os objetivos em etapas e estude no seu ritmo.', btn('＋ Nova trilha', 'new-trail')) + '<div class="cards-grid">' + (state.trails.length ? state.trails.map(r => { const p = r.steps.filter(s => s.done).length; return '<section class="panel"><div class="between"><span class="subject-icon">' + esc(subjectIcon(r.subject)) + '</span>' + btn('Editar', 'edit-trail', 'text-btn', 'data-id="' + r.id + '"') + '</div><div class="spacer"></div><h2>' + esc(r.title) + '</h2><div class="between" style="margin:10px 0"><small>' + p + ' de ' + r.steps.length + ' etapas</small><strong class="purple">' + Math.round(p / r.steps.length * 100) + '%</strong></div>' + progress(p / r.steps.length * 100) + '<div class="step-list">' + r.steps.map((s, i) => '<div class="step"><button type="button" class="check ' + (s.done ? 'done' : '') + '" aria-label="Alternar conclusão" data-action="toggle-step" data-id="' + r.id + '" data-index="' + i + '">' + (s.done ? '✓' : '') + '</button><div class="task-text ' + (s.done ? 'done-text' : '') + '">' + esc(s.title) + '</div></div>').join('') + '</div></section>'; }).join('') : '<div class="panel empty">Crie sua primeira trilha.</div>') + '</div>';
}

function calendar() {
  const y = month.getFullYear(), m = month.getMonth(), first = (new Date(y, m, 1).getDay() + 6) % 7, count = new Date(y, m + 1, 0).getDate();
  let cells = '';
  for (let i = 0; i < first; i++) cells += '<div></div>';
  for (let i = 1; i <= count; i++) {
    const d = fmtDate(new Date(y, m, i)), tasks = state.tasks.filter(t => t.date === d);
    cells += '<button type="button" class="day ' + (d === selectedDate ? 'selected' : '') + ' ' + (d === today ? 'today-day' : '') + '" data-action="select-day" data-date="' + d + '"><span>' + i + '</span>' + tasks.slice(0, 2).map(t => '<small class="cal-' + (t.area || 'estudo') + '">' + esc(t.title) + '</small>').join('') + (tasks.length > 2 ? '<small>+' + (tasks.length - 2) + ' tarefas</small>' : '') + '</button>';
  }
  return heading('Calendário', 'Veja estudos, trabalho e prazos no mesmo lugar.', btn('＋ Nova tarefa', 'new-task')) + '<section class="panel"><div class="between calendar-top"><h2 style="text-transform:capitalize">' + month.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' }) + '</h2><div class="between">' + btn('‹', 'prev-month', 'icon-btn', 'aria-label="Mês anterior"') + btn('Hoje', 'month-today', 'secondary') + btn('›', 'next-month', 'icon-btn', 'aria-label="Próximo mês"') + '</div></div><div class="chart-legend cal-legend"><span><i class="dot dot-estudo"></i>Estudo</span><span><i class="dot dot-trabalho"></i>Trabalho</span></div><div class="calendar">' + ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'].map(d => '<div class="weekday">' + d + '</div>').join('') + cells + '</div></section><div class="spacer"></div><section class="panel">' + panelHead('Tarefas de ' + dateLabel(selectedDate), '', btn('＋ Adicionar tarefa', 'new-task', 'text-btn')) + taskList(state.tasks.filter(t => t.date === selectedDate)) + '</section>';
}

function focus() {
  const locked = timer.running || (timer.left < timer.total && timer.left > 0);
  const subjectCtl = timer.area === 'trabalho'
    ? '<label class="field focus-field">Projeto<select id="timer-project" ' + (locked ? 'disabled' : '') + '><option value="">Geral (sem projeto)</option>' + state.projects.filter(p => !p.done || p.id === timer.project).map(p => '<option value="' + p.id + '" ' + (p.id === timer.project ? 'selected' : '') + '>' + esc(p.title) + '</option>').join('') + '</select></label>'
    : '<label class="field focus-field">Matéria<input id="timer-subject" list="materias" maxlength="40" placeholder="Ex.: Matemática" value="' + esc(timer.subject) + '" ' + (locked ? 'disabled' : '') + '></label>';
  const eToday = studied(today, 'estudo'), wToday = studied(today, 'trabalho');
  return heading('Modo foco', 'Uma coisa de cada vez: escolha se é estudo ou trabalho e comece.') +
    '<div class="focus-layout"><section class="panel focus-card"><h2>Sessão de foco</h2>' +
    '<div class="segmented">' + Object.entries(AREAS).map(([v, n]) => btn(n, 'timer-area', timer.area === v ? 'active' : '', 'data-area="' + v + '" ' + (locked ? 'disabled' : ''))).join('') + '</div>' +
    '<div class="segmented seg-mode">' + [['focus', 'Foco'], ['short', 'Pausa curta'], ['long', 'Pausa longa']].map(([v, n]) => btn(n, 'timer-mode', timer.mode === v ? 'active' : '', 'data-mode="' + v + '"')).join('') + '</div>' +
    '<div class="timer-ring area-ring-' + timer.area + '" id="timer-ring"><div class="timer-center"><strong id="timer-clock">25:00</strong><small id="timer-status">Pronto para começar</small></div></div>' +
    (timer.task ? '<p class="desc focus-task">Tarefa: <strong>' + esc(timer.task) + '</strong> ' + btn('×', 'clear-focus-task', 'text-btn', 'aria-label="Tirar a tarefa da sessão"') + '</p>' : '') +
    subjectCtl + '<div class="focus-actions">' + btn('▷ Iniciar', 'timer-start', 'primary', 'id="timer-start"') + btn('↻ Reiniciar', 'timer-reset', 'secondary') + '</div><div class="spacer"></div>' + btn('Configurar duração', 'timer-config', 'text-btn') + ' &middot; ' + btn('Testar alertas', 'test-alert', 'text-btn') + '</section>' +
    '<div class="stack"><section class="panel">' + panelHead('Foco de hoje', 'Tempo registrado nas sessões') +
    '<div class="focus-kpi"><div><small>Estudo</small><div class="kpi-number purple">' + timeLabel(eToday) + '</div>' + progress(eToday / state.daily * 100) + '<small>Meta: ' + timeLabel(state.daily) + '</small></div>' +
    '<div><small>Trabalho</small><div class="kpi-number blue-text">' + timeLabel(wToday) + '</div><div class="progress progress-trabalho"><span style="width:' + Math.min(100, wToday / state.dailyWork * 100) + '%"></span></div><small>Meta: ' + timeLabel(state.dailyWork) + '</small></div></div>' +
    '<div class="spacer"></div>' + btn('Editar metas diárias', 'daily-goal', 'secondary') + '</section><section class="panel">' + panelHead('Sessões de hoje') + sessionRows(state.sessions.filter(s => s.date === today)) + '</section></div></div>';
}

function sessionRows(sessions) {
  return sessions.length ? sessions.slice().reverse().slice(0, 20).map(s => '<div class="between session-row"><div><strong>' + esc(s.subject || 'Geral') + '</strong><small>' + AREAS[s.area || 'estudo'] + ' · ' + dateLabel(s.date) + '</small></div><span class="pill area-' + (s.area || 'estudo') + '">' + timeLabel(s.minutes) + '</span></div>').join('') : '<div class="empty">Ainda não há sessões registradas.</div>';
}

function stats() {
  const from = fromToday(1 - period), sessions = state.sessions.filter(s => s.date >= from && s.date <= today);
  const sum = a => sessions.filter(s => (s.area || 'estudo') === a).reduce((x, s) => x + s.minutes, 0);
  const tE = sum('estudo'), tW = sum('trabalho'), total = tE + tW;
  const tasks = state.tasks.filter(t => t.date >= from && t.date <= today), done = tasks.filter(t => t.done).length;
  const groups = {};
  sessions.forEach(s => { const k = (s.area || 'estudo') + '|' + (s.subject || 'Geral'); groups[k] = (groups[k] || 0) + s.minutes; });
  const dist = Object.entries(groups).map(([k, min]) => ({ area: k.split('|')[0], name: k.split('|').slice(1).join('|'), min })).sort((a, b) => b.min - a.min);
  return heading('Estatísticas', 'Entenda seus resultados no estudo e no trabalho.', '<div class="segmented" style="margin:0">' + btn('7 dias', 'period', period === 7 ? 'active' : '', 'data-period="7"') + btn('30 dias', 'period', period === 30 ? 'active' : '', 'data-period="30"') + '</div>') +
    '<div class="stats">' + stat('◷', '', 'Tempo de estudo', timeLabel(tE), 'No período selecionado') + stat('☷', 'blue', 'Tempo de trabalho', timeLabel(tW), 'No período selecionado') + stat('◎', 'green', 'Conclusão', tasks.length ? Math.round(done / tasks.length * 100) + '%' : '0%', done + (done === 1 ? ' tarefa concluída' : ' tarefas concluídas')) + stat('↗', 'orange', 'Sequência', streak() + (streak() === 1 ? ' dia' : ' dias'), 'Dias seguidos com foco') + '</div>' +
    '<div class="dashboard-grid"><div class="stack"><section class="panel">' + panelHead('Tempo de foco', 'Minutos por dia') + chart(period === 30 ? 14 : 7) + (period === 30 ? '<small style="margin-top:14px">O gráfico mostra os últimos 14 dias do período.</small>' : '') + '</section><section class="panel">' + panelHead('Histórico de sessões', 'Sessões mais recentes') + sessionRows(sessions) + '</section></div>' +
    '<div class="stack">' + heatMap() + '<section class="panel">' + panelHead('Distribuição do tempo', 'Por matéria e por projeto') + '<div class="distribution">' + (dist.length ? dist.map(s => '<div><div class="between"><strong>' + esc(s.name) + ' ' + areaPill(s.area) + '</strong><span>' + timeLabel(s.min) + '</span></div><div class="progress ' + (s.area === 'trabalho' ? 'progress-trabalho' : '') + '"><span style="width:' + (s.min / total * 100) + '%"></span></div></div>').join('') : '<div class="empty">Sem sessões neste período.</div>') + '</div></section></div></div>';
}

// ---------- Trabalho: quadro de tarefas ----------
function board() {
  const work = state.tasks.filter(t => t.area === 'trabalho' && (boardProject === 'todos' || (boardProject === 'sem' ? !t.project : t.project === boardProject)));
  const all = state.tasks.filter(t => t.area === 'trabalho');
  const late = all.filter(isLate).length, doing = all.filter(t => t.status === 'doing').length;
  const weekDone = all.filter(t => t.done && t.date >= fromToday(-6) && t.date <= today).length;
  const order = { alta: 0, media: 1, baixa: 2 };
  const sorted = list => list.sort((a, b) => (order[a.priority] ?? 1) - (order[b.priority] ?? 1) || (a.date || '9').localeCompare(b.date || '9'));
  const card = t => {
    const i = STATUS.findIndex(s => s[0] === t.status);
    return '<article class="work-card' + (isLate(t) ? ' is-late' : '') + '"><div class="between"><span class="pill prio-' + (t.priority || 'media') + '">' + PRIORITY[t.priority || 'media'] + '</span><button type="button" class="icon-btn" data-action="edit-task" data-id="' + t.id + '" aria-label="Editar tarefa">⋯</button></div>' +
      '<h3 class="' + (t.done ? 'done-text' : '') + '">' + esc(t.title) + '</h3><small>' + esc(projectName(t.project) || 'Sem projeto') + '</small>' +
      '<div class="between work-meta"><small class="' + (isLate(t) ? 'late' : '') + '">' + (t.date ? (isLate(t) ? 'Atrasada · ' : 'Prazo · ') + dateLabel(t.date) : 'Sem prazo') + '</small><small>' + t.minutes + ' min</small></div>' +
      '<div class="work-actions">' + (i > 0 ? btn('‹', 'move-task', 'icon-btn', 'data-id="' + t.id + '" data-status="' + STATUS[i - 1][0] + '" aria-label="Voltar para ' + STATUS[i - 1][1] + '"') : '<span></span>') +
      (t.done ? '' : btn('▷ Focar', 'focus-task', 'text-btn', 'data-id="' + t.id + '"')) +
      (i < 2 ? btn('›', 'move-task', 'icon-btn', 'data-id="' + t.id + '" data-status="' + STATUS[i + 1][0] + '" aria-label="Mover para ' + STATUS[i + 1][1] + '"') : '<span></span>') + '</div></article>';
  };
  const filter = '<label class="board-filter">Projeto<select id="board-project"><option value="todos">Todos</option><option value="sem" ' + (boardProject === 'sem' ? 'selected' : '') + '>Sem projeto</option>' + state.projects.map(p => '<option value="' + p.id + '" ' + (boardProject === p.id ? 'selected' : '') + '>' + esc(p.title) + '</option>').join('') + '</select></label>';
  return heading('Quadro de tarefas', 'O que está para fazer, em andamento e pronto no trabalho.', btn('＋ Nova tarefa', 'new-work-task')) +
    '<div class="stats">' + stat('☷', 'blue', 'Trabalho hoje', timeLabel(studied(today, 'trabalho')), 'Meta diária: ' + timeLabel(state.dailyWork), studied(today, 'trabalho') / state.dailyWork * 100) + stat('◷', '', 'Em andamento', doing, doing === 1 ? 'tarefa' : 'tarefas') + stat('!', 'orange', 'Atrasadas', late, late ? 'Prazo já passou' : 'Tudo em dia') + stat('✓', 'green', 'Concluídas', weekDone, 'Nos últimos 7 dias') + '</div>' +
    '<div class="between board-top">' + filter + btn('Ver projetos', 'go-projects', 'text-btn') + '</div>' +
    '<div class="board">' + STATUS.map(([k, n]) => { const list = sorted(work.filter(t => (t.status || 'todo') === k)); return '<section class="panel board-col col-' + k + '"><div class="between panel-head"><h2>' + n + '</h2><span class="pill">' + list.length + '</span></div>' + (list.length ? list.map(card).join('') : '<div class="empty">' + (k === 'todo' ? 'Nada para fazer por aqui.' : k === 'doing' ? 'Nada em andamento.' : 'Nada concluído ainda.') + '</div>') + (k === 'todo' ? btn('＋ Adicionar', 'new-work-task', 'text-btn add-in-col') : '') + '</section>'; }).join('') + '</div>';
}

// ---------- Trabalho: projetos ----------
function projects() {
  return heading('Projetos', 'Agrupe as tarefas de trabalho por projeto ou cliente.', btn('＋ Novo projeto', 'new-project')) + '<div class="cards-grid">' + (state.projects.length ? state.projects.map(p => {
    const ts = projectTasks(p), d = ts.filter(t => t.done).length, pct = ts.length ? Math.round(d / ts.length * 100) : 0;
    const mins = state.sessions.filter(s => s.area === 'trabalho' && s.project === p.id).reduce((a, s) => a + s.minutes, 0);
    const late = !p.done && p.date && p.date < today;
    const label = p.done ? 'Concluído' : late ? 'Atrasado' : 'Em andamento';
    return '<article class="panel goal-card project-card"><div class="between"><span class="subject-icon blue-icon">' + esc(subjectIcon(p.title)) + '</span><span class="pill ' + (p.done ? 'pill-green' : late ? 'pill-orange' : 'area-trabalho') + '">' + label + '</span></div><div class="spacer"></div><h2>' + esc(p.title) + '</h2><p class="desc">' + (p.client ? esc(p.client) + ' · ' : '') + d + ' de ' + ts.length + (ts.length === 1 ? ' tarefa' : ' tarefas') + ' · ' + timeLabel(mins) + ' de foco</p><div class="progress progress-trabalho"><span style="width:' + pct + '%"></span></div><div class="between"><small>Progresso</small><strong class="blue-text">' + pct + '%</strong></div><p class="meta">Prazo: ' + dateLabel(p.date) + '</p><div class="actions">' + (p.done ? '' : btn('＋ Tarefa', 'new-work-task', 'primary', 'data-project="' + p.id + '"')) + btn('Ver no quadro', 'project-board', 'secondary', 'data-id="' + p.id + '"') + btn(p.done ? 'Reabrir' : 'Concluir', 'toggle-project', 'secondary', 'data-id="' + p.id + '"') + btn('Editar', 'edit-project', 'text-btn', 'data-id="' + p.id + '"') + '</div></article>';
  }).join('') : '<div class="panel empty">Nenhum projeto criado ainda. Crie um para organizar as tarefas de trabalho.</div>') + '</div>';
}

// ---------- Conquistas ----------
const items = [{ id: 'plant', emoji: '🪴', name: 'Planta de mesa', cost: 75 }, { id: 'lamp', emoji: '💡', name: 'Luminária', cost: 45 }, { id: 'cat', emoji: '🐈', name: 'Mascote felino', cost: 120 }, { id: 'books', emoji: '📚', name: 'Coleção de livros', cost: 90 }, { id: 'trophy', emoji: '🏆', name: 'Troféu dourado', cost: 150 }, { id: 'star', emoji: '🌟', name: 'Estrela decorativa', cost: 60 }];
function achievements() {
  const tE = state.sessions.filter(s => (s.area || 'estudo') === 'estudo').reduce((a, s) => a + s.minutes, 0);
  const tW = state.sessions.filter(s => s.area === 'trabalho').reduce((a, s) => a + s.minutes, 0);
  const doneE = state.tasks.filter(t => t.done && t.area !== 'trabalho').length, doneW = state.tasks.filter(t => t.done && t.area === 'trabalho').length;
  const badges = [
    ['🔥', 'Constância', '7 dias seguidos com foco', streak() >= 7],
    ['⏳', 'Foco total', '10 horas de estudo', tE >= 600],
    ['🎯', 'Missão cumprida', 'Primeira meta concluída', state.goals.some(g => percent(g) === 100)],
    ['📚', 'Estudiosa', '50 tarefas de estudo concluídas', doneE >= 50],
    ['👑', 'Mestre', 'Primeira trilha concluída', state.trails.some(t => t.steps.every(s => s.done))],
    ['💎', 'Persistência', '30 dias seguidos com foco', streak() >= 30],
    ['💼', 'Mão na massa', '10 tarefas de trabalho concluídas', doneW >= 10],
    ['⏱️', 'Expediente', '20 horas de trabalho focado', tW >= 1200],
    ['🚀', 'Entrega feita', 'Primeiro projeto concluído', state.projects.some(p => p.done)]
  ];
  return heading('Conquistas', 'Celebre seus avanços e personalize seu cantinho.') + '<div class="stats">' + stat('✦', '', 'Seu nível', 'Nível ' + level(), state.xp % 500 + ' / 500 XP', state.xp % 500 / 5) + stat('◇', 'orange', 'Moedas', state.coins, 'Disponíveis para resgate') + stat('✧', 'green', 'Conquistas', badges.filter(b => b[3]).length + '/' + badges.length, 'Desbloqueadas') + stat('✓', 'blue', 'Tarefas', doneE + doneW, 'Concluídas (estudo + trabalho)') + '</div><section class="panel">' + panelHead('Suas conquistas') + '<div class="achievement-grid">' + badges.map(b => '<div class="achievement ' + (b[3] ? '' : 'locked') + '"><span class="emoji">' + b[0] + '</span><h3>' + b[1] + '</h3><small>' + b[2] + '</small><span class="pill">' + (b[3] ? 'Desbloqueada' : 'Bloqueada') + '</span></div>').join('') + '</div></section><div class="spacer"></div><section class="panel">' + panelHead('Meu cantinho', 'Use as moedas conquistadas para decorar seu espaço.') + '<div class="room"><span>🪑</span><span>🖥️</span>' + state.owned.map(i => '<span>' + (items.find(x => x.id === i)?.emoji || '') + '</span>').join('') + '</div><div class="shop">' + items.map(i => '<div class="achievement"><span class="emoji">' + i.emoji + '</span><h3>' + i.name + '</h3><small>' + i.cost + ' moedas</small>' + btn(state.owned.includes(i.id) ? 'Adquirido' : 'Resgatar', 'buy-item', 'secondary', 'data-id="' + i.id + '" ' + (state.owned.includes(i.id) || state.coins < i.cost ? 'disabled' : '')) + '</div>').join('') + '</div></section>';
}

// ---------- Render ----------
const renderers = { inicio: dashboard, metas: goals, trilhas: trails, calendario: calendar, pomodoro: focus, estatisticas: stats, conquistas: achievements, trabalho: board, projetos: projects };
function render() {
  document.documentElement.dataset.theme = state.theme;
  $('#theme-label').textContent = state.theme === 'dark' ? 'Escuro' : 'Claro';
  $('#top-theme').textContent = state.theme === 'dark' ? '☀' : '☾';
  $('#nav').innerHTML = nav.map(([group, list]) => '<div class="nav-label">' + group + '</div>' + list.map(([route, icon, label]) => '<a href="#' + route + '" class="' + (route === page ? 'active' : '') + '" ' + (route === page ? 'aria-current="page"' : '') + '><i>' + icon + '</i>' + label + '</a>').join('')).join('');
  $('#breadcrumb').textContent = pages.find(x => x[0] === page)[2];
  $('#side-level').textContent = 'Nível ' + level();
  $('#side-title').textContent = levelTitle(level());
  $('#side-xp').textContent = state.coins + ' ◈';
  $('#side-progress').style.width = (state.xp % 500 / 5) + '%';
  $('#side-next').textContent = (500 - state.xp % 500) + ' XP para o próximo nível';
  $('#materias').innerHTML = subjects().map(s => '<option value="' + esc(s) + '">').join('');
  $('#app').innerHTML = renderers[page]();
  updateTimerUI();
  save();
}
function go(p) { if (location.hash === '#' + p) { page = p; render(); } else location.hash = p; }
window.addEventListener('hashchange', () => { page = renderers[location.hash.slice(1)] ? location.hash.slice(1) : 'inicio'; $('#sidebar').classList.remove('open'); render(); window.scrollTo(0, 0); });

// ---------- Formulários ----------
const field = (label, name, val = '', type = 'text', extra = '', required = true) => '<label class="field">' + label + '<input name="' + name + '" type="' + type + '" value="' + esc(val) + '" ' + extra + (required ? ' required' : '') + '></label>';
const subjectField = val => '<label class="field">Matéria<input name="subject" list="materias" maxlength="40" placeholder="Ex.: Matemática" value="' + esc(val) + '" required></label>';
const selectField = (label, name, pairs, val) => '<label class="field">' + label + '<select name="' + name + '">' + pairs.map(([v, n]) => '<option value="' + esc(v) + '" ' + (v === val ? 'selected' : '') + '>' + esc(n) + '</option>').join('') + '</select></label>';
let formHandler;
function modal(title, fields, handler) { $('#modal-title').textContent = title; $('#fields').innerHTML = fields; formHandler = handler; syncArea(); $('#modal').showModal(); }
function syncArea() {
  const area = $('#form input[name=area]:checked')?.value;
  if (!area) return;
  document.querySelectorAll('#form [data-area]').forEach(el => { const on = el.dataset.area === area; el.hidden = !on; el.querySelectorAll('input,select,textarea').forEach(i => i.disabled = !on); });
}
$('#form').addEventListener('submit', e => { e.preventDefault(); const data = Object.fromEntries(new FormData(e.target)); if (formHandler(data) !== false) { $('#modal').close(); render(); } });
$('#form').addEventListener('change', e => { if (e.target.name === 'area') syncArea(); });
$('#close-modal').onclick = $('#cancel-modal').onclick = () => $('#modal').close();

function remove(kind, key) {
  if (!confirm('Excluir este registro?')) return;
  if (kind === 'tasks') { const t = state.tasks.find(x => x.id === key); if (t?.done) unreward(20, 5); }
  if (kind === 'trails') { const r = state.trails.find(x => x.id === key), n = r?.steps.filter(s => s.done).length || 0, all = r?.steps.every(s => s.done); unreward(n * 30 + (all ? 500 : 0), n * 10 + (all ? 50 : 0)); }
  if (kind === 'projects') { const p = project(key); if (p?.done) unreward(150, 25); state.tasks.forEach(t => { if (t.project === key) t.project = ''; }); if (boardProject === key) boardProject = 'todos'; }
  state[kind] = state[kind].filter(x => x.id !== key);
  $('#modal').close(); render(); toast('Registro excluído.');
}

function taskModal(t, preset = {}) {
  const area = t?.area || preset.area || (page === 'trabalho' || page === 'projetos' ? 'trabalho' : 'estudo');
  const projOpts = [['', 'Sem projeto'], ...state.projects.filter(p => !p.done || p.id === (t?.project || preset.project)).map(p => [p.id, p.title])];
  const fields =
    field('Título', 'title', t?.title || '', 'text', 'maxlength="100"') +
    '<div class="field">Área<div class="segmented area-switch">' + Object.entries(AREAS).map(([v, n]) => '<label class="seg-opt"><input type="radio" name="area" value="' + v + '" ' + (v === area ? 'checked' : '') + '>' + n + '</label>').join('') + '</div></div>' +
    '<div data-area="estudo">' + subjectField(t?.subject || '') + '</div>' +
    '<div data-area="trabalho">' + selectField('Projeto', 'project', projOpts, t?.project ?? preset.project ?? '') +
    '<div class="two-cols">' + selectField('Prioridade', 'priority', Object.entries(PRIORITY), t?.priority || 'media') + selectField('Situação', 'status', STATUS, t?.status || 'todo') + '</div></div>' +
    '<div class="two-cols">' + field('Duração estimada (min)', 'minutes', t?.minutes || 25, 'number', 'min="1" max="600"') + field('Data / prazo', 'date', t?.date || (page === 'calendario' ? selectedDate : today), 'date') + '</div>' +
    (t ? btn('Excluir tarefa', 'delete-task', 'danger', 'data-id="' + t.id + '"') : '');
  modal(t ? 'Editar tarefa' : 'Nova tarefa', fields, d => {
    const title = d.title.trim(); if (!title) return false;
    const data = { title, area: d.area, minutes: +d.minutes, date: d.date };
    if (d.area === 'trabalho') Object.assign(data, { project: d.project, priority: d.priority, status: d.status, subject: '' });
    else { const subject = (d.subject || '').trim(); if (!subject) return false; Object.assign(data, { subject }); }
    const willBeDone = d.area === 'trabalho' ? d.status === 'done' : (t?.done || false);
    if (t) { const was = t.done; Object.assign(t, data); t.done = was; if (t.area === 'estudo') delete t.status; setDone(t, willBeDone); if (was === willBeDone) toast('Tarefa atualizada.'); }
    else { const nt = { id: id(), ...data, done: false }; state.tasks.push(nt); if (willBeDone) setDone(nt, true); else toast('Tarefa criada!'); }
  });
}

function goalModal(g) {
  modal(g ? 'Editar meta' : 'Nova meta', field('Nome da meta', 'title', g?.title || '', 'text', 'maxlength="100"') + subjectField(g?.subject || '') + field('Quantidade alvo', 'target', g?.target || 20, 'number', 'min="1" max="100000"') + field('Unidade (ex.: tópicos, minutos, exercícios)', 'unit', g?.unit || 'tópicos', 'text', 'maxlength="30"') + field('Prazo', 'date', g?.date || fromToday(30), 'date') + (g ? btn('Excluir meta', 'delete-goal', 'danger', 'data-id="' + g.id + '"') : ''), d => {
    const data = { title: d.title.trim(), subject: d.subject.trim(), target: +d.target, unit: d.unit.trim(), date: d.date };
    if (!data.title || !data.unit || !data.subject) return false;
    if (g) { const was = percent(g) === 100; Object.assign(g, data); g.current = Math.min(g.target, g.current); if (!was && percent(g) === 100) reward(150, 25); }
    else state.goals.push({ id: id(), ...data, current: 0 });
    toast(g ? 'Meta atualizada.' : 'Meta criada!');
  });
}

function trailModal(r) {
  modal(r ? 'Editar trilha' : 'Nova trilha', field('Nome da trilha', 'title', r?.title || '', 'text', 'maxlength="100"') + subjectField(r?.subject || '') + '<label class="field">Etapas (uma por linha)<textarea name="steps" required placeholder="Primeira etapa&#10;Segunda etapa">' + esc(r?.steps.map(s => s.title).join('\n') || '') + '</textarea></label>' + (r ? btn('Excluir trilha', 'delete-trail', 'danger', 'data-id="' + r.id + '"') : ''), d => {
    const lines = d.steps.split('\n').map(x => x.trim()).filter(Boolean);
    if (!lines.length || !d.title.trim() || !d.subject.trim()) return false;
    const steps = lines.map(title => ({ title, done: r?.steps.find(s => s.title === title)?.done || false }));
    if (r) Object.assign(r, { title: d.title.trim(), subject: d.subject.trim(), steps });
    else state.trails.push({ id: id(), title: d.title.trim(), subject: d.subject.trim(), steps });
    toast('Trilha salva!');
  });
}

function projectModal(p) {
  modal(p ? 'Editar projeto' : 'Novo projeto', field('Nome do projeto', 'title', p?.title || '', 'text', 'maxlength="80"') + field('Cliente ou empresa (opcional)', 'client', p?.client || '', 'text', 'maxlength="80"', false) + field('Prazo (opcional)', 'date', p?.date || '', 'date', '', false) + (p ? btn('Excluir projeto', 'delete-project', 'danger', 'data-id="' + p.id + '"') : ''), d => {
    const data = { title: d.title.trim(), client: d.client.trim(), date: d.date };
    if (!data.title) return false;
    if (p) Object.assign(p, data); else state.projects.push({ id: id(), ...data, done: false });
    toast(p ? 'Projeto atualizado.' : 'Projeto criado!');
  });
}

// ---------- Timer ----------
let alarmContext;
let permissionRequest;
const alertWorker = navigator.serviceWorker && location.protocol !== 'file:'
  ? navigator.serviceWorker.register('./alerts-sw.js')
      .then(() => navigator.serviceWorker.ready)
      .catch(error => console.warn('Registro de notificações indisponível', error))
  : null;

function prepareAlerts() {
  try {
    const Audio = window.AudioContext || window.webkitAudioContext;
    if (Audio) {
      alarmContext ??= new Audio();
      alarmContext.resume().catch(() => {});
    }
  } catch { /* O navegador pode bloquear o áudio. */ }

  if (!permissionRequest && window.isSecureContext && window.Notification &&
      Notification.permission === 'default') {
    permissionRequest = Notification.requestPermission()
      .catch(() => toast('Não foi possível pedir permissão para notificações.'))
      .finally(() => { permissionRequest = null; });
  }
}

async function sendAlert(title) {
  await permissionRequest;
  if (!window.Notification || !window.isSecureContext) {
    toast('Notificações indisponíveis. Abra o site por HTTPS.');
    return;
  }
  if (Notification.permission !== 'granted') {
    toast('Permita notificações nas configurações deste site.');
    return;
  }
  const options = { body: 'StudyQuest', icon: new URL('icon.png', location.href).href };
  const failed = () => toast('Falha ao enviar. Confira as notificações do navegador e do sistema.');
  try {
    const worker = await Promise.race([alertWorker, new Promise(resolve => setTimeout(resolve, 2000))]);
    if (worker) return await worker.showNotification(title, options);
  } catch (error) {
    console.warn('Tentando notificação direta', error);
  }
  try {
    const notice = new Notification(title, options);
    notice.onerror = failed;
    notice.onclick = () => { window.focus(); notice.close(); };
  } catch {
    failed();
  }
}

async function playAlarm() {
  const ctx = alarmContext;
  if (!ctx) return;
  if (ctx.state !== 'running') await ctx.resume();
  for (let i = 0; i < 3; i++) {
    const start = ctx.currentTime + i * 0.4;
    const tone = ctx.createOscillator();
    const gain = ctx.createGain();
    tone.frequency.value = 880;
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(0.18, start + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.32);
    tone.connect(gain).connect(ctx.destination);
    tone.start(start);
    tone.stop(start + 0.33);
  }
}

function timerMode(mode, seconds) { timer.mode = mode; timer.total = seconds || state.durations[mode] * 60; timer.left = timer.total; timer.running = false; timer.deadline = 0; render(); }
function updateTimerUI() {
  const clock = $('#timer-clock'); if (!clock) return;
  clock.textContent = String(Math.floor(timer.left / 60)).padStart(2, '0') + ':' + String(timer.left % 60).padStart(2, '0');
  $('#timer-ring').style.setProperty('--angle', ((timer.total - timer.left) / timer.total * 360) + 'deg');
  $('#timer-status').textContent = timer.running ? 'Em andamento' : timer.left === 0 ? 'Sessão concluída' : timer.left === timer.total ? 'Pronto para começar' : 'Pausado';
  $('#timer-start').textContent = timer.running ? 'Ⅱ Pausar' : timer.left === timer.total || timer.left === 0 ? '▷ Iniciar' : '▷ Continuar';
  const locked = timer.running || (timer.left < timer.total && timer.left > 0);
  document.querySelectorAll('#timer-subject,#timer-project,[data-action=timer-area]').forEach(el => el.disabled = locked);
}
function tick() {
  if (!timer.running) return;
  timer.left = Math.max(0, Math.ceil((timer.deadline - Date.now()) / 1000));
  if (timer.left) { updateTimerUI(); return; }
  timer.running = false;
  if (timer.mode === 'focus') {
    const mins = Math.round(timer.total / 60), area = timer.area, before = studied(today, area), goal = area === 'trabalho' ? state.dailyWork : state.daily;
    const subject = area === 'trabalho' ? (projectName(timer.project) || 'Geral') : (timer.subject.trim() || 'Geral');
    state.sessions.push({ id: id(), area, subject, project: area === 'trabalho' ? timer.project : '', minutes: mins, date: fmtDate(new Date()) });
    reward(mins, Math.ceil(mins / 5));
    if (before < goal && studied(today, area) >= goal) reward(50, 10);
    toast('Sessão concluída! +' + mins + ' XP');
  } else toast('Pausa concluída!');
  sendAlert(timer.mode === 'focus' ? 'Foco concluído!' : 'Pausa concluída!');
  playAlarm().catch(() => toast('Som bloqueado pelo navegador.'));
  render();
}
setInterval(tick, 250);
document.addEventListener('visibilitychange', tick);

document.addEventListener('change', e => {
  if (e.target.id === 'timer-subject') { timer.subject = e.target.value; save(); }
  if (e.target.id === 'timer-project') { timer.project = e.target.value; save(); }
  if (e.target.id === 'board-project') { boardProject = e.target.value; render(); }
});
document.addEventListener('input', e => { if (e.target.id === 'timer-subject') { timer.subject = e.target.value; save(); } });

// ---------- Ações ----------
document.addEventListener('click', e => {
  const el = e.target.closest('[data-action]'); if (!el) return;
  e.preventDefault();
  const a = el.dataset.action, key = el.dataset.id;
  const t = state.tasks.find(x => x.id === key), g = state.goals.find(x => x.id === key), r = state.trails.find(x => x.id === key), p = project(key);
  switch (a) {
    case 'test-alert':
      prepareAlerts();
      sendAlert('Teste de notificação');
      playAlarm().catch(() => toast('Som bloqueado pelo navegador.'));
      return;
    case 'new-task': taskModal(); return;
    case 'new-work-task': taskModal(null, { area: 'trabalho', project: el.dataset.project || (boardProject !== 'todos' && boardProject !== 'sem' ? boardProject : '') }); return;
    case 'edit-task': taskModal(t); return;
    case 'delete-task': remove('tasks', key); return;
    case 'toggle-task': setDone(t, !t.done); break;
    case 'move-task': { const was = t.done; t.status = el.dataset.status; const done = t.status === 'done'; if (was !== done) setDone(t, done); break; }
    case 'focus-task':
      if (timer.running) { toast('Já existe uma sessão em andamento.'); go('pomodoro'); return; }
      Object.assign(timer, { area: t.area || 'estudo', subject: t.area === 'trabalho' ? '' : t.subject, project: t.project || '', task: t.title });
      if (t.area === 'trabalho' && t.status === 'todo') t.status = 'doing';
      timerMode('focus'); go('pomodoro'); return;
    case 'clear-focus-task': timer.task = ''; break;
    case 'new-goal': goalModal(); return;
    case 'edit-goal': goalModal(g); return;
    case 'delete-goal': remove('goals', key); return;
    case 'advance-goal': modal('Registrar avanço', '<p class="desc" style="margin-bottom:16px">' + esc(g.title) + ' · ' + g.current + '/' + g.target + ' ' + esc(g.unit) + '</p>' + field('Quantidade concluída', 'amount', 1, 'number', 'min="1" max="' + (g.target - g.current) + '"'), d => { g.current = Math.min(g.target, g.current + +d.amount); if (percent(g) === 100) { reward(150, 25); toast('Meta concluída! +150 XP'); } else { reward(10, 2); toast('Progresso registrado! +10 XP'); } }); return;
    case 'new-trail': trailModal(); return;
    case 'edit-trail': trailModal(r); return;
    case 'delete-trail': remove('trails', key); return;
    case 'toggle-step': { const s = r.steps[+el.dataset.index], wasAll = r.steps.every(x => x.done); s.done = !s.done; if (s.done) { reward(30, 10); if (r.steps.every(x => x.done)) { reward(500, 50); toast('Trilha concluída! +530 XP'); } else toast('Etapa concluída! +30 XP'); } else unreward(30 + (wasAll ? 500 : 0), 10 + (wasAll ? 50 : 0)); break; }
    case 'new-project': projectModal(); return;
    case 'edit-project': projectModal(p); return;
    case 'delete-project': remove('projects', key); return;
    case 'toggle-project': p.done = !p.done; if (p.done) { reward(150, 25); toast('Projeto concluído! +150 XP'); } else { unreward(150, 25); toast('Projeto reaberto.'); } break;
    case 'project-board': boardProject = key; go('trabalho'); return;
    case 'heat-day': heatSelected = el.dataset.date; break;
    case 'heat-prev': heatMonth = new Date(heatMonth.getFullYear(), heatMonth.getMonth() - 1, 1); heatSelected = ''; break;
    case 'heat-next': heatMonth = new Date(heatMonth.getFullYear(), heatMonth.getMonth() + 1, 1); heatSelected = ''; break;
    case 'select-day': selectedDate = el.dataset.date; break;
    case 'prev-month': month = new Date(month.getFullYear(), month.getMonth() - 1, 1); break;
    case 'next-month': month = new Date(month.getFullYear(), month.getMonth() + 1, 1); break;
    case 'month-today': month = new Date(now.getFullYear(), now.getMonth(), 1); selectedDate = today; break;
    case 'go-focus': go('pomodoro'); return;
    case 'go-stats': go('estatisticas'); return;
    case 'go-goals': go('metas'); return;
    case 'go-board': go('trabalho'); return;
    case 'go-projects': go('projetos'); return;
    case 'timer-area': timer.area = el.dataset.area; break;
    case 'timer-mode': if (timer.running && !confirm('Trocar modo e descartar esta sessão?')) return; timerMode(el.dataset.mode); return;
    case 'timer-start': if (timer.running) { tick(); timer.running = false; } else { prepareAlerts(); if (!timer.left) timer.left = timer.total; timer.running = true; timer.deadline = Date.now() + timer.left * 1000; } save(); updateTimerUI(); return;
    case 'timer-reset': timer.running = false; timer.left = timer.total; timer.deadline = 0; save(); updateTimerUI(); return;
    case 'timer-config': { const d = state.durations; modal('Configurar Pomodoro', field('Foco (minutos)', 'focus', d.focus, 'number', 'min="1" max="180"') + field('Pausa curta (minutos)', 'short', d.short, 'number', 'min="1" max="60"') + field('Pausa longa (minutos)', 'long', d.long, 'number', 'min="1" max="90"'), v => { if (timer.running && !confirm('Descartar a sessão em andamento?')) return false; state.durations = { focus: +v.focus, short: +v.short, long: +v.long }; timerMode(timer.mode); toast('Duração atualizada.'); }); return; }
    case 'daily-goal': modal('Metas diárias', field('Estudo: minutos por dia', 'daily', state.daily, 'number', 'min="5" max="720"') + field('Trabalho: minutos por dia', 'dailyWork', state.dailyWork, 'number', 'min="5" max="960"'), v => { state.daily = +v.daily; state.dailyWork = +v.dailyWork; toast('Metas diárias atualizadas.'); }); return;
    case 'edit-name': modal('Como quer ser chamada?', field('Nome', 'name', state.name, 'text', 'maxlength="40"', false), v => { state.name = v.name.trim(); }); return;
    case 'period': period = +el.dataset.period; break;
    case 'buy-item': { const i = items.find(x => x.id === key); if (state.owned.includes(key) || state.coins < i.cost) return; state.coins -= i.cost; state.owned.push(key); toast(i.name + ' resgatado!'); break; }
    default: return;
  }
  render();
});

$('#theme').onclick = $('#top-theme').onclick = () => { state.theme = state.theme === 'dark' ? 'light' : 'dark'; render(); };
$('#quick-focus').onclick = () => go('pomodoro');
$('#menu').onclick = () => $('#sidebar').classList.toggle('open');
document.addEventListener('click', e => { if ($('#sidebar').classList.contains('open') && !e.target.closest('#sidebar') && !e.target.closest('#menu')) $('#sidebar').classList.remove('open'); });
$('#today').textContent = now.toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' });
page = renderers[location.hash.slice(1)] ? location.hash.slice(1) : 'inicio';
tick();
render();
