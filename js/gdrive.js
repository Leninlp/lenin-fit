/* =========================================================
   LENIN Fit — guardado en la nube con Google Drive (API)
   Guarda los datos en la carpeta oculta de la app dentro de tu Drive
   (appDataFolder): la app no puede ver ni tocar tus otros archivos.
   - Web / móvil / APK: inicio de sesión con Google Identity Services.
   - Escritorio: el proceso principal de Electron hace el login y las peticiones.
   Archivos: fit-data.json (todo menos fotos) y fit-photo-<id>.txt (cada foto de progreso).
   ========================================================= */
'use strict';

const GD_MAIN = 'lenin-fit-data.json';
const GD_SCOPE = 'https://www.googleapis.com/auth/drive.appdata openid email';
const K_GD_TOKEN = 'lf_gd_token', K_GD_IDS = 'lf_gd_ids', K_GD_EMAIL = 'lf_gd_email', K_GD_CONSENT = 'lf_gd_consent';

class NeedAuth extends Error { constructor() { super('Hay que reconectar con Google'); this.needAuth = true; } }

const GD = {
  desk() { return window.ltDesktop && window.ltDesktop.gdrive; },
  available() { return window.ltDesktop ? !!this.desk() : !!(typeof LT_CONFIG !== 'undefined' && LT_CONFIG.googleWebClientId); },
  email() { return localStorage.getItem(K_GD_EMAIL) || ''; },

  /* ---------- Token (solo web) ---------- */
  savedToken() {
    try { const t = JSON.parse(localStorage.getItem(K_GD_TOKEN)); return t && Date.now() < t.exp - 60000 ? t.token : null; } catch { return null; }
  },
  loadGis() {
    if (window.google && google.accounts && google.accounts.oauth2) return Promise.resolve();
    return new Promise((res, rej) => {
      const s = document.createElement('script');
      s.src = 'https://accounts.google.com/gsi/client'; s.async = true;
      s.onload = () => res(); s.onerror = () => rej(new Error('No se pudo cargar el inicio de sesión de Google (¿sin internet?)'));
      document.head.appendChild(s);
    });
  },
  async webToken(interactive) {
    const t = this.savedToken();
    if (t) return t;
    if (!interactive) throw new NeedAuth();
    await this.loadGis();
    return new Promise((res, rej) => {
      const client = google.accounts.oauth2.initTokenClient({
        client_id: LT_CONFIG.googleWebClientId, scope: GD_SCOPE,
        callback: async r => {
          if (r.error) return rej(new Error(r.error_description || r.error));
          localStorage.setItem(K_GD_TOKEN, JSON.stringify({ token: r.access_token, exp: Date.now() + (r.expires_in || 3600) * 1000 }));
          localStorage.setItem(K_GD_CONSENT, '1');
          try {
            const u = await (await fetch('https://www.googleapis.com/oauth2/v3/userinfo', { headers: { Authorization: 'Bearer ' + r.access_token } })).json();
            if (u.email) localStorage.setItem(K_GD_EMAIL, u.email);
          } catch { /* sin correo */ }
          res(r.access_token);
        },
        error_callback: e => rej(new Error(e && e.type === 'popup_closed' ? 'Cerraste la ventana de Google' : 'No se pudo abrir la ventana de Google')),
      });
      client.requestAccessToken({ prompt: localStorage.getItem(K_GD_CONSENT) ? '' : 'consent', login_hint: this.email() || undefined });
    });
  },

  /* ---------- Conexión ---------- */
  async connect() {
    if (this.desk()) {
      const r = await this.desk().connect();
      if (r.error) throw new Error(r.error);
      if (r.email) localStorage.setItem(K_GD_EMAIL, r.email);
      return;
    }
    localStorage.removeItem(K_GD_TOKEN);
    await this.webToken(true);
  },
  async reconnect() { return this.desk() ? this.connect() : this.webToken(true); },
  // Desconecta SOLO este dispositivo (el permiso en Google sigue para los demás).
  async disconnect() {
    if (this.desk()) await this.desk().disconnect();
    [K_GD_TOKEN, K_GD_IDS, K_GD_EMAIL, K_GD_CONSENT].forEach(k => localStorage.removeItem(k));
  },

  /* ---------- Peticiones a la API de Drive ---------- */
  async api(method, path, { headers = {}, body } = {}) {
    let status, text;
    if (this.desk()) {
      const r = await this.desk().request({ method, path, headers, body });
      if (r.needAuth) throw new NeedAuth();
      if (r.error) throw new Error(r.error);
      ({ status, text } = r);
    } else {
      const token = await this.webToken(false);
      const r = await fetch('https://www.googleapis.com' + path, { method, headers: { ...headers, Authorization: 'Bearer ' + token }, body });
      status = r.status; text = await r.text();
      if (status === 401) { localStorage.removeItem(K_GD_TOKEN); throw new NeedAuth(); }
    }
    return { status, text, json: () => JSON.parse(text || '{}') };
  },
  ids() { try { return JSON.parse(localStorage.getItem(K_GD_IDS)) || {}; } catch { return {}; } },
  setId(name, id) { const m = this.ids(); if (id) m[name] = id; else delete m[name]; localStorage.setItem(K_GD_IDS, JSON.stringify(m)); },
  // Lista los archivos de la carpeta privada: { nombre: id }
  async list() {
    const out = {};
    let page = '';
    do {
      const r = await this.api('GET', `/drive/v3/files?spaces=appDataFolder&pageSize=1000&orderBy=modifiedTime%20desc&fields=nextPageToken,files(id,name)&q=${encodeURIComponent('trashed=false')}${page ? '&pageToken=' + page : ''}`);
      if (r.status >= 300) throw new Error('Drive respondió ' + r.status);
      const j = r.json();
      (j.files || []).forEach(f => { if (!out[f.name]) out[f.name] = f.id; });
      page = j.nextPageToken || '';
    } while (page);
    localStorage.setItem(K_GD_IDS, JSON.stringify(out));
    return out;
  },
  async findId(name) {
    const c = this.ids()[name];
    if (c) return c;
    const q = encodeURIComponent(`name='${name}' and trashed=false`);
    const r = await this.api('GET', `/drive/v3/files?spaces=appDataFolder&q=${q}&orderBy=modifiedTime%20desc&fields=files(id)`);
    if (r.status >= 300) throw new Error('Drive respondió ' + r.status);
    const f = (r.json().files || [])[0];
    if (f) this.setId(name, f.id);
    return f ? f.id : null;
  },
  async readFile(name) {
    const id = await this.findId(name);
    if (!id) return { exists: false };
    const r = await this.api('GET', `/drive/v3/files/${id}?alt=media`);
    if (r.status === 404) { this.setId(name, null); return this.readFile(name); }
    if (r.status >= 300) throw new Error('Drive respondió ' + r.status);
    return { exists: true, text: r.text };
  },
  async writeFile(name, text, mime = 'application/json') {
    let id = await this.findId(name);
    if (id) {
      const r = await this.api('PATCH', `/upload/drive/v3/files/${id}?uploadType=media`, { headers: { 'Content-Type': mime }, body: text });
      if (r.status === 404) { this.setId(name, null); id = null; }
      else if (r.status >= 300) throw new Error('Drive respondió ' + r.status);
      else return { ok: true };
    }
    const boundary = 'lf' + Date.now().toString(36);
    const meta = JSON.stringify({ name, parents: ['appDataFolder'], mimeType: mime });
    const body = `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${meta}\r\n--${boundary}\r\nContent-Type: ${mime}\r\n\r\n${text}\r\n--${boundary}--`;
    const r = await this.api('POST', '/upload/drive/v3/files?uploadType=multipart&fields=id', { headers: { 'Content-Type': `multipart/related; boundary=${boundary}` }, body });
    if (r.status >= 300) throw new Error('Drive respondió ' + r.status);
    this.setId(name, r.json().id);
    return { ok: true };
  },
  async deleteFile(name) {
    const id = await this.findId(name);
    if (!id) return;
    const r = await this.api('DELETE', `/drive/v3/files/${id}`);
    if (r.status >= 300 && r.status !== 404) throw new Error('Drive respondió ' + r.status);
    this.setId(name, null);
  },
  read() { return this.readFile(GD_MAIN); },
  write(text) { return this.writeFile(GD_MAIN, text); },
};
