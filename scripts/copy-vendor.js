// scripts/copy-vendor.js — ينسخ مكتبات الواجهة (Excel / الرسوم / PDF) من node_modules إلى مجلد vendor/
// يعمل تلقائيًا بعد npm install. لو الملف موجود مسبقًا في vendor/ لا يستبدله.
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const LIBS = [
  ['xlsx/dist/xlsx.full.min.js',            'xlsx.js'],
  ['chart.js/dist/chart.umd.js',            'chart.js'],
  ['jspdf/dist/jspdf.umd.min.js',           'jspdf.js'],
  ['html2canvas/dist/html2canvas.min.js',   'html2canvas.js']
];

fs.mkdirSync(path.join(root, 'vendor'), { recursive: true });
let bad = 0;
for (const [from, to] of LIBS) {
  const dst = path.join(root, 'vendor', to);
  if (fs.existsSync(dst) && fs.statSync(dst).size > 1000) { console.log('vendor: موجود مسبقًا ->', to); continue; }
  const src = path.join(root, 'node_modules', from);
  if (!fs.existsSync(src)) { console.error('vendor: لم أجد', from, '(نفّذ npm install)'); bad++; continue; }
  fs.copyFileSync(src, dst);
  console.log('vendor: تم نسخ', to);
}
if (bad) process.exit(1);
