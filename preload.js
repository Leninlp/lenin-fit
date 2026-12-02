// Puente seguro entre la app (página) y Windows: conexión con Google Drive.
const { contextBridge, ipcRenderer } = require('electron');

const gdConfigured = ipcRenderer.sendSync('gd:configured');

contextBridge.exposeInMainWorld('ltDesktop', {
  isDesktop: true,
  gdrive: gdConfigured ? {
    connect: () => ipcRenderer.invoke('gd:connect'),
    disconnect: () => ipcRenderer.invoke('gd:disconnect'),
    request: req => ipcRenderer.invoke('gd:request', req),
    flush: text => ipcRenderer.send('gd:flush', text),
  } : null,
});
