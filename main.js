// LENIN Fit — ventana de escritorio (Electron)
const { app, BrowserWindow, Menu, shell } = require('electron');
const path = require('path');

const gdrive = require('./gdrive-desktop');

let win = null;
gdrive.register(() => win);
app.setAppUserModelId('com.lenin.fit'); // necesario para las notificaciones de Windows

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (win) { if (win.isMinimized()) win.restore(); win.focus(); }
  });

  app.whenReady().then(() => {
    Menu.setApplicationMenu(null);
    win = new BrowserWindow({
      width: 1360, height: 880, minWidth: 380, minHeight: 600,
      backgroundColor: '#0b0710', title: 'LENIN Fit',
      icon: path.join(__dirname, 'assets', 'icon.png'),
      autoHideMenuBar: true, show: false,
      webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true, preload: path.join(__dirname, 'preload.js') },
    });
    win.once('ready-to-show', () => { win.maximize(); win.show(); });
    win.loadFile(path.join(__dirname, 'index.html'));

    // Enlaces externos se abren en el navegador, nunca dentro de la app
    win.webContents.setWindowOpenHandler(({ url }) => {
      if (/^https?:/.test(url)) shell.openExternal(url);
      return { action: 'deny' };
    });
    win.webContents.on('will-navigate', (e, url) => {
      if (!url.startsWith('file://')) { e.preventDefault(); if (/^https?:/.test(url)) shell.openExternal(url); }
    });
    // Solo se permiten notificaciones (recordatorios); nada de cámara/micrófono/ubicación
    win.webContents.session.setPermissionRequestHandler((_wc, perm, cb) => cb(perm === 'notifications'));
  });

  // Antes de salir, espera a que termine la última subida a Google Drive (máx. 8 s)
  app.on('window-all-closed', () => { Promise.race([gdrive.waitFlush(), new Promise(r => setTimeout(r, 8000))]).then(() => app.quit()); });
}
