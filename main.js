// main.js — برنامج الحضور والانصراف (Electron / ويندوز)
const { app, BrowserWindow, Menu, shell } = require('electron');
const path = require('path');
const { setupAutoUpdate } = require('./updater-main');

app.setAppUserModelId('com.attendance.dashboard'); // لازم يطابق appId في package.json

let win = null;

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

  win.once('ready-to-show', () => { win.maximize(); win.show(); });
  win.loadFile(path.join(__dirname, 'index.html'));

  // الروابط الخارجية تُفتح في المتصفح، ولا تُفتح نوافذ داخل البرنامج
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  // منع التنقل بعيدًا عن صفحة البرنامج (مثلًا لو تم سحب ملف وإفلاته فوق النافذة)
  win.webContents.on('will-navigate', (e, url) => {
    if (url !== win.webContents.getURL()) e.preventDefault();
  });
  // F12 لأدوات المطوّر أثناء التطوير فقط (npm start)
  if (!app.isPackaged) {
    win.webContents.on('before-input-event', (_e, input) => {
      if (input.type === 'keyDown' && input.key === 'F12') win.webContents.toggleDevTools();
    });
  }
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
    createWindow();
    setupAutoUpdate(() => win);                 // فحص التحديثات من GitHub (للنسخة المثبّتة فقط)
  });
  app.on('window-all-closed', () => app.quit());
}
