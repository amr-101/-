// يتأكد إن ملفات المشروع الأساسية موجودة في جذر المشروع قبل البناء، ويوقف البناء برسالة واضحة لو ناقصة
const fs = require('fs'); const path = require('path');
const root = path.join(__dirname, '..');
const need = ['main.js', 'preload.js', 'store.js', 'device.js', 'zk-client.js', 'zk-secure.js', 'updater-main.js', 'license-main.js', 'hr.js', 'lic.js', 'index.html'];
const miss = need.filter((f) => !fs.existsSync(path.join(root, f)));
if (miss.length) {
  console.error('\n❌ ملفات ناقصة في جذر المشروع: ' + miss.join(', '));
  console.error('   تأكد أنها مرفوعة على GitHub بجانب package.json (وأن اسم صفحة الواجهة index.html بالظبط).');
  const htmls = fs.readdirSync(root).filter((n) => /\.html?$/i.test(n));
  if (htmls.length) console.error('   ملفات html الموجودة: ' + htmls.join(', '));
  process.exit(1);
}
console.log('check-files: كل الملفات الأساسية موجودة');
