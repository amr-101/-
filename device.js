// device.js — الربط مع جهاز البصمة (عملية main)
//  1) سحب مباشر من أجهزة ZKTeco عبر الشبكة (مكتبة node-zklib، منفذ 4370 افتراضيًا)
//  2) مراقبة مجلد التصدير: أي ملف Excel/CSV جديد أو معدّل يُرسل للواجهة لاستيراده تلقائيًا
// الواجهة هي التي تحوّل الحركات لسجلات حضور وتدمجها بنفس مسار «رفع ملف حضور».
const { app, ipcMain, dialog, BrowserWindow } = require('electron');
const fs = require('fs');
const path = require('path');

let getWin = () => null;
let watcher = null;
const timers = new Map();

const pad = (n) => String(n).padStart(2, '0');
const fmt = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
const cfgFile = () => path.join(app.getPath('userData'), 'data', 'device.json');
const readCfg = () => { try { return JSON.parse(fs.readFileSync(cfgFile(), 'utf8')); } catch { return {}; } };
const writeCfg = (c) => { fs.mkdirSync(path.dirname(cfgFile()), { recursive: true }); fs.writeFileSync(cfgFile(), JSON.stringify(c)); };

const EXT = /\.(xlsx|xls|csv)$/i;
const sig = (st) => `${st.size}-${Math.round(st.mtimeMs)}`;

// ---------- أخطاء مفهومة بالعربي ----------
function explain(e, ip, port) {
  const m = String((e && (e.message || e.code || (e.err && e.err.message))) || e || '');
  let message = 'تعذر الاتصال بجهاز البصمة.';
  if (/ETIMEDOUT|TIMEOUT|timed? ?out|EHOSTUNREACH|ENETUNREACH|ECONNREFUSED|ECONNRESET|EADDRNOTAVAIL|ENOTFOUND|EAI_AGAIN|socket/i.test(m)) {
    message = `تعذر الوصول إلى جهاز البصمة على ${ip}:${port}. تأكد أن الجهاز شغّال ومتصل بنفس الشبكة، وأن رقم IP والمنفذ (الافتراضي 4370) صحيحين، وأن جدار الحماية لا يمنع الاتصال.`;
  } else if (/Cannot find module/i.test(m)) {
    message = 'مكتبة الاتصال بالجهاز (node-zklib) غير موجودة في هذه النسخة. أعد بناء البرنامج بعد npm install.';
  }
  return { ok: false, message, detail: m.replace(/\s+/g, ' ').slice(0, 200) };
}

function cleanTarget(cfg) {
  const ip = String((cfg && cfg.ip) || '').trim();
  const port = Math.round(+((cfg && cfg.port) || 4370));
  if (!/^[A-Za-z0-9.\-]{1,100}$/.test(ip)) return { error: 'اكتب عنوان IP صحيح للجهاز (مثال 192.168.1.201)' };
  if (!(port >= 1 && port <= 65535)) return { error: 'رقم المنفذ غير صحيح' };
  return { ip, port };
}

async function withDevice(ip, port, fn) {
  const ZK = require('node-zklib');
  const z = new ZK(ip, port, 10000, 4000);
  await z.createSocket();
  try { return await fn(z); }
  finally { try { await z.disconnect(); } catch { /* ignore */ } }
}
const arr = (r) => (Array.isArray(r) ? r : (r && Array.isArray(r.data) ? r.data : []));

async function test(cfg) {
  const t = cleanTarget(cfg); if (t.error) return { ok: false, message: t.error };
  try {
    const info = await withDevice(t.ip, t.port, async (z) => { try { return await z.getInfo(); } catch { return {}; } });
    return { ok: true, users: info && info.userCounts != null ? info.userCounts : null, logs: info && info.logCounts != null ? info.logCounts : null, message: 'تم الاتصال بالجهاز بنجاح.' };
  } catch (e) { return explain(e, t.ip, t.port); }
}

async function pull(cfg) {
  const t = cleanTarget(cfg); if (t.error) return { ok: false, message: t.error };
  const days = Math.min(400, Math.max(1, Math.round(+(cfg && cfg.days) || 35)));
  const since = Date.now() - days * 864e5;
  try {
    const { logs, users } = await withDevice(t.ip, t.port, async (z) => {
      const logs = arr(await z.getAttendances());
      let users = [];
      try { users = arr(await z.getUsers()); } catch { /* بعض الأجهزة لا تُرجع المستخدمين */ }
      return { logs, users };
    });
    const punches = [];
    for (const l of logs) {
      const d = l && l.recordTime ? new Date(l.recordTime) : null;
      if (!d || isNaN(d) || d.getTime() < since) continue;
      punches.push({ id: String(l.deviceUserId), ts: fmt(d) });
      if (punches.length >= 300000) break;
    }
    const names = {};
    for (const u of users) { if (u && u.userId != null && u.name) names[String(u.userId)] = String(u.name).replace(/\0/g, '').trim(); }
    return { ok: true, punches, names, total: logs.length, count: punches.length };
  } catch (e) { return explain(e, t.ip, t.port); }
}

// ---------- مراقبة المجلد ----------
function sendFile(file, buf) {
  const w = getWin();
  if (w && !w.isDestroyed()) w.webContents.send('import-file', { name: path.basename(file), data: buf });
}
function baseline(dir) {          // الملفات الموجودة وقت التفعيل لا تُستورد، فقط الجديد/المعدّل بعدها
  const c = readCfg(); c.processed = {};
  try { for (const n of fs.readdirSync(dir)) if (EXT.test(n) && !n.startsWith('~$')) { try { c.processed[n] = sig(fs.statSync(path.join(dir, n))); } catch { /* ignore */ } } } catch { /* ignore */ }
  writeCfg(c);
}
function handleChange(dir, name) {
  if (!name || !EXT.test(name) || name.startsWith('~$')) return;
  clearTimeout(timers.get(name));
  timers.set(name, setTimeout(() => {
    timers.delete(name);
    const f = path.join(dir, name);
    try {
      const st = fs.statSync(f); if (!st.isFile()) return;
      const c = readCfg(); c.processed = c.processed || {};
      if (c.processed[name] === sig(st)) return;                 // تم استيراده من قبل
      const buf = fs.readFileSync(f);
      c.processed[name] = sig(st); writeCfg(c);
      sendFile(f, buf);
    } catch { /* الملف مقفول أو اتحذف: ينتظر التغيير التالي */ }
  }, 1500));
}
function stopWatch() { if (watcher) { try { watcher.close(); } catch { /* ignore */ } watcher = null; } }
function startWatch(dir) {
  stopWatch();
  try { watcher = fs.watch(dir, { persistent: false }, (_ev, name) => handleChange(dir, name && String(name))); return true; }
  catch { return false; }
}
const watchState = () => { const c = readCfg(); return { dir: c.watchDir || '', on: !!c.watchOn && !!watcher }; };

function init(winGetter) {
  if (typeof winGetter === 'function') getWin = winGetter;
  ipcMain.handle('device-test', (_e, cfg) => test(cfg));
  ipcMain.handle('device-pull', (_e, cfg) => pull(cfg));
  ipcMain.handle('watch-get', () => watchState());
  ipcMain.handle('watch-choose', async (e) => {
    const r = await dialog.showOpenDialog(BrowserWindow.fromWebContents(e.sender), { title: 'اختر المجلد الذي يُصدَّر إليه ملف الحضور', properties: ['openDirectory'] });
    if (!r.canceled && r.filePaths[0]) {
      const c = readCfg(); c.watchDir = r.filePaths[0]; c.watchOn = false; writeCfg(c); stopWatch();
    }
    return watchState();
  });
  ipcMain.handle('watch-set', (_e, on) => {
    const c = readCfg();
    if (on) {
      if (!c.watchDir || !fs.existsSync(c.watchDir)) return { ...watchState(), ok: false, message: 'اختر مجلدًا موجودًا أولًا.' };
      baseline(c.watchDir);
      const ok = startWatch(c.watchDir);
      const c2 = readCfg(); c2.watchOn = ok; writeCfg(c2);
      return { ...watchState(), ok, message: ok ? '' : 'تعذر مراقبة هذا المجلد.' };
    }
    stopWatch(); c.watchOn = false; writeCfg(c);
    return { ...watchState(), ok: true };
  });
  const c = readCfg();
  if (c.watchOn && c.watchDir && fs.existsSync(c.watchDir)) {   // استئناف المراقبة بعد إعادة التشغيل (الملفات الجديدة أثناء الإغلاق تُستورد)
    if (startWatch(c.watchDir)) {
      try { for (const n of fs.readdirSync(c.watchDir)) handleChange(c.watchDir, n); } catch { /* ignore */ }
    }
  }
}

module.exports = { init, _test: { explain, cleanTarget, pull, test, stopWatch } };
