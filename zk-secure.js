// zk-secure.js — المصافحة المشفّرة لأجهزة ZKTeco الحديثة (الجهاز يرد على الاتصال بالكود 6001 بدل 2000/2005).
// الخطوات: 10063 تبادل مفاتيح RSA ← 10064 تبادل السر ← 10065 تأكيد ← كل الحزم بعدها AES-256-CBC بعلامة 50 50 83 7c.
// الخوارزمية وجدول DMC_KEYSTREAM منقولان من مشروع fandbsoft/zkteco4730-java (رخصة MIT، النص الكامل في آخر الملف).
const crypto = require('crypto');

const DMC_KEYSTREAM = Buffer.from(
  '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', 'base64');

// CRC32 معكوس (IEEE) بقيمة ابتدائية خاصة وبدون XOR ختامي
const T = new Uint32Array(256).map((_, i) => { let c = i; for (let j = 0; j < 8; j++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1); return c >>> 0; });
function crc(buf) { let c = 0xFFEEBBAA; for (const b of buf) c = (c >>> 8) ^ T[(b ^ c) & 255]; return c >>> 0; }
const u32 = (n) => { const b = Buffer.alloc(4); b.writeUInt32LE(n >>> 0, 0); return b; };

// ---------- غلاف الرسائل: aa bb | نوع | طول(2) | محتوى | CRC ----------
function wrap(type, body) {
  const h = Buffer.from([0xaa, 0xbb, type, 0, 0]); h.writeUInt16LE(body.length, 3);
  return Buffer.concat([h, body, u32(crc(body))]);
}
function unwrap(p) {
  if (p.length < 9 || p[0] !== 0xaa || p[1] !== 0xbb) throw new Error('envelope magic');
  const n = p.readUInt16LE(3); if (5 + n + 4 > p.length) throw new Error('envelope length');
  const body = p.subarray(5, 5 + n); if (crc(body) !== p.readUInt32LE(5 + n)) throw new Error('envelope crc');
  return { type: p[2], body };
}
function dmc(buf) {
  if (buf.length > DMC_KEYSTREAM.length) throw new Error('envelope too long');
  const o = Buffer.from(buf); for (let i = 0; i < o.length; i++) o[i] ^= DMC_KEYSTREAM[i]; return o;
}
const toB64 = (b) => Buffer.from(b.toString('base64'), 'latin1');
const fromB64 = (b) => Buffer.from(b.toString('latin1').replace(/[^A-Za-z0-9+/=]/g, ''), 'base64');

// ---------- RSA ----------
function newKeyPair() {
  return new Promise((res, rej) => crypto.generateKeyPair('rsa', { modulusLength: 2048, publicExponent: 65537 }, (e, publicKey, privateKey) => (e ? rej(e) : res({ publicKey, privateKey }))));
}
const publicPem = (k) => k.export({ type: 'pkcs1', format: 'pem' });
// فك PKCS#1 v1.5 يدويًا: إصدارات Node الحديثة تمنع RSA_PKCS1_PADDING في privateDecrypt
function rsaDecrypt(privateKey, data) {
  const m = crypto.privateDecrypt({ key: privateKey, padding: crypto.constants.RSA_NO_PADDING }, data);
  const z = m.indexOf(0, 2);
  if (m[0] !== 0 || m[1] !== 2 || z < 10) throw new Error('rsa padding');
  return m.subarray(z + 1);
}
const helloPayload = (publicKey) => toB64(dmc(wrap(3, Buffer.from(publicPem(publicKey), 'latin1'))));
function readDeviceKey(data) {
  const pem = unwrap(dmc(fromB64(data))).body.toString('latin1');
  const der = Buffer.from(pem.replace(/-----[^-]+-----/g, '').replace(/[^A-Za-z0-9+/=]/g, ''), 'base64');
  return crypto.createPublicKey({ key: der, format: 'der', type: /BEGIN RSA PUBLIC/.test(pem) ? 'pkcs1' : 'spki' });
}
const secretPayload = (deviceKey, secret) => toB64(crypto.publicEncrypt({ key: deviceKey, padding: crypto.constants.RSA_PKCS1_PADDING }, wrap(2, u32(secret))));
function readPeerSecret(privateKey, data) {
  const b = unwrap(rsaDecrypt(privateKey, fromB64(data))).body;
  if (b.length < 4) throw new Error('peer secret length');
  return b.readUInt32LE(0);
}

// ---------- AES ----------
function sessionKey(mine, peer) {
  const s = [(mine ^ peer) >>> 0, ((peer << 8) ^ mine) >>> 0, ((mine << 8) ^ peer) >>> 0].join('.');
  const k = Buffer.alloc(32); k.write(s, 0, 32, 'latin1'); return k;
}
const IV = Buffer.concat([Buffer.from([1]), Buffer.alloc(15)]);
function aes(fn, key, data) { const c = crypto[fn]('aes-256-cbc', key, IV); c.setAutoPadding(false); return Buffer.concat([c.update(data), c.final()]); }
function encryptFrame(key, body) {
  const raw = Buffer.concat([Buffer.from([0xaa, 0xbb]), u32(body.length), body, u32(crc(body))]);
  const enc = aes('createCipheriv', key, Buffer.concat([raw, Buffer.alloc((16 - (raw.length % 16)) % 16)]));
  return Buffer.concat([Buffer.from([0x50, 0x50, 0x83, 0x7c]), u32(enc.length), enc]);
}
function decryptBody(key, data) {
  if (!data.length || data.length % 16) throw new Error('secure block length');
  const p = aes('createDecipheriv', key, data);
  if ((p[0] !== 0xaa && p[0] !== 0xab) || p[1] !== 0xbb) throw new Error('secure magic');
  const n = p.readUInt32LE(2); if (n < 8 || n + 10 > p.length) throw new Error('secure length');
  const body = p.subarray(6, 6 + n), want = p.readUInt32LE(6 + n);
  if (want !== 0 && want !== crc(body)) throw new Error('secure crc');
  return body;
}

// ---------- كلمة الاتصال بالطريقة الجديدة (الأمر 1106) ----------
function extAuth(password) {
  const hm = (k, m) => crypto.createHmac('sha256', k).update(m).digest();
  const seed = hm('ZKTeco-secret-key', 'StandalongComm').toString('hex');
  const md5 = crypto.createHash('md5').update(String(password)).digest('hex');
  return Buffer.concat([hm(seed, md5), Buffer.from([0xb3, 0xf6, 0x00, 0x01])]);
}
const newSecret = () => crypto.randomInt(1, 0x7fffffff);

module.exports = { newKeyPair, helloPayload, readDeviceKey, secretPayload, readPeerSecret, sessionKey, encryptFrame, decryptBody, extAuth, newSecret, wrap, unwrap, dmc, crc, toB64, fromB64, rsaDecrypt };

/* ---- fandbsoft/zkteco4730-java ----
MIT License

Copyright (c) 2026 F&B Soft / Community Contributors

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
*/
