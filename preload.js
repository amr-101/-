// preload.js — جسر آمن بين الواجهة وعملية main (contextIsolation مفعّل)
const { contextBridge, ipcRenderer } = require('electron');

// ---- استرجاع البيانات من نسخة القرص لو ذاكرة المتصفح اتمسحت (يحصل قبل ما الواجهة تقرأ أي بيانات) ----
let restored = false;
try {
  const snap = ipcRenderer.sendSync('store-load-sync') || {};
  if (localStorage.getItem('att_users') == null && snap.att_users) {
    for (const [k, v] of Object.entries(snap)) localStorage.setItem(k, v);
    restored = true;
  } else if (localStorage.getItem('att_users') != null && !snap.att_users) {
    const o = {};                                   // أول تشغيل بعد التحديث: انسخ البيانات الحالية للقرص
    for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k.startsWith('att_')) o[k] = localStorage.getItem(k); }
    ipcRenderer.send('store-bulk', o);
  }
} catch { /* ignore */ }
contextBridge.exposeInMainWorld('appRestored', restored);

contextBridge.exposeInMainWorld('appStore', {
  set:    (k, v) => ipcRenderer.send('store-set', k, v),
  remove: (k) => ipcRenderer.send('store-remove', k),
  clear:  () => ipcRenderer.send('store-clear')
});
contextBridge.exposeInMainWorld('appBackup', {
  info:       () => ipcRenderer.invoke('backup-info'),
  now:        (reason) => ipcRenderer.invoke('backup-now', reason),
  choose:     () => ipcRenderer.invoke('backup-choose'),
  read:       (name) => ipcRenderer.invoke('backup-read', name),
  openFolder: () => ipcRenderer.invoke('backup-open')
});

contextBridge.exposeInMainWorld('appDb', {
  info:       () => ipcRenderer.invoke('db-info'),
  openFolder: () => ipcRenderer.invoke('db-open'),
  saveFile:   (key, name, bytes) => ipcRenderer.invoke('file-save', key, name, bytes),
  openFile:   (id) => ipcRenderer.invoke('file-open', id),
  readFile:   (id) => ipcRenderer.invoke('file-read', id),
  deleteFile: (id) => ipcRenderer.invoke('file-delete', id)
});

contextBridge.exposeInMainWorld('appDevice', {
  test:        (cfg) => ipcRenderer.invoke('device-test', cfg),
  pull:        (cfg) => ipcRenderer.invoke('device-pull', cfg),
  users:       (cfg) => ipcRenderer.invoke('device-users', cfg),
  push:        (cfg, list) => ipcRenderer.invoke('device-push', cfg, list),
  syncTime:    (cfg) => ipcRenderer.invoke('device-sync-time', cfg),
  enroll:      (cfg, user) => ipcRenderer.invoke('device-enroll', cfg, user),
  enrollCancel: () => ipcRenderer.invoke('device-enroll-cancel'),
  onEnroll:    (cb) => { ipcRenderer.on('enroll-progress', (_e, p) => cb(p)); },
  watchGet:    () => ipcRenderer.invoke('watch-get'),
  watchChoose: () => ipcRenderer.invoke('watch-choose'),
  watchSet:    (on) => ipcRenderer.invoke('watch-set', on),
  onFile:      (cb) => { ipcRenderer.on('import-file', (_e, m) => cb(m)); }
});

contextBridge.exposeInMainWorld('appUpdater', {
  getInfo:        () => ipcRenderer.invoke('app-info'),
  checkUpdate:    () => ipcRenderer.invoke('check-update'),
  downloadUpdate: () => ipcRenderer.invoke('update-download'),
  installUpdate:  () => ipcRenderer.invoke('update-install'),
  dismissUpdate:  (v) => ipcRenderer.invoke('update-dismiss', v),
  onUpdate:       (cb) => { ipcRenderer.on('update', (_e, msg) => cb(msg)); }
});

contextBridge.exposeInMainWorld('appLic', {
  deviceInfo: () => ipcRenderer.invoke('device-info'),
  get: () => ipcRenderer.invoke('lic-get'),
  put: (st) => ipcRenderer.invoke('lic-put', st),
});
