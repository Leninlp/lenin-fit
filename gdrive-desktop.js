// LENIN Fit (escritorio) — inicio de sesión con Google y acceso a Drive
// Flujo oficial para apps de escritorio: se abre el navegador del sistema, Google
// redirige a un puerto local (127.0.0.1) y la app recibe el código (OAuth + PKCE).
// El token se guarda cifrado con el almacén seguro de Windows (safeStorage).
const { app, shell, net, safeStorage, ipcMain } = require('electron');
const http = require('http');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const SCOPE = 'https://www.googleapis.com/auth/drive.appdata openid email';
const cfgPath = path.join(__dirname, 'gdrive-config.json'); // no se sube a GitHub
const tokPath = () => path.join(app.getPath('userData'), 'gdrive-token.bin');

function loadConfig() { try { const c = JSON.parse(fs.readFileSync(cfgPath, 'utf8')); return c.clientId && c.clientSecret ? c : null; } catch { return null; } }
const b64url = b => b.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

function saveTokens(t) {
  const data = Buffer.from(JSON.stringify(t));
  fs.writeFileSync(tokPath(), safeStorage.isEncryptionAvailable() ? safeStorage.encryptString(data.toString()) : data);
}
function readTokens() {
  try {
    const raw = fs.readFileSync(tokPath());
    const txt = safeStorage.isEncryptionAvailable() ? safeStorage.decryptString(raw) : raw.toString();
    return JSON.parse(txt);
  } catch { return null; }
}
function emailFromIdToken(idt) {
  try { return JSON.parse(Buffer.from(idt.split('.')[1], 'base64').toString()).email || ''; } catch { return ''; }
}
async function tokenRequest(params) {
  const r = await net.fetch('https://oauth2.googleapis.com/token', {
    method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(params).toString(),
  });
  const j = await r.json();
  if (!r.ok) throw new Error(j.error_description || j.error || 'Error ' + r.status);
  return j;
}

async function connect(win) {
  const cfg = loadConfig();
  if (!cfg) throw new Error('La conexión con Google no está configurada en esta versión.');
  const verifier = b64url(crypto.randomBytes(32));
  const challenge = b64url(crypto.createHash('sha256').update(verifier).digest());
  const state = b64url(crypto.randomBytes(16));
  const server = http.createServer();
  await new Promise(res => server.listen(0, '127.0.0.1', res));
  const redirect = `http://127.0.0.1:${server.address().port}`;
  const url = 'https://accounts.google.com/o/oauth2/v2/auth?' + new URLSearchParams({
    client_id: cfg.clientId, redirect_uri: redirect, response_type: 'code', scope: SCOPE,
    code_challenge: challenge, code_challenge_method: 'S256', state, access_type: 'offline', prompt: 'consent',
  });
  const code = await new Promise((resolve, reject) => {
    const timer = setTimeout(() => { reject(new Error('Tiempo agotado: no se completó el inicio de sesión')); }, 5 * 60 * 1000);
    server.on('request', (req, res) => {
      const u = new URL(req.url, redirect);
      if (u.pathname !== '/') { res.writeHead(404); return res.end(); }
      const ok = u.searchParams.get('code') && u.searchParams.get('state') === state;
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(`<html><body style="font-family:Segoe UI,sans-serif;background:#0b0e13;color:#eef2f7;display:grid;place-items:center;height:100vh;margin:0">
        <div style="text-align:center"><h1>${ok ? '✅ Conectado' : '⚠️ No se pudo conectar'}</h1><p>${ok ? 'Ya puedes cerrar esta pestaña y volver a LENIN Fit.' : 'Vuelve a LENIN Fit e inténtalo de nuevo.'}</p></div></body></html>`);
      clearTimeout(timer);
      if (ok) resolve(u.searchParams.get('code'));
      else reject(new Error(u.searchParams.get('error') === 'access_denied' ? 'Cancelaste el permiso en Google' : 'Respuesta de Google no válida'));
    });
    shell.openExternal(url);
  }).finally(() => server.close());
  const t = await tokenRequest({ code, client_id: cfg.clientId, client_secret: cfg.clientSecret, redirect_uri: redirect, grant_type: 'authorization_code', code_verifier: verifier });
  const email = emailFromIdToken(t.id_token || '');
  saveTokens({ refresh: t.refresh_token, access: t.access_token, exp: Date.now() + (t.expires_in || 3600) * 1000, email });
  if (win) { if (win.isMinimized()) win.restore(); win.focus(); }
  return { email };
}

async function accessToken() {
  const t = readTokens();
  if (!t || !t.refresh) return null;
  if (t.access && Date.now() < t.exp - 60000) return t.access;
  const cfg = loadConfig(); if (!cfg) return null;
  try {
    const r = await tokenRequest({ client_id: cfg.clientId, client_secret: cfg.clientSecret, refresh_token: t.refresh, grant_type: 'refresh_token' });
    saveTokens({ ...t, access: r.access_token, exp: Date.now() + (r.expires_in || 3600) * 1000 });
    return r.access_token;
  } catch { return null; } // permiso revocado: hay que reconectar
}

async function request({ method, path: p, headers = {}, body }) {
  if (!/^\/(upload\/)?drive\/v3\//.test(String(p))) return { error: 'Ruta no permitida' }; // solo la API de Drive
  const token = await accessToken();
  if (!token) return { needAuth: true };
  const r = await net.fetch('https://www.googleapis.com' + p, { method, headers: { ...headers, Authorization: 'Bearer ' + token }, body });
  if (r.status === 401) return { needAuth: true };
  return { status: r.status, text: await r.text() };
}

let pendingFlush = null;
function register(getWin) {
  ipcMain.on('gd:configured', e => { e.returnValue = !!loadConfig(); });
  ipcMain.handle('gd:connect', async () => { try { return await connect(getWin()); } catch (err) { return { error: err.message }; } });
  // Solo olvida el acceso en este PC (revocarlo en Google desconectaría también el teléfono)
  ipcMain.handle('gd:disconnect', async () => {
    try { fs.unlinkSync(tokPath()); } catch { /* ya no existía */ }
    return { ok: true };
  });
  ipcMain.handle('gd:request', async (_e, req) => { try { return await request(req); } catch (err) { return { error: err.message }; } });
  // Subida final al cerrar la ventana: la app espera a que termine antes de salir
  ipcMain.on('gd:flush', (_e, text) => {
    pendingFlush = (async () => {
      const idList = await request({ method: 'GET', path: "/drive/v3/files?spaces=appDataFolder&q=" + encodeURIComponent("name='lenin-fit-data.json' and trashed=false") + '&orderBy=modifiedTime%20desc&fields=files(id)' });
      const id = idList.text && (JSON.parse(idList.text).files || [])[0];
      if (id) await request({ method: 'PATCH', path: `/upload/drive/v3/files/${id.id}?uploadType=media`, headers: { 'Content-Type': 'application/json' }, body: text });
    })().catch(() => {}).finally(() => { pendingFlush = null; });
  });
}
const waitFlush = () => pendingFlush || Promise.resolve();

module.exports = { register, waitFlush };
