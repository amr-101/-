// zk-client.js — عميل بروتوكول أجهزة ZKTeco عبر TCP (منفذ 4370) بدون أي مكتبة خارجية.
// يدعم: كلمة الاتصال (Comm Key)، قراءة الموظفين والحضور، إضافة/تعديل موظف، ضبط الوقت.
// الأجهزة الحديثة التي ترد بالكود 6001 تُفتح معها جلسة مشفّرة تلقائيًا (zk-secure.js).
// التفاصيل (ترتيب البايتات، الـ checksum، تشفير الـ Comm Key، أحجام السجلات) مطابقة لمشروع pyzk المفتوح المصدر.
const net = require('net');
const sec = require('./zk-secure');

const C = {
  CONNECT: 1000, EXIT: 1001, AUTH: 1102, AUTH_EXT: 1106, OPTIONS_WRQ: 12, REG_EVENT: 500,
  START_VERIFY: 60, START_ENROLL: 61, CANCEL_CAPTURE: 62, EV_FINGER: 2, EV_ENROLL: 8, EV_SCORE: 256,
  ACK_OK: 2000, ACK_ERROR: 2001, ACK_DATA: 2002, ACK_UNAUTH: 2005, ACK_LOCK: 2032, ACK_SECURE: 6001,
  SEC_KEY: 10063, SEC_SECRET: 10064, SEC_CONFIRM: 10065,
  PREPARE_DATA: 1500, DATA: 1501, FREE_DATA: 1502, PREP_BUF: 1503, READ_BUF: 1504,
  USER_WRQ: 8, USERTEMP_RRQ: 9, ATTLOG_RRQ: 13, GET_SIZES: 50, GET_TIME: 201, SET_TIME: 202, REFRESH: 1013,
  FCT_USER: 5
};
const USHRT = 65535;
const MAGIC1 = 0x5050, MAGIC2 = 0x7d82, MAGIC_SEC = 0x7c83;

class ZKError extends Error { constructor(code, msg) { super(msg || code); this.code = code; } }

// ---------- تشفير كلمة الاتصال (Comm Key) ----------
function makeCommKey(key, sessionId, ticks = 50) {
  key = Number(key) >>> 0; sessionId = Number(sessionId) >>> 0;
  let k = 0;
  for (let i = 0; i < 32; i++) k = (((k << 1) >>> 0) | ((key >>> i) & 1)) >>> 0;   // عكس ترتيب البتات
  k = (k + sessionId) >>> 0;
  const b = [k & 255, (k >>> 8) & 255, (k >>> 16) & 255, (k >>> 24) & 255];
  const x = [b[0] ^ 0x5a, b[1] ^ 0x4b, b[2] ^ 0x53, b[3] ^ 0x4f];              // 'Z' 'K' 'S' 'O'
  const sw = [x[2], x[3], x[0], x[1]];                                           // تبديل نصفي الكلمة
  const B = ticks & 255;
  return Buffer.from([sw[0] ^ B, sw[1] ^ B, B, sw[3] ^ B]);
}

function checksum(p) {
  let l = p.length, c = 0, i = 0;
  while (l > 1) { c += p.readUInt16LE(i); i += 2; if (c > USHRT) c -= USHRT; l -= 2; }
  if (l) c += p[p.length - 1];
  while (c > USHRT) c -= USHRT;
  c = ~c;
  while (c < 0) c += USHRT;
  return c;
}
function packet(cmd, data, session, reply) {
  const h0 = Buffer.alloc(8); h0.writeUInt16LE(cmd, 0); h0.writeUInt16LE(0, 2); h0.writeUInt16LE(session, 4); h0.writeUInt16LE(reply, 6);
  const cs = checksum(Buffer.concat([h0, data]));
  reply += 1; if (reply >= USHRT) reply -= USHRT;
  const h = Buffer.alloc(8); h.writeUInt16LE(cmd, 0); h.writeUInt16LE(cs, 2); h.writeUInt16LE(session, 4); h.writeUInt16LE(reply, 6);
  const body = Buffer.concat([h, data]);
  const top = Buffer.alloc(8); top.writeUInt16LE(MAGIC1, 0); top.writeUInt16LE(MAGIC2, 2); top.writeUInt32LE(body.length, 4);
  return Buffer.concat([top, body]);
}

// جسم الحزمة في الجلسة المشفّرة: الـ checksum على نفس الرقم المرسل فعليًا
function secureBody(cmd, data, session, reply) {
  const h = Buffer.alloc(8); h.writeUInt16LE(cmd, 0); h.writeUInt16LE(session, 4); h.writeUInt16LE(reply, 6);
  const b = Buffer.concat([h, data]); let c = 0;
  for (let i = 0; i < b.length; i += 2) c += b[i] | ((b[i + 1] || 0) << 8);
  while (c > USHRT) c = (c & USHRT) + Math.floor(c / 65536);
  b.writeUInt16LE(~c & USHRT, 2); return b;
}

// ---------- الوقت ----------
function decodeTime(t) {
  let s = t % 60; t = Math.floor(t / 60);
  const mi = t % 60; t = Math.floor(t / 60);
  const h = t % 24; t = Math.floor(t / 24);
  const d = (t % 31) + 1; t = Math.floor(t / 31);
  const mo = (t % 12) + 1; t = Math.floor(t / 12);
  const y = t + 2000, p = (n) => String(n).padStart(2, '0');
  return `${y}-${p(mo)}-${p(d)} ${p(h)}:${p(mi)}:${p(s)}`;
}
function encodeTime(dt) {
  return ((((dt.getFullYear() % 100) * 12 * 31 + dt.getMonth() * 31 + dt.getDate() - 1) * 86400) + (dt.getHours() * 60 + dt.getMinutes()) * 60 + dt.getSeconds()) >>> 0;
}

// ---------- ترميز الأسماء ----------
function decodeStr(buf, enc) {
  let n = buf.indexOf(0); if (n < 0) n = buf.length;
  const b = buf.subarray(0, n);
  if (enc === 'cp1256') { try { return require('iconv-lite').decode(b, 'win1256').trim(); } catch { /* يرجع UTF-8 */ } }
  return b.toString('utf8').replace(/�/g, '').trim();
}
function encodeStr(str, enc, max) {
  let out;
  if (enc === 'cp1256') { try { out = require('iconv-lite').encode(String(str), 'win1256'); } catch { out = null; } }
  if (!out) {
    // UTF-8: نقتطع على حدود حرف كامل
    let s = ''; for (const ch of String(str)) { if (Buffer.byteLength(s + ch) > max) break; s += ch; }
    return Buffer.from(s, 'utf8');
  }
  return out.subarray(0, max);
}
function cstr(s, len) { const b = Buffer.alloc(len); Buffer.isBuffer(s) ? s.copy(b, 0, 0, Math.min(len, s.length)) : b.write(String(s), 0, len, 'latin1'); return b; }

class ZKClient {
  constructor({ ip, port = 4370, commKey = 0, enc = 'utf8', timeout = 12000 } = {}) {
    Object.assign(this, { ip, port, commKey: Number(commKey) || 0, enc, timeout });
    this.sock = null; this.buf = Buffer.alloc(0); this.waiter = null; this.err = null;
    this.session = 0; this.reply = USHRT - 1; this.userSize = 72;
    this.aes = null; this.secure = false; this.stale = false; this.events = null;
  }

  // ----- الاتصال -----
  _open() {
    return new Promise((resolve, reject) => {
      const s = net.createConnection({ host: this.ip, port: this.port });
      let done = false;
      this.cur = s;                       // أحداث أي اتصال قديم بعد إعادة الفتح تُهمل
      const t = setTimeout(() => { if (!done) { done = true; s.destroy(); reject(new ZKError('TIMEOUT', 'connect timeout')); } }, Math.min(this.timeout, 8000));
      s.once('connect', () => { if (done) return; done = true; clearTimeout(t); resolve(s); });
      s.on('error', (e) => { const er = new ZKError('NET', e.code || e.message); if (this.cur === s) this.err = er; if (!done) { done = true; clearTimeout(t); reject(er); } else if (this.cur === s) this._wake(); });
      s.on('close', () => { if (this.cur !== s) return; if (!this.err) this.err = new ZKError('NET', 'closed'); this._wake(); });
      s.on('data', (d) => { if (this.cur !== s) return; this.buf = Buffer.concat([this.buf, d]); this._wake(); });
      s.setNoDelay(true);
    });
  }
  _wake() { const w = this.waiter; if (w) { this.waiter = null; w(); } }
  // wantEvent=true: ينتظر حدثًا لحظيًا من الجهاز (تسجيل البصمة) بدل رد أمر
  async _frame(timeout, wantEvent) {
    if (wantEvent && this.events && this.events.length) return this.events.shift();
    const limit = Date.now() + (timeout || this.timeout);
    for (;;) {
      // ابحث عن بداية الحزمة
      while (this.buf.length >= 4 && !(this.buf.readUInt16LE(0) === MAGIC1 && (this.buf.readUInt16LE(2) === MAGIC2 || this.buf.readUInt16LE(2) === MAGIC_SEC))) this.buf = this.buf.subarray(1);
      if (this.buf.length >= 8) {
        const len = this.buf.readUInt32LE(4);
        if (len < 8 || len > 64 * 1024 * 1024) throw new ZKError('PROTO', 'bad length ' + len);
        if (this.buf.length >= 8 + len) {
          const enc = this.buf.readUInt16LE(2) === MAGIC_SEC;
          let b = this.buf.subarray(8, 8 + len); this.buf = this.buf.subarray(8 + len);
          if (enc) {
            if (!this.aes) throw new ZKError('PROTO', 'encrypted frame before key');
            try { b = sec.decryptBody(this.aes, b); } catch (e) { throw new ZKError('PROTO', 'decrypt: ' + e.message); }
          }
          const fr = { cmd: b.readUInt16LE(0), session: b.readUInt16LE(4), reply: b.readUInt16LE(6), data: Buffer.from(b.subarray(8)) };
          if (fr.cmd === C.REG_EVENT) {                              // حدث لحظي من الجهاز (بصمة الآن) وليس رد الأمر
            if (wantEvent) return fr;
            if (this.events) this.events.push(fr);
            continue;
          }
          if (wantEvent) continue;
          return fr;
        }
      }
      if (this.err) throw this.err;
      const wait = limit - Date.now(); if (wait <= 0) throw new ZKError('TIMEOUT', 'no reply');
      await new Promise((res) => { const t = setTimeout(() => { this.waiter = null; res(); }, wait); this.waiter = () => { clearTimeout(t); res(); }; });
    }
  }
  async _send(cmd, data = Buffer.alloc(0)) {
    if (!this.sock || this.sock.destroyed) throw this.err || new ZKError('NET', 'not connected');
    if (this.secure) { this.reply = (this.reply + 1) & USHRT; this.sock.write(sec.encryptFrame(this.aes, secureBody(cmd, data, this.session, this.reply))); return; }
    this.sock.write(packet(cmd, data, this.session, this.reply));
  }
  _sync(f) { if (!this.secure) this.reply = f.reply; }          // الجلسة المشفّرة تعدّ أرقام الأوامر محليًا
  async exec(cmd, data, timeout) {
    await this._send(cmd, data);
    const f = await this._frame(timeout);
    this._sync(f);
    return f;
  }

  async connect() {
    this.buf = Buffer.alloc(0); this.err = null; this.aes = null; this.secure = false; this.stale = false;
    this.sock = await this._open();
    this.session = 0; this.reply = USHRT - 1;
    let f = await this.exec(C.CONNECT);
    this.session = f.session;
    if (f.cmd === C.ACK_SECURE) { await this._secure(); return this; }
    if (f.cmd === C.ACK_UNAUTH) {
      f = await this.exec(C.AUTH, makeCommKey(this.commKey, this.session));
      if (f.cmd === C.ACK_UNAUTH || f.cmd === C.ACK_ERROR) throw new ZKError('AUTH', 'comm key rejected');
    }
    if (f.cmd !== C.ACK_OK) throw new ZKError('PROTO', 'connect response ' + f.cmd);
    return this;
  }
  // جلسة مشفّرة للأجهزة الحديثة
  async _secure() {
    const step = async (cmd, data) => { const f = await this.exec(cmd, data); if (f.cmd !== C.ACK_OK) throw new ZKError('PROTO', `secure step ${cmd}: ${f.cmd}`); return f.data; };
    const guard = (name, fn) => { try { return fn(); } catch (e) { throw new ZKError('PROTO', `secure ${name}: ${e.message}`); } };
    const kp = this.keyPair || (this.keyPair = await sec.newKeyPair());
    const d1 = await step(C.SEC_KEY, sec.helloPayload(kp.publicKey));
    const devKey = guard('device key', () => sec.readDeviceKey(d1));
    const mine = sec.newSecret();
    const d2 = await step(C.SEC_SECRET, guard('secret', () => sec.secretPayload(devKey, mine)));
    const peer = guard('peer secret', () => sec.readPeerSecret(kp.privateKey, d2));
    this.aes = sec.sessionKey(mine, peer);
    await step(C.SEC_CONFIRM, Buffer.alloc(4));
    this.secure = true;
    await new Promise((r) => setTimeout(r, 50));
    // كلمة الاتصال: الطريقة القديمة أولًا ثم الجديدة (محاولة واحدة لكل منهما حتى لا يُقفل الجهاز)
    let f = await this.exec(C.AUTH, makeCommKey(this.commKey, this.session));
    if (f.cmd !== C.ACK_OK && f.cmd !== C.ACK_LOCK) f = await this.exec(C.AUTH_EXT, sec.extAuth(this.commKey));
    if (f.cmd === C.ACK_LOCK) throw new ZKError('LOCKED', 'auth locked 2032');
    if (f.cmd !== C.ACK_OK) throw new ZKError('AUTH', 'comm key rejected ' + f.cmd);
    await this.exec(C.OPTIONS_WRQ, Buffer.from('SDKBuild=1\0', 'latin1'));     // تعريف العميل كما تفعل أداة الشركة؛ الرفض لا يمنع القراءة
  }
  async _reopen() { await this.close(); await this.connect(); }
  // في الجلسة المشفّرة، بعد أي قراءة كبيرة نفتح اتصالًا جديدًا حتى لا تختلط الردود
  async _fresh() { if (this.stale) await this._reopen(); }
  async close() {
    try { if (this.sock && !this.sock.destroyed) { await this._send(C.EXIT); await this._frame(1500).catch(() => {}); } } catch { /* ignore */ }
    try { if (this.sock) this.sock.destroy(); } catch { /* ignore */ }
  }

  // ----- قراءة البيانات -----
  async sizes() {
    await this._fresh();
    const f = await this.exec(C.GET_SIZES);
    if (![C.ACK_OK, C.ACK_DATA, C.DATA].includes(f.cmd) || f.data.length < 80) throw new ZKError('PROTO', 'sizes ' + f.cmd);
    const g = (i) => f.data.readInt32LE(i * 4);
    return { users: g(4), fingers: g(6), records: g(8), cards: g(12), fingersCap: g(14), usersCap: g(15), recCap: g(16) };
  }
  // يجمع بيانات أُعلن عنها بـ PREPARE_DATA ثم وصلت في حزمة أو أكثر
  async _collect(f) {
    if (f.data.length < 4) throw new ZKError('PROTO', 'prepare length ' + f.data.length);
    const want = f.data.readUInt32LE(0), parts = []; let got = 0;
    while (got < want) {
      f = await this._frame();
      if (f.cmd !== C.DATA && f.cmd !== C.ACK_DATA) throw new ZKError('PROTO', 'chunk data ' + f.cmd);
      parts.push(f.data); got += f.data.length;
    }
    f = await this._frame(this.secure ? 1500 : undefined).catch((e) => { if (this.secure && e.code === 'TIMEOUT') return null; throw e; });   // ACK_OK الختامي
    if (f && f.cmd !== C.ACK_OK) throw new ZKError('PROTO', 'chunk end ' + f.cmd);
    return Buffer.concat(parts);
  }
  async _chunk(start, size) {
    const d = Buffer.alloc(8); d.writeInt32LE(start, 0); d.writeInt32LE(size, 4);
    await this._send(C.READ_BUF, d);
    let f = await this._frame();
    if (this.secure) for (let i = 0; i < 3 && f.cmd === C.ACK_OK && !f.data.length; i++) f = await this._frame();   // تأكيد متأخر من الجزء السابق
    this._sync(f);
    if (f.cmd === C.DATA || (this.secure && f.cmd === C.ACK_DATA)) return f.data;   // الرد كله في حزمة واحدة
    if (f.cmd !== C.PREPARE_DATA) throw new ZKError('PROTO', 'chunk response ' + f.cmd);
    return this._collect(f);
  }
  async _buffered(cmd, fct) {
    const d = Buffer.alloc(11); d.writeInt8(1, 0); d.writeInt16LE(cmd, 1); d.writeInt32LE(fct, 3); d.writeInt32LE(0, 7);
    const f = await this.exec(C.PREP_BUF, d);
    if (f.cmd === C.DATA || (this.secure && f.cmd === C.ACK_DATA)) return f.data;   // بيانات صغيرة داخل الرد
    if (f.cmd === C.PREPARE_DATA) { const raw = await this._collect(f); await this.exec(C.FREE_DATA).catch(() => {}); return raw; }   // الجهاز بدأ الإرسال مباشرة
    if (f.cmd !== C.ACK_OK) throw new ZKError('PROTO', 'prepare ' + f.cmd);
    if (f.data.length < 5) throw new ZKError('PROTO', 'prepare length ' + f.data.length);
    const size = f.data.readUInt32LE(1), MAX = this.secure ? 16384 : 0xFFC0, parts = []; let s = 0;
    if (size > 128 * 1024 * 1024) throw new ZKError('PROTO', 'prepare size ' + size);
    while (s < size) {
      const p = await this._chunk(s, Math.min(MAX, size - s));
      if (!p.length) throw new ZKError('PROTO', `empty chunk at ${s}/${size}`);
      parts.push(p); s += p.length;
    }
    await this.exec(C.FREE_DATA).catch(() => {});
    return Buffer.concat(parts);
  }
  // الطريقة المباشرة: الأمر نفسه ثم PREPARE_DATA ← DATA ← ACK_OK (بعض الإصدارات لا تدعم القراءة عبر الـ buffer)
  async _direct(cmd, fct) {
    const f = await this.exec(cmd, fct ? Buffer.from([fct]) : Buffer.alloc(0));
    if (f.cmd === C.DATA || f.cmd === C.ACK_DATA) return f.data;
    if (f.cmd === C.ACK_OK && f.data.length > 4) return f.data;
    if (f.cmd !== C.PREPARE_DATA) throw new ZKError('PROTO', `read ${cmd}: ${f.cmd}`);
    const raw = await this._collect(f);
    await this.exec(C.FREE_DATA).catch(() => {});
    return raw;
  }
  async _readBuffer(cmd, fct) {
    await this._fresh();
    try { return await this._buffered(cmd, fct); }
    catch (e) {
      if (e.code !== 'PROTO') throw e;
      try { await this._reopen(); return await this._direct(cmd, fct); }
      catch (e2) { throw new ZKError(e2.code || 'PROTO', `${e.message} / ${e2.message}`); }
    } finally { if (this.secure) this.stale = true; }
  }

  async getUsers() {
    const sz = await this.sizes();
    if (!sz.users) return { users: [], sizes: sz };
    const raw = await this._readBuffer(C.USERTEMP_RRQ, C.FCT_USER);
    if (raw.length <= 4) return { users: [], sizes: sz };
    const total = raw.readUInt32LE(0);
    let ps = Math.floor(total / sz.users);
    if (![28, 72, 120].includes(ps)) ps = (raw.length - 4) % 72 === 0 ? 72 : 28;
    this.userSize = ps;
    const users = []; let o = 4;
    while (o + ps <= raw.length) {
      const r = raw.subarray(o, o + ps); o += ps;
      let u;
      if (ps === 28) {
        const uid = r.readUInt16LE(0), priv = r[2], pw = decodeStr(r.subarray(3, 8), 'utf8'), name = decodeStr(r.subarray(8, 16), this.enc), card = r.readUInt32LE(16), group = r[21], userId = String(r.readUInt32LE(24));
        u = { uid, privilege: priv, password: pw, name, card, group: String(group), userId };
      } else if (ps === 120) {
        const first = decodeStr(r.subarray(35, 59), this.enc), last = decodeStr(r.subarray(59, 83), this.enc);
        u = { uid: r.readUInt16LE(0), privilege: r[2], password: decodeStr(r.subarray(3, 11), 'utf8'), name: (first + ' ' + last).trim(), card: r.readUInt32LE(83), group: '', userId: decodeStr(r.subarray(96, 120), 'utf8') };
      } else {
        u = { uid: r.readUInt16LE(0), privilege: r[2], password: decodeStr(r.subarray(3, 11), 'utf8'), name: decodeStr(r.subarray(11, 35), this.enc), card: r.readUInt32LE(35), group: decodeStr(r.subarray(40, 47), 'utf8'), userId: decodeStr(r.subarray(48, 72), 'utf8') };
      }
      if (!u.name) u.name = 'NN-' + u.userId;
      users.push(u);
    }
    return { users, sizes: sz };
  }

  async getAttendance(users) {
    const sz = await this.sizes();
    if (!sz.records) return { logs: [], sizes: sz };
    if (!users) users = (await this.getUsers()).users;
    const byUid = new Map(users.map((u) => [u.uid, u.userId]));
    const raw = await this._readBuffer(C.ATTLOG_RRQ, 0);
    if (raw.length < 4) return { logs: [], sizes: sz };
    const total = raw.readUInt32LE(0), logs = [];
    let rs = Math.floor(total / sz.records);
    if (![8, 16].includes(rs) && rs < 40) { const n = raw.length - 4; rs = [40, 16, 8].find((k) => n % k === 0) || 0; }   // العدد تغيّر أثناء القراءة: نستنتج حجم السجل
    let o = 4;
    while (o + rs <= raw.length) {
      const r = raw.subarray(o, o + rs); o += rs;
      if (rs === 8) logs.push({ userId: byUid.get(r.readUInt16LE(0)) || String(r.readUInt16LE(0)), ts: decodeTime(r.readUInt32LE(3)), status: r[2], punch: r[7] });
      else if (rs === 16) logs.push({ userId: String(r.readUInt32LE(0)), ts: decodeTime(r.readUInt32LE(4)), status: r[8], punch: r[9] });
      else if (rs >= 40) logs.push({ userId: decodeStr(r.subarray(2, 26), 'utf8'), ts: decodeTime(r.readUInt32LE(27)), status: r[26], punch: r[31] });
      else break;
    }
    return { logs, sizes: sz };
  }

  // إضافة/تعديل موظف. existing: السجل الحالي من الجهاز (لو موجود) للحفاظ على كلمة السر/الكارت/الصلاحية
  async setUser({ uid, userId, name, existing }) {
    await this._fresh();
    const ex = existing || {};
    const priv = ex.privilege === 14 ? 14 : 0;
    let d;
    if (this.userSize === 28) {
      d = Buffer.alloc(28); d.writeUInt16LE(uid, 0); d[2] = priv;
      cstr(ex.password || '', 5).copy(d, 3); encodeStr(name, this.enc, 8).copy(d, 8);
      d.writeUInt32LE((ex.card || 0) >>> 0, 16); d[21] = Number(ex.group) || 0; d.writeUInt32LE(Number(userId) >>> 0, 24);
    } else if (this.userSize === 72) {
      d = Buffer.alloc(72); d.writeUInt16LE(uid, 0); d[2] = priv;
      cstr(ex.password || '', 8).copy(d, 3); encodeStr(name, this.enc, 23).copy(d, 11);
      d.writeUInt32LE((ex.card || 0) >>> 0, 35); cstr(ex.group || '', 7).copy(d, 40); cstr(String(userId), 24).copy(d, 48);
    } else throw new ZKError('UNSUPPORTED', 'user record size ' + this.userSize);
    const f = await this.exec(C.USER_WRQ, d);
    if (f.cmd !== C.ACK_OK) throw new ZKError('REJECTED', 'set user ' + f.cmd);
    await this.exec(C.REFRESH).catch(() => {});
  }

  // تسجيل بصمة موظف موجود على الجهاز: الجهاز يدخل وضع التسجيل ويطلب الإصبع 3 مرات.
  // finger من 0 إلى 9 (0 خنصر اليسرى … 4 إبهام اليسرى، 5 إبهام اليمنى … 9 خنصر اليمنى)
  async enroll({ userId, finger = 6, onProgress = () => {}, isCancelled = () => false, idleMs = 60000, maxMs = 150000 }) {
    await this._fresh();
    const before = (await this.sizes()).fingers;
    const quiet = (cmd, data) => this.exec(cmd, data, 4000).catch((e) => { if (e.code === 'NET') throw e; return null; });
    const flags = (n) => { const b = Buffer.alloc(4); b.writeUInt32LE(n, 0); return b; };
    let out = null, samples = 0;
    this.events = [];
    try {
      await quiet(C.CANCEL_CAPTURE);
      await quiet(C.REG_EVENT, flags(0xFFFF));
      const d = Buffer.alloc(26); cstr(String(userId), 24).copy(d, 0); d[24] = finger; d[25] = 1;
      this.events = [];
      const f = await this.exec(C.START_ENROLL, d);
      if (f.cmd !== C.ACK_OK) throw new ZKError('ENROLL', 'start enroll ' + f.cmd);
      onProgress({ step: 'ready', samples });
      const end = Date.now() + maxMs; let last = Date.now();
      while (!out) {
        if (isCancelled()) { out = { ok: false, reason: 'cancelled' }; break; }
        if (Date.now() > end || Date.now() - last > idleMs) { out = { ok: false, reason: 'timeout' }; break; }
        let ev; try { ev = await this._frame(500, true); } catch (e) { if (e.code === 'TIMEOUT') continue; throw e; }
        this._ackEvent();
        if (ev.session === C.EV_FINGER) { last = Date.now(); onProgress({ step: 'finger', samples }); }
        else if (ev.session === C.EV_SCORE) {
          last = Date.now(); const good = ev.data.length > 0 && ev.data[0] === 100;
          if (good) samples = Math.min(3, samples + 1);
          onProgress({ step: good ? 'sample' : 'bad', samples });
        } else if (ev.session === C.EV_ENROLL) {
          const code = ev.data.length >= 2 ? ev.data.readUInt16LE(0) : -1;
          out = code === 0 ? { ok: true } : { ok: false, reason: code === 5 ? 'duplicate' : 'failed', code };
        }
      }
    } finally {                                                     // إرجاع الجهاز لوضع الحضور العادي في كل الحالات
      this.events = null;
      if (this.sock && !this.sock.destroyed) {
        await quiet(C.CANCEL_CAPTURE).catch(() => {}); await quiet(C.REG_EVENT, flags(0)).catch(() => {});
        await quiet(C.REFRESH).catch(() => {}); await quiet(C.START_VERIFY).catch(() => {});
      }
    }
    // بعض الأجهزة لا ترسل حدث النتيجة: زيادة عدد البصمات على الجهاز تعني أن التسجيل نجح
    if (!out.ok && out.reason !== 'duplicate') { try { if ((await this.sizes()).fingers > before) out = { ok: true }; } catch { /* تبقى النتيجة كما هي */ } }
    return { ...out, samples };
  }
  _ackEvent() {
    if (this.secure) this.sock.write(sec.encryptFrame(this.aes, secureBody(C.ACK_OK, Buffer.alloc(0), this.session, 0)));
    else this.sock.write(packet(C.ACK_OK, Buffer.alloc(0), this.session, USHRT - 1));
  }

  async getTime() {
    await this._fresh();
    const f = await this.exec(C.GET_TIME);
    if (![C.ACK_OK, C.ACK_DATA, C.DATA].includes(f.cmd) || f.data.length < 4) throw new ZKError('PROTO', 'time ' + f.cmd);
    return decodeTime(f.data.readUInt32LE(0));
  }
  async setTime(dt = new Date()) {
    const d = Buffer.alloc(4); d.writeUInt32LE(encodeTime(dt), 0);
    await this._fresh();
    const f = await this.exec(C.SET_TIME, d);
    if (f.cmd !== C.ACK_OK) throw new ZKError('REJECTED', 'set time ' + f.cmd);
  }
}

async function withDevice(opts, fn) {
  const z = new ZKClient(opts);
  try { await z.connect(); return await fn(z); } finally { await z.close(); }
}

module.exports = { ZKClient, ZKError, withDevice, makeCommKey, checksum, decodeTime, encodeTime, packet, secureBody, C };
