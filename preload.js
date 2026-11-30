// preload.js — يعرّض دوال التحديث للواجهة بأمان (contextIsolation مفعّل)
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('appUpdater', {
  getInfo:        () => ipcRenderer.invoke('app-info'),
  checkUpdate:    () => ipcRenderer.invoke('check-update'),
  downloadUpdate: () => ipcRenderer.invoke('update-download'),
  installUpdate:  () => ipcRenderer.invoke('update-install'),
  dismissUpdate:  (v) => ipcRenderer.invoke('update-dismiss', v),
  onUpdate:       (cb) => { ipcRenderer.on('update', (_e, msg) => cb(msg)); }
});
