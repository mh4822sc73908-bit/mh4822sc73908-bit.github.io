'use strict';
// إعداد أولي لمرة واحدة: إنشاء حساب مدير الموقع ومدير المركزية دون أدوات محلية.
// يعمل فقط برمز SETUP_TOKEN السري (32 حرفاً فأكثر)، وفقط ما دام لا يوجد أي حساب مدير موقع.
const { h } = require('./app');
const { nowIso, clean } = require('./util');

module.exports = function (app, ctx) {
  const { db, sec, fail, audit } = ctx;
  app.post('/api/setup', h((req, res) => {
    ctx.limit('setup:' + (req.ip || 'x').slice(0, 64), 5, 3600);
    const expected = process.env.SETUP_TOKEN || '';
    if (expected.length < 32 || expected === 'none') fail(404, 'غير متاح');
    if (db.prepare("SELECT 1 FROM users WHERE role='site_admin'").get()) fail(410, 'الإعداد الأولي تم مسبقاً');
    if (!sec.safeEq(String(req.body.token || ''), expected)) { audit(null, 'setup.denied', null); fail(403, 'رمز الإعداد غير صحيح'); }
    const out = [];
    const mk = (username, role, name, central) => {
      username = clean(username).toLowerCase();
      if (!/^[a-z][a-z0-9._-]{2,30}$/.test(username)) fail(400, 'اسم المستخدم غير صالح: ' + username);
      if (db.prepare('SELECT 1 FROM users WHERE username=?').get(username)) fail(409, 'اسم المستخدم موجود: ' + username);
      const temp = sec.token(9);
      db.prepare('INSERT INTO users (username,role,display_name,central_school,password_hash,must_change,created_at) VALUES (?,?,?,?,?,1,?)')
        .run(username, role, clean(name) || username, central || null, sec.hashPassword(temp), nowIso());
      out.push({ username, role, temp_password: temp });
    };
    db.transaction(() => {
      const a = req.body.admin || {}, c = req.body.central || {};
      mk(a.username || 'admin', 'site_admin', a.name || 'مدير الموقع');
      if (c.username !== null) mk(c.username || 'central', 'central_principal', c.name || 'مدير المدرسة المركزية', c.central_school || 'حائل');
    })();
    audit(null, 'setup.completed', null, { users: out.map((x) => x.username) });
    res.json({ ok: true, users: out });
  }));
};
