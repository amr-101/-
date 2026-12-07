// main.js — برنامج الحضور والانصراف (Electron / ويندوز)
const { app, BrowserWindow, Menu, shell } = require('electron');
const path = require('path');
const fs = require('fs');

// بعض أجهزة ويندوز (كروت شاشة/تعريفات/أجهزة افتراضية) تعرض نافذة بيضاء فاضية مع Electron — إيقاف تسريع الكرت يحل المشكلة والواجهة خفيفة ولا تحتاجه
app.disableHardwareAcceleration();

// سجل بسيط لتشخيص أي مشكلة: %APPDATA%\attendance-system\logs\main.log
function log(...a) {
  try {
    const dir = path.join(app.getPath('userData'), 'logs'); fs.mkdirSync(dir, { recursive: true });
    const f = path.join(dir, 'main.log');
    try { if (fs.statSync(f).size > 500000) fs.renameSync(f, f + '.old'); } catch { /* ignore */ }
    fs.appendFileSync(f, `[${new Date().toISOString()}] ${a.join(' ')}\n`);
  } catch { /* ignore */ }
}
const { setupAutoUpdate } = require('./updater-main');
const store = require('./store');
const device = require('./device');
const license = require('./license-main');

app.setAppUserModelId('com.attendance.dashboard'); // لازم يطابق appId في package.json

let win = null;

const safeList = (d) => { try { return fs.readdirSync(d); } catch { return []; } };
// يبحث عن صفحة الواجهة: index.html أولًا، ثم أي ملف index*.html أو أي .html (احتياطًا لو اتغيّر اسمه عند رفعه)
function findPage() {
  const want = path.join(__dirname, 'index.html');
  if (fs.existsSync(want)) return want;
  const l = safeList(__dirname).filter((n) => /\.html?$/i.test(n));
  const pick = l.find((n) => /^index/i.test(n)) || l[0];
  return pick ? path.join(__dirname, pick) : null;
}

function createWindow() {
  win = new BrowserWindow({
    width: 1366,
    height: 850,
    minWidth: 900,
    minHeight: 600,
    show: false,
    title: 'لوحة الحضور والانصراف',
    icon: path.join(__dirname, 'build', 'icon.png'),
    backgroundColor: '#f5f6fb',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false
    }
  });

  let shown = false;
  const showWin = () => { if (shown || !win || win.isDestroyed()) return; shown = true; win.maximize(); win.show(); };
  win.once('ready-to-show', showWin);
  setTimeout(showWin, 4000);                    // لو ready-to-show ما اشتغلتش لأي سبب
  const wc = win.webContents;
  wc.on('did-fail-load', (_e, code, desc, url) => log('did-fail-load', code, desc, url));
  wc.on('render-process-gone', (_e, d) => { log('render-process-gone', JSON.stringify(d)); if (win && !win.isDestroyed()) win.reload(); });
  wc.on('unresponsive', () => log('unresponsive'));
  wc.on('preload-error', (_e, p, err) => log('preload-error', p, err && err.message));
  wc.on('console-message', (_e, level, msg, line, src) => { if (level >= 2) log('renderer-error', msg, src + ':' + line); });
  // فحص ذاتي: لو بعد التحميل لا تظهر شاشة الدخول ولا البرنامج (شاشة بيضاء) نعيد التحميل مرة، ثم نعرض رسالة الخطأ
  let retried = false;
  wc.on('did-finish-load', () => {
    setTimeout(async () => {
      try {
        const okv = await wc.executeJavaScript("(()=>{const v=i=>{const e=document.getElementById(i);return !!e&&!e.classList.contains('hide')&&e.getClientRects().length>0};return v('login')||v('shell')})()");
        if (!okv) { log('blank-screen detected, retried=' + retried); if (!retried) { retried = true; wc.reloadIgnoringCache(); } }
      } catch (e) { log('health-check failed', e && e.message); }
    }, 2500);
  });
  const page = findPage();
  if (page) win.loadFile(page);
  else {
    log('index.html missing in', __dirname, JSON.stringify(safeList(__dirname)));
    win.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent('<html dir="rtl"><body style="font-family:Segoe UI,Tahoma;padding:40px;background:#f5f6fb;color:#1b2033"><h2>ملف واجهة البرنامج (index.html) غير موجود داخل النسخة المثبّتة</h2><p>المشكلة في ملفات البناء وليست في بياناتك. تأكد أن ملف <b>index.html</b> موجود في جذر المشروع على GitHub (بجانب package.json) ثم أعد البناء.</p></body></html>'));
  }

  // الروابط الخارجية تُفتح في المتصفح، ولا تُفتح نوافذ داخل البرنامج
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  // منع التنقل بعيدًا عن صفحة البرنامج (مثلًا لو تم سحب ملف وإفلاته فوق النافذة)
  win.webContents.on('will-navigate', (e, url) => {
    if (url !== win.webContents.getURL()) e.preventDefault();
  });
  // F12 أو Ctrl+Shift+I لأدوات المطوّر (للتشخيص)
  wc.on('before-input-event', (_e, input) => {
    if (input.type === 'keyDown' && (input.key === 'F12' || (input.control && input.shift && /^i$/i.test(input.key)))) wc.toggleDevTools();
  });
  win.on('closed', () => { win = null; });
}

if (!app.requestSingleInstanceLock()) {
  app.quit();                                   // نسخة واحدة فقط من البرنامج
} else {
  app.on('second-instance', () => {
    if (win) { if (win.isMinimized()) win.restore(); win.focus(); }
  });
  app.whenReady().then(() => {
    Menu.setApplicationMenu(null);
    store.init();                               // حفظ دائم + نسخ احتياطي (قبل فتح النافذة)
    license.init();                             // الترخيص: رقم الجهاز + حالة التجربة/الاشتراك
    device.init(() => win);                     // ربط جهاز البصمة + مراقبة مجلد التصدير
    createWindow();
    setupAutoUpdate(() => win);                 // فحص التحديثات من GitHub (للنسخة المثبّتة فقط)
  });
  app.on('window-all-closed', () => app.quit());
}
