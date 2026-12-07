# حالة المشروع (ملف استكمال — اقرأه أولًا في أي شات جديد)
آخر تحديث: 2026-12-07 — الإصدار 1.2.0

## المشروع
لوحة حضور ورواتب عربية RTL (index.html + localStorage) في Electron لويندوز، تحديث من GitHub Releases.
- الكود: /home/claude/release/attendance-desktop/ (index.html مطابق لـ /home/claude/index__5_.html بـ cp؛ hr.js و lic.js يُنسخان من /home/claude)
- ثوابت: name=attendance-system, appId=com.attendance.dashboard، بدون إنترنت، RTL، أقل استهلاك توكن.

## تم واختُبر (آلي)
v1.1.0: حماية البيانات، جهاز ZK، واتساب، أيقونات/Cairo/Ctrl+K/تراجع، حل الشاشة البيضاء، جدول الشهر.
v1.2.0:
- التخزين في DATABASE (store.js+preload.js): store 27/27، store2 16/16.
- hr.js: بروفايل الموظف (10 تبويبات)، صفحة HR (تنبيهات/مؤشرات/هيكل/مطبوعات/عُهد/إعدادات)، الروابط (أسماء، أرقام اللوحة، Ctrl+K): hr.test 56/56.
- lic.js + license-main.js: تجربة 7 أيام، رقم الجهاز، تفعيل كود AT2، سماح 3 أيام، قراءة فقط (حجب كتابة على طبقة LS.set)، تمديد تجربة، حدود mc/mu/wa، ميزة hr، منع التلاعب بالتاريخ: lic.test 55/55، licmain 7/7.
- المولّد /home/claude/license-tools/license-generator.html: سماح/قراءة فقط، تذكير واتساب، تجديد بنفس الباقة، دفع وإيصال PDF (طباعة)، إيرادات، كود تمديد: gen.test 37/37 (والأكواد تُفعَّل داخل التطبيق فعليًا).
- انحدار: e2e 73، t2 62، t3 32، t4 29، t5 19، t6 16، t7 20، t8 5، mainjs 23، mainmock 18، devtest2 24 — كلها ناجحة.
- الاختبارات في scratchpad: /tmp/claude-0/-home-claude/336256bd-91bf-5910-ba5d-9be6e93e50a0/scratchpad/ (قد تُمسح).

## ملفات مهمة
- المفتاح الخاص: /home/claude/license-tools/keys.json (سري). العام داخل lic.js (LIC_PUB). الاسم/الرقم: CONTACT_NAME/CONTACT_PHONE أعلى lic.js.
- إعادة بناء المولّد: python3 license-tools/build-generator.py
- ZIP: /home/claude/attendance-desktop.zip (البرنامج) و /home/claude/license-generator.zip (المولّد + المفتاح — سري).

## لم يُنفَّذ / لم يُختبر (اذكره دائمًا)
- مدير يرى فريقه فقط: لم يُنفَّذ (يتطلب تقييد كل الشاشات).
- وضع القراءة فقط: الحجب مضمون على طبقة التخزين، لكن الواجهة قد تعرض زر «حفظ» ثم تظهر رسالة الرفض (لا إخفاء للأزرار).
- ميزات الباقات: مفتاح واحد فقط مفعّل في البرنامج (hr).
- PDF الفعلي (jsPDF/html2canvas) لم يُجرَّب هنا (مكتبات vendor مستبدلة بـ stubs) — اختُبر منطق التقسيم فقط.
- لم يُختبر: تثبيت ويندوز حقيقي، سلوك NSIS مع مجلد DATABASE عند التحديث/الإزالة، جهاز بصمة حقيقي، بناء/نشر GitHub، حجب Date tampering على ويندوز حقيقي.
- الترخيص يعمل بدون إنترنت؛ مستخدم متمكّن يستطيع تجاوزه بتعديل الكود (حماية على مستوى الأمانة، ليست DRM).
