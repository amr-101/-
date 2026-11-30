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

// خط Cairo مدمج (يعمل بدون إنترنت): نسخ ملفات woff2 للعربي واللاتيني وكتابة vendor/fonts.css. أي فشل هنا لا يوقف البناء (البرنامج يرجع لخط ويندوز).
try {
  const fdir = path.join(root, 'node_modules', '@fontsource-variable', 'cairo', 'files');
  const faces = [];
  for (const sub of ['arabic', 'latin']) {
    const name = `cairo-${sub}-wght-normal.woff2`;
    if (!fs.existsSync(path.join(fdir, name))) continue;
    fs.copyFileSync(path.join(fdir, name), path.join(root, 'vendor', name));
    const range = sub === 'arabic'
      ? 'U+0600-06FF,U+0750-077F,U+0870-088E,U+0890-0891,U+0897-08E1,U+08E3-08FF,U+200C-200E,U+2010-2011,U+204F,U+2E41,U+FB50-FDFF,U+FE70-FE74,U+FE76-FEFC'
      : 'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD';
    faces.push(`@font-face{font-family:'Cairo';font-style:normal;font-display:swap;font-weight:200 1000;src:url(${name}) format('woff2');unicode-range:${range}}`);
  }
  if (faces.length) { fs.writeFileSync(path.join(root, 'vendor', 'fonts.css'), faces.join('\n') + '\n'); console.log('vendor: خط Cairo جاهز'); }
  else { fs.writeFileSync(path.join(root, 'vendor', 'fonts.css'), '/* لم يُعثر على خط Cairo؛ يُستخدم خط النظام */\n'); console.warn('vendor: خط Cairo غير موجود، سيُستخدم خط النظام'); }
} catch (e) { console.warn('vendor: تعذر تجهيز الخط:', e.message); }
if (bad) process.exit(1);
