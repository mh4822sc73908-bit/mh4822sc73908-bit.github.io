'use strict';
const crypto = require('crypto');
const cfg = require('./config');

const key = () => Buffer.from(cfg.dataKey(), 'hex');
const ikey = () => Buffer.from(cfg.indexKey(), 'hex');

// تشفير حقلي AES-256-GCM
function enc(plain) {
  if (plain == null || plain === '') return null;
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', key(), iv);
  const out = Buffer.concat([c.update(String(plain), 'utf8'), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), out]).toString('base64');
}
function dec(b64) {
  if (!b64) return null;
  const b = Buffer.from(b64, 'base64');
  const d = crypto.createDecipheriv('aes-256-gcm', key(), b.subarray(0, 12));
  d.setAuthTag(b.subarray(12, 28));
  return Buffer.concat([d.update(b.subarray(28)), d.final()]).toString('utf8');
}
// فهرس أعمى لكشف التكرار دون فك التشفير
const blind = (v) => crypto.createHmac('sha256', ikey()).update(String(v)).digest('hex');
const sha256 = (v) => crypto.createHash('sha256').update(v).digest('hex');
const token = (n = 32) => crypto.randomBytes(n).toString('base64url');
const otpCode = () => String(crypto.randomInt(0, 1000000)).padStart(6, '0');

function hashPassword(pw) {
  const salt = crypto.randomBytes(16);
  const h = crypto.scryptSync(pw, salt, 64, { N: 16384, r: 8, p: 1 });
  return 'scrypt$' + salt.toString('base64') + '$' + h.toString('base64');
}
function verifyPassword(pw, stored) {
  if (!stored || !stored.startsWith('scrypt$')) return false;
  const [, s, h] = stored.split('$');
  const got = crypto.scryptSync(String(pw), Buffer.from(s, 'base64'), 64, { N: 16384, r: 8, p: 1 });
  const exp = Buffer.from(h, 'base64');
  return got.length === exp.length && crypto.timingSafeEqual(got, exp);
}
function safeEq(a, b) {
  const x = Buffer.from(String(a)), y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

module.exports = { enc, dec, blind, sha256, token, otpCode, hashPassword, verifyPassword, safeEq };
