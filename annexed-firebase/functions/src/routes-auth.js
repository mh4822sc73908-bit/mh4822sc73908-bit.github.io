'use strict';
const { h } = require('./app');
const cfg = require('./config');
const otp = require('./otp');
const { digits, nowIso, maskPhone } = require('./util');

module.exports = function (app, ctx) {
  const { db, sec, fail, audit } = ctx;
  const ipKey = (req) => (req.ip || 'x').slice(0, 64);

  function passwordProblem(pw, u) {
    if (typeof pw !== 'string' || pw.length < 10) return 'كلمة المرور 10 أحرف على الأقل';
    if (!/[A-Za-z؀-ۿ]/.test(pw) || !/\d/.test(pw)) return 'استخدم حروفاً وأرقاماً معاً';
    if (digits(pw) === u.username) return 'لا تستخدم الرقم الوزاري كلمة مرور';
    if (u.school_no) {
      const s = db.prepare('SELECT phone_enc FROM schools WHERE ministry_no=?').get(u.school_no);
      const p = s && sec.dec(s.phone_enc);
      if (p && digits(pw).includes(p.slice(-9))) return 'لا تستخدم رقم الجوال في كلمة المرور';
    }
    return null;
  }

  app.post('/api/auth/login', h((req, res) => {
    ctx.limit('login-ip:' + ipKey(req), 30, 600);
    const username = digits(req.body.username || '').trim().toLowerCase();
    const password = digits(req.body.password || '');
    const u = db.prepare('SELECT * FROM users WHERE username=?').get(username);
    const generic = () => fail(401, 'بيانات الدخول غير صحيحة');
    if (!u || !u.active) { sec.hashPassword('x'); return generic(); }
    if (u.locked_until && u.locked_until > nowIso()) fail(423, 'الحساب مقفل مؤقتاً بعد محاولات خاطئة. حاول لاحقاً أو استخدم الاستعادة');
    if (!sec.verifyPassword(password, u.password_hash)) {
      const f = u.failed + 1;
      db.prepare('UPDATE users SET failed=?, locked_until=? WHERE id=?').run(f >= cfg.maxLoginFailures ? 0 : f, f >= cfg.maxLoginFailures ? new Date(Date.now() + cfg.lockMinutes * 60e3).toISOString() : null, u.id);
      audit(null, 'auth.login_failed', u.school_no, { user: u.id });
      return generic();
    }
    db.prepare('UPDATE users SET failed=0, locked_until=NULL WHERE id=?').run(u.id);
    let stage = 'full';
    if (u.role === 'annexed_principal' && u.initial_password_active) {
      if (u.initial_expires && u.initial_expires < nowIso()) fail(403, 'انتهت مدة التفعيل بالكلمة الأولية. تواصل مع الإدارة لتفعيل فردي');
      stage = 'otp';
    } else if (u.must_change) stage = 'set_password';
    const s = ctx.startSession(res, u.id, stage);
    req.user = u; audit(req, 'auth.login', u.school_no, { stage });
    const out = { stage, token: s.token };
    if (stage === 'otp') {
      const sc = db.prepare('SELECT phone_enc FROM schools WHERE ministry_no=?').get(u.school_no);
      out.phone = maskPhone(sc && sec.dec(sc.phone_enc)); out.otp_available = otp.available();
    }
    res.json(out);
  }));

  // استعادة آمنة: رمز على الجوال المعتمد مسبقاً أو تفعيل فردي من الإدارة. الرد موحّد دائماً.
  app.post('/api/auth/recover', h((req, res) => {
    ctx.limit('recover-ip:' + ipKey(req), 10, 3600);
    const username = digits(req.body.username || '').trim();
    const u = db.prepare("SELECT * FROM users WHERE username=? AND role='annexed_principal' AND active=1").get(username);
    if (!u) return res.json({ stage: 'otp', otp_available: otp.available(), generic: true });
    const s = ctx.startSession(res, u.id, 'otp');
    req.user = u; audit(req, 'auth.recover_start', u.school_no);
    res.json({ stage: 'otp', token: s.token, otp_available: otp.available() });
  }));

  app.post('/api/auth/otp/send', ctx.auth(['annexed_principal'], 'otp'), h(async (req, res) => {
    const u = req.user;
    ctx.limit('otp-send:' + u.id, 3, 1800);
    if (!otp.available()) fail(503, 'خدمة رسائل التحقق غير متاحة حالياً. اطلب من الإدارة رمز تفعيل فردي');
    const s = db.prepare('SELECT phone_enc,name FROM schools WHERE ministry_no=?').get(u.school_no);
    const phone = s && sec.dec(s.phone_enc);
    if (!phone) fail(409, 'لا يوجد جوال معتمد لهذه المدرسة. تواصل مع الإدارة للتفعيل الفردي');
    db.prepare('UPDATE otp_challenges SET used_at=? WHERE user_id=? AND used_at IS NULL').run(nowIso(), u.id);
    const exp = new Date(Date.now() + cfg.otpMinutes * 60e3).toISOString();
    // الجوال يبقى في الخادم: لا يُرسل إلى المتصفح ولا يختاره المستخدم
    const r = await otp.send(phone, { recaptchaToken: req.body.recaptcha, schoolName: s.name, school: u.school_no });
    if (!r.ok) fail(502, r.message || 'تعذّر إرسال الرمز. حاول لاحقاً أو اطلب تفعيلاً فردياً');
    db.prepare('INSERT INTO otp_challenges (user_id,school_no,session_hash,purpose,code_hash,session_info,expires_at,created_at) VALUES (?,?,?,?,?,?,?,?)')
      .run(u.id, u.school_no, req.sessionHash, 'login', r.code ? sec.sha256(u.school_no + ':' + r.code) : null, r.sessionInfo ? sec.enc(r.sessionInfo) : null, exp, nowIso());
    audit(req, 'auth.otp_sent', u.school_no);
    res.json({ ok: true, minutes: cfg.otpMinutes });
  }));

  app.post('/api/auth/otp/verify', ctx.auth(['annexed_principal'], 'otp'), h(async (req, res) => {
    const u = req.user;
    ctx.limit('otp-verify:' + u.id, 10, 1800);
    const code = digits(req.body.code || '').trim();
    if (!/^\d{6}$/.test(code)) fail(400, 'الرمز ستة أرقام');
    // الرمز مربوط بالمدرسة والجلسة معاً
    const c = db.prepare('SELECT * FROM otp_challenges WHERE user_id=? AND school_no=? AND session_hash=? AND used_at IS NULL ORDER BY id DESC LIMIT 1').get(u.id, u.school_no, req.sessionHash);
    if (!c || c.expires_at < nowIso()) fail(400, 'الرمز منتهي أو غير موجود. اطلب رمزاً جديداً');
    if (c.attempts >= 5) fail(429, 'تجاوزت عدد المحاولات. اطلب رمزاً جديداً');
    let ok;
    if (c.session_info) {
      const s = db.prepare('SELECT phone_enc FROM schools WHERE ministry_no=?').get(u.school_no);
      ok = await otp.verifyFirebase(sec.dec(c.session_info), code, sec.dec(s.phone_enc));
    } else ok = sec.safeEq(sec.sha256(u.school_no + ':' + code), c.code_hash || '');
    if (!ok) {
      db.prepare('UPDATE otp_challenges SET attempts=attempts+1 WHERE id=?').run(c.id);
      audit(req, 'auth.otp_wrong', u.school_no); fail(400, 'الرمز غير صحيح');
    }
    db.prepare('UPDATE otp_challenges SET used_at=? WHERE id=?').run(nowIso(), c.id);
    ctx.setStage(req, 'set_password'); audit(req, 'auth.otp_verified', u.school_no);
    res.json({ stage: 'set_password' });
  }));

  // تفعيل فردي موثق من الإدارة عند تعذّر خدمة التحقق
  app.post('/api/auth/activation', ctx.auth(['annexed_principal'], 'otp'), h((req, res) => {
    const u = req.user;
    ctx.limit('act-verify:' + u.id, 8, 1800);
    const code = String(req.body.code || '').trim().toUpperCase();
    const a = db.prepare('SELECT * FROM manual_activations WHERE school_no=? AND used_at IS NULL ORDER BY id DESC LIMIT 1').get(u.school_no);
    if (!a || a.expires_at < nowIso()) fail(400, 'لا يوجد تفعيل فردي صالح لهذه المدرسة');
    if (!sec.safeEq(sec.sha256(u.school_no + ':' + code), a.code_hash)) { audit(req, 'auth.activation_wrong', u.school_no); fail(400, 'رمز التفعيل غير صحيح'); }
    db.prepare('UPDATE manual_activations SET used_at=? WHERE id=?').run(nowIso(), a.id);
    ctx.setStage(req, 'set_password'); audit(req, 'auth.manual_activation_used', u.school_no, { reference: a.reference });
    res.json({ stage: 'set_password' });
  }));

  app.post('/api/auth/password', h((req, res) => {
    if (!req.user) fail(401, 'سجّل الدخول أولاً');
    const u = req.user;
    if (req.session.stage === 'full') {
      if (!sec.verifyPassword(digits(req.body.current || ''), u.password_hash)) fail(400, 'كلمة المرور الحالية غير صحيحة');
    } else if (req.session.stage !== 'set_password') fail(403, 'أكمل التحقق أولاً');
    const pw = String(req.body.password || '');
    const p = passwordProblem(pw, u); if (p) fail(400, p);
    db.prepare('UPDATE users SET password_hash=?, initial_password_active=0, must_change=0, failed=0, locked_until=NULL WHERE id=?').run(sec.hashPassword(pw), u.id);
    // إلغاء أي جلسات أخرى نهائياً
    db.prepare('DELETE FROM sessions WHERE user_id=? AND token_hash<>?').run(u.id, req.sessionHash);
    ctx.setStage(req, 'full');
    if (u.school_no) db.prepare('UPDATE schools SET first_login_at=COALESCE(first_login_at, ?) WHERE ministry_no=?').run(nowIso(), u.school_no);
    audit(req, 'auth.password_set', u.school_no);
    res.json({ stage: 'full' });
  }));

  app.post('/api/auth/logout', h((req, res) => { if (req.user) audit(req, 'auth.logout', req.user.school_no); ctx.endSession(req); res.json({ ok: true }); }));

  app.get('/api/auth/me', h((req, res) => {
    if (!req.user) return res.json({ user: null });
    const u = req.user, out = { stage: req.session.stage, otp_mode: cfg.otpProvider, user: { role: u.role, role_ar: ctx.ROLES[u.role], username: u.username, can_reveal: !!u.can_reveal } };
    if (req.session.stage === 'full') {
      out.user.display_name = u.display_name;
      if (u.school_no) out.user.school_name = (db.prepare('SELECT name FROM schools WHERE ministry_no=?').get(u.school_no) || {}).name;
    }
    res.json(out);
  }));

  app.get('/api/ping', (req, res) => res.json({ t: Date.now() }));
  app.get('/api/speedtest', (req, res) => { res.set('Content-Type', 'application/octet-stream'); res.send(Buffer.alloc(512 * 1024, 7)); });
};
