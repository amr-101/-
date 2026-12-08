/* lic.js — الاشتراك والترخيص: تجربة 7 أيام ← اشتراك ← سماح 3 أيام ← قراءة فقط (يُحمَّل بعد index.html و hr.js) */
(function () {
  'use strict';
  /* ===== عدّل هذه الثلاثة فقط ===== */
  const LIC_PUB = 'BE-IsTbGDZ-FuV5MxAejh6LrknVRRoyvEpbQNvG2Gcnf5c4cMNMQdRgnywFZA8ACCtkTRQ8i6xYuuGqNic37vZ0';
  const CONTACT_NAME = 'ENG. AMR YOUSRI', CONTACT_PHONE = '01067655215';
  const TRIAL_DAYS = 7, GRACE_DAYS = 3;
  window.FEATS = { hr: 'الموارد البشرية وبروفايل الموظف' }; // نفس المفاتيح في المولّد
  const FREE_KEYS = /^att_(theme|onb|log|lic|schema|sv|pv)/; // مفاتيح تُكتب حتى في وضع القراءة فقط

  const P2 = n => String(n).padStart(2, '0');
  const todayStr = () => { const d = new Date(); return d.getFullYear() + '-' + P2(d.getMonth() + 1) + '-' + P2(d.getDate()); };
  const addDays = (s, n) => { const [y, m, d] = s.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10); };
  const dBetween = (a, b) => { const p = s => s.split('-').map(Number), A = p(a), B = p(b); return Math.round((Date.UTC(B[0], B[1] - 1, B[2]) - Date.UTC(A[0], A[1] - 1, A[2])) / 864e5); };
  const fmtD = s => { try { return new Intl.DateTimeFormat('ar-EG', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(s + 'T00:00:00Z')); } catch (e) { return s; } };
  const b64uEnc = u8 => btoa(String.fromCharCode(...u8)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const b64uDec = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));

  let DEVICE = null, LS_ = {}, LIC = null;
  async function getDevice() {
    if (DEVICE) return DEVICE; let info = null;
    try { info = window.appLic ? await window.appLic.deviceInfo() : null; } catch (e) { /* ignore */ }
    if (!info || !info.id) {
      let id = ''; try { id = localStorage.getItem('att_lic_dev') || ''; if (!id) { id = [...crypto.getRandomValues(new Uint8Array(8))].map(x => x.toString(16).padStart(2, '0')).join('').toUpperCase().replace(/(.{4})(?=.)/g, '$1-'); localStorage.setItem('att_lic_dev', id); } } catch (e) { id = 'BROW-SER0-0000-0000'; }
      info = { id, host: 'متصفح', os: navigator.platform || '', version: '' };
    }
    return (DEVICE = info);
  }
  const uniq = (arr, k) => { const m = new Map(); (arr || []).forEach(x => { if (x && x[k] != null && !m.has(x[k])) m.set(x[k], x); }); return [...m.values()]; };
  const merge = (a = {}, b = {}) => {
    const o = { ...b, ...a };
    o.trialStart = [a.trialStart, b.trialStart].filter(Boolean).sort()[0] || ''; o.lastSeen = [a.lastSeen, b.lastSeen].filter(Boolean).sort().pop() || '';
    o.used = [...new Set([...(a.used || []), ...(b.used || [])])]; o.exts = uniq([...(a.exts || []), ...(b.exts || [])], 'sn'); o.license = a.license || b.license || '';
    o.wa = [a.wa, b.wa].filter(Boolean).sort((x, y) => (y.m || '').localeCompare(x.m || '') || (y.n || 0) - (x.n || 0))[0] || { m: '', n: 0 }; return o;
  };
  async function readLic() {
    let a = {}; try { a = window.appLic ? (await window.appLic.get()) || {} : JSON.parse(localStorage.getItem('att_lic0') || '{}'); } catch (e) { /* ignore */ }
    let c = {}; try { c = JSON.parse(localStorage.getItem('att_lic') || '{}'); } catch (e) { /* ignore */ }
    return merge(a, c);
  }
  async function writeLic(st) {
    try { if (window.appLic) await window.appLic.put(st); else localStorage.setItem('att_lic0', JSON.stringify(st)); } catch (e) { /* ignore */ }
    try { localStorage.setItem('att_lic', JSON.stringify(st)); } catch (e) { /* ignore */ }
  }
  async function verify(key, tag) {
    try {
      const [t, p, s] = String(key || '').trim().split('.'); if (t !== (tag || 'AT2') || !p || !s) return null;
      const pub = await crypto.subtle.importKey('raw', b64uDec(LIC_PUB), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
      if (!(await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, pub, b64uDec(s), new TextEncoder().encode(p)))) return null;
      const o = JSON.parse(new TextDecoder().decode(b64uDec(p))); return o && o.v === 2 ? o : null;
    } catch (e) { return null; }
  }
  async function loadLicense() {
    const dev = await getDevice(), today = todayStr(), st = await readLic(); let dirty = false;
    if (!st.trialStart) { st.trialStart = today; dirty = true; }
    const tamper = !!(st.lastSeen && today < addDays(st.lastSeen, -1));
    if (!tamper && st.lastSeen !== today && (!st.lastSeen || today > st.lastSeen)) { st.lastSeen = today; dirty = true; }
    const lic = st.license ? await verify(st.license) : null;
    const mine = !!(lic && !lic.t && lic.dev === dev.id && (!lic.st || lic.st <= today));
    const ext = (st.exts || []).reduce((s, x) => s + (+x.days || 0), 0);
    const trialLeft = dBetween(today, addDays(st.trialStart, TRIAL_DAYS + ext));
    let state;
    if (tamper) state = 'tamper';
    else if (mine) { const over = dBetween(lic.exp, today); state = over <= 0 ? 'active' : over <= GRACE_DAYS ? 'grace' : 'readonly'; }
    else state = trialLeft > 0 ? 'trial' : 'readonly';
    const mo = today.slice(0, 7); if (!st.wa || st.wa.m !== mo) { st.wa = { m: mo, n: 0 }; dirty = true; }
    if (dirty) await writeLic(st);
    LS_ = st;
    LIC = { ...(mine ? lic : {}), state, hadLic: mine, dev, trialLeft: Math.max(0, trialLeft), ext, daysLeft: mine ? dBetween(today, lic.exp) : null, graceLeft: mine && state === 'grace' ? GRACE_DAYS - dBetween(lic.exp, today) : null };
    window.LIC = LIC; applyRO(); return LIC;
  }
  const isRO = () => !!LIC && (LIC.state === 'readonly' || LIC.state === 'tamper');
  const hasFeat = k => { const l = LIC; if (!l) return false; if (l.state === 'trial' || l.state === 'grace') return l.state === 'trial' ? true : (l.plan === 'pro' || (l.feat || []).includes(k)); if (l.state === 'active') return l.plan === 'pro' || (l.feat || []).includes(k); return true; /* القراءة فقط: العرض متاح */ };
  const limit = k => { const l = LIC; return l && (l.state === 'active' || l.state === 'grace') ? Number(l[k]) || 0 : 0; };
  const planLabel = () => { const l = LIC; if (!l) return '—'; return { trial: `تجريبي (باقي ${l.trialLeft} يوم)`, active: l.plan === 'pro' ? 'احترافي' : 'أساسي', grace: `انتهى — سماح (${l.graceLeft} يوم)`, readonly: 'قراءة فقط', tamper: 'تاريخ الجهاز غير صحيح' }[l.state]; };
  window.licRO = isRO; window.licHasFeat = hasFeat; window.licLimit = limit; window.licPlanLabel = planLabel;

  /* ===== التنفيذ الفعلي لوضع القراءة والحدود: طبقة التخزين ===== */
  const roMsg = () => { toast('وضع القراءة فقط — الاشتراك منتهي. يمكنك العرض والطباعة والنسخ الاحتياطي، وجدّد الاشتراك للتعديل.', 5000); };
  const _set = LS.set;
  LS.set = function (k, v) {
    try {
      if (isRO() && !FREE_KEYS.test(k) && !((k === 'att_users' || k === 'att_co') && !(S.users && S.users.length))) { roMsg(); return false; }
      if (k === 'att_ros' && Array.isArray(v)) {
        const mx = limit('mc'), act = a => a.filter(e => !(e.td && e.td <= todayStr())).length;
        if (mx && act(v) > mx && act(v) > act(LS.get('att_ros', []))) { toast(`وصلت للحد الأقصى للموظفين في اشتراكك (${mx}). للزيادة تواصل مع ${CONTACT_NAME}.`, 5000); return false; }
      }
      if (k === 'att_users' && Array.isArray(v)) {
        const mx = limit('mu'), act = a => a.filter(u => u.on !== false).length;
        if (mx && act(v) > mx && act(v) > act(LS.get('att_users', []))) { toast(`وصلت للحد الأقصى للمستخدمين في اشتراكك (${mx}). للزيادة تواصل مع ${CONTACT_NAME}.`, 5000); return false; }
      }
    } catch (e) { /* لا نكسر الحفظ بسبب خطأ في الفحص */ }
    return _set.apply(this, arguments);
  };
  window.licWaAllow = phone => {
    const dg = x => String(x || '').replace(/\D/g, ''); if (dg(phone).slice(-10) === dg(CONTACT_PHONE).slice(-10)) return true;
    if (isRO()) { roMsg(); return false; }
    const max = limit('wa'); if (!max) return true; const n = (LS_.wa && LS_.wa.n) || 0;
    if (n >= max) { toast(`وصلت للحد الشهري لرسائل الواتساب (${max} رسالة). للزيادة تواصل مع ${CONTACT_NAME}.`, 5000); return false; }
    LS_.wa = { m: todayStr().slice(0, 7), n: n + 1 }; writeLic(LS_); return true;
  };

  /* ===== التفعيل ===== */
  async function activateCode(raw) {
    const code = String(raw || '').trim().replace(/\s+/g, '');
    if (LIC && LIC.state === 'tamper') return { ok: false, message: 'تاريخ الجهاز غير صحيح. اضبط التاريخ والوقت ثم أعد تشغيل البرنامج.' };
    const dev = await getDevice(), today = todayStr(), st = await readLic();
    const ex = await verify(code); if (!ex) return { ok: false, message: 'كود التفعيل غير صالح أو تم تعديله. انسخه كاملًا كما وصلك.' };
    if (ex.dev !== dev.id) return { ok: false, message: 'هذا الكود مخصص لجهاز آخر ولا يعمل على هذا الجهاز.' };
    if ((st.used || []).includes(ex.sn)) return { ok: false, message: 'هذا الكود استُخدم من قبل ولا يمكن استخدامه مرة أخرى.' };
    if (ex.t === 'ext') { // كود تمديد تجربة
      if (st.license && LIC && LIC.hadLic) return { ok: false, message: 'كود تمديد التجربة للعملاء في فترة التجربة فقط — لديك اشتراك مسجّل على هذا الجهاز.' };
      const days = Math.min(30, Math.max(1, +ex.days || 0)); st.exts = [...(st.exts || []), { sn: ex.sn, days, at: today }]; st.used = [...(st.used || []), ex.sn];
      await writeLic(st); await loadLicense(); return { ok: true, message: `تم تمديد الفترة التجريبية ${days} أيام (باقي ${LIC.trialLeft} يوم).` };
    }
    if (ex.st && ex.st > today) return { ok: false, message: `هذا الكود يبدأ سريانه بتاريخ ${fmtD(ex.st)}. فعّله في هذا التاريخ أو بعده.` };
    if (ex.exp < today) return { ok: false, message: `انتهت صلاحية هذا الكود بتاريخ ${fmtD(ex.exp)}.` };
    if (st.license === code) return { ok: false, message: 'هذا الكود مفعّل بالفعل على هذا الجهاز.' };
    st.license = code; st.used = [...(st.used || []), ex.sn]; await writeLic(st); await loadLicense();
    return { ok: true, message: `تم تفعيل الاشتراك (${planLabel()}) حتى ${fmtD(ex.exp)}.` };
  }
  window.licActivate = activateCode;

  async function requestText(center, phone, renew) {
    const dev = await getDevice(), ver = dev.version || '';
    const req = { d: dev.id, h: dev.host, o: dev.os, c: center, p: phone, v: ver, t: todayStr(), s: LIC ? LIC.state : '', r: renew ? 1 : 0 };
    return [renew ? '🔄 طلب تجديد اشتراك — لوحة الحضور والانصراف' : '📩 طلب اشتراك — لوحة الحضور والانصراف', `المنشأة: ${center || '—'}`, `الهاتف: ${phone || '—'}`, `رقم الجهاز: ${dev.id}`, `اسم الجهاز: ${dev.host || '—'}`, `النظام: ${dev.os || '—'}`, `إصدار البرنامج: ${ver || '—'}`, `الحالة الحالية: ${planLabel()}`, '', 'كود الطلب (لا تعدّله):', 'ATREQ1.' + b64uEnc(new TextEncoder().encode(JSON.stringify(req)))].join('\n');
  }
  window.licRequestText = requestText;

  /* ===== الواجهة ===== */
  const css = document.createElement('style');
  css.textContent = `.lic-ov{position:fixed;inset:0;z-index:99999;background:rgba(15,18,32,.88);display:flex;align-items:center;justify-content:center;padding:16px;overflow:auto}.lic-card{background:var(--card);color:var(--tx);border-radius:16px;padding:24px;width:min(640px,100%);max-height:96vh;overflow:auto;box-shadow:0 20px 60px rgba(0,0,0,.4);display:grid;gap:12px}.lic-card h2,.lic-card h3{margin:0}.lic-card input,.lic-card textarea{width:100%;box-sizing:border-box;padding:9px 10px;border:1px solid var(--bd);border-radius:9px;font:inherit;background:var(--card);color:var(--tx)}
  #licbar{display:flex;gap:10px;align-items:center;flex-wrap:wrap;padding:8px 16px;font-weight:600;font-size:13px}#licbar.warn{background:#f59e0b22;color:var(--tx);border-bottom:2px solid var(--warn)}#licbar.ro{background:#ef444422;color:var(--tx);border-bottom:2px solid var(--bad)}#licbar button{padding:4px 12px}
  body.licro .ro-hide{display:none!important}`;
  document.head.append(css);
  const q = (h, s) => h.querySelector(s);
  function box(onDone) {
    const d = document.createElement('div'); d.style.display = 'grid'; d.style.gap = '10px';
    const co = (S.co && S.co.name) || '', ph = (S.co && (S.co.phone || S.co.wa)) || '';
    d.innerHTML = `<h3>1) اطلب الاشتراك أو التجديد</h3><div style="display:grid;grid-template-columns:1fr 1fr;gap:8px"><input class="lc" placeholder="اسم المنشأة" value="${esc(co)}"><input class="lp" dir="ltr" placeholder="رقم الهاتف" value="${esc(ph)}"></div><div><button class="pri lq">📩 طلب اشتراك عبر واتساب</button></div>
    <h3>2) فعّل الكود الذي سيصلك</h3><textarea class="lk" rows="3" dir="ltr" placeholder="AT2.xxxxx.yyyyy"></textarea><div style="display:flex;gap:8px;align-items:center"><button class="pri la">تفعيل الكود</button><span class="lm note" style="margin:0"></span></div>`;
    q(d, '.lq').onclick = async () => { const c = q(d, '.lc').value.trim(), p = q(d, '.lp').value.trim(); if (!c || !p) return toast('اكتب اسم المنشأة ورقم الهاتف'); waOpen(waLink(CONTACT_PHONE.replace(/^0/, '20'), await requestText(c, p, LIC && LIC.hadLic))); };
    q(d, '.la').onclick = async () => { const r = await activateCode(q(d, '.lk').value), m = q(d, '.lm'); m.textContent = r.message; m.style.color = r.ok ? 'var(--ok)' : 'var(--bad)'; if (r.ok) { toast(r.message); if (onDone) onDone(); } };
    return d;
  }
  const devRow = () => `<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap"><span class="note" style="margin:0">رقم جهازك:</span><b dir="ltr" class="lid" style="font-family:monospace">${esc(LIC.dev.id)}</b><button class="lcp">نسخ</button></div>`;
  const wireCopy = d => { const b = q(d, '.lcp'); if (b) b.onclick = async () => { try { await navigator.clipboard.writeText(LIC.dev.id); toast('تم النسخ'); } catch (e) { toast('تعذر النسخ'); } }; };
  function modal(dismissible) {
    const old = document.getElementById('licov'); if (old) old.remove();
    const L = LIC, T = { readonly: LIC.hadLic ? ['انتهى اشتراكك — وضع القراءة فقط', `انتهى الاشتراك وانتهت فترة السماح. يمكنك الاستمرار في عرض بياناتك وطباعتها وتصدير نسخة احتياطية، لكن لا يمكن إضافة أو تعديل بيانات حتى تجدّد.`] : ['انتهت الفترة التجريبية — وضع القراءة فقط', 'انتهت التجربة. يمكنك عرض بياناتك وطباعتها وتصدير نسخة احتياطية، وتفعيل الاشتراك للإضافة والتعديل.'], tamper: ['تاريخ الجهاز غير صحيح', 'تم اكتشاف تغيير في تاريخ الجهاز. اضبط التاريخ والوقت على الصحيح ثم أعد تشغيل البرنامج.'], grace: ['اشتراكك منتهي — فترة سماح', `انتهى الاشتراك بتاريخ ${fmtD(L.exp || '')}. باقي ${L.graceLeft} يوم سماح ثم يتحول البرنامج لوضع القراءة فقط. جدّد الآن.`], trial: ['الاشتراك والتفعيل', `الفترة التجريبية: باقي ${L.trialLeft} يوم بكل الميزات.`], active: ['الاشتراك والتفعيل', `اشتراكك ساري حتى ${fmtD(L.exp || '')} (باقي ${L.daysLeft} يوم).`] }[L.state];
    const ov = document.createElement('div'); ov.id = 'licov'; ov.className = 'lic-ov'; ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-modal', 'true');
    const card = document.createElement('div'); card.className = 'lic-card';
    card.innerHTML = `<h2>${L.state === 'tamper' ? '🔒' : '🔑'} ${T[0]}</h2><p style="margin:0">${T[1]}</p><div class="note" style="margin:0">بياناتك محفوظة بالكامل ولن تُحذف.</div>${devRow()}`;
    if (L.state !== 'tamper') card.append(box(async () => { ov.remove(); document.querySelectorAll('#shell,#login').forEach(x => x.removeAttribute('inert')); if (typeof renderSide === 'function' && S.me) renderSide(); }));
    const act = document.createElement('div'); act.style.cssText = 'display:flex;gap:8px;flex-wrap:wrap';
    act.innerHTML = `<button class="lbk">💾 تنزيل نسخة احتياطية من بياناتي</button>${dismissible ? '<button class="lcl">متابعة</button>' : ''}`; card.append(act);
    const sp = document.createElement('p'); sp.className = 'note'; sp.style.margin = 0; sp.innerHTML = `للاشتراك والدعم الفني: <b>${esc(CONTACT_NAME)}</b> · <bdi dir="ltr">${esc(CONTACT_PHONE)}</bdi>`; card.append(sp);
    ov.append(card); document.body.append(ov); wireCopy(card);
    q(card, '.lbk').onclick = () => { try { backup(); } catch (e) { toast('تعذر إنشاء النسخة الاحتياطية'); } };
    if (dismissible) q(card, '.lcl').onclick = () => ov.remove(); else document.querySelectorAll('#shell,#login').forEach(x => x.setAttribute('inert', ''));
  }
  window.licModal = () => modal(true);

  function applyRO() {
    document.body.classList.toggle('licro', isRO());
    let bar = document.getElementById('licbar'), txt = '', cls = '';
    const l = LIC;
    if (l.state === 'grace') { txt = `⚠ انتهى اشتراكك — باقي ${l.graceLeft} يوم سماح قبل التحويل لوضع القراءة فقط.`; cls = 'warn'; }
    else if (l.state === 'readonly') { txt = '🔒 وضع القراءة فقط — يمكنك العرض والطباعة والنسخ الاحتياطي. جدّد الاشتراك للإضافة والتعديل.'; cls = 'ro'; }
    else if (l.state === 'active' && l.daysLeft <= 14) { txt = `⏳ ينتهي اشتراكك خلال ${l.daysLeft} يوم.`; cls = 'warn'; }
    else if (l.state === 'trial' && l.trialLeft <= 3) { txt = `⏳ باقي ${l.trialLeft} يوم على انتهاء الفترة التجريبية.`; cls = 'warn'; }
    if (!txt) { if (bar) bar.remove(); return; }
    if (!bar) { bar = document.createElement('div'); bar.id = 'licbar'; const sh = document.getElementById('shell'), hd = sh && sh.querySelector('header'); (hd || document.body).before(bar); if (!hd) document.body.prepend(bar); }
    bar.className = cls; bar.innerHTML = `<span>${txt}</span><button id="licbtn">${l.state === 'trial' ? 'اشترك الآن' : 'تجديد الاشتراك'}</button>`; bar.querySelector('#licbtn').onclick = () => modal(true);
  }

  ICO.key = '<circle cx="8" cy="15" r="4"/><path d="M11 12l9-9M16 7l3 3"/>';
  /* وضع القراءة فقط: لا نتصل بجهاز البصمة ولا نسحب بيانات لا يمكن حفظها (السجلات تبقى على الجهاز حتى التجديد) */
  const _dp = devPull, _dd = drainDev;
  devPull = async function () { if (isRO()) return { ok: false, message: 'وضع القراءة فقط — جدّد الاشتراك لسحب بيانات الجهاز (السجلات محفوظة على الجهاز ولن تضيع).' }; return _dp.apply(this, arguments); };
  drainDev = async function () { if (isRO()) return; return _dd.apply(this, arguments); };
  /* شارة الشريط الجانبي */
  const _rs = renderSide;
  renderSide = function () {
    _rs.apply(this, arguments);
    try { if (pending && S.me && !document.getElementById('licov')) { pending = false; setTimeout(() => modal(true), 50); } } catch (e) { /* ignore */ }
    try { if (!LIC) return; const sp = document.querySelector('#side .sp'), b = document.createElement('button'); b.className = 'ni'; b.id = 'licb'; b.innerHTML = `<span>${ic('key')}</span>${esc(planLabel())}`; b.onclick = () => { if (!leaveOk()) return; S.nav = 'set'; S.st = 'sub'; setView('set'); }; (sp ? sp.before(b) : document.getElementById('side').append(b)); } catch (e) { /* ignore */ }
  };

  /* بطاقة الإعدادات: الاشتراك */
  window.licCard = async function () {
    const L = LIC || await loadLicense(), act = (S.ros || []).filter(e => !(e.td && e.td <= todayStr())).length, usr = (S.users || []).filter(u => u.on !== false).length;
    const mc = limit('mc'), mu = limit('mu'), wa = limit('wa'), u = (a, m) => `${a} / ${m || 'بلا حد'}`;
    const feats = L.state === 'trial' ? 'كل الميزات (فترة تجريبية)' : (L.state === 'active' || L.state === 'grace') ? (L.plan === 'pro' ? 'كل الميزات' : ((L.feat || []).map(k => FEATS[k]).filter(Boolean).join('، ') || 'الميزات الأساسية فقط')) : '—';
    const el = document.getElementById('setb'); if (!el) return;
    el.innerHTML = `<h3>الاشتراك والتفعيل</h3><div style="display:grid;grid-template-columns:max-content 1fr;gap:6px 18px;margin-bottom:12px"><b>الحالة</b><span>${esc(planLabel())}</span><b>ينتهي في</b><span>${L.hadLic ? fmtD(L.exp) + (L.daysLeft >= 0 ? ` (باقي ${L.daysLeft} يوم)` : '') : '—'}</span><b>مسجّل باسم</b><span>${L.center ? esc(L.center) + (L.br ? ' — ' + esc(L.br) : '') : '—'}</span><b>الموظفون النشطون</b><span>${u(act, mc)}</span><b>المستخدمون</b><span>${u(usr, mu)}</span><b>رسائل واتساب هذا الشهر</b><span>${u((LS_.wa && LS_.wa.n) || 0, wa)}</span><b>الميزات المفعّلة</b><span>${esc(feats)}</span></div>${devRow()}<div id="lbx" style="margin-top:12px"></div>`;
    el.querySelector('#lbx').append(box(async () => { await loadLicense(); window.licCard(); if (S.me) renderSide(); }));
    wireCopy(el);
  };

  let pending = false;
  async function start() {
    await loadLicense();
    if (LIC.state === 'tamper') modal(false); else if (LIC.state === 'readonly' && !sessionStorage.getItem('licshown')) { try { sessionStorage.setItem('licshown', '1'); } catch (e) { /* ignore */ } pending = true; }
    setInterval(async () => { const was = LIC.state; await loadLicense(); if (was !== LIC.state && (LIC.state === 'tamper' || LIC.state === 'readonly')) modal(LIC.state !== 'tamper'); if (S.me) renderSide(); }, 30 * 60e3);
  }
  window.licReady = start();
  window.__lic = { loadLicense, verify, activateCode, merge, addDays, state: () => LIC };
})();
