const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('vongPhoDesktop', {
  isDesktop: true,
  platform: process.platform,
  getPaths: () => ipcRenderer.invoke('vp:paths'),
  readSave: () => ipcRenderer.invoke('vp:read-save'),
  writeSave: (data) => ipcRenderer.invoke('vp:write-save', data),
  readGhost: (routeKey) => ipcRenderer.invoke('vp:read-ghost', routeKey),
  writeGhost: (routeKey, data) => ipcRenderer.invoke('vp:write-ghost', routeKey, data),
  listMods: () => ipcRenderer.invoke('vp:list-mods'),
  openDataDir: () => ipcRenderer.invoke('vp:open-data-dir'),
});
