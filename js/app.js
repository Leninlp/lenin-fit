/* =========================================================
   LENIN Fit — diario, comida, entrenamiento y progreso
   Los datos se guardan en este dispositivo (localStorage + IndexedDB para fotos)
   y, si conectas Google, en la carpeta privada de la app en tu Drive.
   ========================================================= */
'use strict';

const APP_ID = 'lenin-fit', APP_VERSION = '1.1.0';
const LB = 2.20462;

/* ---------- Utilidades ---------- */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const pad = n => String(n).padStart(2, '0');
const dstr = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parse = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const todayStr = () => dstr(new Date());
const addDays = (s, n) => { const d = parse(s); d.setDate(d.getDate() + n); return dstr(d); };
const round = (n, k = 0) => { const p = 10 ** k; return Math.round(n * p) / p; };
const fmt = n => (n == null || isNaN(n) ? '—' : Math.round(n).toLocaleString('es'));
const MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const DAYS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const shortDate = s => { const d = parse(s); return `${d.getDate()} ${MONTHS[d.getMonth()]}`; };
const longDate = s => { const d = parse(s); return `${DAYS[d.getDay()]} ${d.getDate()} de ${MONTHS[d.getMonth()]}`; };

/* ---------- Almacenamiento ---------- */
const K_DATA = 'lf_data', K_AI_KEY = 'lf_ai_key', K_LOCAL_TS = 'lf_local_ts', K_REMOTE_TS = 'lf_remote_ts', K_SYNC = 'lf_sync_mode', K_FIRED = 'lf_fired';
const num = k => +(localStorage.getItem(k) || 0);

function defaultReminders() {
  return [
    { id: 'water', icon: '💧', label: 'Tomar agua', times: ['09:00', '11:00', '13:00', '15:00', '17:00', '19:00', '21:00'], on: true },
    { id: 'breakfast', icon: '🍳', label: 'Desayuno', times: ['08:00'], on: true },
    { id: 'lunch', icon: '🍛', label: 'Almuerzo', times: ['13:00'], on: true },
    { id: 'dinner', icon: '🍽️', label: 'Cena', times: ['19:30'], on: true },
    { id: 'weigh', icon: '⚖️', label: 'Pesarte (en ayunas)', times: ['07:00'], on: true },
    { id: 'train', icon: '🏋️', label: 'Entrenar', times: ['17:00'], on: true, weekdays: true },
    { id: 'sleep', icon: '😴', label: 'Prepararte para dormir', times: ['22:30'], on: true },
  ];
}
function defaultData() {
  return {
    app: APP_ID, version: APP_VERSION, profile: null, days: {}, measures: [], photos: [],
    favorites: [], recents: [], reminders: defaultReminders(),
    settings: { units: 'lb', place: 'gym', aiModel: 'claude-opus-5-5', usdaKey: '' },
  };
}
function loadData() {
  let d = null;
  try { d = JSON.parse(localStorage.getItem(K_DATA)); } catch { d = null; }
  const def = defaultData();
  if (!d) return def;
  const out = Object.assign(def, d);
  out.settings = Object.assign(defaultData().settings, d.settings || {});
  return out;
}
let D = loadData();
let saveTimer = null;
function save() {
  try { localStorage.setItem(K_DATA, JSON.stringify(D)); markLocalChange(); }
  catch { toast('No se pudo guardar (almacenamiento lleno)', 'err'); }
}
function saveSoon() { clearTimeout(saveTimer); saveTimer = setTimeout(save, 400); }
const day = (s = S.date) => (D.days[s] ||= { foods: [], water: 0 });
const peekDay = s => D.days[s] || null;

/* ---------- Fotos (IndexedDB) ---------- */
const PDB = {
  db: null,
  open() {
    if (this.db) return Promise.resolve(this.db);
    return new Promise((res, rej) => {
      const r = indexedDB.open('lenin-fit', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('photos');
      r.onsuccess = () => { this.db = r.result; res(this.db); };
      r.onerror = () => rej(r.error);
    });
  },
  async tx(mode, fn) {
    const db = await this.open();
    return new Promise((res, rej) => {
      const t = db.transaction('photos', mode), st = t.objectStore('photos');
      const r = fn(st);
      t.oncomplete = () => res(r && r.result);
      t.onerror = () => rej(t.error);
    });
  },
  get(id) { return this.tx('readonly', s => s.get(id)); },
  put(id, v) { return this.tx('readwrite', s => s.put(v, id)); },
  del(id) { return this.tx('readwrite', s => s.delete(id)); },
};
const photoCache = {};
async function photoUrl(id) {
  if (!photoCache[id]) photoCache[id] = await PDB.get(id).catch(() => null);
  return photoCache[id];
}
function fileToJpeg(file, max = 1000, q = 0.8) {
  return new Promise((res, rej) => {
    const img = new Image(), url = URL.createObjectURL(file);
    img.onload = () => {
      const k = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      res(c.toDataURL('image/jpeg', q));
    };
    img.onerror = () => { URL.revokeObjectURL(url); rej(new Error('No se pudo leer la imagen')); };
    img.src = url;
  });
}

/* ---------- Cálculos ---------- */
const P = () => D.profile;
function ageYears(at = todayStr()) {
  const b = parse(P().birth), a = parse(at);
  return (a - b) / (365.25 * 86400000);
}
function weightOn(s = todayStr()) {
  const keys = Object.keys(D.days).filter(k => k <= s && D.days[k].weight).sort();
  return keys.length ? D.days[keys[keys.length - 1]].weight : P().weightKg;
}
const bmiOf = kg => kg / (P().heightCm / 100) ** 2;
function bmiLabel(b) {
  if (b < 18.5) return 'Bajo peso';
  if (b < 25) return 'Normal';
  if (b < 30) return 'Sobrepeso';
  return 'Obesidad';
}
function plan(s = todayStr()) {
  const p = P(), w = weightOn(s), h = p.heightCm, a = ageYears(s);
  const bmr = 10 * w + 6.25 * h - 5 * a + (p.sex === 'f' ? -161 : 5);
  const tdee = bmr * p.activity;
  const floor = p.sex === 'f' ? 1300 : 1600;
  const kcal = Math.max(floor, Math.round((tdee - p.deficit) / 10) * 10);
  return {
    w, bmr: Math.round(bmr), tdee: Math.round(tdee), kcal,
    protein: Math.round(w * p.proteinPerKg), water: Math.max(2.5, round(w * 0.035, 1)),
    bmi: bmiOf(w), weeklyLb: round((tdee - kcal) * 7 / 3500, 2),
  };
}
function totals(s = S.date) {
  const d = peekDay(s), t = { kcal: 0, p: 0, c: 0, f: 0 };
  (d ? d.foods : []).forEach(x => { t.kcal += x.kcal; t.p += x.p; t.c += x.c; t.f += x.f; });
  return t;
}
const wUnit = () => D.settings.units === 'kg' ? 'kg' : 'lb';
const toDisp = kg => D.settings.units === 'kg' ? round(kg, 1) : round(kg * LB, 1);
const fromDisp = v => D.settings.units === 'kg' ? +v : +v / LB;
const hasLog = d => d && (d.weight || d.sleep || d.mood || (d.foods && d.foods.length) || d.water || (d.workout && d.workout.done));

/* ---------- Rachas ---------- */
function logStreak() {
  let s = todayStr(), n = 0;
  if (!hasLog(peekDay(s))) s = addDays(s, -1);
  while (hasLog(peekDay(s))) { n++; s = addDays(s, -1); }
  return n;
}
function goalMet(s) {
  const d = peekDay(s);
  if (!d || !d.foods || !d.foods.length) return false;
  const t = totals(s), p = plan(s);
  return t.kcal <= p.kcal * 1.05 && t.kcal >= p.kcal * 0.7 && t.p >= p.protein * 0.9;
}
function goalStreak() {
  let s = todayStr(), n = 0;
  if (!goalMet(s)) s = addDays(s, -1);
  while (goalMet(s)) { n++; s = addDays(s, -1); }
  return n;
}
const weekStart = s => { const d = parse(s); const k = (d.getDay() + 6) % 7; d.setDate(d.getDate() - k); return dstr(d); };
function workoutsInWeek(ws) {
  let n = 0;
  for (let i = 0; i < 7; i++) { const d = peekDay(addDays(ws, i)); if (d && d.workout && d.workout.done) n++; }
  return n;
}
function trainWeekStreak() {
  let ws = weekStart(todayStr()), n = 0;
  if (workoutsInWeek(ws) < 4) ws = addDays(ws, -7);
  while (workoutsInWeek(ws) >= 4) { n++; ws = addDays(ws, -7); }
  return n;
}

/* ---------- Sincronización con Google Drive ---------- */
const DESK = window.ltDesktop || null;
const SYNC = { status: '', msg: '', last: null, timer: null, busy: false, pending: null };
const syncOn = () => localStorage.getItem(K_SYNC) === 'gdrive' && GD.available();
function markLocalChange() {
  localStorage.setItem(K_LOCAL_TS, String(Date.now()));
  if (syncOn()) { clearTimeout(SYNC.timer); SYNC.timer = setTimeout(syncPush, 1500); }
}
const snapshot = () => ({ app: APP_ID, kind: 'sync', version: APP_VERSION, updatedAt: num(K_LOCAL_TS) || Date.now(), data: D });
function applySnapshot(s) {
  D = Object.assign(defaultData(), s.data);
  D.settings = Object.assign(defaultData().settings, s.data.settings || {});
  localStorage.setItem(K_DATA, JSON.stringify(D));
  localStorage.setItem(K_LOCAL_TS, String(s.updatedAt));
  localStorage.setItem(K_REMOTE_TS, String(s.updatedAt));
}
async function readRemote() {
  const r = await GD.read();
  if (!r.exists) return null;
  let s;
  try { s = JSON.parse(r.text); } catch { throw new Error('El archivo de Google Drive está dañado o incompleto'); }
  if (s.app !== APP_ID || s.kind !== 'sync') throw new Error('El archivo de Google Drive no es de LENIN Fit');
  return s;
}
async function syncPush() {
  if (!syncOn()) return;
  const snap = snapshot();
  try {
    await GD.write(JSON.stringify(snap));
    localStorage.setItem(K_REMOTE_TS, String(snap.updatedAt));
    setSyncStatus('ok');
    syncPhotos();
  } catch (e) { setSyncStatus(e.needAuth ? 'auth' : 'error', e.message); }
}
async function syncCheck({ initial = false } = {}) {
  if (!syncOn() || SYNC.busy) return;
  if (!initial && $('#modal-root .modal-bg')) return;
  SYNC.busy = true;
  try {
    const remote = await readRemote();
    const local = num(K_LOCAL_TS), seen = num(K_REMOTE_TS);
    if (!remote) await syncPush();
    else if (remote.updatedAt > seen && !(local > seen && local > remote.updatedAt)) {
      applySnapshot(remote); setSyncStatus('ok');
      if (!initial) { render(); toast('☁️ Datos actualizados desde Google Drive', 'ok'); }
      syncPhotos();
    } else if (local > seen) await syncPush();
    else { setSyncStatus('ok'); syncPhotos(); }
  } catch (e) { setSyncStatus(e.needAuth ? 'auth' : 'error', e.message); }
  finally { SYNC.busy = false; }
}
// Fotos: cada una es un archivo aparte. Sube las que falten en Drive y baja las que falten aquí.
let photoSyncing = false;
async function syncPhotos() {
  if (!syncOn() || photoSyncing || !D.photos.length) return;
  photoSyncing = true;
  try {
    const remote = await GD.list();
    let got = 0;
    for (const ph of D.photos) {
      const name = `fit-photo-${ph.id}.txt`;
      const local = await PDB.get(ph.id).catch(() => null);
      if (local && !remote[name]) await GD.writeFile(name, local, 'text/plain');
      else if (!local && remote[name]) {
        const r = await GD.readFile(name);
        if (r.exists) { await PDB.put(ph.id, r.text); photoCache[ph.id] = r.text; got++; }
      }
    }
    if (got && S.view === 'progress' && !$('#modal-root .modal-bg')) render();
  } catch { /* se reintenta en la próxima sincronización */ }
  finally { photoSyncing = false; }
}
function setSyncStatus(kind, msg = '') {
  const changed = (SYNC.status === 'auth') !== (kind === 'auth');
  SYNC.status = kind; SYNC.msg = msg;
  if (kind === 'ok') SYNC.last = new Date();
  $$('.sync-status').forEach(el => { el.innerHTML = syncStatusText(); });
  if (changed && D.profile) render();
}
function syncStatusText() {
  if (!syncOn()) return '☁️ Solo en este dispositivo';
  if (SYNC.status === 'auth') return '🔑 Toca para reconectar Google';
  if (SYNC.status === 'error') return '⚠️ Error al guardar en la nube';
  if (SYNC.last) return `☁️ En la nube · ${pad(SYNC.last.getHours())}:${pad(SYNC.last.getMinutes())}`;
  return '☁️ Sincronizando…';
}
async function connectDrive() {
  try { await GD.connect(); } catch (e) { toast(e.message, 'err'); return; }
  toast('Conectado con Google ✅ Buscando tus datos…', 'ok');
  let remote;
  try { remote = await readRemote(); } catch (e) { toast(e.message, 'err'); return; }
  if (!remote) {
    if (!D.profile) { localStorage.setItem(K_SYNC, 'gdrive'); render(); toast('No hay datos en tu Drive todavía. Crea tu perfil y se guardará ahí.', 'ok'); return; }
    localStorage.setItem(K_SYNC, 'gdrive'); markLocalChange(); await syncPush(); render();
    toast('Listo ✅ Tus datos ahora se guardan también en Google Drive', 'ok');
    return;
  }
  if (!D.profile) return useRemote(remote);
  SYNC.pending = remote;
  openModal(`${modalHead('☁️ Encontré datos en Google Drive')}
    <p class="muted">En tu Drive ya hay datos de LENIN Fit${remote.data.profile ? ` de <b>${esc(remote.data.profile.name)}</b>` : ''}, actualizados el ${esc(new Date(remote.updatedAt).toLocaleString('es'))}.</p>
    <p style="margin-top:10px">¿Con cuáles te quedas?</p>
    <div class="stack" style="margin-top:14px">
      <button class="btn primary lg choice" data-act="sync-use-remote">⬇️ Usar los datos de Google Drive<small>Reemplaza lo que hay en este dispositivo</small></button>
      <button class="btn lg choice" data-act="sync-use-local">⬆️ Subir los datos de este dispositivo<small>Reemplaza lo que hay en Google Drive</small></button></div>
    <div class="modal-f"><button class="btn" data-act="modal-close">Cancelar</button></div>`);
}
function useRemote(remote) {
  localStorage.setItem(K_SYNC, 'gdrive');
  applySnapshot(remote); setSyncStatus('ok'); syncPhotos();
  closeModal(); render();
  toast('Datos cargados desde Google Drive ✅', 'ok');
}

/* ---------- Estado de la interfaz ---------- */
const S = {
  view: 'home', date: todayStr(), range: 30, chart: 'weight',
  routine: null, place: null, openEx: {},
  food: null, compare: [], onb: {},
};

/* ---------- Íconos ---------- */
const NAV = [
  ['home', '🏠', 'Inicio'], ['diary', '📓', 'Diario'], ['food', '🍽️', 'Comida'], ['train', '🏋️', 'Entreno'],
  ['progress', '📸', 'Progreso'], ['reminders', '⏰', 'Avisos'], ['settings', '⚙️', 'Ajustes'],
];
const MOBILE_NAV = ['home', 'diary', 'food', 'train', 'more'];

/* ---------- Render principal ---------- */
function render() {
  const app = $('#app');
  if (LOCK.locked) { app.innerHTML = LOCK.view(); return; }
  if (!D.profile) { app.innerHTML = onboardingView(); return; }
  const v = S.view;
  const views = { home: homeView, diary: diaryView, food: foodView, train: trainView, progress: progressView, reminders: remindersView, settings: settingsView, more: moreView };
  app.innerHTML = `<div class="shell">
    <aside class="sidebar">
      <div class="brand"><img src="assets/icon-192.png" alt=""><div><b>LENIN Fit</b><small>${esc(P().name)}</small></div></div>
      <nav class="nav">${NAV.map(([k, i, l]) => `<button class="${v === k ? 'on' : ''}" data-act="go" data-v="${k}"><span>${i}</span>${l}</button>`).join('')}</nav>
      <div class="side-foot"><button class="sync-status link" data-act="${SYNC.status === 'auth' ? 'gd-reconnect' : 'go'}" data-v="settings">${syncStatusText()}</button></div>
    </aside>
    <main class="main">
      ${SYNC.status === 'auth' && syncOn() ? `<div class="card notice"><span>☁️ Google pide confirmar de nuevo para guardar tus datos en la nube.</span><button class="btn primary sm" data-act="gd-reconnect">Reconectar</button></div>` : ''}
      ${(views[v] || homeView)()}
    </main>
    <nav class="tabbar">${MOBILE_NAV.map(k => {
      const it = k === 'more' ? ['more', '☰', 'Más'] : NAV.find(n => n[0] === k);
      const on = v === k || (k === 'more' && ['progress', 'reminders', 'settings', 'more'].includes(v));
      return `<button class="${on ? 'on' : ''}" data-act="go" data-v="${k}"><span>${it[1]}</span>${it[2]}</button>`;
    }).join('')}</nav>
  </div>`;
  afterRender();
}
function afterRender() {
  if (S.view === 'settings') LOCK.fillBioSlot();
  $$('img[data-photo]').forEach(async img => { const u = await photoUrl(img.dataset.photo); if (u) img.src = u; else img.closest('.ph')?.classList.add('missing'); });
}

/* ---------- Bienvenida / perfil inicial ---------- */
function onboardingView() {
  const o = S.onb;
  return `<div class="onb"><div class="card onb-card">
    <img class="onb-logo" src="assets/icon-512.png" alt="LENIN Fit">
    <h1>LENIN Fit</h1>
    <p class="muted">Diario, comida, entrenamiento y progreso en un solo lugar. Primero, tu perfil: con él calculo tus metas.</p>
    <form class="form" id="onb-form">
      <label>Tu nombre<input class="input" name="name" required value="${esc(o.name || '')}" placeholder="Ej. Lenin"></label>
      <div class="row2">
        <label>Sexo<select class="input" name="sex"><option value="m">Hombre</option><option value="f">Mujer</option></select></label>
        <label>Fecha de nacimiento<input class="input" type="date" name="birth" required value="${esc(o.birth || '')}"></label>
      </div>
      <div class="row2">
        <label>Estatura (m)<input class="input" name="height" inputmode="decimal" required placeholder="1.87"></label>
        <label>Peso actual<div class="unit-in"><input class="input" name="weight" inputmode="decimal" required placeholder="217"><select class="input" name="units"><option value="lb">lb</option><option value="kg">kg</option></select></div></label>
      </div>
      <label>Peso meta (opcional)<input class="input" name="goal" inputmode="decimal" placeholder="Ej. 190"></label>
      <label>Actividad diaria<select class="input" name="activity">${ACTIVITY.map(([v, l]) => `<option value="${v}" ${v === 1.55 ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
      <label>Meta principal<select class="input" name="goalType">
        <option value="500">Bajar grasa (déficit de ~500 kcal)</option>
        <option value="300">Bajar grasa suave (déficit de ~300 kcal)</option>
        <option value="0">Mantener peso</option>
        <option value="-250">Ganar músculo (superávit de ~250 kcal)</option></select></label>
      <label>¿Dónde entrenas normalmente?<select class="input" name="place"><option value="gym">Gimnasio</option><option value="home">Casa</option></select></label>
      <div class="err-msg" id="onb-err"></div>
      <button class="btn primary lg" type="submit">Crear mi perfil</button>
    </form>
    ${GD.available() ? `<div class="onb-foot">¿Ya usas LENIN Fit en otro dispositivo? <button class="link" data-act="gd-connect">Conectar mi Google Drive</button></div>` : ''}
    <div class="onb-foot">¿Tienes un respaldo? <label class="link">Importar archivo<input type="file" accept=".json,application/json" class="hidden" data-input="import"></label></div>
  </div></div>`;
}
const ACTIVITY = [
  [1.2, 'Sedentario (sin ejercicio)'], [1.375, 'Ligero (1–3 días/semana)'], [1.55, 'Moderado (3–5 días/semana)'],
  [1.725, 'Alto (6–7 días/semana)'], [1.9, 'Muy alto (trabajo físico + entreno)'],
];
function handleOnboarding(f) {
  const err = $('#onb-err');
  const units = f.units.value;
  let h = parseFloat(String(f.height.value).replace(',', '.'));
  if (h > 3) h = h / 100; // si escribió centímetros
  const w = parseFloat(String(f.weight.value).replace(',', '.'));
  const g = parseFloat(String(f.goal.value).replace(',', '.'));
  if (!(h > 1 && h < 2.5)) { err.textContent = 'Escribe tu estatura en metros, por ejemplo 1.87'; return; }
  if (!(w > 30 && w < 700)) { err.textContent = 'Revisa el peso'; return; }
  const kg = units === 'kg' ? w : w / LB;
  const age = (Date.now() - parse(f.birth.value)) / (365.25 * 86400000);
  if (!(age > 12 && age < 100)) { err.textContent = 'Revisa la fecha de nacimiento'; return; }
  const deficit = +f.goalType.value;
  D.profile = {
    name: f.name.value.trim(), sex: f.sex.value, birth: f.birth.value, heightCm: Math.round(h * 100),
    weightKg: round(kg, 2), startKg: round(kg, 2), startDate: todayStr(),
    goalKg: g ? round(units === 'kg' ? g : g / LB, 2) : null,
    activity: +f.activity.value, deficit, proteinPerKg: deficit < 0 ? 2 : 1.8,
  };
  D.settings.units = units; D.settings.place = f.place.value;
  day(todayStr()).weight = round(kg, 2);
  save(); S.view = 'home'; render();
  toast(`¡Listo, ${D.profile.name}! Tus metas ya están calculadas 💪`, 'ok');
}

/* ---------- Inicio ---------- */
function ring(val, goal, label, unit, color = 'var(--accent)') {
  const pct = goal ? Math.min(1, val / goal) : 0, show = n => n < 10 && n % 1 ? round(n, 1) : fmt(n), over = goal && val > goal * 1.05;
  const R = 34, C = 2 * Math.PI * R;
  return `<div class="ring-box"><svg viewBox="0 0 84 84" class="ring" role="img" aria-label="${esc(label)}: ${fmt(val)} de ${fmt(goal)} ${unit}">
      <circle cx="42" cy="42" r="${R}" class="ring-bg"/>
      ${pct > 0 ? `<circle cx="42" cy="42" r="${R}" class="ring-fg" style="stroke:${over ? 'var(--warn)' : color};stroke-dasharray:${C * pct} ${C}"/>` : ""}</svg>
    <div class="ring-txt"><b>${show(val)}</b><small>de ${show(goal)} ${unit}</small></div><div class="ring-l">${label}</div></div>`;
}
function homeView() {
  const t = todayStr(), p = plan(t), tt = totals(t), d = peekDay(t) || { foods: [], water: 0 };
  const w = d.workout, r = nextRoutineIdx();
  const moods = ['', '😞', '😕', '😐', '🙂', '😄'];
  const remaining = p.kcal - tt.kcal;
  const tw = workoutsInWeek(weekStart(t));
  return `<div class="page-h"><div><h1>Hola, ${esc(P().name)} 👋</h1><p class="muted">${longDate(t)}</p></div></div>
    <section class="card">
      <div class="rings">
        ${ring(tt.kcal, p.kcal, 'Calorías', 'kcal')}
        ${ring(tt.p, p.protein, 'Proteína', 'g', 'var(--accent2)')}
        ${ring((d.water || 0) / 1000, p.water, 'Agua', 'L', 'var(--water)')}
      </div>
      <p class="center muted small">${remaining >= 0 ? `Te quedan <b class="txt">${fmt(remaining)} kcal</b> hoy` : `Te pasaste <b class="txt">${fmt(-remaining)} kcal</b> de tu meta`}</p>
      <div class="quick">
        <button class="btn" data-act="water" data-ml="250">💧 +250 ml</button>
        <button class="btn" data-act="go-food">🍽️ Registrar comida</button>
        <button class="btn" data-act="go" data-v="diary">📓 Diario de hoy</button>
      </div>
    </section>
    <div class="grid4">
      <div class="card kpi"><div class="l">Peso</div><div class="v">${toDisp(p.w)} <small>${wUnit()}</small></div><div class="s">${weightDelta()}</div></div>
      <div class="card kpi"><div class="l">IMC</div><div class="v">${round(p.bmi, 1)}</div><div class="s">${bmiLabel(p.bmi)}</div></div>
      <div class="card kpi"><div class="l">Sueño</div><div class="v">${d.sleep ? d.sleep + ' <small>h</small>' : '—'}</div><div class="s">${d.sleep ? (d.sleep >= 7 ? 'Bien descansado' : 'Poco descanso') : 'Anótalo en el diario'}</div></div>
      <div class="card kpi"><div class="l">Ánimo</div><div class="v">${d.mood ? moods[d.mood] : '—'}</div><div class="s">${d.energy ? 'Energía ' + d.energy + '/5' : 'Sin registrar'}</div></div>
    </div>
    <section class="card train-today">
      <div><div class="l muted small">Entreno de hoy</div>
        ${w && w.done ? `<h3>✅ ${esc(ROUTINE[w.r].name)} — completado</h3>` : `<h3>${ROUTINE[r].icon} Día ${r + 1}: ${esc(ROUTINE[r].name)}</h3><p class="muted small">${D.settings.place === 'home' ? 'Versión casa' : 'Versión gimnasio'} · ${tw}/5 entrenos esta semana</p>`}</div>
      <button class="btn primary" data-act="go" data-v="train">${w && w.done ? 'Ver' : 'Empezar'}</button>
    </section>
    <div class="grid3">
      <div class="card streak"><div class="v">🔥 ${logStreak()}</div><div class="l">días seguidos registrando</div></div>
      <div class="card streak"><div class="v">🏋️ ${trainWeekStreak()}</div><div class="l">semanas seguidas con 4+ entrenos</div></div>
      <div class="card streak"><div class="v">🎯 ${goalStreak()}</div><div class="l">días seguidos cumpliendo la meta</div></div>
    </div>
    ${chartsCard()}`;
}
function weightDelta() {
  const start = P().startKg, now = weightOn();
  const diff = toDisp(now) - toDisp(start);
  if (Math.abs(diff) < 0.05) return 'Desde el inicio: sin cambio';
  return `${diff < 0 ? '▼' : '▲'} ${Math.abs(round(diff, 1))} ${wUnit()} desde el inicio`;
}

/* ---------- Gráficas (SVG con tooltip) ---------- */
function chartsCard() {
  const tabs = [['weight', 'Peso'], ['bmi', 'IMC'], ['kcal', 'Calorías']];
  const ranges = [[14, '2 sem'], [30, '1 mes'], [90, '3 meses'], [3650, 'Todo']];
  return `<section class="card">
    <div class="chart-h">
      <div class="seg">${tabs.map(([k, l]) => `<button class="${S.chart === k ? 'on' : ''}" data-act="chart" data-k="${k}">${l}</button>`).join('')}</div>
      <div class="seg">${ranges.map(([k, l]) => `<button class="${S.range === k ? 'on' : ''}" data-act="range" data-k="${k}">${l}</button>`).join('')}</div>
    </div>
    ${chartBody()}
  </section>`;
}
function chartBody() {
  const end = todayStr(), start = addDays(end, -S.range + 1);
  const keys = Object.keys(D.days).filter(k => k >= start && k <= end).sort();
  if (S.chart === 'kcal') {
    const pts = keys.filter(k => D.days[k].foods && D.days[k].foods.length).map(k => ({ x: k, y: totals(k).kcal }));
    if (!pts.length) return emptyChart('Registra comidas para ver tus calorías por día.');
    return barChart(pts, plan().kcal, 'kcal');
  }
  const pts = keys.filter(k => D.days[k].weight).map(k => ({ x: k, y: S.chart === 'bmi' ? round(bmiOf(D.days[k].weight), 1) : toDisp(D.days[k].weight) }));
  if (pts.length < 2) return emptyChart('Anota tu peso en el diario (idealmente cada mañana) para ver la gráfica.');
  const ref = S.chart === 'weight' && P().goalKg ? toDisp(P().goalKg) : S.chart === 'bmi' ? 25 : null;
  return lineChart(pts, S.chart === 'bmi' ? '' : wUnit(), ref, S.chart === 'bmi' ? 'IMC 25' : 'Meta');
}
const emptyChart = msg => `<div class="chart-empty muted">${msg}</div>`;
const CW = 640, CH = 220, PL = 44, PR = 14, PT = 14, PB = 28;
function scaleY(vals, ref) {
  let lo = Math.min(...vals, ref ?? Infinity), hi = Math.max(...vals, ref ?? -Infinity);
  if (hi - lo < 1) { lo -= 1; hi += 1; }
  const padv = (hi - lo) * 0.12; lo -= padv; hi += padv;
  return { lo, hi, y: v => PT + (1 - (v - lo) / (hi - lo)) * (CH - PT - PB) };
}
function axes(sc, xs, dates) {
  let g = '';
  for (let i = 0; i <= 3; i++) {
    const v = sc.lo + (sc.hi - sc.lo) * i / 3, y = sc.y(v);
    g += `<line x1="${PL}" x2="${CW - PR}" y1="${y}" y2="${y}" class="grid"/><text x="${PL - 6}" y="${y + 4}" class="ax" text-anchor="end">${round(v, sc.hi - sc.lo < 12 ? 1 : 0)}</text>`;
  }
  const idx = dates.length > 2 ? [0, Math.floor((dates.length - 1) / 2), dates.length - 1] : dates.map((_, i) => i);
  idx.forEach(i => { g += `<text x="${xs[i]}" y="${CH - 8}" class="ax" text-anchor="${i === 0 ? 'start' : i === dates.length - 1 ? 'end' : 'middle'}">${shortDate(dates[i])}</text>`; });
  return g;
}
function lineChart(pts, unit, ref, refLabel) {
  const sc = scaleY(pts.map(p => p.y), ref);
  const t0 = parse(pts[0].x).getTime(), t1 = parse(pts[pts.length - 1].x).getTime();
  const xs = pts.map(p => PL + ((parse(p.x).getTime() - t0) / Math.max(1, t1 - t0)) * (CW - PL - PR));
  const path = pts.map((p, i) => `${i ? 'L' : 'M'}${xs[i].toFixed(1)},${sc.y(p.y).toFixed(1)}`).join('');
  const hover = pts.map((p, i) => [round(xs[i], 1), round(sc.y(p.y), 1), `${shortDate(p.x)}: ${p.y} ${unit}`]);
  return `<div class="chart-wrap"><svg viewBox="0 0 ${CW} ${CH}" class="chart" data-pts='${esc(JSON.stringify(hover))}' role="img" aria-label="Gráfica de ${unit || 'IMC'}">
    ${axes(sc, xs, pts.map(p => p.x))}
    ${ref != null ? `<line x1="${PL}" x2="${CW - PR}" y1="${sc.y(ref)}" y2="${sc.y(ref)}" class="ref"/><text x="${CW - PR}" y="${sc.y(ref) - 5}" class="ax" text-anchor="end">${refLabel} ${ref}</text>` : ''}
    <path d="${path}" class="line"/>
    ${pts.length <= 40 ? xs.map((x, i) => `<circle cx="${x}" cy="${sc.y(pts[i].y)}" r="3.5" class="dot"/>`).join('') : ''}
    <line class="cross" y1="${PT}" y2="${CH - PB}" x1="-10" x2="-10"/><circle class="hdot" r="5" cx="-10" cy="-10"/>
  </svg><div class="tip"></div></div>
  <p class="muted small chart-note">Último: <b class="txt">${pts[pts.length - 1].y} ${unit}</b> · Cambio en el periodo: <b class="txt">${round(pts[pts.length - 1].y - pts[0].y, 1)} ${unit}</b></p>`;
}
function barChart(pts, ref, unit) {
  const sc = scaleY([0, ...pts.map(p => p.y)], ref);
  sc.lo = 0; const y0 = sc.y(0);
  const n = pts.length, slot = (CW - PL - PR) / n, bw = Math.max(3, Math.min(26, slot - 2));
  const xs = pts.map((_, i) => PL + slot * i + slot / 2);
  const bars = pts.map((p, i) => {
    const y = sc.y(p.y), h = Math.max(1, y0 - y), x = xs[i] - bw / 2, r = Math.min(4, bw / 2, h);
    return `<path d="M${x},${y0}V${y + r}Q${x},${y} ${x + r},${y}H${x + bw - r}Q${x + bw},${y} ${x + bw},${y + r}V${y0}Z" class="bar ${p.y > ref * 1.05 ? 'over' : ''}"/>`;
  }).join('');
  const hover = pts.map((p, i) => [round(xs[i], 1), round(sc.y(p.y), 1), `${shortDate(p.x)}: ${fmt(p.y)} kcal`]);
  const avg = pts.reduce((a, p) => a + p.y, 0) / n;
  return `<div class="chart-wrap"><svg viewBox="0 0 ${CW} ${CH}" class="chart" data-pts='${esc(JSON.stringify(hover))}' role="img" aria-label="Calorías por día">
    ${axes(sc, xs, pts.map(p => p.x))}${bars}
    <line x1="${PL}" x2="${CW - PR}" y1="${sc.y(ref)}" y2="${sc.y(ref)}" class="ref"/><text x="${CW - PR}" y="${sc.y(ref) - 5}" class="ax" text-anchor="end">Meta ${fmt(ref)}</text>
    <line class="cross" y1="${PT}" y2="${CH - PB}" x1="-10" x2="-10"/>
  </svg><div class="tip"></div></div>
  <p class="muted small chart-note">Promedio: <b class="txt">${fmt(avg)} kcal/día</b> · Las barras en ámbar pasan la meta.</p>`;
}
function chartHover(e) {
  const svg = e.target.closest && e.target.closest('svg.chart');
  if (!svg) return;
  const pts = JSON.parse(svg.dataset.pts), r = svg.getBoundingClientRect();
  const x = (e.clientX - r.left) / r.width * CW;
  let best = pts[0];
  pts.forEach(p => { if (Math.abs(p[0] - x) < Math.abs(best[0] - x)) best = p; });
  const cross = $('.cross', svg), hd = $('.hdot', svg), tip = svg.parentElement.querySelector('.tip');
  cross.setAttribute('x1', best[0]); cross.setAttribute('x2', best[0]);
  if (hd) { hd.setAttribute('cx', best[0]); hd.setAttribute('cy', best[1]); }
  tip.textContent = best[2]; tip.style.display = 'block';
  const px = best[0] / CW * r.width, py = best[1] / CH * r.height;
  tip.style.left = Math.min(r.width - tip.offsetWidth - 4, Math.max(4, px - tip.offsetWidth / 2)) + 'px';
  tip.style.top = Math.max(0, py - 40) + 'px';
}
function chartLeave(e) {
  const svg = e.target.closest && e.target.closest('svg.chart');
  if (!svg) return;
  const tip = svg.parentElement.querySelector('.tip'); if (tip) tip.style.display = 'none';
  const cross = $('.cross', svg); cross.setAttribute('x1', -10); cross.setAttribute('x2', -10);
  const hd = $('.hdot', svg); if (hd) { hd.setAttribute('cx', -10); hd.setAttribute('cy', -10); }
}

/* ---------- Diario ---------- */
function dateNav() {
  const t = todayStr();
  return `<div class="date-nav"><button class="btn icon" data-act="date" data-n="-1" aria-label="Día anterior">‹</button>
    <div class="date-l"><b>${S.date === t ? 'Hoy' : S.date === addDays(t, -1) ? 'Ayer' : longDate(S.date)}</b>${S.date === t || S.date === addDays(t, -1) ? `<small>${longDate(S.date)}</small>` : ''}</div>
    <button class="btn icon" data-act="date" data-n="1" ${S.date >= t ? 'disabled' : ''} aria-label="Día siguiente">›</button></div>`;
}
function scale(name, val, labels) {
  return `<div class="scale">${labels.map((l, i) => `<button class="${val === i + 1 ? 'on' : ''}" data-act="set" data-k="${name}" data-v="${i + 1}" title="${i + 1}">${l}</button>`).join('')}</div>`;
}
function diaryView() {
  const d = day(), p = plan(S.date);
  const lastM = D.measures[D.measures.length - 1] || {};
  return `<div class="page-h"><h1>📓 Diario</h1>${dateNav()}</div>
    <div class="grid2">
      <section class="card form">
        <h3>Cuerpo y descanso</h3>
        <div class="row2">
          <label>Peso (${wUnit()})<input class="input" inputmode="decimal" data-input="weight" value="${d.weight ? toDisp(d.weight) : ''}" placeholder="${toDisp(weightOn(S.date))}"></label>
          <label>Horas de sueño<input class="input" inputmode="decimal" data-input="sleep" value="${d.sleep ?? ''}" placeholder="Ej. 7.5"></label>
        </div>
        <div class="bmi-line">IMC: <b>${round(bmiOf(d.weight || weightOn(S.date)), 1)}</b> · ${bmiLabel(bmiOf(d.weight || weightOn(S.date)))} <span class="muted small">(el IMC no distingue músculo de grasa: úsalo como guía junto a la cintura)</span></div>
        <label>Ánimo</label>${scale('mood', d.mood, ['😞', '😕', '😐', '🙂', '😄'])}
        <label>Energía</label>${scale('energy', d.energy, ['1', '2', '3', '4', '5'])}
        <label>Carga / cansancio del cuerpo</label>${scale('load', d.load, ['Fresco', 'Bien', 'Normal', 'Cargado', 'Muy cargado'])}
        <label>Dolor o molestias</label>${scale('pain', d.pain, ['Nada', 'Leve', 'Moderado', 'Fuerte', 'Mucho'])}
        <input class="input" data-input="painWhere" value="${esc(d.painWhere || '')}" placeholder="¿Dónde? (ej. rodilla derecha, espalda baja)">
        <label>Notas del día<textarea class="input" rows="3" data-input="note" placeholder="Cómo te sentiste, qué comiste fuera de lo normal, etc.">${esc(d.note || '')}</textarea></label>
      </section>
      <div class="stack">
        <section class="card">
          <h3>Resumen de ${S.date === todayStr() ? 'hoy' : 'este día'}</h3>
          ${summaryBars(S.date, p)}
          <div class="quick"><button class="btn" data-act="go-food">🍽️ Ver comidas</button><button class="btn" data-act="go" data-v="train">🏋️ Ver entreno</button></div>
        </section>
        ${adjustCard(S.date)}
        <section class="card">
          <div class="card-h"><h3>📏 Medidas corporales</h3><button class="btn sm" data-act="measure-add">+ Anotar</button></div>
          ${D.measures.length ? `<p class="muted small">Última: ${shortDate(lastM.date)}</p><div class="measures">${MEASURES.map(([k, l]) => lastM[k] ? `<div><small>${l}</small><b>${lastM[k]} ${D.measures.unit || 'cm'}</b>${measureDelta(k)}</div>` : '').join('')}</div>`
            : '<p class="muted small">Mide la cintura (a la altura del ombligo) cada 1–2 semanas: es la mejor señal de que bajas grasa.</p>'}
        </section>
      </div>
    </div>`;
}
const MEASURES = [['waist', 'Cintura'], ['chest', 'Pecho'], ['arm', 'Brazo'], ['hip', 'Cadera'], ['thigh', 'Muslo'], ['neck', 'Cuello']];
function measureDelta(k) {
  const m = D.measures.filter(x => x[k]);
  if (m.length < 2) return '';
  const d = round(m[m.length - 1][k] - m[0][k], 1);
  return `<small class="${d < 0 ? 'good' : ''}">${d > 0 ? '+' : ''}${d} desde el inicio</small>`;
}
function summaryBars(s, p) {
  const t = totals(s), d = peekDay(s) || {};
  const bar = (l, v, g, u, cls = '', show = fmt) => {
    const pct = g ? Math.min(100, v / g * 100) : 0;
    return `<div class="sbar"><div class="sbar-l"><span>${l}</span><span><b>${show(v)}</b> / ${show(g)} ${u}</span></div><div class="track"><div class="fill ${cls} ${cls === '' && v > g * 1.05 ? 'over' : ''}" style="width:${pct}%"></div></div></div>`;
  };
  return bar('Calorías', t.kcal, p.kcal, 'kcal') + bar('Proteína', t.p, p.protein, 'g', 'p') + bar('Agua', (d.water || 0) / 1000, p.water, 'L', 'w', v => round(v, 2));
}

/* ---------- Ajuste del entreno según sueño y carga ---------- */
function softReason(s) {
  const d = peekDay(s) || {}, y = peekDay(addDays(s, -1)) || {};
  const r = [];
  if (d.sleep && d.sleep < 6) r.push(`dormiste ${d.sleep} h`);
  if ((d.load || 0) >= 4) r.push('te sientes cargado');
  if (d.energy && d.energy <= 2) r.push('tienes poca energía');
  if ((d.pain || 0) >= 3) r.push(`tienes dolor${d.painWhere ? ' en ' + d.painWhere : ''}`);
  if (y.workout && y.workout.done && y.workout.r === nextRoutineIdx()) r.push('ayer entrenaste lo mismo');
  return r;
}
function adjustCard(s) {
  const r = softReason(s);
  if (!r.length) return `<section class="card ok-card"><b>✅ Listo para entrenar normal</b><p class="muted small">Con buen descanso, entrena con la intensidad del plan.</p></section>`;
  return `<section class="card warn-card"><b>⚠️ Hoy toca entreno suave</b><p class="small">Porque ${r.join(', ')}. En la rutina se quita una serie por ejercicio y conviene dejar 3–4 repeticiones “en reserva”.${(peekDay(s) || {}).pain >= 4 ? ' Con dolor fuerte, mejor descansa o haz solo caminata; si sigue, consúltalo con un médico.' : ''}</p></section>`;
}

/* ---------- Comida ---------- */
const MEALS = [['breakfast', '🍳 Desayuno'], ['lunch', '🍛 Almuerzo'], ['dinner', '🍽️ Cena'], ['snack', '🍎 Meriendas']];
function foodView() {
  const d = day(), p = plan(S.date), t = totals(S.date);
  const waterPct = Math.min(100, (d.water || 0) / (p.water * 1000) * 100);
  return `<div class="page-h"><h1>🍽️ Comida</h1>${dateNav()}</div>
    <section class="card macro-head">
      <div><small class="muted">Calorías</small><b>${fmt(t.kcal)}</b><small>de ${fmt(p.kcal)}</small></div>
      <div><small class="muted">Proteína</small><b>${fmt(t.p)} g</b><small>de ${p.protein} g</small></div>
      <div><small class="muted">Carbos</small><b>${fmt(t.c)} g</b></div>
      <div><small class="muted">Grasa</small><b>${fmt(t.f)} g</b></div>
    </section>
    <div class="grid2">
      <div class="stack">${MEALS.map(([k, l]) => {
        const items = d.foods.map((x, i) => [x, i]).filter(([x]) => x.meal === k);
        const kc = items.reduce((a, [x]) => a + x.kcal, 0);
        return `<section class="card meal"><div class="card-h"><h3>${l} <small class="muted">${kc ? fmt(kc) + ' kcal' : ''}</small></h3><button class="btn sm primary" data-act="food-add" data-meal="${k}">+ Agregar</button></div>
          ${items.length ? `<ul class="food-list">${items.map(([x, i]) => `<li><div><b>${esc(x.name)}</b><small class="muted">${x.g ? fmt(x.g) + ' g · ' : ''}${fmt(x.p)} g proteína</small></div><span>${fmt(x.kcal)} kcal</span><button class="btn icon sm" data-act="food-del" data-i="${i}" aria-label="Quitar">✕</button></li>`).join('')}</ul>` : '<p class="muted small">Nada registrado.</p>'}
        </section>`;
      }).join('')}</div>
      <div class="stack">
        <section class="card">
          <h3>💧 Agua</h3>
          <div class="water"><div class="glass"><div class="glass-fill" style="height:${waterPct}%"></div></div>
            <div><b class="big">${round((d.water || 0) / 1000, 2)} L</b><p class="muted small">Meta: ${p.water} L (${Math.ceil(p.water * 1000 / 250)} vasos de 250 ml)</p>
            <div class="quick"><button class="btn" data-act="water" data-ml="250">+250 ml</button><button class="btn" data-act="water" data-ml="500">+500 ml</button><button class="btn" data-act="water" data-ml="-250">−250</button></div></div></div>
        </section>
        <section class="card tips"><h3>💡 Para la retención de líquidos</h3><ul class="small">
          <li>Llega a tu meta de agua todos los días (aunque suene raro, ayuda a soltar líquido).</li>
          <li>Modera la sal: embutidos, sopitas de sobre, salsas y comida rápida tienen mucha.</li>
          <li>Duerme 7–9 h y come vegetales, guineo, aguacate y habichuelas (potasio).</li>
          <li>Si la hinchazón es muy marcada o de repente, consúltalo con un médico.</li></ul></section>
      </div>
    </div>`;
}
function foodModal() {
  const F = S.food;
  const tabs = [['search', '🔎 Buscar'], ['barcode', '▥ Código'], ['photo', '📷 Foto IA'], ['quick', '⭐ Rápido'], ['manual', '✍️ Manual']];
  let body = '';
  if (F.sel) body = portionPanel();
  else if (F.tab === 'search') body = `<form class="search-row" id="food-search"><input class="input" name="q" value="${esc(F.q)}" placeholder="Ej. arroz, pollo, avena, yogur…" autofocus><button class="btn primary">Buscar</button></form>
      ${F.loading ? '<p class="muted">Buscando…</p>' : ''}${F.error ? `<p class="err-msg">${esc(F.error)}</p>` : ''}
      ${resultsList(F.results)}
      ${F.q && !F.loading ? '' : '<p class="muted small">Primero busco en la lista de comidas comunes (sin internet) y luego en Open Food Facts y USDA.</p>'}`;
  else if (F.tab === 'barcode') body = `<p class="muted small">Toma una foto del código de barras del empaque o escribe los números.</p>
      ${'BarcodeDetector' in window ? `<label class="btn primary lg">📷 Escanear con la cámara<input type="file" accept="image/*" capture="environment" class="hidden" data-input="barcode-photo"></label>` : '<p class="muted small">En este dispositivo no se puede leer el código desde la cámara: escribe los números.</p>'}
      <form class="search-row" id="barcode-form"><input class="input" name="code" inputmode="numeric" placeholder="Ej. 7501055300075" value="${esc(F.code || '')}"><button class="btn">Buscar</button></form>
      ${F.loading ? '<p class="muted">Buscando…</p>' : ''}${F.error ? `<p class="err-msg">${esc(F.error)}</p>` : ''}`;
  else if (F.tab === 'photo') body = photoAiPanel();
  else if (F.tab === 'quick') {
    body = `<h4>⭐ Favoritas</h4>${D.favorites.length ? resultsList(D.favorites) : '<p class="muted small">Marca con ⭐ las comidas que repites.</p>'}
      <h4>🕑 Recientes</h4>${D.recents.length ? resultsList(D.recents) : '<p class="muted small">Aquí aparecen las últimas que registraste.</p>'}`;
  } else body = `<form class="form" id="manual-form">
      <label>Nombre<input class="input" name="name" required placeholder="Ej. Batido casero"></label>
      <div class="row2"><label>Calorías<input class="input" name="kcal" inputmode="numeric" required></label><label>Proteína (g)<input class="input" name="p" inputmode="decimal" value="0"></label></div>
      <div class="row2"><label>Carbohidratos (g)<input class="input" name="c" inputmode="decimal" value="0"></label><label>Grasa (g)<input class="input" name="f" inputmode="decimal" value="0"></label></div>
      <button class="btn primary">Agregar</button></form>`;
  return `${modalHead(`Agregar a ${MEALS.find(m => m[0] === F.meal)[1]}`)}
    ${F.sel ? '' : `<div class="tabs">${tabs.map(([k, l]) => `<button class="${F.tab === k ? 'on' : ''}" data-act="food-tab" data-t="${k}">${l}</button>`).join('')}</div>`}
    <div class="food-body">${body}</div>`;
}
function resultsList(list) {
  if (!list || !list.length) return '';
  const favs = new Set(D.favorites.map(f => f.name));
  return `<ul class="results">${list.map((x, i) => `<li><button class="res" data-act="food-pick" data-i="${i}" data-list="${list === D.favorites ? 'fav' : list === D.recents ? 'rec' : 'res'}">
      <div><b>${esc(x.name)}</b><small class="muted">${x.fixed ? `${fmt(x.kcal)} kcal · ${fmt(x.p)} g prot. (porción guardada)` : `${fmt(x.kcal)} kcal / 100 g · ${round(x.p, 1)} g prot.`} · ${esc(x.src || '')}</small></div></button>
      <button class="star ${favs.has(x.name) ? 'on' : ''}" data-act="fav" data-i="${i}" data-list="${list === D.favorites ? 'fav' : list === D.recents ? 'rec' : 'res'}" aria-label="Favorita">★</button></li>`).join('')}</ul>`;
}
function portionPanel() {
  const x = S.food.sel;
  if (x.fixed) {
    return `<div class="portion"><h3>${esc(x.name)}</h3><p class="muted">${fmt(x.kcal)} kcal · ${fmt(x.p)} g proteína</p>
      <label>Cantidad de porciones<input class="input" id="por-n" inputmode="decimal" value="1"></label>
      <div class="modal-f"><button class="btn" data-act="food-back">‹ Volver</button><button class="btn primary" data-act="food-confirm">Agregar</button></div></div>`;
  }
  const g = S.food.grams ?? x.portion ?? 100, k = g / 100;
  return `<div class="portion"><h3>${esc(x.name)}</h3><p class="muted small">${esc(x.src || '')} · por 100 g: ${fmt(x.kcal)} kcal, ${round(x.p, 1)} g proteína</p>
    <label>Cantidad (gramos)<input class="input" id="por-g" inputmode="decimal" value="${round(g, 0)}" data-input="grams"></label>
    <div class="chips">${x.portion && x.portion !== 100 ? `<button class="chip" data-act="grams" data-g="${x.portion / 2}">½ ${esc(x.portionName || 'porción')}</button><button class="chip" data-act="grams" data-g="${x.portion}">1 ${esc(x.portionName || 'porción')}</button><button class="chip" data-act="grams" data-g="${x.portion * 2}">2×</button>` : ''}<button class="chip" data-act="grams" data-g="100">100 g</button></div>
    <div class="por-total" id="por-total"><b>${fmt(x.kcal * k)} kcal</b> · ${round(x.p * k, 1)} g prot · ${round(x.c * k, 1)} g carb · ${round(x.f * k, 1)} g grasa</div>
    <div class="modal-f"><button class="btn" data-act="food-back">‹ Volver</button><button class="btn primary" data-act="food-confirm">Agregar</button></div></div>`;
}
function addFoodEntry(entry) {
  day().foods.push({ id: uid(), meal: S.food.meal, ...entry, kcal: Math.round(entry.kcal), p: round(entry.p, 1), c: round(entry.c, 1), f: round(entry.f, 1) });
  save();
}
function pushRecent(item) {
  D.recents = [item, ...D.recents.filter(r => r.name !== item.name)].slice(0, 20);
}
async function searchFoods(q) {
  const F = S.food;
  const norm = s => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  const nq = norm(q);
  F.results = LOCAL_FOODS.filter(f => norm(f[0]).includes(nq)).map(([name, kcal, p, c, f, portion, portionName]) => ({ name, kcal, p, c, f, portion, portionName, src: 'Comidas comunes' }));
  F.loading = true; F.error = ''; refreshModal();
  const [off, usda] = await Promise.allSettled([FOOD_API.searchOFF(q), FOOD_API.searchUSDA(q, D.settings.usdaKey)]);
  if (S.food !== F) return;
  if (off.status === 'fulfilled') F.results.push(...off.value.slice(0, 10));
  if (usda.status === 'fulfilled') F.results.push(...usda.value.slice(0, 8));
  if (!F.results.length) F.error = off.status === 'rejected' && usda.status === 'rejected' ? 'Sin conexión con las bases de datos. Prueba la pestaña “Manual”.' : 'No encontré nada. Prueba con otra palabra (USDA busca en inglés: “chicken breast”).';
  F.loading = false; refreshModal();
}
async function lookupBarcode(code) {
  const F = S.food;
  F.code = code; F.loading = true; F.error = ''; refreshModal();
  try {
    const item = await FOOD_API.byBarcode(code);
    if (!item) F.error = 'Ese código no está en Open Food Facts. Búscalo por nombre o agrégalo manual.';
    else { F.sel = item; F.grams = item.portion; }
  } catch (e) { F.error = e.message; }
  F.loading = false; refreshModal();
}
async function scanBarcode(file) {
  try {
    const det = new BarcodeDetector({ formats: ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128'] });
    const bmp = await createImageBitmap(file);
    const codes = await det.detect(bmp);
    if (!codes.length) { S.food.error = 'No pude leer el código. Acércate más, con buena luz, o escribe los números.'; refreshModal(); return; }
    lookupBarcode(codes[0].rawValue);
  } catch { S.food.error = 'No se pudo leer la imagen. Escribe los números del código.'; refreshModal(); }
}

/* ---------- Foto del plato → IA (Claude) ---------- */
const AI_MODELS = [['claude-opus-5-5', 'Claude Opus 5.5 (más preciso)'], ['claude-haiku-5-5', 'Claude Haiku 5.5 (más barato)']];
function photoAiPanel() {
  const F = S.food, key = localStorage.getItem(K_AI_KEY);
  if (!key) return `<p>Para estimar calorías desde una foto, la app usa la IA de Claude con <b>tu propia llave</b> de Anthropic.</p>
    <ol class="small muted"><li>Crea una cuenta en <a href="https://console.anthropic.com" target="_blank" rel="noopener">console.anthropic.com</a> y agrega crédito (cada foto cuesta aprox. 1 centavo de dólar).</li><li>Crea una API key y pégala en <b>Ajustes → Foto con IA</b>.</li></ol>
    <button class="btn primary" data-act="go-settings-ai">Ir a Ajustes</button>`;
  if (F.ai && F.ai.items) {
    return `<p class="muted small">Estimación de la IA (aproximada). Corrige los gramos si sabes la porción.</p>
      <ul class="ai-items">${F.ai.items.map((it, i) => `<li><label class="chk"><input type="checkbox" data-ai-i="${i}" checked> <b>${esc(it.name)}</b></label>
        <div class="row3"><label><small>Gramos</small><input class="input" data-ai-g="${i}" inputmode="numeric" value="${Math.round(it.grams)}"></label><div><small>kcal</small><b id="ai-k-${i}">${fmt(it.kcal)}</b></div><div><small>Proteína</small><b id="ai-p-${i}">${round(it.protein_g, 1)} g</b></div></div></li>`).join('')}</ul>
      ${F.ai.note ? `<p class="muted small">💬 ${esc(F.ai.note)}</p>` : ''}
      <div class="modal-f"><button class="btn" data-act="ai-reset">Otra foto</button><button class="btn primary" data-act="ai-add">Agregar seleccionados</button></div>`;
  }
  return `<p class="muted small">Toma una foto del plato desde arriba, con todo a la vista. La IA estima qué es y cuántas calorías tiene (es aproximado: para porciones exactas, busca por nombre o código).</p>
    <label class="btn primary lg">📷 Tomar o elegir foto<input type="file" accept="image/*" capture="environment" class="hidden" data-input="food-photo"></label>
    ${F.preview ? `<img class="ai-prev" src="${F.preview}" alt="Foto del plato">` : ''}
    ${F.loading ? '<p class="muted">🤖 Analizando el plato…</p>' : ''}${F.error ? `<p class="err-msg">${esc(F.error)}</p>` : ''}`;
}
async function analyzeFoodPhoto(file) {
  const F = S.food;
  F.error = ''; F.loading = true;
  try { F.preview = await fileToJpeg(file, 1024, 0.82); } catch (e) { F.error = e.message; F.loading = false; refreshModal(); return; }
  refreshModal();
  const model = D.settings.aiModel || 'claude-opus-5-5';
  const schema = {
    type: 'object', additionalProperties: false, required: ['items', 'note'],
    properties: {
      items: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['name', 'grams', 'kcal', 'protein_g', 'carbs_g', 'fat_g'],
        properties: { name: { type: 'string' }, grams: { type: 'number' }, kcal: { type: 'number' }, protein_g: { type: 'number' }, carbs_g: { type: 'number' }, fat_g: { type: 'number' } } } },
      note: { type: 'string' },
    },
  };
  const body = {
    model, max_tokens: 4000,
    output_config: { effort: 'low', format: { type: 'json_schema', schema } },
    messages: [{ role: 'user', content: [
      { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: F.preview.split(',')[1] } },
      { type: 'text', text: 'Eres un nutricionista. Identifica cada alimento visible en esta foto (puede ser comida dominicana o latina), estima los gramos de la porción servida y sus calorías, proteína, carbohidratos y grasa para ESA porción. Responde en español. En "note" da una frase corta con la confianza de la estimación o qué no se ve bien (aceite, salsas). Si no hay comida en la foto, devuelve items vacío y explícalo en note.' },
    ] }],
  };
  const headers = {
    'content-type': 'application/json', 'x-api-key': localStorage.getItem(K_AI_KEY), 'anthropic-version': '2023-06-01',
    'anthropic-dangerous-direct-browser-access': 'true',
  };
  if (model === 'claude-opus-5-5') { headers['anthropic-beta'] = 'server-side-fallback-2026-07-01'; body.fallbacks = 'default'; }
  try {
    const r = await fetch('https://api.anthropic.com/v1/messages', { method: 'POST', headers, body: JSON.stringify(body) });
    const j = await r.json();
    if (!r.ok) {
      const m = j.error && j.error.message || 'Error ' + r.status;
      throw new Error(r.status === 401 ? 'La llave de Anthropic no es válida (revísala en Ajustes)' : r.status === 429 ? 'Demasiadas solicitudes, espera un momento' : /credit/i.test(m) ? 'Tu cuenta de Anthropic no tiene crédito' : m);
    }
    if (j.stop_reason === 'refusal') throw new Error('La IA no pudo analizar esta foto. Prueba con otra o búscalo por nombre.');
    const txt = (j.content || []).find(b => b.type === 'text');
    const out = JSON.parse(txt.text);
    if (!out.items.length) throw new Error(out.note || 'No se reconoció comida en la foto');
    F.ai = out;
  } catch (e) { F.error = e.message || 'No se pudo analizar la foto'; }
  F.loading = false; refreshModal();
}

/* ---------- Entrenamiento ---------- */
function nextRoutineIdx() {
  const done = Object.keys(D.days).filter(k => k < todayStr() && D.days[k].workout && D.days[k].workout.done).sort();
  if (!done.length) return 0;
  return (D.days[done[done.length - 1]].workout.r + 1) % ROUTINE.length;
}
function lastSets(exId, before) {
  const ks = Object.keys(D.days).filter(k => k < before).sort().reverse();
  for (const k of ks) {
    const w = D.days[k].workout;
    const sets = w && w.sets && w.sets[exId];
    if (sets && sets.some(s => s.ok)) return { date: k, sets: sets.filter(s => s.ok) };
  }
  return null;
}
function trainView() {
  const d = day(), w = d.workout;
  const r = S.routine ?? (w ? w.r : nextRoutineIdx());
  const place = S.place || (w && w.place) || D.settings.place;
  const R = ROUTINE[r], list = R[place];
  const soft = softReason(S.date).length > 0;
  return `<div class="page-h"><h1>🏋️ Entrenamiento</h1>${dateNav()}</div>
    <div class="routine-pick">${ROUTINE.map((x, i) => `<button class="${i === r ? 'on' : ''}" data-act="routine" data-r="${i}"><span>${x.icon}</span><b>Día ${i + 1}</b><small>${esc(x.name)}</small></button>`).join('')}</div>
    <div class="train-bar">
      <div class="seg"><button class="${place === 'gym' ? 'on' : ''}" data-act="place" data-p="gym">🏢 Gimnasio</button><button class="${place === 'home' ? 'on' : ''}" data-act="place" data-p="home">🏠 Casa</button></div>
      ${w && w.done && w.r === r ? '<span class="badge ok">✅ Completado</span>' : ''}
    </div>
    ${soft ? adjustCard(S.date) : ''}
    <p class="muted small">Calienta 5–10 min (caminata o movilidad) antes de empezar. Pon el peso con el que llegues a las repeticiones con buena técnica; cuando las completes fácil en todas las series, sube un poco.</p>
    <div class="ex-list">${list.map(([id, sets, reps, rest], i) => exerciseCard(id, soft && sets > 2 ? sets - 1 : sets, reps, rest, i, r, place)).join('')}</div>
    <div class="center" style="margin:18px 0 90px">${w && w.done && w.r === r
      ? '<button class="btn" data-act="workout-undo">Marcar como no completado</button>'
      : '<button class="btn primary lg" data-act="workout-done">✅ Terminar entreno</button>'}</div>`;
}
function exerciseCard(id, sets, reps, rest, i, r, place) {
  const ex = EXERCISES[id], d = day(), w = d.workout && d.workout.r === r ? d.workout : null;
  const cur = (w && w.sets && w.sets[id]) || [];
  const last = lastSets(id, S.date);
  const isTime = ex.t === 'time' || /min|s$/.test(reps);
  const open = S.openEx[id];
  const [a, b] = EX_IMG(ex.img);
  return `<section class="card ex">
    <div class="ex-top">
      <button class="ex-img" data-act="ex-toggle" data-id="${id}" aria-label="Ver cómo se hace ${esc(ex.n)}"><img src="${a}" alt="${esc(ex.n)} (inicio)" loading="lazy"><img src="${b}" alt="" loading="lazy" class="b"></button>
      <div class="ex-info"><small class="muted">${i + 1}. ${esc(ex.m)}</small><h3>${esc(ex.n)}</h3>
        <div class="ex-meta"><span class="badge">${sets} × ${esc(reps)}</span>${rest ? `<span class="badge">Descanso ${rest} s</span>` : ''}</div>
        ${last && !isTime ? `<small class="muted">Última vez (${shortDate(last.date)}): ${last.sets.map(s => `${s.w || 0}×${s.r || '?'}`).join(', ')}</small>` : ''}
        <button class="link small" data-act="ex-toggle" data-id="${id}">${open ? 'Ocultar pasos' : 'Ver cómo se hace'}</button></div>
    </div>
    ${open ? `<ol class="steps">${ex.steps.map(s => `<li>${esc(s)}</li>`).join('')}</ol>` : ''}
    <div class="sets">${Array.from({ length: sets }, (_, k) => {
      const s = cur[k] || {};
      return `<div class="set ${s.ok ? 'ok' : ''}"><span class="n">${k + 1}</span>
        ${isTime ? `<span class="muted small">${esc(reps)}</span>` : `<input class="input" inputmode="decimal" placeholder="${last && last.sets[k] ? last.sets[k].w || '' : wUnit()}" value="${s.w ?? ''}" data-set="${id}|${k}|w" aria-label="Peso serie ${k + 1}"><small>${wUnit()}</small>
        <input class="input" inputmode="numeric" placeholder="${esc(String(reps).split('-')[0].replace(/\D/g, '') || 'reps')}" value="${s.r ?? ''}" data-set="${id}|${k}|r" aria-label="Repeticiones serie ${k + 1}"><small>reps</small>`}
        <button class="chk-btn ${s.ok ? 'on' : ''}" data-act="set-ok" data-id="${id}" data-k="${k}" data-rest="${rest}" data-r="${r}" data-place="${place}" aria-label="Serie hecha">✓</button></div>`;
    }).join('')}</div>
  </section>`;
}
function ensureWorkout(r, place) {
  const d = day();
  if (!d.workout || d.workout.r !== r) d.workout = { r, place, sets: {}, done: false };
  d.workout.place = place;
  return d.workout;
}
/* Temporizador de descanso */
let restTimer = null;
function startRest(sec) {
  clearInterval(restTimer);
  if (!sec) return;
  let left = sec;
  const el = $('#rest') || Object.assign(document.createElement('div'), { id: 'rest' });
  document.body.appendChild(el);
  const draw = () => { el.innerHTML = `<span>⏱️ Descanso</span><b>${Math.floor(left / 60)}:${pad(left % 60)}</b><button data-act="rest-stop" aria-label="Cerrar">✕</button>`; };
  draw();
  restTimer = setInterval(() => {
    left--; draw();
    if (left <= 0) {
      clearInterval(restTimer); el.innerHTML = '<span>💪 ¡A la siguiente serie!</span>'; beep();
      if (navigator.vibrate) navigator.vibrate([200, 100, 200]);
      setTimeout(() => el.remove(), 3000);
    }
  }, 1000);
}
function beep() {
  try {
    const c = new (window.AudioContext || window.webkitAudioContext)(), o = c.createOscillator(), g = c.createGain();
    o.connect(g); g.connect(c.destination); o.frequency.value = 880; g.gain.value = 0.15;
    o.start(); o.stop(c.currentTime + 0.35);
  } catch { /* sin sonido */ }
}

/* ---------- Progreso: fotos y medidas ---------- */
function progressView() {
  const ph = [...D.photos].sort((a, b) => b.date.localeCompare(a.date));
  return `<div class="page-h"><h1>📸 Progreso</h1></div>
    <section class="card">
      <div class="card-h"><h3>Fotos de progreso</h3><label class="btn primary sm">+ Agregar foto<input type="file" accept="image/*" capture="user" class="hidden" data-input="progress-photo"></label></div>
      <p class="muted small">Tómalas cada 2 semanas, con la misma luz, ropa y pose (frente, lado y espalda). Toca dos fotos para compararlas.</p>
      ${S.compare.length === 2 ? `<div class="center"><button class="btn primary" data-act="compare">🔍 Comparar antes / después</button> <button class="btn" data-act="compare-clear">Quitar selección</button></div>` : S.compare.length ? '<p class="small center">Elige una foto más para comparar.</p>' : ''}
      ${ph.length ? `<div class="photos">${ph.map(p => `<div class="ph ${S.compare.includes(p.id) ? 'sel' : ''}"><button data-act="photo-sel" data-id="${p.id}"><img data-photo="${p.id}" alt="Foto del ${shortDate(p.date)}"></button>
        <div class="ph-cap"><span>${shortDate(p.date)} · ${esc(p.pose)}${p.kg ? ` · ${toDisp(p.kg)} ${wUnit()}` : ''}</span><button class="link" data-act="photo-del" data-id="${p.id}" aria-label="Borrar foto">🗑️</button></div></div>`).join('')}</div>`
        : '<p class="muted">Todavía no tienes fotos.</p>'}
    </section>
    <section class="card">
      <div class="card-h"><h3>📏 Medidas</h3><button class="btn sm" data-act="measure-add">+ Anotar</button></div>
      ${D.measures.length ? `<div class="table-wrap"><table class="tbl"><thead><tr><th>Fecha</th>${MEASURES.map(m => `<th>${m[1]}</th>`).join('')}<th></th></tr></thead><tbody>
        ${[...D.measures].reverse().map(m => `<tr><td>${shortDate(m.date)}</td>${MEASURES.map(([k]) => `<td>${m[k] || '—'}</td>`).join('')}<td><button class="link" data-act="measure-del" data-id="${m.id}" aria-label="Borrar">✕</button></td></tr>`).join('')}</tbody></table></div>
        <p class="muted small">Medidas en centímetros.</p>` : '<p class="muted small">Sin medidas todavía.</p>'}
    </section>
    <section class="card">
      <h3>Historial de peso</h3>
      ${weightTable()}
    </section>`;
}
function weightTable() {
  const ks = Object.keys(D.days).filter(k => D.days[k].weight).sort().reverse().slice(0, 30);
  if (!ks.length) return '<p class="muted small">Sin pesos registrados.</p>';
  return `<div class="table-wrap"><table class="tbl"><thead><tr><th>Fecha</th><th>Peso (${wUnit()})</th><th>IMC</th></tr></thead><tbody>
    ${ks.map(k => `<tr><td>${shortDate(k)}</td><td>${toDisp(D.days[k].weight)}</td><td>${round(bmiOf(D.days[k].weight), 1)}</td></tr>`).join('')}</tbody></table></div>`;
}
async function addProgressPhoto(file) {
  let data;
  try { data = await fileToJpeg(file, 1000, 0.8); } catch (e) { toast(e.message, 'err'); return; }
  openModal(`${modalHead('Nueva foto de progreso')}
    <img class="ai-prev" src="${data}" alt="">
    <form class="form" id="photo-form"><div class="row2">
      <label>Fecha<input class="input" type="date" name="date" value="${todayStr()}" max="${todayStr()}"></label>
      <label>Pose<select class="input" name="pose"><option>Frente</option><option>Lado</option><option>Espalda</option><option>Otra</option></select></label></div>
      <div class="modal-f"><button type="button" class="btn" data-act="modal-close">Cancelar</button><button class="btn primary">Guardar</button></div></form>`);
  $('#photo-form').addEventListener('submit', async e => {
    e.preventDefault();
    const f = e.target, id = uid();
    await PDB.put(id, data); photoCache[id] = data;
    D.photos.push({ id, date: f.date.value, pose: f.pose.value, kg: weightOn(f.date.value) });
    save(); closeModal(); render(); toast('Foto guardada 📸', 'ok');
  });
}
async function compareModal() {
  const [a, b] = S.compare.map(id => D.photos.find(p => p.id === id)).sort((x, y) => x.date.localeCompare(y.date));
  const [ua, ub] = await Promise.all([photoUrl(a.id), photoUrl(b.id)]);
  openModal(`${modalHead('Antes / después')}
    <div class="cmp"><img src="${ub}" alt="Después"><div class="cmp-top" id="cmp-top"><img src="${ua}" alt="Antes"></div><div class="cmp-line" id="cmp-line"></div></div>
    <input type="range" min="0" max="100" value="50" class="cmp-range" data-input="cmp" aria-label="Deslizar para comparar">
    <div class="cmp-cap"><span>⬅️ Antes: ${shortDate(a.date)}${a.kg ? ' · ' + toDisp(a.kg) + ' ' + wUnit() : ''}</span><span>Después: ${shortDate(b.date)}${b.kg ? ' · ' + toDisp(b.kg) + ' ' + wUnit() : ''} ➡️</span></div>
    <div class="cmp-side"><img src="${ua}" alt="Antes"><img src="${ub}" alt="Después"></div>`, 'wide');
}
function measureModal() {
  const last = D.measures[D.measures.length - 1] || {};
  openModal(`${modalHead('📏 Anotar medidas (cm)')}
    <form class="form" id="measure-form">
      <label>Fecha<input class="input" type="date" name="date" value="${S.date}" max="${todayStr()}"></label>
      <div class="row2">${MEASURES.map(([k, l]) => `<label>${l}<input class="input" name="${k}" inputmode="decimal" placeholder="${last[k] || ''}"></label>`).join('')}</div>
      <p class="muted small">Cintura: a la altura del ombligo, sin apretar. Brazo y muslo: en la parte más ancha.</p>
      <div class="modal-f"><button type="button" class="btn" data-act="modal-close">Cancelar</button><button class="btn primary">Guardar</button></div></form>`);
  $('#measure-form').addEventListener('submit', e => {
    e.preventDefault();
    const f = e.target, m = { id: uid(), date: f.date.value };
    MEASURES.forEach(([k]) => { const v = parseFloat(String(f[k].value).replace(',', '.')); if (v > 0) m[k] = v; });
    if (Object.keys(m).length <= 2) return toast('Escribe al menos una medida', 'err');
    D.measures.push(m); D.measures.sort((a, b) => a.date.localeCompare(b.date));
    save(); closeModal(); render(); toast('Medidas guardadas', 'ok');
  });
}

/* ---------- Recordatorios ---------- */
function remindersView() {
  const perm = 'Notification' in window ? Notification.permission : 'unsupported';
  return `<div class="page-h"><h1>⏰ Recordatorios</h1></div>
    <section class="card">
      <h3>Cómo funcionan</h3>
      <p class="small">${DESK ? 'En la laptop, los avisos salen mientras la app está abierta (aunque esté minimizada).' : 'En el teléfono, las notificaciones de la app salen mientras está abierta o en segundo plano reciente. Para que suenen <b>siempre</b>, aunque la app esté cerrada, agrégalos al calendario del teléfono (botón de abajo): quedan como alarmas diarias.'}</p>
      <div class="quick">
        ${perm === 'granted' ? '<span class="badge ok">🔔 Notificaciones activadas</span>' : perm === 'unsupported' ? '<span class="badge">Este navegador no permite notificaciones</span>' : `<button class="btn primary" data-act="notif-perm">🔔 Activar notificaciones</button>`}
        <button class="btn" data-act="ics">📅 Agregar al calendario del teléfono (.ics)</button>
        <button class="btn" data-act="notif-test">Probar un aviso</button>
      </div>
      ${perm === 'denied' ? '<p class="err-msg small">Las notificaciones están bloqueadas: actívalas en los permisos del navegador o de la app.</p>' : ''}
    </section>
    <section class="card"><ul class="rem-list">${D.reminders.map((r, i) => `<li>
      <label class="switch"><input type="checkbox" data-input="rem-on" data-i="${i}" ${r.on ? 'checked' : ''}><span></span></label>
      <div class="rem-l"><b>${r.icon} ${esc(r.label)}</b>${r.weekdays ? '<small class="muted">Lunes a viernes</small>' : '<small class="muted">Todos los días</small>'}</div>
      <input class="input rem-times" data-input="rem-times" data-i="${i}" value="${esc(r.times.join(', '))}" aria-label="Horas de ${esc(r.label)}"></li>`).join('')}</ul>
      <p class="muted small">Escribe las horas en formato 24 h separadas por coma (ej. 09:00, 13:30).</p></section>`;
}
function firedKey(r, t) { return `${todayStr()}|${r.id}|${t}`; }
async function notify(title, body) {
  toast(`${title} — ${body}`, 'ok');
  if (!('Notification' in window) || Notification.permission !== 'granted') return;
  try {
    const reg = navigator.serviceWorker && await navigator.serviceWorker.getRegistration();
    if (reg) reg.showNotification(title, { body, icon: 'assets/icon-192.png', badge: 'assets/icon-192.png', tag: title });
    else new Notification(title, { body, icon: 'assets/icon-192.png' });
  } catch { /* el toast ya se mostró */ }
}
const REM_TEXT = {
  water: 'Un vaso de agua 💧', breakfast: 'Registra tu desayuno en LENIN Fit', lunch: 'Hora del almuerzo: anótalo', dinner: 'Cena ligera y anótala',
  weigh: 'Pésate en ayunas y anótalo', train: 'Hoy toca entrenar 💪', sleep: 'Apaga pantallas: dormir bien ayuda a bajar grasa',
};
function checkReminders() {
  if (!D.profile) return;
  const now = new Date(), hm = `${pad(now.getHours())}:${pad(now.getMinutes())}`, wd = now.getDay();
  let fired; try { fired = JSON.parse(localStorage.getItem(K_FIRED)) || {}; } catch { fired = {}; }
  const today = todayStr();
  Object.keys(fired).forEach(k => { if (!k.startsWith(today)) delete fired[k]; });
  D.reminders.forEach(r => {
    if (!r.on || (r.weekdays && (wd === 0 || wd === 6))) return;
    r.times.forEach(t => {
      const k = firedKey(r, t);
      if (t === hm && !fired[k]) {
        fired[k] = 1;
        if (r.id === 'water') { const d = peekDay(today); if (d && d.water >= plan().water * 1000) return; }
        if (r.id === 'train') { const d = peekDay(today); if (d && d.workout && d.workout.done) return; }
        notify(`${r.icon} ${r.label}`, REM_TEXT[r.id] || 'LENIN Fit');
      }
    });
  });
  localStorage.setItem(K_FIRED, JSON.stringify(fired));
}
function downloadIcs() {
  const t = todayStr().replace(/-/g, ''), stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//LENIN Fit//ES', 'CALSCALE:GREGORIAN'];
  D.reminders.filter(r => r.on).forEach(r => r.times.forEach(time => {
    const [h, m] = time.split(':');
    lines.push('BEGIN:VEVENT', `UID:lenin-fit-${r.id}-${h}${m}@leninfit`, `DTSTAMP:${stamp}`, `DTSTART:${t}T${h}${m}00`, 'DURATION:PT5M',
      `RRULE:FREQ=${r.weekdays ? 'WEEKLY;BYDAY=MO,TU,WE,TH,FR' : 'DAILY'}`, `SUMMARY:${r.icon} ${r.label}`, `DESCRIPTION:${REM_TEXT[r.id] || 'LENIN Fit'}`,
      'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${r.label}`, 'TRIGGER:PT0M', 'END:VALARM', 'END:VEVENT');
  }));
  lines.push('END:VCALENDAR');
  downloadFile('LENIN-Fit-recordatorios.ics', lines.join('\r\n'), 'text/calendar');
  openModal(`${modalHead('📅 Archivo de calendario listo')}
    <p>Se descargó <b>LENIN-Fit-recordatorios.ics</b>. Para tenerlos como alarmas en el teléfono:</p>
    <ul class="small"><li><b>Android:</b> abre el archivo desde Descargas y elige tu app de Calendario. Si usas Google Calendar y no lo abre, entra en <b>calendar.google.com</b> desde la laptop → ⚙️ Configuración → Importar y elige el archivo.</li>
    <li><b>iPhone:</b> ábrelo y toca “Añadir todo”.</li></ul>
    <p class="muted small">Consejo: crea primero un calendario nuevo llamado “LENIN Fit” para poder borrarlos todos de una vez si cambias las horas.</p>
    <div class="modal-f"><button class="btn primary" data-act="modal-close">Entendido</button></div>`);
}
function downloadFile(name, text, type) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}

/* ---------- Ajustes ---------- */
function moreView() {
  return `<div class="page-h"><h1>Más</h1></div><div class="more-grid">
    ${NAV.filter(n => ['progress', 'reminders', 'settings'].includes(n[0])).map(([k, i, l]) => `<button class="card more-btn" data-act="go" data-v="${k}"><span>${i}</span>${l}</button>`).join('')}</div>
    <p class="center"><button class="sync-status link" data-act="${SYNC.status === 'auth' ? 'gd-reconnect' : 'go'}" data-v="settings">${syncStatusText()}</button></p>`;
}
function settingsView() {
  const p = P(), pl = plan(), hasKey = !!localStorage.getItem(K_AI_KEY);
  return `<div class="page-h"><h1>⚙️ Ajustes</h1></div>
    <div class="grid2">
    <section class="card">
      <h3>🎯 Tu plan de calorías</h3>
      <table class="tbl plan-tbl"><tbody>
        <tr><td>Metabolismo en reposo (Mifflin-St Jeor)</td><td>${fmt(pl.bmr)} kcal</td></tr>
        <tr><td>Gasto diario estimado (× ${p.activity})</td><td>${fmt(pl.tdee)} kcal</td></tr>
        <tr><td><b>Meta diaria</b></td><td><b>${fmt(pl.kcal)} kcal</b></td></tr>
        <tr><td>Proteína (${p.proteinPerKg} g por kg)</td><td>${pl.protein} g</td></tr>
        <tr><td>Agua (35 ml por kg)</td><td>${pl.water} L</td></tr>
        <tr><td>Ritmo esperado</td><td>${pl.weeklyLb > 0 ? `~${pl.weeklyLb} lb menos por semana` : pl.weeklyLb < 0 ? `~${-pl.weeklyLb} lb más por semana` : 'Mantener'}</td></tr>
      </tbody></table>
      <p class="muted small">Se recalcula sola cada vez que anotas un peso nuevo. Si en 2–3 semanas no bajas, sube el déficit 100–200 kcal o la actividad; si bajas más de 1% del peso por semana, come un poco más.</p>
    </section>
    <section class="card">
      <h3>👤 Perfil</h3>
      <form class="form" id="profile-form">
        <label>Nombre<input class="input" name="name" value="${esc(p.name)}"></label>
        <div class="row2"><label>Sexo<select class="input" name="sex"><option value="m" ${p.sex === 'm' ? 'selected' : ''}>Hombre</option><option value="f" ${p.sex === 'f' ? 'selected' : ''}>Mujer</option></select></label>
          <label>Nacimiento<input class="input" type="date" name="birth" value="${p.birth}"></label></div>
        <div class="row2"><label>Estatura (m)<input class="input" name="height" inputmode="decimal" value="${p.heightCm / 100}"></label>
          <label>Peso meta (${wUnit()})<input class="input" name="goal" inputmode="decimal" value="${p.goalKg ? toDisp(p.goalKg) : ''}"></label></div>
        <label>Actividad<select class="input" name="activity">${ACTIVITY.map(([v, l]) => `<option value="${v}" ${v === p.activity ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
        <div class="row2"><label>Déficit diario (kcal)<input class="input" name="deficit" inputmode="numeric" value="${p.deficit}"></label>
          <label>Proteína (g por kg)<input class="input" name="protein" inputmode="decimal" value="${p.proteinPerKg}"></label></div>
        <div class="row2"><label>Unidad de peso<select class="input" name="units"><option value="lb" ${wUnit() === 'lb' ? 'selected' : ''}>Libras (lb)</option><option value="kg" ${wUnit() === 'kg' ? 'selected' : ''}>Kilos (kg)</option></select></label>
          <label>Entreno por defecto<select class="input" name="place"><option value="gym" ${D.settings.place === 'gym' ? 'selected' : ''}>Gimnasio</option><option value="home" ${D.settings.place === 'home' ? 'selected' : ''}>Casa</option></select></label></div>
        <p class="muted small">Déficit: 500 = bajar ~1 lb/semana. Usa un número negativo (ej. −250) para ganar músculo.</p>
        <button class="btn primary">Guardar perfil</button>
      </form>
    </section>
    <section class="card">
      <h3>☁️ Guardado en la nube (Google Drive)</h3>
      ${syncBlock()}
    </section>
    <section class="card" id="ai-settings">
      <h3>📷 Foto con IA</h3>
      <p class="muted small">Para estimar calorías desde una foto se usa Claude (Anthropic) con tu propia llave. La llave se guarda solo en este dispositivo y no se sube a Drive.</p>
      <form class="form" id="ai-form">
        <label>API key de Anthropic<input class="input" name="key" type="password" autocomplete="off" placeholder="${hasKey ? '•••••••• (guardada)' : 'sk-ant-…'}"></label>
        <label>Modelo<select class="input" name="model">${AI_MODELS.map(([v, l]) => `<option value="${v}" ${D.settings.aiModel === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
        <div class="quick"><button class="btn primary">Guardar</button>${hasKey ? '<button type="button" class="btn danger" data-act="ai-key-del">Borrar llave</button>' : ''}</div>
      </form>
      <h3 style="margin-top:18px">🔎 Búsqueda USDA (opcional)</h3>
      <p class="muted small">La búsqueda en USDA funciona con una llave de prueba limitada. Si se agota, pide una gratis en <a href="https://fdc.nal.usda.gov/api-key-signup" target="_blank" rel="noopener">fdc.nal.usda.gov</a>.</p>
      <form class="search-row" id="usda-form"><input class="input" name="key" value="${esc(D.settings.usdaKey)}" placeholder="Llave USDA (opcional)"><button class="btn">Guardar</button></form>
    </section>
    <section class="card">
      <h3>🔒 Bloqueo de la app</h3>
      ${LOCK.settingsHtml()}
    </section>
    <section class="card">
      <h3>💾 Respaldo</h3>
      <p class="muted small">Descarga un archivo con todos tus datos (sin las fotos) o carga uno anterior.</p>
      <div class="quick"><button class="btn" data-act="export">⬇️ Descargar respaldo</button><label class="btn">⬆️ Importar respaldo<input type="file" accept=".json,application/json" class="hidden" data-input="import"></label></div>
      <h3 style="margin-top:18px">⚠️ Zona peligrosa</h3>
      <button class="btn danger" data-act="reset">Borrar todos mis datos de este dispositivo</button>
    </section>
    </div>
    <p class="muted small center" style="margin:20px 0 90px">LENIN Fit ${APP_VERSION} · Imágenes de ejercicios: Free Exercise DB (dominio público) · Alimentos: Open Food Facts y USDA FoodData Central · <a href="privacidad.html" target="_blank" rel="noopener">Privacidad</a><br>
    Las cifras son estimaciones para orientarte, no un consejo médico.</p>`;
}
function syncBlock() {
  if (!GD.available()) return '<p class="muted small">Esta versión no trae la conexión con Google. Usa “Descargar respaldo” para pasar tus datos a otro dispositivo.</p>';
  if (!syncOn()) return `<p class="small">Conecta tu cuenta de Google y tus datos se guardarán solos en una carpeta privada de la app dentro de tu Drive. Así los tienes en el teléfono y en la laptop, y no los pierdes si cambias de equipo.</p>
    <p class="muted small">La app solo puede ver sus propios archivos, no el resto de tu Drive.</p>
    <button class="btn primary" data-act="gd-connect">Conectar con Google Drive</button>`;
  return `<p class="small">Cuenta: <b>${esc(GD.email() || 'Google')}</b></p>
    <p class="small sync-status">${syncStatusText()}</p>${SYNC.status === 'error' ? `<p class="err-msg small">${esc(SYNC.msg)}</p>` : ''}
    <p class="muted small">Usa la app en un dispositivo a la vez para que un cambio no pise a otro. Al abrirla, carga lo más reciente.</p>
    <div class="quick"><button class="btn" data-act="sync-now">🔄 Sincronizar ahora</button>${SYNC.status === 'auth' ? '<button class="btn primary" data-act="gd-reconnect">Reconectar</button>' : ''}<button class="btn" data-act="sync-off">Desconectar este dispositivo</button></div>`;
}
function exportBackup() {
  downloadFile(`LENIN-Fit-respaldo-${todayStr()}.json`, JSON.stringify({ app: APP_ID, kind: 'backup', exportedAt: new Date().toISOString(), data: D }, null, 1), 'application/json');
  toast('Respaldo descargado', 'ok');
}
function importBackup(file) {
  const r = new FileReader();
  r.onload = () => {
    try {
      const j = JSON.parse(r.result);
      if (j.app !== APP_ID || !j.data || !j.data.profile) throw new Error();
      if (D.profile && !confirm('¿Reemplazar los datos de este dispositivo con el respaldo?')) return;
      D = Object.assign(defaultData(), j.data); save(); render(); toast('Respaldo cargado ✅', 'ok');
    } catch { toast('Ese archivo no es un respaldo de LENIN Fit', 'err'); }
  };
  r.readAsText(file);
}

/* ---------- Modales y avisos ---------- */
const modalHead = t => `<div class="modal-h"><h2>${t}</h2><button class="btn icon" data-act="modal-close" aria-label="Cerrar">✕</button></div>`;
function openModal(html, cls = '') {
  $('#modal-root').innerHTML = `<div class="modal-bg"><div class="modal ${cls}" role="dialog" aria-modal="true">${html}</div></div>`;
}
function closeModal() { $('#modal-root').innerHTML = ''; S.food = null; }
function refreshModal() {
  if (!S.food) return;
  const m = $('#modal-root .modal');
  if (m) { m.innerHTML = foodModal(); const i = $('input[name=q]', m); if (i && !S.food.results.length && !S.food.loading) i.focus(); }
}
function toast(msg, kind = '') {
  const el = document.createElement('div');
  el.className = 'toast ' + kind; el.textContent = msg;
  $('#toast-root').appendChild(el);
  setTimeout(() => el.classList.add('out'), 3200);
  setTimeout(() => el.remove(), 3700);
}

/* ---------- Acciones ---------- */
const ACT = {
  go: el => { S.view = el.dataset.v; if (S.view !== 'train') { S.routine = null; S.place = null; } closeModal(); render(); window.scrollTo(0, 0); },
  'go-food': () => { S.view = 'food'; render(); window.scrollTo(0, 0); },
  'go-settings-ai': () => { closeModal(); S.view = 'settings'; render(); $('#ai-settings').scrollIntoView(); },
  'modal-close': () => { closeModal(); if (S.view === 'food') render(); },
  date: el => { const n = S.date; S.date = addDays(n, +el.dataset.n); if (S.date > todayStr()) S.date = todayStr(); S.routine = null; S.place = null; render(); },
  chart: el => { S.chart = el.dataset.k; render(); },
  range: el => { S.range = +el.dataset.k; render(); },
  set: el => { const d = day(), k = el.dataset.k, v = +el.dataset.v; d[k] = d[k] === v ? undefined : v; save(); render(); },
  water: el => {
    const d = day(S.view === 'home' ? todayStr() : S.date);
    d.water = Math.max(0, (d.water || 0) + +el.dataset.ml); save(); render();
    if (+el.dataset.ml > 0) toast(`💧 ${round(d.water / 1000, 2)} L hoy`, 'ok');
  },
  'food-add': el => { S.food = { meal: el.dataset.meal, tab: 'search', q: '', results: [] }; openModal(foodModal()); },
  'food-tab': el => { Object.assign(S.food, { tab: el.dataset.t, error: '', loading: false }); refreshModal(); },
  'food-pick': el => {
    const list = el.dataset.list === 'fav' ? D.favorites : el.dataset.list === 'rec' ? D.recents : S.food.results;
    S.food.sel = list[+el.dataset.i]; S.food.grams = S.food.sel.fixed ? null : S.food.sel.portion || 100; refreshModal();
  },
  'food-back': () => { S.food.sel = null; refreshModal(); },
  grams: el => { S.food.grams = +el.dataset.g; refreshModal(); },
  'food-confirm': () => {
    const x = S.food.sel;
    if (x.fixed) {
      const n = parseFloat(String($('#por-n').value).replace(',', '.')) || 1;
      addFoodEntry({ name: n === 1 ? x.name : `${x.name} ×${n}`, g: x.g ? x.g * n : 0, kcal: x.kcal * n, p: x.p * n, c: x.c * n, f: x.f * n });
    } else {
      const g = parseFloat(String($('#por-g').value).replace(',', '.')) || 0;
      if (g <= 0) return toast('Escribe los gramos', 'err');
      const k = g / 100;
      addFoodEntry({ name: x.name, g, kcal: x.kcal * k, p: x.p * k, c: x.c * k, f: x.f * k });
    }
    pushRecent(x); save();
    const meal = S.food.meal; closeModal(); render(); toast(`Agregado a ${MEALS.find(m => m[0] === meal)[1]}`, 'ok');
  },
  'food-del': el => { const d = day(); d.foods.splice(+el.dataset.i, 1); save(); render(); },
  fav: el => {
    const list = el.dataset.list === 'fav' ? D.favorites : el.dataset.list === 'rec' ? D.recents : S.food.results;
    const x = list[+el.dataset.i];
    if (D.favorites.some(f => f.name === x.name)) D.favorites = D.favorites.filter(f => f.name !== x.name);
    else D.favorites.unshift(x);
    save(); refreshModal();
  },
  'ai-reset': () => { Object.assign(S.food, { ai: null, preview: null, error: '' }); refreshModal(); },
  'ai-add': () => {
    let n = 0;
    S.food.ai.items.forEach((it, i) => {
      if (!$(`[data-ai-i="${i}"]`).checked) return;
      const g = +$(`[data-ai-g="${i}"]`).value || it.grams, k = it.grams ? g / it.grams : 1;
      addFoodEntry({ name: it.name + ' (foto IA)', g, kcal: it.kcal * k, p: it.protein_g * k, c: it.carbs_g * k, f: it.fat_g * k });
      n++;
    });
    closeModal(); render(); toast(`${n} alimento(s) agregados`, 'ok');
  },
  routine: el => { S.routine = +el.dataset.r; render(); },
  place: el => { S.place = el.dataset.p; render(); },
  'ex-toggle': el => { S.openEx[el.dataset.id] = !S.openEx[el.dataset.id]; render(); },
  'set-ok': el => {
    const w = ensureWorkout(+el.dataset.r, el.dataset.place), id = el.dataset.id, k = +el.dataset.k;
    const sets = (w.sets[id] ||= []);
    sets[k] = sets[k] || {};
    sets[k].ok = !sets[k].ok;
    if (sets[k].ok) {
      // Si no escribió nada, toma lo de la vez anterior como referencia
      const ph = $$(`[data-set^="${id}|${k}|"]`);
      ph.forEach(inp => { const f = inp.dataset.set.split('|')[2]; if (!inp.value && inp.placeholder && !isNaN(+inp.placeholder)) sets[k][f] = +inp.placeholder; });
      startRest(+el.dataset.rest);
    }
    save(); render();
  },
  'rest-stop': () => { clearInterval(restTimer); const el = $('#rest'); if (el) el.remove(); },
  'workout-done': () => {
    const r = S.routine ?? (day().workout ? day().workout.r : nextRoutineIdx());
    const place = S.place || (day().workout && day().workout.place) || D.settings.place;
    const w = ensureWorkout(r, place); w.done = true; w.soft = softReason(S.date).length > 0;
    save(); render(); toast('🔥 ¡Entreno completado! Buen trabajo', 'ok');
  },
  'workout-undo': () => { const w = day().workout; if (w) w.done = false; save(); render(); },
  'photo-sel': el => {
    const id = el.dataset.id;
    S.compare = S.compare.includes(id) ? S.compare.filter(x => x !== id) : [...S.compare.slice(-1), id];
    render();
  },
  'compare-clear': () => { S.compare = []; render(); },
  compare: () => compareModal(),
  'photo-del': async el => {
    if (!confirm('¿Borrar esta foto? (También se borra de Google Drive)')) return;
    const id = el.dataset.id;
    D.photos = D.photos.filter(p => p.id !== id); S.compare = S.compare.filter(x => x !== id);
    await PDB.del(id).catch(() => {}); delete photoCache[id];
    save(); render();
    if (syncOn()) GD.deleteFile(`fit-photo-${id}.txt`).catch(() => {});
  },
  'measure-add': () => measureModal(),
  'measure-del': el => { if (!confirm('¿Borrar estas medidas?')) return; D.measures = D.measures.filter(m => m.id !== el.dataset.id); save(); render(); },
  'notif-perm': async () => { await Notification.requestPermission(); render(); },
  'notif-test': () => notify('🔔 LENIN Fit', 'Así se verán tus recordatorios'),
  ics: () => downloadIcs(),
  export: () => exportBackup(),
  reset: () => {
    if (!confirm('¿Borrar TODOS tus datos de este dispositivo? Si tienes Google Drive conectado, la copia de Drive se queda.')) return;
    if (prompt('Escribe BORRAR para confirmar') !== 'BORRAR') return;
    [K_DATA, K_LOCAL_TS, K_REMOTE_TS, K_SYNC, K_FIRED, K_LOCK].forEach(k => localStorage.removeItem(k));
    GD.disconnect().catch(() => {});
    indexedDB.deleteDatabase('lenin-fit');
    D = defaultData(); S.view = 'home'; render();
  },
  'ai-key-del': () => { localStorage.removeItem(K_AI_KEY); render(); toast('Llave borrada'); },
  'gd-connect': () => connectDrive(),
  'gd-reconnect': async () => {
    try { await GD.reconnect(); } catch (e) { toast(e.message, 'err'); return; }
    SYNC.status = ''; await syncCheck({ initial: true });
    if (num(K_LOCAL_TS) > num(K_REMOTE_TS)) await syncPush();
    render(); if (SYNC.status === 'ok') toast('Sincronizado ☁️', 'ok');
  },
  'sync-use-remote': () => { if (SYNC.pending) useRemote(SYNC.pending); },
  'sync-use-local': async () => {
    localStorage.setItem(K_SYNC, 'gdrive'); markLocalChange(); await syncPush();
    closeModal(); render(); toast('Datos de este dispositivo subidos a Google Drive ✅', 'ok');
  },
  'sync-now': async () => {
    save(); clearTimeout(SYNC.timer);
    await syncCheck({ initial: true });
    if (num(K_LOCAL_TS) > num(K_REMOTE_TS)) await syncPush();
    render();
    toast(SYNC.status === 'error' ? 'No se pudo sincronizar: ' + SYNC.msg : SYNC.status === 'auth' ? 'Google pide reconectar' : 'Sincronizado ☁️', SYNC.status === 'ok' ? 'ok' : 'err');
  },
  'sync-off': async () => {
    if (!confirm('¿Dejar de guardar en Google Drive desde ESTE dispositivo?\nTus datos se quedan aquí y en Drive.')) return;
    await GD.disconnect().catch(() => {});
    localStorage.removeItem(K_SYNC); SYNC.status = ''; SYNC.last = null; render();
  },
};

Object.assign(ACT, LOCK_ACT);

/* ---------- Eventos ---------- */
document.addEventListener('click', e => {
  const el = e.target.closest('[data-act]');
  if (!el || el.disabled) return;
  if (el.classList.contains('modal-bg')) return;
  const fn = ACT[el.dataset.act];
  if (fn) { if (el.tagName === 'BUTTON' && el.type !== 'submit') e.preventDefault(); fn(el, e); }
});
document.addEventListener('mousedown', e => { if (e.target.classList && e.target.classList.contains('modal-bg')) { closeModal(); if (S.view === 'food') render(); } });
document.addEventListener('submit', e => {
  const f = e.target;
  e.preventDefault();
  if (f.id === 'onb-form') handleOnboarding(f);
  else if (f.id === 'food-search') { S.food.q = f.q.value.trim(); if (S.food.q) searchFoods(S.food.q); }
  else if (f.id === 'barcode-form') { const c = f.code.value.replace(/\D/g, ''); if (c.length >= 6) lookupBarcode(c); else toast('Escribe el código completo', 'err'); }
  else if (f.id === 'manual-form') {
    const n = v => parseFloat(String(v).replace(',', '.')) || 0;
    const item = { name: f.name.value.trim(), kcal: n(f.kcal.value), p: n(f.p.value), c: n(f.c.value), f: n(f.f.value), fixed: true, src: 'Manual' };
    addFoodEntry({ ...item, g: 0 }); pushRecent(item); save();
    closeModal(); render(); toast('Agregado', 'ok');
  } else if (f.id === 'profile-form') {
    const p = P(), n = v => parseFloat(String(v).replace(',', '.'));
    let h = n(f.height.value); if (h > 3) h /= 100;
    if (!(h > 1 && h < 2.5)) return toast('Revisa la estatura (en metros)', 'err');
    D.settings.units = f.units.value; D.settings.place = f.place.value;
    Object.assign(p, {
      name: f.name.value.trim() || p.name, sex: f.sex.value, birth: f.birth.value || p.birth, heightCm: Math.round(h * 100),
      activity: +f.activity.value, deficit: Math.round(n(f.deficit.value) || 0), proteinPerKg: n(f.protein.value) || 1.8,
      goalKg: n(f.goal.value) ? round(fromDisp(n(f.goal.value)), 2) : null,
    });
    save(); render(); toast('Perfil guardado. Metas recalculadas ✅', 'ok');
  } else if (f.id === 'ai-form') {
    const k = f.key.value.trim();
    if (k) localStorage.setItem(K_AI_KEY, k);
    D.settings.aiModel = f.model.value; save(); render(); toast('Ajustes de IA guardados', 'ok');
  } else if (f.id === 'usda-form') { D.settings.usdaKey = f.key.value.trim(); save(); toast('Llave USDA guardada', 'ok'); }
});
document.addEventListener('input', e => {
  const el = e.target, k = el.dataset.input;
  if (el.dataset.set) {
    const [id, i, field] = el.dataset.set.split('|');
    const card = el.closest('.ex'), btn = $('.chk-btn', card);
    const w = ensureWorkout(+btn.dataset.r, btn.dataset.place);
    const sets = (w.sets[id] ||= []); sets[+i] = sets[+i] || {};
    const v = parseFloat(el.value.replace(',', '.'));
    sets[+i][field] = isNaN(v) ? undefined : v;
    saveSoon(); return;
  }
  if (el.dataset.aiG !== undefined) {
    const i = +el.dataset.aiG, it = S.food.ai.items[i], g = +el.value || 0, kk = it.grams ? g / it.grams : 1;
    $(`#ai-k-${i}`).textContent = fmt(it.kcal * kk); $(`#ai-p-${i}`).textContent = round(it.protein_g * kk, 1) + ' g';
    return;
  }
  if (!k) return;
  const d = () => day();
  const n = v => { const x = parseFloat(String(v).replace(',', '.')); return isNaN(x) ? undefined : x; };
  if (k === 'weight') { const v = n(el.value); d().weight = v ? round(fromDisp(v), 2) : undefined; saveSoon(); }
  else if (k === 'sleep') { const v = n(el.value); d().sleep = v && v < 24 ? v : undefined; saveSoon(); }
  else if (k === 'painWhere' || k === 'note') { d()[k] = el.value; saveSoon(); }
  else if (k === 'grams') {
    const x = S.food.sel, g = n(el.value) || 0, kk = g / 100;
    S.food.grams = g;
    $('#por-total').innerHTML = `<b>${fmt(x.kcal * kk)} kcal</b> · ${round(x.p * kk, 1)} g prot · ${round(x.c * kk, 1)} g carb · ${round(x.f * kk, 1)} g grasa`;
  } else if (k === 'cmp') {
    $('#cmp-top').style.clipPath = `inset(0 ${100 - el.value}% 0 0)`; $('#cmp-line').style.left = el.value + '%';
  } else if (k === 'rem-times') {
    const r = D.reminders[+el.dataset.i];
    const times = el.value.split(/[,\s]+/).map(t => t.trim()).filter(t => /^\d{1,2}:\d{2}$/.test(t)).map(t => { const [h, m] = t.split(':'); return `${pad(+h)}:${m}`; }).filter(t => +t.slice(0, 2) < 24);
    if (times.length) { r.times = times; saveSoon(); }
  }
});
document.addEventListener('change', e => {
  const el = e.target, k = el.dataset.input;
  const file = el.files && el.files[0];
  if (k === 'weight' || k === 'sleep') { clearTimeout(saveTimer); save(); render(); }
  else if (k === 'rem-on') { D.reminders[+el.dataset.i].on = el.checked; save(); }
  else if (k === 'rem-times') render();
  else if (k === 'import' && file) importBackup(file);
  else if (k === 'barcode-photo' && file) scanBarcode(file);
  else if (k === 'food-photo' && file) analyzeFoodPhoto(file);
  else if (k === 'progress-photo' && file) addProgressPhoto(file);
  if (el.type === 'file') el.value = '';
});
document.addEventListener('pointermove', chartHover);
document.addEventListener('pointerdown', chartHover);
document.addEventListener('pointerout', chartLeave);
document.addEventListener('keydown', e => { if (e.key === 'Escape' && $('#modal-root .modal-bg')) { closeModal(); if (S.view === 'food') render(); } });
window.addEventListener('beforeunload', () => {
  clearTimeout(saveTimer);
  if (D.profile) localStorage.setItem(K_DATA, JSON.stringify(D));
  if (syncOn() && num(K_LOCAL_TS) > num(K_REMOTE_TS) && DESK && DESK.gdrive) DESK.gdrive.flush(JSON.stringify(snapshot()));
});
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') {
    if (D.profile) { clearTimeout(saveTimer); localStorage.setItem(K_DATA, JSON.stringify(D)); }
    if (syncOn() && num(K_LOCAL_TS) > num(K_REMOTE_TS)) { clearTimeout(SYNC.timer); syncPush(); }
  } else syncCheck();
});
window.addEventListener('focus', () => syncCheck());
setInterval(() => {
  const a = document.activeElement;
  if (!document.hidden && !(a && /TEXTAREA|INPUT/.test(a.tagName))) syncCheck();
}, 120000);
// Animación de los ejercicios: alterna la foto de inicio y la de final
setInterval(() => $$('.ex-img').forEach(b => b.classList.toggle('alt')), 1300);

/* ---------- Inicio ---------- */
(async function init() {
  LOCK.locked = LOCK.on();
  if (syncOn()) await syncCheck({ initial: true });
  render();
  let lastDay = todayStr();
  setInterval(() => {
    checkReminders();
    if (todayStr() !== lastDay) { const wasToday = S.date === lastDay; lastDay = todayStr(); if (wasToday) S.date = lastDay; if (!$('#modal-root .modal-bg')) render(); }
  }, 30000);
  if (!DESK && 'serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
    navigator.serviceWorker.register('sw.js').catch(() => { /* sin service worker: la app funciona igual */ });
  }
})();
