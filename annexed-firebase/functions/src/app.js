'use strict';
const express = require('express');
const cfg = require('./config');
const sec = require('./sec');
const { nowIso } = require('./util');

const ROLES = {
  annexed_principal: 'مدير المدرسة الملحقة', central_principal: 'مدير المدرسة المركزية', ops_staff: 'موظف المتابعة',
  hr: 'شؤون المعلمين', site_admin: 'مدير الموقع',
};
const ADMIN_ROLES = ['central_principal', 'ops_staff', 'site_admin'];

class HttpError extends Error { constructor(status, msg) { super(msg); this.status = status; } }
const fail = (status, msg) => { throw new HttpError(status, msg); };

function createApp(db, opts = {}) {
  const app = express();
  if (cfg.trustProxy) app.set('trust proxy', true);
  app.disable('x-powered-by');

  // CORS: الواجهة على GitHub Pages فقط
  app.use((req, res, next) => {
    const o = req.get('origin');
    if (o && cfg.allowedOrigins().includes(o)) {
      res.set({ 'Access-Control-Allow-Origin': o, Vary: 'Origin', 'Access-Control-Allow-Headers': 'authorization, content-type, x-filename, x-school, x-purpose', 'Access-Control-Allow-Methods': 'GET, POST, PUT, OPTIONS', 'Access-Control-Max-Age': '600', 'Access-Control-Expose-Headers': 'content-disposition' });
    }
    if (req.method === 'OPTIONS') return res.status(o && cfg.allowedOrigins().includes(o) ? 204 : 403).end();
    next();
  });
  // رؤوس أمان
  app.use((req, res, next) => {
    res.set({
      'Content-Security-Policy': "default-src 'none'; frame-ancestors 'none'",
      'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer', 'X-Frame-Options': 'DENY',
      'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
    });
    res.set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    if (req.path.startsWith('/api/')) res.set('Cache-Control', 'no-store');
    next();
  });
  const jsonParser = express.json({ limit: '2mb' });
  app.use((req, res, next) => (req.path.startsWith('/api/hooks/') ? next() : jsonParser(req, res, next)));
  app.use((req, res, next) => { if (req.body === undefined && !req.get('content-type')) req.body = {}; next(); });
  if (opts.persistence) app.use('/api', opts.persistence.middleware);

  // ---------- أدوات مشتركة ----------
  const ctx = { db, sec, fail, HttpError, ROLES, ADMIN_ROLES, store: opts.store };

  ctx.audit = (req, action, school, details) => {
    db.prepare('INSERT INTO audit_log (at,user_id,role,action,school_no,details,ip) VALUES (?,?,?,?,?,?,?)').run(
      nowIso(), req && req.user ? req.user.id : null, req && req.user ? req.user.role : null, action, school || null,
      details ? JSON.stringify(details) : null, req ? (req.ip || '').slice(0, 64) : null);
  };
  ctx.notify = (audience, school, message) => db.prepare('INSERT INTO notifications (audience,school_no,message,at) VALUES (?,?,?,?)').run(audience, school, message, nowIso());

  // تقييد المعدّل (مخزّن في قاعدة البيانات)
  ctx.limit = (key, max, windowSec) => {
    const now = Math.floor(Date.now() / 1000);
    const r = db.prepare('SELECT * FROM rate WHERE k=?').get(key);
    if (!r || r.reset_at <= now) { db.prepare('INSERT OR REPLACE INTO rate (k,n,reset_at) VALUES (?,1,?)').run(key, now + windowSec); return; }
    if (r.n >= max) fail(429, 'محاولات كثيرة. حاول بعد ' + Math.ceil((r.reset_at - now) / 60) + ' دقيقة');
    db.prepare('UPDATE rate SET n=n+1 WHERE k=?').run(key);
  };

  // ---------- الجلسات: رمز Bearer (الواجهة على نطاق مختلف، فلا كوكيز) ----------
  ctx.startSession = (res, userId, stage) => {
    const t = sec.token();
    const exp = new Date(Date.now() + (stage === 'full' ? cfg.sessionHours * 3600e3 : 20 * 60e3)).toISOString();
    db.prepare('INSERT INTO sessions (token_hash,user_id,stage,created_at,expires_at) VALUES (?,?,?,?,?)').run(sec.sha256(t), userId, stage, nowIso(), exp);
    db.prepare('DELETE FROM sessions WHERE expires_at < ?').run(nowIso());
    return { hash: sec.sha256(t), token: t };
  };
  ctx.endSession = (req) => { if (req.sessionHash) db.prepare('DELETE FROM sessions WHERE token_hash=?').run(req.sessionHash); };
  ctx.setStage = (req, stage) => {
    const exp = new Date(Date.now() + (stage === 'full' ? cfg.sessionHours * 3600e3 : 20 * 60e3)).toISOString();
    db.prepare('UPDATE sessions SET stage=?, expires_at=? WHERE token_hash=?').run(stage, exp, req.sessionHash);
  };

  app.use('/api', (req, res, next) => {
    const m = /^Bearer\s+([A-Za-z0-9_-]{20,})$/.exec(req.get('authorization') || '');
    if (m) {
      const hsh = sec.sha256(m[1]);
      const s = db.prepare('SELECT * FROM sessions WHERE token_hash=?').get(hsh);
      if (s && s.expires_at > nowIso()) {
        const u = db.prepare('SELECT * FROM users WHERE id=? AND active=1').get(s.user_id);
        if (u) { req.user = u; req.session = s; req.sessionHash = hsh; }
      }
    }
    next();
  });

  // auth(stage, roles)
  ctx.auth = (roles, stage = 'full') => (req, res, next) => {
    if (!req.user) return res.status(401).json({ error: 'سجّل الدخول أولاً' });
    if (req.session.stage !== stage) return res.status(403).json({ error: 'أكمل خطوات التحقق أولاً', stage: req.session.stage });
    if (roles && !roles.includes(req.user.role)) { ctx.audit(req, 'access.denied', null, { path: req.path }); return res.status(403).json({ error: 'لا تملك صلاحية لهذا الإجراء' }); }
    next();
  };

  // نطاق المدرسة: يُتحقق منه في الخادم لكل طلب
  ctx.school = (req, mno) => {
    const u = req.user;
    const s = db.prepare('SELECT * FROM schools WHERE ministry_no=?').get(String(mno || ''));
    const deny = () => { ctx.audit(req, 'access.denied', String(mno || '').slice(0, 20), { path: req.path }); fail(403, 'لا تملك صلاحية على هذه المدرسة'); };
    if (!s) { if (u.role === 'annexed_principal') deny(); fail(404, 'المدرسة غير موجودة'); }
    if (u.role === 'annexed_principal' && u.school_no !== s.ministry_no) deny();
    if ((u.role === 'central_principal' || u.role === 'ops_staff') && u.central_school && u.central_school !== s.central_school) deny();
    if (u.role === 'hr') deny();
    return s;
  };
  ctx.scopeFilter = (u) => {
    if (u.role === 'annexed_principal') return { sql: 'ministry_no=?', args: [u.school_no] };
    if ((u.role === 'central_principal' || u.role === 'ops_staff') && u.central_school) return { sql: 'central_school=?', args: [u.central_school] };
    return { sql: '1=1', args: [] };
  };
  ctx.setting = (k, d = null) => { const r = db.prepare('SELECT value FROM settings WHERE key=?').get(k); return r ? JSON.parse(r.value) : d; };
  ctx.setSetting = (k, v) => db.prepare('INSERT OR REPLACE INTO settings (key,value) VALUES (?,?)').run(k, JSON.stringify(v));

  // ملفات الرفع
  ctx.raw = (types, maxMb) => express.raw({ type: types, limit: maxMb + 'mb' });

  require('./routes-auth')(app, ctx);
  require('./routes-school')(app, ctx);
  require('./routes-admin')(app, ctx);
  require('./routes-hr')(app, ctx);
  require('./routes-setup')(app, ctx);

  app.use('/api', (req, res) => res.status(404).json({ error: 'غير موجود' }));

  // معالج الأخطاء: لا يسجّل أجسام الطلبات ولا البيانات الشخصية
  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, next) => {
    const status = err.status || (err.type === 'entity.too.large' ? 413 : 500);
    if (status >= 500) console.error('[error]', req.method, req.path, err.code || '', String(err.message || '').slice(0, 120));
    res.status(status).json({ error: status >= 500 ? 'حدث خطأ في الخادم' : err.message || 'طلب غير صالح' });
  });
  return app;
}

// غلاف للمسارات غير المتزامنة
const h = (fn) => (req, res, next) => { try { const r = fn(req, res, next); if (r && r.catch) r.catch(next); } catch (e) { next(e); } };

module.exports = { createApp, h, ROLES, ADMIN_ROLES };
