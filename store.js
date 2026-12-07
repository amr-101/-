// store.js — حفظ دائم لبيانات البرنامج على القرص + نسخ احتياطي تلقائي (عملية main)
//  - كل تغيير في بيانات البرنامج (مفاتيح att_*) يُنسخ إلى ملف snapshot.json بكتابة آمنة (ملف مؤقت ثم استبدال + نسخة .bak).
//  - لو ذاكرة المتصفح اتمسحت، يسترجعها preload.js من هذا الملف قبل ما الواجهة تفتح.
//  - نسخة احتياطية يومية تلقائية في مجلد يختاره المستخدم (الافتراضي: المستندات\AttendanceBackups)،
//    ونسخة قبل كل تحديث وقبل أي استرجاع، مع الاحتفاظ بآخر KEEP نسخة.
const { app, ipcMain, dialog, shell, BrowserWindow } = require('electron');
const fs = require('fs');
const path = require('path');

const KEEP = 30;
const NAME = /^attendance-backup-\d{4}-\d{2}-\d{2}_\d{4}(?:-[a-z]+(?:-[a-z]+)?)?\.json$/;
const REASONS = new Set(['manual', 'auto', 'pre-update', 'pre-restore']);

let data = {};
let timer = null;

const userDir = () => path.join(app.getPath('userData'), 'data');
const mirrorFile = () => path.join(userDir(), 'snapshot.json');   // نسخة ثانية احتياطية خارج مجلد البرنامج
// مجلد DATABASE بجانب البرنامج (قاعدة البيانات database.json + مجلد files للمستندات). لو المكان للقراءة فقط نرجع لمجلد بيانات المستخدم.
let dbPath = null, dbFallback = false;
function dbDir() {
  if (dbPath) return dbPath;
  const base = app.isPackaged ? path.dirname(process.execPath) : __dirname;
  const cand = process.env.ATT_DATABASE_DIR || path.join(base, 'DATABASE');   // ATT_DATABASE_DIR: لنقل المجلد لمكان آخر (اختياري)
  try { fs.mkdirSync(cand, { recursive: true }); const t = path.join(cand, '.w'); fs.writeFileSync(t, '1'); fs.unlinkSync(t); dbPath = cand; }
  catch { dbPath = path.join(app.getPath('userData'), 'DATABASE'); fs.mkdirSync(dbPath, { recursive: true }); dbFallback = true; }
  return dbPath;
}
const snapFile = () => path.join(dbDir(), 'database.json');
const filesRoot = () => path.join(dbDir(), 'files');
const cfgFile = () => path.join(userDir(), 'config.json');
const pad = (n) => String(n).padStart(2, '0');
const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const okKey = (k) => typeof k === 'string' && k.startsWith('att_') && k.length < 80;

function readJSON(f, fallback) {
  try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return fallback; }
}
function writeAtomic(f, text, keepBak) {
  fs.mkdirSync(path.dirname(f), { recursive: true });
  const tmp = f + '.tmp';
  fs.writeFileSync(tmp, text);
  if (keepBak) { try { if (fs.existsSync(f)) fs.copyFileSync(f, f + '.bak'); } catch { /* ignore */ } }
  fs.renameSync(tmp, f);
}

const okObj = (d) => d && typeof d === 'object' && !Array.isArray(d);
const mt = (f) => { try { return fs.statSync(f).mtimeMs; } catch { return 0; } };
function readFirst(f) { let d = readJSON(f, null); if (!okObj(d)) d = readJSON(f + '.bak', null); return okObj(d) ? d : null; }
function load() {
  // نقرأ من DATABASE ومن النسخة الثانية (بيانات المستخدم، وفيها بيانات الإصدارات السابقة) ونعتمد الأحدث؛ ولو DATABASE اتمسح بالكامل (إعادة تثبيت) نرجع من النسخة الثانية
  const a = readFirst(snapFile()), b = readFirst(mirrorFile());
  if (a && b) { data = mt(snapFile()) >= mt(mirrorFile()) ? a : b; if (!Object.keys(data).length) data = Object.keys(a).length ? a : b; }
  else data = a || b || {};
  if (Object.keys(data).length && !a) { try { writeAtomic(snapFile(), JSON.stringify(data), false); } catch { /* ignore */ } }
}
function flush() {
  clearTimeout(timer); timer = null;
  const txt = JSON.stringify(data);
  try { writeAtomic(snapFile(), txt, true); } catch (e) { console.error('store flush failed:', e.message); }
  try { writeAtomic(mirrorFile(), txt, false); } catch { /* ignore */ }
}
function schedule() { clearTimeout(timer); timer = setTimeout(flush, 400); }

const cfg = () => ({ backupDir: path.join(app.getPath('documents'), 'AttendanceBackups'), lastAuto: '', ...readJSON(cfgFile(), {}) });
const saveCfg = (c) => writeAtomic(cfgFile(), JSON.stringify(c), false);

function listBackups() {
  const c = cfg();
  let files = [];
  try {
    files = fs.readdirSync(c.backupDir).filter((n) => NAME.test(n)).map((n) => {
      const st = fs.statSync(path.join(c.backupDir, n));
      return { name: n, size: st.size, mtime: st.mtimeMs };
    });
  } catch { /* المجلد غير موجود بعد */ }
  files.sort((a, b) => (a.name < b.name ? 1 : -1));
  return files;
}
function prune() {
  const c = cfg();
  listBackups().slice(KEEP).forEach((f) => { try { fs.unlinkSync(path.join(c.backupDir, f.name)); } catch { /* ignore */ } });
}

function backupNow(reason = 'manual') {
  if (!REASONS.has(reason)) reason = 'manual';
  if (!Object.keys(data).length) return { ok: false, message: 'لا توجد بيانات لحفظها بعد.' };
  flush();
  const c = cfg(), d = new Date();
  const name = `attendance-backup-${ymd(d)}_${pad(d.getHours())}${pad(d.getMinutes())}${reason === 'manual' ? '' : '-' + reason}.json`;
  try {
    writeAtomic(path.join(c.backupDir, name), JSON.stringify(data), false);
    prune();
    if (reason === 'auto') { c.lastAuto = ymd(d); saveCfg(c); }
    return { ok: true, file: name, dir: c.backupDir };
  } catch (e) {
    return { ok: false, message: 'تعذر حفظ النسخة الاحتياطية في ' + c.backupDir + ' — ' + e.message };
  }
}
function autoTick() {
  try { if (Object.keys(data).length && cfg().lastAuto !== ymd(new Date())) backupNow('auto'); } catch { /* ignore */ }
}

function info() {
  const c = cfg(), files = listBackups();
  return { dir: c.backupDir, keep: KEEP, lastAuto: c.lastAuto, count: files.length, files: files.slice(0, KEEP) };
}

function init() {
  load();
  ipcMain.on('store-load-sync', (e) => { e.returnValue = data; });
  ipcMain.on('store-set', (_e, k, v) => { if (okKey(k) && typeof v === 'string' && v.length < 50e6) { data[k] = v; schedule(); } });
  ipcMain.on('store-remove', (_e, k) => { if (okKey(k)) { delete data[k]; schedule(); } });
  ipcMain.on('store-clear', () => { data = {}; schedule(); });
  ipcMain.on('store-bulk', (_e, obj) => {
    if (!obj || typeof obj !== 'object') return;
    for (const [k, v] of Object.entries(obj)) if (okKey(k) && typeof v === 'string') data[k] = v;
    schedule();
  });

  const safe = (s) => String(s || '').replace(/[^\w\u0600-\u06FF.\- ]/g, '_').replace(/\.{2,}/g, '_').replace(/^\./, '_').slice(0, 80) || 'file';
  const inRoot = (rel) => { const abs = path.resolve(filesRoot(), String(rel || '')); return abs.startsWith(path.resolve(filesRoot()) + path.sep) ? abs : null; };
  ipcMain.handle('db-info', () => {
    let n = 0, size = 0;
    const walk = (d) => { try { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) walk(p); else { n++; size += fs.statSync(p).size; } } } catch { /* ignore */ } };
    walk(filesRoot());
    return { dir: dbDir(), fallback: dbFallback, files: n, filesSize: size, dbSize: mt(snapFile()) ? fs.statSync(snapFile()).size : 0 };
  });
  ipcMain.handle('db-open', () => shell.openPath(dbDir()));
  ipcMain.handle('file-save', (_e, key, name, bytes) => {
    try {
      const buf = Buffer.from(bytes);
      if (!buf.length || buf.length > 25 * 1024 * 1024) return { ok: false, message: 'حجم الملف غير مسموح (الحد الأقصى 25 ميجا)' };
      const rel = path.join(safe(key), Date.now().toString(36) + '-' + safe(name));
      const abs = inRoot(rel); fs.mkdirSync(path.dirname(abs), { recursive: true }); fs.writeFileSync(abs, buf);
      return { ok: true, id: rel.split(path.sep).join('/') };
    } catch (e) { return { ok: false, message: 'تعذر حفظ الملف: ' + e.message }; }
  });
  ipcMain.handle('file-open', (_e, id) => { const a = inRoot(id); return a && fs.existsSync(a) ? shell.openPath(a) : 'not found'; });
  ipcMain.handle('file-read', (_e, id) => { const a = inRoot(id); try { return a && fs.statSync(a).size < 12e6 ? fs.readFileSync(a) : null; } catch { return null; } });
  ipcMain.handle('file-delete', (_e, id) => { const a = inRoot(id); try { if (a) fs.unlinkSync(a); return true; } catch { return false; } });

  ipcMain.handle('backup-info', () => info());
  ipcMain.handle('backup-now', (_e, reason) => backupNow(reason));
  ipcMain.handle('backup-choose', async (e) => {
    const win = BrowserWindow.fromWebContents(e.sender);
    const r = await dialog.showOpenDialog(win, { title: 'اختر مجلد النسخ الاحتياطي', properties: ['openDirectory', 'createDirectory'] });
    if (!r.canceled && r.filePaths[0]) { const c = cfg(); c.backupDir = r.filePaths[0]; saveCfg(c); }
    return info();
  });
  ipcMain.handle('backup-read', (_e, name) => {
    if (typeof name !== 'string' || !NAME.test(name)) return null;
    try { return fs.readFileSync(path.join(cfg().backupDir, name), 'utf8'); } catch { return null; }
  });
  ipcMain.handle('backup-open', async () => {
    const c = cfg();
    try { fs.mkdirSync(c.backupDir, { recursive: true }); } catch { /* ignore */ }
    return shell.openPath(c.backupDir);
  });

  setTimeout(autoTick, 20000);
  setInterval(autoTick, 60 * 60 * 1000);
  app.on('before-quit', () => { flush(); autoTick(); });
}

module.exports = { init, backupNow, flush, dbDir, _test: { get data() { return data; }, load, info, listBackups, NAME } };
