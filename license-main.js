// الترخيص (جهة العملية الرئيسية): رقم الجهاز + حفظ حالة التجربة/الكود في مكانين خارج قاعدة البيانات
const fs = require('fs'), path = require('path'), os = require('os'), crypto = require('crypto');
const { app, ipcMain } = require('electron');
const DIR = 'AttendanceLic';
const files = () => [path.join(app.getPath('userData'), 'license.json'), path.join(app.getPath('appData'), DIR, 'state.json')];
const devFiles = () => [path.join(app.getPath('userData'), 'device.json'), path.join(app.getPath('appData'), DIR, 'device.json')];
const readJson = (f) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; } };
const uniqBy = (arr, k) => { const m = new Map(); for (const x of arr) if (x && x[k] != null && !m.has(x[k])) m.set(x[k], x); return [...m.values()]; };
function merge(a, b) {
  if (!a || !b) return a || b || {};
  const o = { ...b, ...a };
  o.trialStart = [a.trialStart, b.trialStart].filter(Boolean).sort()[0] || '';
  o.lastSeen = [a.lastSeen, b.lastSeen].filter(Boolean).sort().pop() || '';
  o.used = [...new Set([...(a.used || []), ...(b.used || [])])];
  o.exts = uniqBy([...(a.exts || []), ...(b.exts || [])], 'sn');
  o.license = a.license || b.license || '';
  o.wa = [a.wa, b.wa].filter(Boolean).sort((x, y) => (y.m || '').localeCompare(x.m || '') || (y.n || 0) - (x.n || 0))[0] || { m: '', n: 0 };
  return o;
}
function deviceId() {
  for (const f of devFiles()) { const s = readJson(f); if (s && s.id) return s.id; }
  const macs = Object.values(os.networkInterfaces()).flat().filter((i) => i && !i.internal && i.mac && i.mac !== '00:00:00:00:00:00').map((i) => i.mac).sort();
  const raw = [os.platform(), os.arch(), (os.cpus()[0] || {}).model || '', os.hostname(), macs[0] || '', os.userInfo().username].join('|');
  const id = crypto.createHash('sha256').update(raw).digest('hex').slice(0, 16).toUpperCase().match(/.{4}/g).join('-');
  for (const f of devFiles()) { try { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, JSON.stringify({ id })); } catch { /* ignore */ } }
  return id;
}
function init() {
  ipcMain.handle('lic-get', () => files().map(readJson).reduce((acc, x) => merge(acc, x), null) || {});
  ipcMain.handle('lic-put', (_e, st) => { for (const f of files()) { try { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, JSON.stringify(st)); } catch { /* ignore */ } } return true; });
  ipcMain.handle('device-info', () => ({ id: deviceId(), host: os.hostname(), os: `${os.type()} ${os.release()} ${os.arch()}`, version: app.getVersion() }));
}
module.exports = { init, merge, deviceId };
