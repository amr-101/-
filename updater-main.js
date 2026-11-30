// updater-main.js — التحديث التلقائي من GitHub Releases (عملية main في Electron)
// الاستخدام في main.js:
//   const { setupAutoUpdate } = require('./updater-main');
//   app.whenReady().then(() => { createWindow(); setupAutoUpdate(() => win); });
// يعمل في النسخة المثبّتة فقط (app.isPackaged). أي فشل (لا إنترنت...) صامت ولا يؤثر على البرنامج.
const { app, ipcMain } = require('electron');
const path = require('path');
const fs = require('fs');

let getWin = () => null;
let autoUpdater = null;
let manualCheck = false;               // الفحص اليدوي يعرض النافذة دائمًا
let downloading = false;
const dismissedVersions = new Set();   // «ليس الآن» → لا نسأل مرة أخرى في نفس الجلسة (الفحص التلقائي فقط)

const sendUpdate = (msg) => {
  try { const w = getWin(); if (w && !w.isDestroyed()) w.webContents.send('update', msg); } catch { /* ignore */ }
};

// رسائل خطأ واضحة بالعربي + سجل في userData/update.log
function explainUpdateError(e) {
  const m = String((e && (e.message || e.code)) || e || '');
  try { fs.appendFileSync(path.join(app.getPath('userData'), 'update.log'), `[${new Date().toISOString()}] ${m.slice(0, 600)}\n`); } catch { /* ignore */ }
  let message = 'تعذر التحقق من التحديثات.';
  if (/ENOENT.*app-update|app-update\.yml/i.test(m)) message = 'هذه النسخة لم تُبنَ بإعدادات التحديث. ابنِها من GitHub Actions ثم ثبّتها.';
  else if (/404|Cannot find latest|latest\.yml|No published versions|Unable to find latest version/i.test(m)) message = 'لم يُعثر على إصدار منشور على GitHub: إما لم يُنشر Release بعد، أو الـ repository خاص، أو ملف latest.yml غير موجود.';
  else if (/401|403|rate limit/i.test(m)) message = 'GitHub رفض الطلب: قد يكون الـ repository خاصًا أو تم تجاوز حد الطلبات.';
  else if (/ENOTFOUND|ECONNREFUSED|ETIMEDOUT|ECONNRESET|EAI_AGAIN|ERR_INTERNET|ERR_NAME|ERR_CONNECTION|net::/i.test(m)) message = 'تعذر الوصول إلى GitHub. تأكد من الإنترنت ومن أن جدار الحماية أو الـ VPN لا يمنع github.com.';
  return { ok: false, message, detail: m.replace(/\s+/g, ' ').slice(0, 220) };
}

// ---- IPC (تُسجَّل مرة واحدة) ----
ipcMain.handle('update-download', async () => {
  if (!autoUpdater || downloading) return { ok: false };
  downloading = true;
  try { await autoUpdater.downloadUpdate(); return { ok: true }; }
  catch (e) { downloading = false; return explainUpdateError(e); }
});
ipcMain.handle('update-install', () => {
  try { require('./store').backupNow('pre-update'); } catch { /* ignore */ }   // نسخة احتياطية قبل التحديث
  if (autoUpdater) autoUpdater.quitAndInstall(true, true);                      // silent + إعادة تشغيل
});
ipcMain.handle('update-dismiss', (_e, v) => { if (v) dismissedVersions.add(String(v)); });
ipcMain.handle('app-info', () => ({ version: app.getVersion(), packaged: app.isPackaged }));
ipcMain.handle('check-update', async () => {
  if (!autoUpdater) return { ok: false, message: 'التحديث التلقائي يعمل في النسخة المثبّتة على ويندوز فقط.' };
  try {
    manualCheck = true;
    const r = await autoUpdater.checkForUpdates();
    const v = r && r.updateInfo && r.updateInfo.version;
    const available = !!(r && (r.isUpdateAvailable ?? (v && v !== app.getVersion())));
    return available
      ? { ok: true, available: true, version: v, message: `يوجد إصدار جديد ${v}.` }
      : { ok: true, available: false, message: 'أنت تستخدم أحدث إصدار.' };
  } catch (e) { return explainUpdateError(e); }
  finally { manualCheck = false; }
});

function setupAutoUpdate(winGetter) {
  if (typeof winGetter === 'function') getWin = winGetter;
  if (!app.isPackaged) return;
  try { ({ autoUpdater } = require('electron-updater')); } catch { return; }

  autoUpdater.autoDownload = false;          // لا ننزّل إلا بعد موافقة العميل
  autoUpdater.autoInstallOnAppQuit = false;

  autoUpdater.on('update-available', (info) => {
    if (manualCheck || !dismissedVersions.has(info.version)) sendUpdate({ type: 'available', version: info.version });
  });
  autoUpdater.on('download-progress', (p) => sendUpdate({ type: 'progress', percent: Math.round(p.percent || 0) }));
  autoUpdater.on('update-downloaded', (info) => { downloading = false; sendUpdate({ type: 'ready', version: info.version }); });
  autoUpdater.on('error', (e) => {
    const r = explainUpdateError(e);
    if (downloading) { downloading = false; sendUpdate({ type: 'error', message: r.message }); }
  });

  const check = () => autoUpdater.checkForUpdates().catch(() => {});
  setTimeout(check, 15000);                       // بعد 15 ثانية من التشغيل
  setInterval(check, 6 * 60 * 60 * 1000);         // ثم كل 6 ساعات
}

module.exports = { setupAutoUpdate };
