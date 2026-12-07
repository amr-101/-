/* hr.js — بروفايل الموظف + الموارد البشرية + الروابط (يُحمَّل بعد index.html ويستخدم نفس المتغيّرات العامة) */
(function () {
  'use strict';
  const P2 = n => String(n).padStart(2, '0');
  const today = () => new Date().toISOString().slice(0, 10);
  const dDiff = (a, b) => Math.round((Date.parse(a + 'T00:00:00Z') - Date.parse(b + 'T00:00:00Z')) / 864e5);
  const empByK = k => S.ros.find(e => ek(e) === k);
  const num = v => +v || 0;

  /* ---------- سياسة الموارد البشرية والبيانات ---------- */
  const HP0 = { annual: 21, annualSen: 30, senYears: 10, casual: 6, sick: 15, alert: 30, cf: [],
    on: ['استلام المستندات المطلوبة', 'توقيع عقد العمل', 'تسجيل التأمينات', 'استلام العُهد', 'تسجيل البصمة على الجهاز', 'التعريف بفريق العمل'],
    off: ['تسليم العُهد', 'تصفية الإجازات والمستحقات', 'استلام الاستقالة / إخطار الإنهاء', 'المخالصة المالية', 'حذف الموظف من جهاز البصمة', 'إصدار شهادة الخبرة'] };
  const pol = () => ({ ...HP0, ...(S.hrpol || (S.hrpol = LS.get('att_hrpol', {}))) });
  const savePol = p => { S.hrpol = p; LS.set('att_hrpol', p); };
  const H = () => S.hrx || (S.hrx = LS.get('att_hrx', {}));
  const X = k => { const h = H(); return h[k] || (h[k] = { docs: [], recs: [], sal: [], hist: [], chk: {} }); };
  const saveH = () => LS.set('att_hrx', S.hrx);

  const CT = ['دائم', 'مؤقت / عقد محدد', 'تحت التجربة', 'يومي / بالساعة', 'متدرب'];
  const DOCT = ['عقد العمل', 'بطاقة الرقم القومي', 'الشهادة الصحية', 'المؤهل الدراسي', 'رخصة', 'التأمينات', 'أخرى'];
  const RECT = { note: 'ملاحظة', penalty: 'جزاء / إنذار', eval: 'تقييم أداء', train: 'تدريب', asset: 'عهدة' };
  const FL = { ph: 'واتساب', nat: 'الرقم القومي', bd: 'تاريخ الميلاد', adr: 'العنوان', emg: 'جهة اتصال الطوارئ', emp: 'هاتف الطوارئ', edu: 'المؤهل', ti: 'المسمى الوظيفي', ct: 'نوع العقد', hd: 'تاريخ التعيين', pe: 'نهاية فترة التجربة', ce: 'نهاية العقد', td: 'تاريخ ترك العمل', mgr: 'المدير المباشر', dept: 'القسم', sh: 'الوردية', sus: 'موقوف', sal: 'الراتب', ins: 'التأمينات' };

  function status(e) {
    const t = today();
    if (e.td && e.td <= t) return { t: 'منتهي الخدمة', c: 'b-bad' };
    if (e.sus) return { t: 'موقوف', c: 'b-bad' };
    if (leaveOf(ek(e), t)) return { t: 'في إجازة', c: 'b-warn' };
    return { t: 'على رأس العمل', c: 'b-ok' };
  }
  const active = e => !(e.td && e.td <= today());

  /* ---------- روابط ---------- */
  window.eln = r => `<a class="elink" data-emp="${esc(ek(r))}" title="فتح بروفايل الموظف">${esc(r.name)}</a>`;
  const css = document.createElement('style');
  css.textContent = `.elink{color:var(--ac);cursor:pointer;text-decoration:underline dotted;text-underline-offset:3px}.elink:hover{text-decoration:underline}
  .lnk{cursor:pointer;border-radius:10px}.lnk:hover{background:var(--ac2)}
  .pf-tabs{display:flex;gap:6px;flex-wrap:wrap;margin:12px 0}.pf-tabs button.on{background:var(--ac);color:#fff;border-color:var(--ac)}
  .pf-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:12px}.pf-grid .fld input,.pf-grid .fld select{width:100%;box-sizing:border-box}
  .cal{display:grid;grid-template-columns:repeat(7,1fr);gap:4px;max-width:640px}.cal div{padding:6px 2px;border-radius:8px;text-align:center;font-size:12px;min-height:46px;border:1px solid var(--bd)}
  .cal .h{min-height:0;border:0;font-weight:700;color:var(--mut)}.c-ok{background:#16a34a22}.c-late{background:#d9770633}.c-absent{background:#e11d4833}.c-leave{background:#0284c733}.c-off{background:var(--ac2)}
  .pf-photo{width:84px;height:84px;border-radius:50%;object-fit:cover;background:var(--ac2);display:flex;align-items:center;justify-content:center;font-size:30px;font-weight:800;color:var(--ac);cursor:pointer;flex:none;overflow:hidden}
  .org ul{list-style:none;margin:0;padding:0 22px 0 0;border-right:2px solid var(--bd)}.org li{margin:6px 0;position:relative}.org .nd{display:inline-block;padding:6px 12px;border:1px solid var(--bd);border-radius:10px;background:var(--card)}
  .pf-tbl{width:100%;border-collapse:collapse}.pf-tbl td,.pf-tbl th{padding:6px 8px;border-bottom:1px solid var(--bd);text-align:right}`;
  document.head.append(css);

  document.addEventListener('click', ev => {
    const t = ev.target, a = t.closest && t.closest('[data-emp]');
    if (a && !t.closest('input,select,textarea')) { ev.preventDefault(); ev.stopPropagation(); return openProfile(a.dataset.emp); }
    const g = t.closest && t.closest('[data-golast]');
    if (g) return goLast(g.dataset.golast);
    const h = t.closest && t.closest('[data-hr]');
    if (h) { S.hrtab = h.dataset.hr; return navTo('hr'); }
  }, true);

  function goRec(o) {
    S.f = { q: o.q || '', dept: '', st: o.st || '', from: o.from || '', to: o.to || '', shift: '' };
    ['q', 'dept', 'st', 'from', 'to', 'shf'].forEach(i => { const el = $('#' + i); if (el) el.value = ({ q: S.f.q, st: S.f.st, from: S.f.from, to: S.f.to })[i] || ''; });
    navTo('rec');
  }
  function goLast(st) {
    const ds = [...new Set(S.raw.map(r => r.date))].sort(), last = ds[ds.length - 1]; if (!last) return;
    goRec({ st: st === 'leave' ? '' : st, from: last, to: last });
  }
  window.goRec = goRec;

  /* ---------- التنقل والعرض ---------- */
  ICO.hr = '<circle cx="12" cy="8" r="3.5"/><path d="M5 20c0-3.5 3.1-6 7-6s7 2.5 7 6"/><path d="M17.5 3.5l1 1.2 1.6-.4"/>';
  NAV.splice(NAV.length - 1, 0, ['hr', 'hr', 'الموارد البشرية', 'employees']);
  const mk = id => { let d = $('#' + id); if (!d) { d = document.createElement('div'); d.id = id; d.className = 'hide'; $('#shp').after(d); } return d; };
  mk('hrp'); mk('prp');
  const _sv = setView;
  setView = function (v) {
    if ((v === 'hr' || v === 'prof') && window.licHasFeat && !licHasFeat('hr')) { toast('ميزة الموارد البشرية غير مفعّلة في اشتراكك — تواصل مع المطوّر لتفعيلها', 4500); return; }
    if (v === 'hr' || v === 'prof') {
      S.view = v;
      ['ros', 'set', 'lv', 'adjp', 'shp', 'app', 'empty'].forEach(i => $('#' + i).classList.add('hide'));
      $('#hrp').classList.toggle('hide', v !== 'hr'); $('#prp').classList.toggle('hide', v !== 'prof');
      applyPerms(); if (S.me) renderSide();
      if (v === 'hr') hrView(); else profView();
      return;
    }
    $('#hrp').classList.add('hide'); $('#prp').classList.add('hide'); _sv(v);
  };
  window.openProfile = function (k, tab) {
    if (!can('employees')) return toast('ليس لديك صلاحية الموظفين');
    if (!empByK(k)) return toast('الموظف غير موجود في قائمة الموظفين');
    if (S.view !== 'prof') S.back = { nav: S.nav, view: S.view, tab: S.tab };
    const ds = S.raw.map(r => r.date).sort();
    S.prof = { k, tab: tab || (S.prof && S.prof.k === k ? S.prof.tab : 'ov'), ym: (S.prof && S.prof.ym) || (ds[ds.length - 1] || today()).slice(0, 7) };
    if (!leaveOk()) return; S.nav = 'ros'; setView('prof');
  };
  const goBack = () => { const b = S.back || { nav: 'ros' }; if (!leaveOk()) return; if (b.tab) S.tab = b.tab; S.nav = b.nav; setView(b.view === 'prof' || !b.view ? 'ros' : b.view); };

  /* ---------- أدوات نماذج ---------- */
  const fld = (l, id, v, type = 'text', x = '') => `<div class="fld"><label>${l}</label><input id="${id}" type="${type}" value="${esc(v == null ? '' : v)}" ${x}></div>`;
  const sel = (l, id, opts, v) => `<div class="fld"><label>${l}</label><select id="${id}">${opts.map(o => { const [val, lab] = Array.isArray(o) ? o : [o, o]; return `<option value="${esc(val)}" ${String(val) === String(v == null ? '' : v) ? 'selected' : ''}>${esc(lab)}</option>`; }).join('')}</select></div>`;
  const val = id => { const el = $('#' + id); return el ? (el.type === 'checkbox' ? el.checked : el.value.trim()) : ''; };
  const mgrName = k => { const m = k && empByK(k); return m ? m.name : '—'; };
  const mgrOpts = (self) => [['', '— بدون —'], ...S.ros.filter(e => ek(e) !== self && active(e)).map(e => [ek(e), e.name])];

  function logChange(e, field, o, n) {
    const x = X(ek(e)); x.hist.unshift({ t: new Date().toISOString().slice(0, 16).replace('T', ' '), u: S.me ? S.me.u : '-', f: FL[field] || field, o: String(o == null ? '' : o), n: String(n == null ? '' : n) });
    x.hist = x.hist.slice(0, 300);
  }
  function saveFields(e, obj, labels) {
    let n = 0;
    for (const f of Object.keys(obj)) {
      const o = e[f], nv = obj[f];
      if (String(o == null ? '' : o) !== String(nv == null ? '' : nv)) {
        if (f === 'sal') X(ek(e)).sal.unshift({ d: today(), from: num(o), to: num(nv), note: 'تعديل من البروفايل' });
        logChange(e, f, f === 'mgr' ? mgrName(o) : o, f === 'mgr' ? mgrName(nv) : nv);
        if (nv === '' || nv === false || nv == null) delete e[f]; else e[f] = nv; n++;
      }
    }
    if (n) { saveRos(); saveH(); logA('تعديل بيانات الموظف ' + e.name + ' (' + n + ' حقل)'); }
    return n;
  }

  /* ---------- حسابات ---------- */
  const monthRecs = (k, ym) => S.raw.filter(r => ek(r) === k && r.date.startsWith(ym)).map(derive);
  function daysIn(l, a, b) {
    const e = empByK(l.k); let n = 0; const f = l.f > a ? l.f : a, t = l.t < b ? l.t : b;
    for (let x = Date.parse(f + 'T00:00:00Z'); x <= Date.parse(t + 'T00:00:00Z'); x += 864e5) {
      const d = new Date(x).toISOString().slice(0, 10);
      if (!shInfo(e, d).off.includes(new Date(x).getUTCDay()) && !S.hol.some(h => h.d === d)) n++;
    }
    return n;
  }
  function balance(e, year) {
    const p = pol(), k = ek(e), end = year + '-12-31', sen = e.hd ? dDiff(end < today() ? end : today(), e.hd) / 365.25 : 0;
    const used = ty => S.lv.filter(l => l.k === k && l.ty === ty && l.f <= year + '-12-31' && l.t >= year + '-01-01').reduce((s, l) => s + daysIn(l, year + '-01-01', year + '-12-31'), 0);
    const annual = e.hd && sen >= num(p.senYears) ? num(p.annualSen) : num(p.annual);
    return [['annual', 'سنوية', annual], ['casual', 'عارضة', num(p.casual)], ['sick', 'مرضية', num(p.sick)], ['unpaid', 'بدون راتب', null]].map(([ty, n, ent]) => ({ ty, n, ent, used: used(ty), left: ent == null ? null : ent - used(ty) }));
  }
  const yrs = e => e.hd ? Math.floor(dDiff(today(), e.hd) / 365.25) : 0;

  function alerts() {
    const t = today(), p = pol(), out = [], al = num(p.alert) || 30;
    const nextOcc = md => { let d = t.slice(0, 4) + '-' + md; if (d < t) d = (+t.slice(0, 4) + 1) + '-' + md; return d; };
    S.ros.filter(active).forEach(e => {
      const k = ek(e), add = (date, txt, tab, kind) => { const n = dDiff(date, t); out.push({ k, n, txt, tab, kind, name: e.name }); };
      if (e.pe) { const n = dDiff(e.pe, t); if (n >= -30 && n <= al) add(e.pe, `فترة تجربة ${e.name} ${n < 0 ? 'انتهت منذ ' + (-n) + ' يوم' : n === 0 ? 'تنتهي اليوم' : 'تنتهي بعد ' + n + ' يوم'}`, 'job', 'exp'); }
      if (e.ce) { const n = dDiff(e.ce, t); if (n >= -60 && n <= al) add(e.ce, `عقد ${e.name} ${n < 0 ? 'انتهى منذ ' + (-n) + ' يوم' : n === 0 ? 'ينتهي اليوم' : 'ينتهي بعد ' + n + ' يوم'}`, 'job', 'exp'); }
      (X(k).docs || []).forEach(d => { if (!d.exp) return; const n = dDiff(d.exp, t); if (n >= -90 && n <= al) add(d.exp, `${d.t} الخاص بـ ${e.name} ${n < 0 ? 'منتهي منذ ' + (-n) + ' يوم' : n === 0 ? 'ينتهي اليوم' : 'ينتهي بعد ' + n + ' يوم'}`, 'docs', 'exp'); });
      if (e.bd && /^\d{4}-\d{2}-\d{2}$/.test(e.bd)) { const d = nextOcc(e.bd.slice(5)), n = dDiff(d, t); if (n <= 7) add(d, `عيد ميلاد ${e.name} ${n === 0 ? 'اليوم' : 'بعد ' + n + ' يوم'}`, 'personal', 'bd'); }
      if (e.hd && /^\d{4}-\d{2}-\d{2}$/.test(e.hd)) { const d = nextOcc(e.hd.slice(5)), n = dDiff(d, t), y = +d.slice(0, 4) - +e.hd.slice(0, 4); if (n <= 7 && y >= 1) add(d, `${e.name} يكمل ${y} سنة خدمة ${n === 0 ? 'اليوم' : 'بعد ' + n + ' يوم'}`, 'job', 'ann'); }
    });
    return out.sort((a, b) => a.n - b.n);
  }
  const alCls = a => a.kind === 'exp' ? (a.n <= 7 ? 'b-bad' : 'b-warn') : 'b-ok';
  const alRow = a => `<div class="lnk" data-emp="${esc(a.k)}" data-tab="${a.tab}" style="padding:8px 10px;display:flex;gap:10px;align-items:center;border-bottom:1px solid var(--bd)"><span class="bdg ${alCls(a)}">${a.kind === 'exp' ? 'انتهاء' : a.kind === 'bd' ? 'ميلاد' : 'خدمة'}</span><span>${esc(a.txt)}</span></div>`;
  // تنبيهات تفتح البروفايل على التبويب المناسب
  document.addEventListener('click', ev => { const r = ev.target.closest && ev.target.closest('[data-emp][data-tab]'); if (r) { ev.preventDefault(); ev.stopPropagation(); openProfile(r.dataset.emp, r.dataset.tab); } }, true);

  const _render = render;
  render = function () {
    _render.apply(this, arguments);
    try { const a = can('employees') && alerts(), d = $('#dashx'); if (a && a.length && d && S.tab === 'emp') d.insertAdjacentHTML('afterbegin', `<div class="card lnk" data-hr="alerts" style="margin-bottom:12px;padding:10px 14px;display:flex;gap:10px;align-items:center"><span class="bdg b-warn">${a.filter(x => x.kind === 'exp').length}</span><b>تنبيهات الموارد البشرية</b><span class="note" style="margin:0">${esc(a[0].txt)}${a.length > 1 ? ' … و' + (a.length - 1) + ' تنبيه آخر' : ''}</span></div>`); } catch (e) { /* ignore */ }
  };
  const _rosView = rosView;
  rosView = function () {
    _rosView.apply(this, arguments);
    try { document.querySelectorAll('#ros tbody tr').forEach(tr => { const inp = tr.querySelector('input[data-i]'); if (!inp) return; const e = S.ros[+inp.dataset.i]; if (!e || tr.querySelector('.elink')) return; const td = inp.closest('td'); td.insertAdjacentHTML('afterbegin', `<a class="elink" data-emp="${esc(ek(e))}" title="فتح البروفايل" style="margin-left:6px;text-decoration:none">👤</a>`); }); } catch (e) { /* ignore */ }
  };

  /* =================== البروفايل =================== */
  function profView() {
    const { k } = S.prof, e = empByK(k), box = $('#prp');
    if (!e) { box.innerHTML = '<div class="card note">الموظف غير موجود</div>'; return; }
    const st = status(e), x = X(k), tab = S.prof.tab, list = S.ros.map(ek), i = list.indexOf(k);
    const TABS = [['ov', 'نظرة عامة'], ['personal', 'بيانات شخصية'], ['job', 'بيانات وظيفية'], ['att', 'الحضور'], ...(can('salaries') ? [['sal', 'الراتب']] : []), ['lv', 'الإجازات'], ['docs', 'المستندات'], ['rec', 'ملاحظات وجزاءات وتقييمات'], ['life', 'تعيين / إنهاء'], ['hist', 'سجل التغييرات']];
    const ph = x.pic ? `<img class="pf-photo" id="pf_pic" src="${x.pic}" alt="">` : `<div class="pf-photo" id="pf_pic" title="اضغط لإضافة صورة">${esc(String(e.name).trim().slice(0, 1))}</div>`;
    box.innerHTML = `<div class="card" style="margin-bottom:12px"><div class="bar" style="margin:0 0 10px;align-items:center"><button id="pf_back">← رجوع</button><button id="pf_pv" ${i > 0 ? '' : 'disabled'}>›</button><button id="pf_nx" ${i < list.length - 1 ? '' : 'disabled'}>‹</button><div class="sp"></div>${e.ph ? '<button id="pf_wa">📲 واتساب</button>' : ''}<button class="pri" id="pf_prt">🖨 مطبوعات</button></div>
    <div style="display:flex;gap:16px;align-items:center;flex-wrap:wrap">${ph}<input type="file" id="pf_file" accept="image/*" class="hide"><div><h2 style="margin:0">${esc(e.name)}</h2><div class="note" style="margin:2px 0">${esc(e.ti || 'بدون مسمى')} • ${esc(e.dept || 'غير محدد')} • كود ${esc(e.id || '—')}</div><span class="bdg ${st.c}">${st.t}</span> <span class="note">${(shiftOf(e) || {}).name ? 'الوردية: ' + esc(shiftOf(e).name) : 'وردية افتراضية'}${e.mgr ? ' • المدير: ' + esc(mgrName(e.mgr)) : ''}</span></div></div></div>
    <div class="pf-tabs">${TABS.map(([t, l]) => `<button data-pt="${t}" class="${t === tab ? 'on' : ''}">${l}</button>`).join('')}</div><div id="pf_body"></div>`;
    $('#pf_back').onclick = goBack;
    $('#pf_pv').onclick = () => openProfile(list[i - 1]); $('#pf_nx').onclick = () => openProfile(list[i + 1]);
    if ($('#pf_wa')) $('#pf_wa').onclick = () => waOpen(waLink(e.ph, 'مرحبًا ' + e.name));
    $('#pf_prt').onclick = () => { S.hrtab = 'print'; S.hrpe = k; navTo('hr'); };
    box.querySelectorAll('[data-pt]').forEach(b => b.onclick = () => { if (!leaveOk()) return; S.prof.tab = b.dataset.pt; profView(); });
    $('#pf_pic').onclick = () => $('#pf_file').click();
    $('#pf_file').onchange = async ev => { const f = ev.target.files[0]; if (!f) return; try { X(k).pic = await resizePic(f); saveH(); profView(); } catch (er) { toast('تعذر قراءة الصورة'); } };
    ({ ov: tOv, personal: tPersonal, job: tJob, att: tAtt, sal: tSal, lv: tLv, docs: tDocs, rec: tRec, life: tLife, hist: tHist })[tab](e, $('#pf_body'));
  }
  function resizePic(f) {
    return new Promise((res, rej) => { const im = new Image(), u = URL.createObjectURL(f); im.onload = () => { const c = document.createElement('canvas'), s = Math.min(im.width, im.height); c.width = c.height = 200; c.getContext('2d').drawImage(im, (im.width - s) / 2, (im.height - s) / 2, s, s, 0, 0, 200, 200); URL.revokeObjectURL(u); res(c.toDataURL('image/jpeg', .82)); }; im.onerror = rej; im.src = u; });
  }
  const saveBtn = '<div class="btns" style="margin-top:14px"><button class="pri" id="pf_save">حفظ التغييرات</button></div>';
  const note = t => `<div class="note" style="margin:0 0 10px">${t}</div>`;

  function tOv(e, b) {
    const k = ek(e), ym = S.prof.ym, rs = monthRecs(k, ym), c = s => rs.filter(r => r.st === s).length;
    const present = c('ok') + c('late'), ot = rs.reduce((s, r) => s + (r.ot || 0), 0), lm = rs.reduce((s, r) => s + (r.lm || 0), 0), yr = new Date().getFullYear();
    const bal = balance(e, yr), my = alerts().filter(a => a.k === k), docsExp = X(k).docs.filter(d => d.exp && dDiff(d.exp, today()) <= num(pol().alert)).length;
    b.innerHTML = `<div class="kpis" style="margin-bottom:12px">${[['أيام الحضور', present, 'يوم', 'ok'], ['التأخير', c('late'), 'مرة', 'warn'], ['الغياب', c('absent'), 'يوم', 'bad'], ['دقائق التأخير', lm, 'د', ''], ['ساعات إضافية', Math.round(ot * 10) / 10, 'س', '']].map(([l, v, u, cl]) => `<div class="card k ${cl}"><div class="l">${l} (${ym})</div><div class="v">${v} <small>${u}</small></div></div>`).join('')}</div>
    <div class="pf-grid"><div class="card"><h3>رصيد الإجازات ${yr}</h3>${bal.filter(x => x.ent != null).map(x => `<div style="display:flex;justify-content:space-between;padding:4px 0"><span>${x.n}</span><b>${x.left} <small class="note">من ${x.ent}</small></b></div>`).join('')}<div class="btns"><button data-pt2="lv">التفاصيل</button></div></div>
    <div class="card"><h3>تنبيهات الموظف</h3>${my.length ? my.map(a => `<div class="note" style="margin:3px 0">• ${esc(a.txt)}</div>`).join('') : '<div class="note">لا توجد تنبيهات</div>'}${docsExp ? '' : ''}</div>
    <div class="card"><h3>معلومات سريعة</h3><div class="note" style="line-height:1.9">الهاتف: <b dir="ltr">${esc(e.ph || '—')}</b><br>تاريخ التعيين: <b>${esc(e.hd || '—')}</b> (${yrs(e) ? yrs(e) + ' سنة' : 'أقل من سنة'})<br>نوع العقد: <b>${esc(e.ct || '—')}</b><br>${can('salaries') ? 'الراتب: <b>' + money(num(e.sal)) + ' ' + esc(S.pc.cur || '') + '</b><br>' : ''}الطوارئ: <b>${esc(e.emg || '—')}</b> ${esc(e.emp || '')}</div></div></div>`;
    b.querySelector('[data-pt2]').onclick = () => { S.prof.tab = 'lv'; profView(); };
  }

  function tPersonal(e, b) {
    const p = pol(), cf = e.cf || {};
    b.innerHTML = `<div class="card">${note('الاسم والكود يتعدّلوا من شاشة «الموظفون» لأنهم مفتاح الربط مع الحضور والرواتب.')}<div class="pf-grid">${fld('الاسم', 'f_n', e.name, 'text', 'disabled')}${fld('الكود', 'f_i', e.id || '', 'text', 'disabled')}
    ${fld('واتساب / الهاتف', 'f_ph', e.ph, 'tel', 'dir="ltr" placeholder="2010..."')}${fld('الرقم القومي', 'f_nat', e.nat, 'text', 'dir="ltr" maxlength="20"')}${fld('تاريخ الميلاد', 'f_bd', e.bd, 'date')}${fld('المؤهل', 'f_edu', e.edu)}
    ${fld('العنوان', 'f_adr', e.adr)}${fld('جهة اتصال الطوارئ', 'f_emg', e.emg)}${fld('هاتف الطوارئ', 'f_emp', e.emp, 'tel', 'dir="ltr"')}
    ${(p.cf || []).map((n, j) => fld(n, 'f_cf' + j, cf[n])).join('')}</div>${saveBtn}</div>`;
    $('#pf_save').onclick = () => {
      const o = { ph: val('f_ph'), nat: val('f_nat'), bd: val('f_bd'), edu: val('f_edu'), adr: val('f_adr'), emg: val('f_emg'), emp: val('f_emp') };
      if (o.nat && !/^[0-9A-Za-z\-]{5,20}$/.test(o.nat)) return toast('الرقم القومي غير صالح');
      let n = saveFields(e, o); const ncf = { ...(e.cf || {}) };
      (p.cf || []).forEach((nm, j) => { const v = val('f_cf' + j); if ((ncf[nm] || '') !== v) { logChange(e, nm, ncf[nm], v); n++; if (v) ncf[nm] = v; else delete ncf[nm]; } });
      e.cf = ncf; if (n) { saveRos(); saveH(); } toast(n ? 'تم حفظ البيانات' : 'لا توجد تغييرات'); profView();
    };
  }

  function tJob(e, b) {
    const depts = [...new Set(S.ros.map(r => String(r.dept || '').trim()).filter(Boolean))];
    b.innerHTML = `<div class="card"><div class="pf-grid">${fld('القسم', 'f_dept', e.dept, 'text', 'list="f_dl"')}<datalist id="f_dl">${depts.map(d => `<option value="${esc(d)}">`).join('')}</datalist>${fld('المسمى الوظيفي', 'f_ti', e.ti)}
    ${sel('نوع العقد', 'f_ct', [['', '—'], ...CT], e.ct)}${fld('تاريخ التعيين', 'f_hd', e.hd, 'date')}${fld('نهاية فترة التجربة', 'f_pe', e.pe, 'date')}${fld('نهاية العقد', 'f_ce', e.ce, 'date')}${fld('تاريخ ترك العمل', 'f_td', e.td, 'date')}
    ${sel('المدير المباشر', 'f_mgr', mgrOpts(ek(e)), e.mgr)}${sel('الوردية', 'f_sh', [['', 'افتراضي'], ...S.shifts.map(s => [s.id, s.name])], e.sh)}
    <div class="fld"><label>موقوف عن العمل</label><label style="display:flex;gap:8px;align-items:center"><input type="checkbox" id="f_sus" ${e.sus ? 'checked' : ''} style="min-width:0;width:auto"> موقوف</label></div></div>${saveBtn}</div>`;
    $('#pf_save').onclick = () => {
      const o = { dept: val('f_dept'), ti: val('f_ti'), ct: val('f_ct'), hd: val('f_hd'), pe: val('f_pe'), ce: val('f_ce'), td: val('f_td'), mgr: val('f_mgr'), sh: val('f_sh'), sus: val('f_sus') };
      if (o.mgr) { let c = o.mgr, g = 0; while (c && g++ < 50) { if (c === ek(e)) return toast('لا يمكن أن يكون المدير تابعًا للموظف نفسه (دورة في الهيكل)'); const m = empByK(c); c = m && m.mgr; } }
      if (o.hd && o.td && o.td < o.hd) return toast('تاريخ ترك العمل قبل تاريخ التعيين');
      if (!o.dept) o.dept = 'غير محدد';
      const n = saveFields(e, o); toast(n ? 'تم حفظ البيانات' : 'لا توجد تغييرات'); profView();
    };
  }

  function tAtt(e, b) {
    const k = ek(e), ym = S.prof.ym, [Y, M] = [+ym.slice(0, 4), +ym.slice(5)], dim = new Date(Y, M, 0).getDate(), rs = monthRecs(k, ym), by = {}; rs.forEach(r => by[r.date] = r);
    const first = (new Date(Date.UTC(Y, M - 1, 1)).getUTCDay() + 1) % 7, nmA = { ok: 'حاضر', late: 'متأخر', absent: 'غائب', leave: 'إجازة', off: 'عطلة' };
    let cells = ['س', 'ح', 'ن', 'ث', 'ر', 'خ', 'ج'].map(d => `<div class="h">${d}</div>`).join('') + '<div style="border:0"></div>'.repeat(first);
    for (let d = 1; d <= dim; d++) { const ds = `${ym}-${P2(d)}`, r = by[ds], rv = rostOf(e, ds), sh = rv === 'off' ? 'راحة' : rv ? (S.shifts.find(s => s.id === rv) || { name: '' }).name : '';
      cells += `<div class="${r ? 'c-' + r.st : (rv === 'off' || shInfo(e, ds).off.includes(wd(ds)) ? 'c-off' : '')}" title="${r ? esc(nmA[r.st] || r.st) + (r.inM != null ? ' • ' + fmtT(r.inM) + ' → ' + fmtT(r.outM) : '') : 'لا يوجد سجل'}"><b>${d}</b><br><small>${r ? (r.inM != null ? fmtT(r.inM) : '') : esc(sh)}</small></div>`; }
    const c = s => rs.filter(r => r.st === s).length, hrs = rs.reduce((s, r) => s + (r.h || 0), 0), ot = rs.reduce((s, r) => s + (r.ot || 0), 0), lm = rs.reduce((s, r) => s + (r.lm || 0), 0);
    const use = {}; for (let d = 1; d <= dim; d++) { const v = rostOf(e, `${ym}-${P2(d)}`); if (v) { const nm = v === 'off' ? 'راحة' : (S.shifts.find(s => s.id === v) || { name: '؟' }).name; use[nm] = (use[nm] || 0) + 1; } }
    b.innerHTML = `<div class="card"><div class="bar" style="margin:0 0 10px;align-items:center"><button id="pa_p">›</button><input type="month" id="pa_m" value="${ym}" style="min-width:150px"><button id="pa_n">‹</button><div class="sp"></div>${can('shifts') ? '<button id="pa_r">📅 جدول الشهر</button>' : ''}<button id="pa_rec">فتح في سجل الحضور</button></div>
    <div class="cal">${cells}</div><div class="note" style="margin-top:10px;line-height:1.9"><b>حاضر:</b> ${c('ok') + c('late')} • <b>متأخر:</b> ${c('late')} (${lm} د) • <b>غائب:</b> ${c('absent')} • <b>إجازة:</b> ${c('leave')} • <b>ساعات العمل:</b> ${Math.round(hrs * 10) / 10} • <b>الإضافي:</b> ${Math.round(ot * 10) / 10} س${Object.keys(use).length ? '<br><b>الورديات المجدولة:</b> ' + Object.entries(use).map(([n, v]) => esc(n) + ' × ' + v).join('، ') : ''}</div></div>`;
    const go = d => { const x = new Date(Y, M - 1 + d, 1); S.prof.ym = x.getFullYear() + '-' + P2(x.getMonth() + 1); profView(); };
    $('#pa_p').onclick = () => go(-1); $('#pa_n').onclick = () => go(1);
    $('#pa_m').onchange = ev => { if (/^\d{4}-\d{2}$/.test(ev.target.value)) { S.prof.ym = ev.target.value; profView(); } };
    $('#pa_rec').onclick = () => goRec({ q: e.name, from: ym + '-01', to: ym + '-31' });
    if ($('#pa_r')) $('#pa_r').onclick = () => { S.nav = 'shf'; setView('shf'); setTimeout(() => $('#sh_rost') && $('#sh_rost').click(), 60); };
  }

  function tSal(e, b) {
    const k = ek(e), x = X(k), adj = S.adj.filter(a => a.k === k).sort((a, c) => c.d.localeCompare(a.d)), cur = esc(S.pc.cur || 'ج.م');
    b.innerHTML = `<div class="card"><div class="bar" style="margin:0 0 10px;align-items:center"><h3 style="margin:0">الراتب الثابت: ${money(num(e.sal))} ${cur}</h3><div class="sp"></div><button class="pri" id="ps_chg">تغيير الراتب</button><button id="ps_pay">فتح في كشف الرواتب</button></div>
    ${note('قسائم الشهور السابقة تتولّد من صفحة «الرواتب والخصومات» باختيار الفترة المطلوبة.')}
    <h4>سجل تغيّر الراتب</h4><table class="pf-tbl"><thead><tr><th>التاريخ</th><th>من</th><th>إلى</th><th>ملاحظة</th></tr></thead><tbody>${x.sal.map(s => `<tr><td>${esc(s.d)}</td><td>${money(s.from)}</td><td>${money(s.to)}</td><td>${esc(s.note || '')}</td></tr>`).join('') || '<tr><td colspan="4" class="note">لا يوجد تغيير مسجَّل</td></tr>'}</tbody></table>
    <h4 style="margin-top:16px">السلف والمكافآت والجزاءات</h4><table class="pf-tbl"><thead><tr><th>التاريخ</th><th>النوع</th><th>المبلغ</th><th>ملاحظة</th></tr></thead><tbody>${adj.map(a => `<tr><td>${esc(a.d)}</td><td>${esc(ADT[a.ty] || a.ty)}</td><td>${money(num(a.a))}${a.m > 1 ? ' (على ' + a.m + ' شهر)' : ''}</td><td>${esc(a.note || '')}</td></tr>`).join('') || '<tr><td colspan="4" class="note">لا توجد بنود</td></tr>'}</tbody></table></div>`;
    $('#ps_chg').onclick = () => {
      const v = prompt('الراتب الجديد (' + (S.pc.cur || 'ج.م') + ')', e.sal || ''); if (v == null) return; const n = +v; if (!(n >= 0) || v.trim() === '') return toast('قيمة غير صالحة');
      const nt = prompt('ملاحظة (اختياري) — سبب التغيير', '') || ''; const o = num(e.sal); if (n === o) return;
      x.sal.unshift({ d: today(), from: o, to: n, note: nt }); logChange(e, 'sal', o, n); e.sal = n; saveRos(); saveH(); logA('تغيير راتب ' + e.name); profView();
    };
    $('#ps_pay').onclick = () => { S.nav = 'pay'; S.tab = 'pay'; S.f.q = e.name; setView('dash'); };
  }

  function tLv(e, b) {
    const k = ek(e), yr = S.prof.yr || new Date().getFullYear(), bal = balance(e, yr), ls = S.lv.filter(l => l.k === k).sort((a, c) => c.f.localeCompare(a.f));
    b.innerHTML = `<div class="card"><div class="bar" style="margin:0 0 10px;align-items:center"><button id="pl_p">›</button><b>${yr}</b><button id="pl_n">‹</button><div class="sp"></div><button id="pl_go">إضافة إجازة</button></div>
    ${note('الرصيد بحسب سياسة الإجازات في «الموارد البشرية ← الإعدادات» وسنوات خدمة الموظف، والمستخدَم محسوب تلقائيًا من الإجازات المسجَّلة (بدون أيام العطلات والإجازة الأسبوعية).')}
    <table class="pf-tbl"><thead><tr><th>النوع</th><th>الاستحقاق</th><th>المستخدَم</th><th>المتبقي</th></tr></thead><tbody>${bal.map(x => `<tr><td>${x.n}</td><td>${x.ent == null ? '—' : x.ent}</td><td>${x.used}</td><td><b style="color:${x.left != null && x.left < 0 ? 'var(--bad)' : 'inherit'}">${x.left == null ? '—' : x.left}</b></td></tr>`).join('')}</tbody></table>
    <h4 style="margin-top:16px">سجل الإجازات</h4><table class="pf-tbl"><tbody>${ls.map(l => `<tr><td>${esc(l.f)} → ${esc(l.t)}</td><td>${esc((LT[l.ty] || [l.ty])[0])}</td><td>${lvDays(l)} يوم</td><td>${esc(l.note || '')}</td></tr>`).join('') || '<tr><td class="note">لا توجد إجازات</td></tr>'}</tbody></table></div>`;
    $('#pl_p').onclick = () => { S.prof.yr = yr - 1; profView(); }; $('#pl_n').onclick = () => { S.prof.yr = yr + 1; profView(); };
    $('#pl_go').onclick = () => { S.nav = 'lv'; setView('lv'); };
  }

  function tDocs(e, b) {
    const k = ek(e), x = X(k), t = today();
    b.innerHTML = `<div class="card"><div class="bar" style="margin:0 0 10px;align-items:end">${sel('نوع المستند', 'd_t', DOCT, '')}${fld('تاريخ الانتهاء (اختياري)', 'd_e', '', 'date')}<div class="fld"><label>الملف</label><input type="file" id="d_f" style="min-width:200px"></div><button class="pri" id="d_add">إضافة</button></div>
    ${note(window.appDb ? 'الملفات تُحفظ داخل مجلد DATABASE بجانب البرنامج.' : 'في المتصفح تُحفظ الملفات الصغيرة (حتى 1 ميجا) داخل البيانات؛ برنامج ويندوز يحفظها في مجلد DATABASE بلا حد صغير.')}
    <table class="pf-tbl"><thead><tr><th>النوع</th><th>الملف</th><th>الانتهاء</th><th>أُضيف</th><th></th></tr></thead><tbody>${x.docs.map((d, i) => { const n = d.exp ? dDiff(d.exp, t) : null; return `<tr><td>${esc(d.t)}</td><td>${esc(d.n || '—')}</td><td>${d.exp ? esc(d.exp) + (n < 0 ? ' <span class="bdg b-bad">منتهي</span>' : n <= num(pol().alert) ? ' <span class="bdg b-warn">قريبًا</span>' : '') : '—'}</td><td>${esc(d.d)}</td><td>${d.f || d.u ? `<button data-do="${i}">فتح</button>` : ''}<button data-dd="${i}">حذف</button></td></tr>`; }).join('') || '<tr><td colspan="5" class="note">لا توجد مستندات</td></tr>'}</tbody></table></div>`;
    $('#d_add').onclick = async () => {
      if (window.licRO && licRO()) return toast('وضع القراءة فقط — جدّد الاشتراك لإضافة مستندات', 4500);
      const f = $('#d_f').files[0], d = { id: 'd' + Date.now().toString(36), t: val('d_t'), exp: val('d_e'), n: f ? f.name : '', d: t };
      if (!f && !d.exp) return toast('اختر ملفًا أو اكتب تاريخ انتهاء');
      if (f) {
        const bytes = new Uint8Array(await f.arrayBuffer());
        if (window.appDb) { const r = await window.appDb.saveFile(k, f.name, bytes); if (!r || !r.ok) return toast((r && r.message) || 'تعذر حفظ الملف', 4000); d.f = r.id; d.sz = f.size; }
        else if (f.size <= 1048576) { d.u = await new Promise(rs => { const fr = new FileReader(); fr.onload = () => rs(fr.result); fr.readAsDataURL(f); }); d.sz = f.size; }
        else return toast('الملف أكبر من 1 ميجا — استخدم برنامج ويندوز لحفظ الملفات الكبيرة', 4500);
      }
      x.docs.unshift(d); saveH(); logA('إضافة مستند ' + d.t + ' للموظف ' + e.name); profView();
    };
    b.querySelectorAll('[data-do]').forEach(bt => bt.onclick = async () => { const d = x.docs[+bt.dataset.do]; if (d.f && window.appDb) { const r = await window.appDb.openFile(d.f); if (r) toast('الملف غير موجود في مجلد DATABASE'); } else if (d.u) { const a = document.createElement('a'); a.href = d.u; a.download = d.n || 'file'; a.click(); } });
    b.querySelectorAll('[data-dd]').forEach(bt => bt.onclick = async () => { const d = x.docs[+bt.dataset.dd]; if (!confirm('حذف المستند «' + d.t + '»؟')) return; if (d.f && window.appDb) await window.appDb.deleteFile(d.f); x.docs.splice(+bt.dataset.dd, 1); saveH(); logA('حذف مستند للموظف ' + e.name); profView(); });
  }

  function tRec(e, b) {
    const k = ek(e), x = X(k), cnt = ty => x.recs.filter(r => r.ty === ty).length, evs = x.recs.filter(r => r.ty === 'eval' && r.v), avg = evs.length ? (evs.reduce((s, r) => s + num(r.v), 0) / evs.length).toFixed(1) : '—';
    b.innerHTML = `<div class="card"><div class="bar" style="margin:0 0 10px;align-items:end">${sel('النوع', 'r_t', Object.entries(RECT), 'note')}${fld('التاريخ', 'r_d', today(), 'date')}<div class="fld" id="r_vw" style="display:none"><label>التقييم (1-5)</label><input id="r_v" type="number" min="1" max="5" step="0.5" style="width:90px"></div><div class="fld" style="flex:1"><label>التفاصيل</label><input id="r_x" style="width:100%" placeholder="اكتب التفاصيل (للعهدة: اسم العهدة)"></div><button class="pri" id="r_add">إضافة</button></div>
    <div class="note" style="margin-bottom:8px">ملاحظات: ${cnt('note')} • جزاءات: ${cnt('penalty')} • تقييمات: ${cnt('eval')} (المتوسط ${avg}) • تدريبات: ${cnt('train')} • عُهد: ${cnt('asset')}</div>
    <table class="pf-tbl"><thead><tr><th>التاريخ</th><th>النوع</th><th>التفاصيل</th><th></th></tr></thead><tbody>${x.recs.map((r, i) => `<tr><td>${esc(r.d)}</td><td>${esc(RECT[r.ty] || r.ty)}${r.ty === 'eval' && r.v ? ' ⭐' + esc(r.v) : ''}</td><td>${esc(r.tx || '')}${r.ty === 'asset' ? (r.ret ? ` <span class="bdg b-ok">سُلِّمت ${esc(r.ret)}</span>` : ' <button data-ret="' + i + '">تسليم</button>') : ''}</td><td><button data-rd="${i}">حذف</button></td></tr>`).join('') || '<tr><td colspan="4" class="note">لا توجد سجلات</td></tr>'}</tbody></table></div>`;
    const sync = () => { $('#r_vw').style.display = val('r_t') === 'eval' ? '' : 'none'; }; $('#r_t').onchange = sync; sync();
    $('#r_add').onclick = () => { const r = { id: 'r' + Date.now().toString(36), ty: val('r_t'), d: val('r_d') || today(), tx: val('r_x') }; if (r.ty === 'eval') { r.v = val('r_v'); if (!(+r.v >= 1 && +r.v <= 5)) return toast('اكتب تقييمًا من 1 إلى 5'); } if (!r.tx && r.ty !== 'eval') return toast('اكتب التفاصيل'); x.recs.unshift(r); saveH(); logA('إضافة ' + RECT[r.ty] + ' للموظف ' + e.name); profView(); };
    b.querySelectorAll('[data-rd]').forEach(bt => bt.onclick = () => { if (!confirm('حذف السجل؟')) return; x.recs.splice(+bt.dataset.rd, 1); saveH(); profView(); });
    b.querySelectorAll('[data-ret]').forEach(bt => bt.onclick = () => { x.recs[+bt.dataset.ret].ret = today(); saveH(); profView(); });
  }

  function tLife(e, b) {
    const k = ek(e), x = X(k), p = pol(), ck = x.chk, cur = S.prof.lc || (e.td ? 'off' : 'on'), items = cur === 'on' ? p.on : p.off, st = ck[cur] || {};
    const done = items.filter((_, i) => st[i]).length, assets = x.recs.filter(r => r.ty === 'asset' && !r.ret);
    let settle = '';
    if (cur === 'off') {
      const dr = num(e.sal) / (num(S.pc.div) || 30), left = (balance(e, new Date().getFullYear()).find(z => z.ty === 'annual') || {}).left || 0, endd = e.td || today();
      settle = `<div class="card" style="margin-top:12px"><h3>تقدير المخالصة (استرشادي)</h3>${note('تقدير مبدئي فقط؛ مكافأة نهاية الخدمة والتأمينات والضرائب تُحسب وفق القانون وسياسة شركتك — أضفها يدويًا.')}
      <div class="pf-grid">${fld('أيام عمل الشهر الأخير غير المصروفة', 'st_d', Math.min(30, +endd.slice(8)), 'number')}${fld('رصيد إجازات يُصرف (يوم)', 'st_l', Math.max(0, left), 'number')}${fld('مستحقات إضافية يدوية', 'st_p', 0, 'number')}${fld('خصومات / سلف متبقية', 'st_m', 0, 'number')}</div>
      <div id="st_r" class="note" style="margin-top:10px;font-size:15px"></div>${assets.length ? `<div class="note" style="color:var(--bad)">⚠ عُهد غير مُسلَّمة: ${assets.map(a => esc(a.tx)).join('، ')}</div>` : ''}</div>`;
    }
    b.innerHTML = `<div class="card"><div class="bar" style="margin:0 0 10px"><button data-lc="on" class="${cur === 'on' ? 'pri' : ''}">قائمة التعيين</button><button data-lc="off" class="${cur === 'off' ? 'pri' : ''}">قائمة إنهاء الخدمة</button><div class="sp"></div><span class="bdg ${done === items.length ? 'b-ok' : 'b-warn'}">${done} / ${items.length}</span></div>
    ${items.map((t, i) => `<label style="display:flex;gap:10px;padding:7px 0;border-bottom:1px solid var(--bd);align-items:center"><input type="checkbox" data-ci="${i}" ${st[i] ? 'checked' : ''} style="min-width:0;width:auto">${esc(t)}</label>`).join('') || '<div class="note">لا توجد بنود. عدّل القوائم من «الموارد البشرية ← الإعدادات».</div>'}</div>${settle}`;
    b.querySelectorAll('[data-lc]').forEach(bt => bt.onclick = () => { S.prof.lc = bt.dataset.lc; profView(); });
    b.querySelectorAll('[data-ci]').forEach(c => c.onchange = () => { (ck[cur] = ck[cur] || {})[c.dataset.ci] = c.checked; saveH(); profView(); });
    if (cur === 'off') { const dr = num(e.sal) / (num(S.pc.div) || 30), calc = () => { const t = num(val('st_d')) * dr + num(val('st_l')) * dr + num(val('st_p')) - num(val('st_m')); $('#st_r').innerHTML = `الإجمالي التقديري: <b>${money(t)} ${esc(S.pc.cur || '')}</b> (قيمة اليوم ${money(dr)})`; }; ['st_d', 'st_l', 'st_p', 'st_m'].forEach(i => $('#' + i).oninput = calc); calc(); }
  }

  function tHist(e, b) {
    const x = X(ek(e));
    b.innerHTML = `<div class="card"><table class="pf-tbl"><thead><tr><th>الوقت</th><th>المستخدم</th><th>الحقل</th><th>من</th><th>إلى</th></tr></thead><tbody>${x.hist.map(h => `<tr><td dir="ltr" style="text-align:right">${esc(h.t)}</td><td>${esc(h.u)}</td><td>${esc(h.f)}</td><td>${esc(h.o || '—')}</td><td>${esc(h.n || '—')}</td></tr>`).join('') || '<tr><td colspan="5" class="note">لا توجد تغييرات مسجَّلة بعد</td></tr>'}</tbody></table></div>`;
  }

  /* =================== صفحة الموارد البشرية =================== */
  function hrView() {
    const tab = S.hrtab || 'alerts', box = $('#hrp'), TABS = [['alerts', 'التنبيهات'], ['kpi', 'المؤشرات'], ['org', 'الهيكل التنظيمي'], ['print', 'المطبوعات'], ['assets', 'العُهد والجزاءات'], ['pol', 'الإعدادات']];
    box.innerHTML = `<div class="card" style="margin-bottom:12px"><h3 style="margin:0">الموارد البشرية</h3><div class="pf-tabs">${TABS.map(([t, l]) => `<button data-ht="${t}" class="${t === tab ? 'on' : ''}">${l}</button>`).join('')}</div></div><div id="hr_b"></div>`;
    box.querySelectorAll('[data-ht]').forEach(b => b.onclick = () => { S.hrtab = b.dataset.ht; hrView(); });
    ({ alerts: hAlerts, kpi: hKpi, org: hOrg, print: hPrint, assets: hAssets, pol: hPol })[tab]($('#hr_b'));
  }
  function hAlerts(b) {
    const a = alerts(), g = (t, f) => a.filter(f);
    const sec = (t, l) => l.length ? `<div class="card" style="margin-bottom:12px"><h3>${t} (${l.length})</h3>${l.map(alRow).join('')}</div>` : '';
    b.innerHTML = (sec('انتهاء فترات تجربة وعقود ومستندات', g('', x => x.kind === 'exp')) + sec('أعياد الميلاد (7 أيام)', g('', x => x.kind === 'bd')) + sec('سنوات الخدمة (7 أيام)', g('', x => x.kind === 'ann'))) || '<div class="card note">لا توجد تنبيهات خلال الفترة المحددة. اضبط «تنبيه قبل (يوم)» من الإعدادات.</div>';
  }
  function hKpi(b) {
    const ds = S.raw.map(r => r.date).sort(), ym = S.hrym || (ds[ds.length - 1] || today()).slice(0, 7), a = ym + '-01', z = ym + '-31', t = today();
    const inM = e => (!e.hd || e.hd <= z) && (!e.td || e.td >= a), staff = S.ros.filter(inM), join = S.ros.filter(e => e.hd && e.hd >= a && e.hd <= z).length, left = S.ros.filter(e => e.td && e.td >= a && e.td <= z).length;
    const y1 = new Date(Date.parse(ym + '-15T00:00:00Z') - 365 * 864e5).toISOString().slice(0, 10), left12 = S.ros.filter(e => e.td && e.td >= y1 && e.td <= z).length, avg = Math.max(1, staff.length);
    const rs = S.raw.filter(r => r.date.startsWith(ym)).map(derive), c = s => rs.filter(r => r.st === s).length, pres = c('ok') + c('late'), ot = rs.reduce((s, r) => s + (r.ot || 0), 0);
    const kd = new Map(staff.map(e => [ek(e), String(e.dept || 'غير محدد')])), dep = {};
    staff.forEach(e => { const d = String(e.dept || 'غير محدد'); (dep[d] = dep[d] || { n: 0, sal: 0, pres: 0, late: 0, abs: 0, ot: 0 }); dep[d].n++; dep[d].sal += num(e.sal); });
    rs.forEach(r => { const d = kd.get(ek(r)); if (!d || !dep[d]) return; if (r.st === 'ok' || r.st === 'late') dep[d].pres++; if (r.st === 'late') dep[d].late++; if (r.st === 'absent') dep[d].abs++; dep[d].ot += r.ot || 0; });
    const pc = (x, y) => y ? Math.round(x / y * 1000) / 10 + '%' : '—', cur = esc(S.pc.cur || '');
    b.innerHTML = `<div class="card" style="margin-bottom:12px"><div class="bar" style="margin:0;align-items:center"><b>الشهر:</b><input type="month" id="hk_m" value="${ym}" style="min-width:150px"></div></div>
    <div class="kpis" style="margin-bottom:12px">${[['عدد الموظفين', staff.length, ''], ['تعيينات', join, ''], ['ترك العمل', left, ''], ['دوران آخر 12 شهر', pc(left12, avg), ''], ['نسبة الغياب', pc(c('absent'), c('absent') + pres), 'bad'], ['نسبة التأخير', pc(c('late'), pres), 'warn'], ['ساعات إضافي', Math.round(ot), '']].map(([l, v, cl]) => `<div class="card k ${cl}"><div class="l">${l}</div><div class="v">${v}</div></div>`).join('')}</div>
    <div class="card"><h3>حسب القسم</h3><table class="pf-tbl"><thead><tr><th>القسم</th><th>الموظفون</th>${can('salaries') ? '<th>الرواتب الثابتة (' + cur + ')</th>' : ''}<th>الغياب</th><th>التأخير</th><th>إضافي (س)</th></tr></thead><tbody>${Object.entries(dep).sort((x, y) => y[1].n - x[1].n).map(([d, v]) => `<tr><td>${esc(d)}</td><td>${v.n}</td>${can('salaries') ? '<td>' + money(v.sal) + '</td>' : ''}<td>${pc(v.abs, v.abs + v.pres)}</td><td>${pc(v.late, v.pres)}</td><td>${Math.round(v.ot)}</td></tr>`).join('') || '<tr><td colspan="6" class="note">لا توجد بيانات</td></tr>'}</tbody></table></div>`;
    $('#hk_m').onchange = ev => { if (/^\d{4}-\d{2}$/.test(ev.target.value)) { S.hrym = ev.target.value; hKpi(b); } };
  }
  function hOrg(b) {
    const A = S.ros.filter(active), keys = new Set(A.map(ek)), kids = {}, seen = new Set();
    A.forEach(e => { const m = e.mgr && keys.has(e.mgr) && e.mgr !== ek(e) ? e.mgr : ''; (kids[m] = kids[m] || []).push(e); });
    const node = (e, depth) => { const k = ek(e); if (seen.has(k) || depth > 30) return ''; seen.add(k); const ch = (kids[k] || []).map(c => node(c, depth + 1)).join(''); return `<li><span class="nd elink" data-emp="${esc(k)}"><b>${esc(e.name)}</b> <small class="note">${esc(e.ti || e.dept || '')}</small></span>${ch ? '<ul>' + ch + '</ul>' : ''}</li>`; };
    const roots = (kids[''] || []).map(e => node(e, 0)).join(''), orphan = A.filter(e => !seen.has(ek(e)));
    const linked = A.filter(e => e.mgr && keys.has(e.mgr)).length;
    b.innerHTML = `<div class="card org">${note('حدّد «المدير المباشر» من بروفايل كل موظف (بيانات وظيفية) وهيتبني الهيكل تلقائيًا. الموظفون بدون مدير بيظهروا في المستوى الأول. مرتبطون بمدير: ' + linked + ' من ' + A.length)}<ul style="border:0;padding:0">${roots || '<li class="note">لا يوجد موظفون</li>'}</ul>${orphan.length ? `<div class="note" style="margin-top:10px">⚠ موظفون داخل دورة تبعية: ${orphan.map(e => esc(e.name)).join('، ')}</div>` : ''}</div>`;
  }

  const TPL = {
    exp: ['شهادة خبرة', 'شهادة خبرة\n\nتشهد {{company}} بأن السيد/ة {{name}}، {{idl}} قد عمل/ت لدينا بوظيفة «{{title}}» بقسم {{dept}} في الفترة من {{hd}} {{tdl}}، وكان/ت خلال فترة عمله/ا مثالًا في الالتزام والكفاءة.\n\nوقد أُعطيت له/ا هذه الشهادة بناءً على طلبه/ا دون أدنى مسؤولية على الشركة تجاه الغير.\n\nالتاريخ: {{today}}\n\nإدارة الموارد البشرية'],
    sal: ['تعريف بالراتب', 'إلى من يهمه الأمر\n\nتفيد {{company}} بأن السيد/ة {{name}}، {{idl}} يعمل/ تعمل لدينا بوظيفة «{{title}}» بقسم {{dept}} منذ {{hd}}، ويتقاضى/تتقاضى راتبًا شهريًا ثابتًا قدره {{sal}} {{cur}}.\n\nوقد أُعطي/ت هذا الخطاب بناءً على طلبه/ا دون أدنى مسؤولية على الشركة.\n\nالتاريخ: {{today}}\n\nإدارة الموارد البشرية'],
    warn: ['إنذار', 'إنذار\n\nالسيد/ة {{name}} — {{title}} — قسم {{dept}}\n\nنحيطكم علمًا بأنه تم رصد مخالفة ................................ بتاريخ ............، وعليه نوجّه لكم هذا الإنذار، ونأمل الالتزام بلوائح العمل وعدم تكرار ما حدث تفاديًا لاتخاذ إجراءات أشد.\n\nالتاريخ: {{today}}\n\nإدارة الموارد البشرية\n\nاستلمت الإنذار: ............................'],
    hire: ['خطاب تعيين', 'خطاب تعيين\n\nالسيد/ة {{name}}\n\nيسرّ {{company}} إبلاغكم بقبول تعيينكم بوظيفة «{{title}}» بقسم {{dept}} اعتبارًا من {{hd}}، بنظام عقد «{{ct}}»، وبراتب شهري ثابت قدره {{sal}} {{cur}}، وتخضع لفترة تجربة حتى {{pe}}.\n\nنرجو التوقيع بما يفيد العلم والموافقة.\n\nالتاريخ: {{today}}\n\nإدارة الموارد البشرية\n\nتوقيع الموظف: ............................'],
    clr: ['إخلاء طرف', 'إخلاء طرف\n\nنقر نحن {{company}} بأن السيد/ة {{name}} ({{title}} — قسم {{dept}}) قد سلّم/ت جميع ما بعهدته/ا من أصول وعُهد وأوراق، وأنه/ا ليس/ت مدينًا/ة للشركة بأي مبلغ، وذلك اعتبارًا من {{td}}.\n\nالتاريخ: {{today}}\n\nإدارة الموارد البشرية']
  };
  const fill = (tx, e) => { const c = S.co || {}, v = { company: c.name || 'الشركة', name: e.name, title: e.ti || 'موظف', dept: e.dept || '', hd: e.hd || '..........', pe: e.pe || '..........', ct: e.ct || 'دائم', sal: money(num(e.sal)), cur: S.pc.cur || 'ج.م', today: today(), td: e.td || today(), idl: e.nat ? 'رقم قومي ' + e.nat + ',' : '', tdl: e.td ? 'إلى ' + e.td : 'وحتى تاريخه' }; return tx.replace(/\{\{(\w+)\}\}/g, (_, n) => v[n] != null ? v[n] : ''); };
  function hPrint(b) {
    const k = S.hrpe && empByK(S.hrpe) ? S.hrpe : (S.ros[0] ? ek(S.ros[0]) : ''), tp = S.hrpt || 'exp';
    if (!S.ros.length) { b.innerHTML = '<div class="card note">أضف موظفين أولًا</div>'; return; }
    const e = empByK(k);
    b.innerHTML = `<div class="card"><div class="bar" style="margin:0 0 10px;align-items:end">${sel('الموظف', 'pr_e', S.ros.map(r => [ek(r), r.name]), k)}${sel('النموذج', 'pr_t', Object.entries(TPL).map(([i, v]) => [i, v[0]]), tp)}<button class="pri" id="pr_pdf">⬇ حفظ PDF</button></div>${note('عدّل النص مباشرة في المعاينة قبل الحفظ. يُملأ تلقائيًا من بيانات الموظف والشركة.')}
    <div id="pr_pv" contenteditable="true" style="background:#fff;color:#111;border:1px solid var(--bd);border-radius:10px;padding:40px 50px;min-height:420px;white-space:pre-wrap;line-height:2;max-width:794px;font-size:15px"></div></div>`;
    const load = () => { const ee = empByK(val('pr_e')); S.hrpe = val('pr_e'); S.hrpt = val('pr_t'); $('#pr_pv').textContent = fill(TPL[val('pr_t')][1], ee); };
    $('#pr_e').onchange = load; $('#pr_t').onchange = load; load();
    $('#pr_pdf').onclick = () => printPdf(empByK(val('pr_e')), TPL[val('pr_t')][0], $('#pr_pv').innerText);
  }
  async function printPdf(e, title, text) {
    if (typeof jspdf === 'undefined' || typeof html2canvas === 'undefined') return toast('مكتبة PDF غير محمّلة');
    const c = S.co || {}, st = $('#stage');
    try {
      await document.fonts.ready; toast('جاري إنشاء الملف...', 0);
      st.innerHTML = `<div id="pr_pg" style="width:794px;min-height:1000px;box-sizing:border-box;padding:56px 64px;background:#fff;color:#111;direction:rtl;font-family:inherit;line-height:2;font-size:16px"><div style="text-align:center;border-bottom:3px solid #333;padding-bottom:12px;margin-bottom:28px"><div style="font-size:24px;font-weight:800">${esc(c.name || '')}</div><div style="font-size:12px;color:#555">${esc([c.activity, c.addr, c.phone].filter(Boolean).join(' • '))}</div></div><div style="white-space:pre-wrap">${esc(text)}</div></div>`;
      const cv = await html2canvas(st.firstElementChild, { scale: 2, backgroundColor: '#ffffff' }), doc = new jspdf.jsPDF({ unit: 'pt', format: 'a4' }), W = doc.internal.pageSize.getWidth(), Hh = doc.internal.pageSize.getHeight(), ih = cv.height * W / cv.width, img = cv.toDataURL('image/jpeg', .92);
      for (let off = 0, p = 0; off < ih - 1; off += Hh, p++) { if (p) doc.addPage(); doc.addImage(img, 'JPEG', 0, -off, W, ih); }
      st.innerHTML = ''; doc.save(title + ' - ' + e.name + '.pdf'); logA('إصدار ' + title + ' للموظف ' + e.name); toast('تم إنشاء الملف');
    } catch (er) { st.innerHTML = ''; toast('تعذر إنشاء الـ PDF', 4000); }
  }
  function hAssets(b) {
    const rows = []; Object.entries(H()).forEach(([k, x]) => { const e = empByK(k); if (!e) return; (x.recs || []).forEach(r => { if (r.ty === 'asset' || r.ty === 'penalty') rows.push({ e, r }); }); });
    rows.sort((a, c) => c.r.d.localeCompare(a.r.d)); const f = S.hrf || 'open';
    const list = rows.filter(({ r }) => f === 'all' ? true : f === 'open' ? (r.ty === 'asset' && !r.ret) : f === 'pen' ? r.ty === 'penalty' : (r.ty === 'asset' && r.ret));
    b.innerHTML = `<div class="card"><div class="bar" style="margin:0 0 10px">${[['open', 'عُهد غير مُسلَّمة'], ['done', 'عُهد مُسلَّمة'], ['pen', 'جزاءات وإنذارات'], ['all', 'الكل']].map(([i, l]) => `<button data-hf="${i}" class="${f === i ? 'pri' : ''}">${l}</button>`).join('')}</div>
    <table class="pf-tbl"><thead><tr><th>الموظف</th><th>النوع</th><th>التفاصيل</th><th>التاريخ</th></tr></thead><tbody>${list.map(({ e, r }) => `<tr><td>${eln(e)}</td><td>${esc(RECT[r.ty])}</td><td>${esc(r.tx || '')}${r.ret ? ' <span class="bdg b-ok">سُلِّمت ' + esc(r.ret) + '</span>' : ''}</td><td>${esc(r.d)}</td></tr>`).join('') || '<tr><td colspan="4" class="note">لا توجد سجلات</td></tr>'}</tbody></table></div>`;
    b.querySelectorAll('[data-hf]').forEach(bt => bt.onclick = () => { S.hrf = bt.dataset.hf; hAssets(b); });
  }
  function hPol(b) {
    const p = pol(), ed = can('settings'), dis = ed ? '' : 'disabled';
    b.innerHTML = `<div class="card">${note('القيم الافتراضية قابلة للتعديل بحسب سياسة شركتك وقانون العمل المطبَّق عليكم — البرنامج لا يفترض قيمًا قانونية.')}<h3>سياسة الإجازات السنوية</h3><div class="pf-grid">${fld('الإجازة السنوية (يوم)', 'p_a', p.annual, 'number', dis)}${fld('الإجازة السنوية بعد سنوات الأقدمية (يوم)', 'p_as', p.annualSen, 'number', dis)}${fld('عدد سنوات الأقدمية', 'p_sy', p.senYears, 'number', dis)}${fld('العارضة (يوم)', 'p_c', p.casual, 'number', dis)}${fld('المرضية (يوم)', 'p_s', p.sick, 'number', dis)}${fld('التنبيه قبل (يوم)', 'p_al', p.alert, 'number', dis)}</div>
    <h3 style="margin-top:16px">حقول إضافية في بيانات الموظف الشخصية</h3><div class="fld"><label>اسم حقل في كل سطر (مثال: مقاس الزي، رقم التأمينات)</label><textarea id="p_cf" rows="3" style="width:100%" ${dis}>${esc((p.cf || []).join('\n'))}</textarea></div>
    <div class="pf-grid"><div class="fld"><label>قائمة التعيين (بند في كل سطر)</label><textarea id="p_on" rows="7" style="width:100%" ${dis}>${esc(p.on.join('\n'))}</textarea></div><div class="fld"><label>قائمة إنهاء الخدمة (بند في كل سطر)</label><textarea id="p_off" rows="7" style="width:100%" ${dis}>${esc(p.off.join('\n'))}</textarea></div></div>
    ${ed ? '<div class="btns" style="margin-top:12px"><button class="pri" id="p_save">حفظ الإعدادات</button></div>' : ''}</div>`;
    if (ed) $('#p_save').onclick = () => { const ln = id => val(id).split('\n').map(s => s.trim()).filter(Boolean); savePol({ annual: num(val('p_a')), annualSen: num(val('p_as')), senYears: num(val('p_sy')), casual: num(val('p_c')), sick: num(val('p_s')), alert: Math.max(1, num(val('p_al')) || 30), cf: ln('p_cf').slice(0, 12), on: ln('p_on'), off: ln('p_off') }); logA('تعديل إعدادات الموارد البشرية'); toast('تم حفظ الإعدادات'); hPol(b); };
  }

  /* مساعدات للاختبار */
  window.__hr = { alerts, balance, status, TPL, fill, printPdf };
})();
