/* =========================================================
   LENIN Fit — bloqueo opcional con PIN (y huella en el teléfono)
   - El PIN se guarda solo en ESTE dispositivo, como hash PBKDF2 con sal (nunca el PIN en sí).
   - No se sube a Google Drive: cada dispositivo tiene su propio bloqueo.
   - Es un bloqueo de pantalla: impide abrir la app, pero no cifra los datos guardados.
   ========================================================= */
'use strict';

const K_LOCK = 'lf_lock';
const LOCK_DELAYS = [[0, 'Al salir de la app'], [60, 'Después de 1 minuto'], [300, 'Después de 5 minutos'], [900, 'Después de 15 minutos']];
const b64 = buf => btoa(String.fromCharCode(...new Uint8Array(buf)));
const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));

const LOCK = {
  locked: false, entry: '', hiddenAt: 0, fails: 0, until: 0, busy: false,
  cfg() { try { return JSON.parse(localStorage.getItem(K_LOCK)); } catch { return null; } },
  setCfg(c) { if (c) localStorage.setItem(K_LOCK, JSON.stringify(c)); else localStorage.removeItem(K_LOCK); },
  on() { return !!this.cfg(); },
  supported() { return !!(window.crypto && crypto.subtle); },

  async hash(pin, salt) {
    const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, ['deriveBits']);
    const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt: unb64(salt), iterations: 210000, hash: 'SHA-256' }, key, 256);
    return b64(bits);
  },
  async setPin(pin) {
    const salt = b64(crypto.getRandomValues(new Uint8Array(16)));
    const old = this.cfg() || {};
    this.setCfg({ salt, hash: await this.hash(pin, salt), delay: old.delay ?? 60, bio: old.bio || null });
  },
  async check(pin) {
    const c = this.cfg();
    if (!c) return true;
    const h = await this.hash(pin, c.salt);
    // comparación en tiempo constante
    if (h.length !== c.hash.length) return false;
    let d = 0; for (let i = 0; i < h.length; i++) d |= h.charCodeAt(i) ^ c.hash.charCodeAt(i);
    return d === 0;
  },

  /* ---------- Huella / Face ID (WebAuthn, solo en la app del teléfono o web con HTTPS) ---------- */
  async bioAvailable() {
    try {
      return location.protocol === 'https:' && !!window.PublicKeyCredential &&
        await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
    } catch { return false; }
  },
  async bioRegister() {
    const cred = await navigator.credentials.create({ publicKey: {
      rp: { name: 'LENIN Fit', id: location.hostname },
      user: { id: crypto.getRandomValues(new Uint8Array(16)), name: 'lenin-fit', displayName: (D.profile && D.profile.name) || 'LENIN Fit' },
      challenge: crypto.getRandomValues(new Uint8Array(32)),
      pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
      authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required', residentKey: 'discouraged' },
      timeout: 60000, attestation: 'none',
    } });
    const c = this.cfg(); c.bio = b64(cred.rawId); this.setCfg(c);
  },
  async bioUnlock() {
    const c = this.cfg();
    if (!c || !c.bio) return false;
    try {
      await navigator.credentials.get({ publicKey: {
        challenge: crypto.getRandomValues(new Uint8Array(32)), rpId: location.hostname,
        allowCredentials: [{ type: 'public-key', id: unb64(c.bio) }], userVerification: 'required', timeout: 60000,
      } });
      return true;
    } catch { return false; }
  },

  /* ---------- Bloquear / desbloquear ---------- */
  lock() {
    if (!this.on() || this.locked) return;
    this.locked = true; this.entry = '';
    $('#modal-root').innerHTML = ''; S.food = null;
    const r = $('#rest'); if (r) r.remove();
    render();
  },
  unlock() { this.locked = false; this.entry = ''; this.fails = 0; render(); },
  async tryPin() {
    if (this.busy) return;
    if (Date.now() < this.until) return;
    this.busy = true;
    const ok = await this.check(this.entry);
    this.busy = false;
    if (ok) return this.unlock();
    this.fails++; this.entry = '';
    if (this.fails >= 5) { this.until = Date.now() + 30000 * (this.fails - 4); toast(`Demasiados intentos. Espera ${30 * (this.fails - 4)} segundos.`, 'err'); }
    else toast('PIN incorrecto', 'err');
    render();
    const pad = $('.pin-dots'); if (pad) { pad.classList.add('shake'); }
  },
  press(k) {
    if (Date.now() < this.until) return;
    if (k === 'del') this.entry = this.entry.slice(0, -1);
    else if (this.entry.length < 8) this.entry += k;
    const len = this.cfg().len || 4;
    $('.pin-dots').innerHTML = this.dots();
    if (this.entry.length >= len) this.tryPin();
  },
  dots() {
    const len = Math.max(this.cfg().len || 4, this.entry.length);
    return Array.from({ length: len }, (_, i) => `<span class="${i < this.entry.length ? 'on' : ''}"></span>`).join('');
  },
  view() {
    const c = this.cfg();
    const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', c.bio ? 'bio' : '', '0', 'del'];
    return `<div class="lock"><div class="lock-box">
      <img class="lock-logo" src="assets/icon-192.png" alt="LENIN Fit">
      <h2>🔒 LENIN Fit</h2><p class="muted">Ingresa tu PIN${c.bio ? ' o usa tu huella' : ''}</p>
      <div class="pin-dots">${this.dots()}</div>
      <div class="pin-pad">${keys.map(k => k === '' ? '<span></span>'
        : k === 'del' ? '<button data-act="pin-key" data-k="del" aria-label="Borrar">⌫</button>'
        : k === 'bio' ? '<button data-act="pin-bio" aria-label="Usar huella">👆</button>'
        : `<button data-act="pin-key" data-k="${k}">${k}</button>`).join('')}</div>
      <button class="link small" data-act="pin-forgot">Olvidé mi PIN</button>
    </div></div>`;
  },

  /* ---------- Ajustes ---------- */
  settingsHtml() {
    if (!this.supported()) return '<p class="muted small">Este navegador no permite el bloqueo con PIN.</p>';
    const c = this.cfg();
    if (!c) return `<p class="small">Pide un PIN para abrir la app en este dispositivo. Útil para que nadie vea tu diario ni tus fotos de progreso si agarra tu teléfono.</p>
      <button class="btn primary" data-act="pin-setup">🔒 Activar PIN</button>`;
    return `<p class="small"><span class="badge ok">🔒 PIN activado</span> ${c.bio ? '<span class="badge ok">👆 Huella activada</span>' : ''}</p>
      <label style="margin-top:10px">Bloquear<select class="input" data-input="lock-delay">${LOCK_DELAYS.map(([v, l]) => `<option value="${v}" ${c.delay === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
      <div class="quick">
        <span id="bio-slot"></span>
        <button class="btn" data-act="pin-change">Cambiar PIN</button>
        <button class="btn" data-act="lock-now">Bloquear ahora</button>
        <button class="btn danger" data-act="pin-remove">Quitar PIN</button>
      </div>
      <p class="muted small">El PIN se guarda solo en este dispositivo (cifrado). Si lo olvidas, puedes borrar los datos de este dispositivo y recuperarlos desde Google Drive.</p>`;
  },
  async fillBioSlot() {
    const slot = $('#bio-slot'), c = this.cfg();
    if (!slot || !c || !(await this.bioAvailable())) return;
    slot.outerHTML = c.bio ? '<button class="btn" data-act="bio-off">Quitar huella</button>' : '<button class="btn primary" data-act="bio-on">👆 Usar huella</button>';
  },
  pinModal(title, needOld) {
    openModal(`${modalHead(title)}
      <form class="form" id="pin-form" autocomplete="off">
        ${needOld ? '<label>PIN actual<input class="input pin-in" name="old" type="password" inputmode="numeric" pattern="[0-9]*" maxlength="8" required></label>' : ''}
        <label>PIN nuevo (4 a 8 números)<input class="input pin-in" name="p1" type="password" inputmode="numeric" pattern="[0-9]*" maxlength="8" required></label>
        <label>Repite el PIN<input class="input pin-in" name="p2" type="password" inputmode="numeric" pattern="[0-9]*" maxlength="8" required></label>
        <div class="err-msg" id="pin-err"></div>
        <div class="modal-f"><button type="button" class="btn" data-act="modal-close">Cancelar</button><button class="btn primary">Guardar PIN</button></div>
      </form>`);
    $('#pin-form input').focus();
  },
};

const LOCK_ACT = {
  'pin-key': el => LOCK.press(el.dataset.k),
  'pin-bio': async () => { if (await LOCK.bioUnlock()) LOCK.unlock(); else toast('No se pudo verificar la huella. Usa tu PIN.', 'err'); },
  'pin-forgot': () => {
    const drive = localStorage.getItem('lf_sync_mode') === 'gdrive';
    if (!confirm(`Para quitar el PIN hay que borrar los datos de LENIN Fit de ESTE dispositivo.\n\n${drive ? 'Tienes Google Drive conectado: después conecta tu cuenta otra vez y recuperas todo.' : '⚠️ No tienes Google Drive conectado: perderás los datos de este dispositivo (salvo que tengas un respaldo).'}\n\n¿Continuar?`)) return;
    if (prompt('Escribe BORRAR para confirmar') !== 'BORRAR') return;
    Object.keys(localStorage).filter(k => k.startsWith('lf_')).forEach(k => localStorage.removeItem(k));
    indexedDB.deleteDatabase('lenin-fit');
    D = defaultData(); LOCK.locked = false; S.view = 'home'; render();
  },
  'pin-setup': () => LOCK.pinModal('🔒 Activar PIN', false),
  'pin-change': () => LOCK.pinModal('Cambiar PIN', true),
  'pin-remove': () => {
    openModal(`${modalHead('Quitar PIN')}
      <form class="form" id="pin-remove-form" autocomplete="off"><label>Escribe tu PIN actual<input class="input pin-in" name="old" type="password" inputmode="numeric" maxlength="8" required></label>
      <div class="err-msg" id="pin-err"></div>
      <div class="modal-f"><button type="button" class="btn" data-act="modal-close">Cancelar</button><button class="btn danger">Quitar PIN</button></div></form>`);
    $('#pin-remove-form input').focus();
  },
  'lock-now': () => LOCK.lock(),
  'bio-on': async () => {
    try { await LOCK.bioRegister(); toast('Huella activada 👆', 'ok'); } catch { toast('No se pudo activar la huella', 'err'); }
    render();
  },
  'bio-off': () => { const c = LOCK.cfg(); c.bio = null; LOCK.setCfg(c); render(); toast('Huella desactivada'); },
};

document.addEventListener('submit', async e => {
  const f = e.target;
  if (f.id === 'pin-form') {
    e.preventDefault();
    const err = $('#pin-err');
    if (f.old && !(await LOCK.check(f.old.value))) { err.textContent = 'El PIN actual no es correcto.'; return; }
    const p = f.p1.value;
    if (!/^\d{4,8}$/.test(p)) { err.textContent = 'El PIN debe tener de 4 a 8 números.'; return; }
    if (p !== f.p2.value) { err.textContent = 'Los PIN no coinciden.'; return; }
    await LOCK.setPin(p);
    const c = LOCK.cfg(); c.len = p.length; LOCK.setCfg(c);
    closeModal(); render(); toast('PIN guardado 🔒', 'ok');
  } else if (f.id === 'pin-remove-form') {
    e.preventDefault();
    if (!(await LOCK.check(f.old.value))) { $('#pin-err').textContent = 'PIN incorrecto.'; return; }
    LOCK.setCfg(null); closeModal(); render(); toast('PIN quitado');
  }
});
document.addEventListener('change', e => {
  if (e.target.dataset.input === 'lock-delay') { const c = LOCK.cfg(); c.delay = +e.target.value; LOCK.setCfg(c); toast('Ajuste guardado', 'ok'); }
});
document.addEventListener('keydown', e => {
  if (!LOCK.locked) return;
  if (/^\d$/.test(e.key)) LOCK.press(e.key);
  else if (e.key === 'Backspace') LOCK.press('del');
});
// Bloqueo automático al volver a la app
document.addEventListener('visibilitychange', () => {
  if (!LOCK.on()) return;
  if (document.visibilityState === 'hidden') {
    LOCK.hiddenAt = Date.now();
    if (LOCK.cfg().delay === 0) LOCK.lock(); // así la vista previa de apps recientes no muestra tus datos
  } else if (LOCK.hiddenAt && Date.now() - LOCK.hiddenAt >= LOCK.cfg().delay * 1000) LOCK.lock();
});
