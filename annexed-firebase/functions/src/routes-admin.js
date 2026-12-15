'use strict';
const crypto = require('crypto');
const ExcelJS = require('exceljs');
const { h } = require('./app');
const cfg = require('./config');
const S = require('./sections');
const P = require('./progress');
const I = require('./importer');
const { nowIso, digits, clean, riyadh, NA, dueEnd, maskPhone } = require('./util');

const REPORT_CSS = require('fs').readFileSync(require('path').join(__dirname, 'report.css'), 'utf8').replace(/`/g, '');
const LOGO = 'https://mh4822sc73908-bit.github.io/github-site/assets/img/logo.jpg';

module.exports = function (app, ctx) {
  const { db, sec, fail, audit } = ctx;
  const STAFF = ctx.auth(['central_principal', 'ops_staff']);
  const VIEW = ctx.auth(['central_principal', 'ops_staff', 'site_admin']);
  const MANAGE = ctx.auth(['central_principal', 'site_admin']);
  const SITE = ctx.auth(['site_admin']);
  const CENTRAL = ctx.auth(['central_principal']);
  const after = (req, mno) => P.reconcileApproval(db, mno, (a, m, d) => audit(req, a, m, d));

  // ---------- اللوحة ----------
  function rowsFor(u) {
    const f = ctx.scopeFilter(u);
    return db.prepare(`SELECT * FROM schools WHERE ${f.sql} ORDER BY seq, name`).all(...f.args);
  }
  function summarize(s) {
    const p = P.evaluate(db, s), st = Object.fromEntries(p.stages.map((x) => [x.key, x]));
    const due = s.delivery_due_end, today = nowIso().slice(0, 10);
    return {
      ministry_no: s.ministry_no, name: s.name, region: s.region || NA, city: s.city || NA, batch_tag: s.batch_tag, principal_name: s.principal_name || NA,
      percent: p.percent, readiness: p.readiness, approved: p.approved,
      stages: p.stages.map((x) => ({ key: x.key, state: x.state, done: x.done, weight: x.weight })),
      owners: [...new Set(p.stages.filter((x) => !x.done).map((x) => x.state))],
      flags: {
        not_contacted: !st.contact.done, not_logged_in: !s.first_login_at, waiting_hr: st.hr.state === 'hr',
        devices_late: !st.devices.done && !!due && due < today, ready: p.approved,
      },
      next: p.next,
    };
  }

  app.get('/api/admin/dashboard', VIEW, h((req, res) => {
    let list = rowsFor(req.user).map(summarize);
    const all = list;
    const q = clean(digits(req.query.q || ''));
    if (q) list = list.filter((x) => x.name.includes(q) || x.ministry_no.includes(q));
    if (req.query.region) list = list.filter((x) => x.region === req.query.region);
    if (req.query.batch) list = list.filter((x) => x.batch_tag === req.query.batch);
    if (req.query.owner) list = list.filter((x) => x.owners.includes(req.query.owner));
    if (req.query.flag) list = list.filter((x) => x.flags[req.query.flag]);
    if (req.query.status) list = list.filter((x) => x.readiness === req.query.status);
    const cnt = (k) => all.filter((x) => x.flags[k]).length;
    const batchAll = req.query.batch ? all.filter((x) => x.batch_tag === req.query.batch) : all;
    res.json({
      cards: { schools: all.length, not_contacted: cnt('not_contacted'), not_logged_in: cnt('not_logged_in'), waiting_hr: cnt('waiting_hr'), devices_late: cnt('devices_late'), ready: cnt('ready') },
      indicators: {
        batch_average: batchAll.length ? Math.round(batchAll.reduce((a, x) => a + x.percent, 0) / batchAll.length * 10) / 10 : 0,
        approved_ratio: batchAll.length ? Math.round(batchAll.filter((x) => x.approved).length / batchAll.length * 1000) / 10 : 0,
      },
      filters: { regions: [...new Set(all.map((x) => x.region))], batches: [...new Set(all.map((x) => x.batch_tag).filter(Boolean))] },
      weights: P.weights(db), labels: P.LABELS, owners: P.OWNER, rows: list,
    });
  }));

  // ---------- تفاصيل مدرسة ----------
  app.get('/api/admin/schools/:mno', VIEW, h((req, res) => {
    const s = ctx.school(req, req.params.mno), mno = s.ministry_no, u = req.user;
    const isStaff = u.role !== 'site_admin';
    const phone = sec.dec(s.phone_enc);
    res.json({
      school: { ...pick(s), phone: isStaff ? phone : maskPhone(phone), phone_shared_with: s.phone_blind ? db.prepare('SELECT ministry_no,name FROM schools WHERE phone_blind=? AND ministry_no<>?').all(s.phone_blind, mno) : [] },
      card: S.schoolCard(s), progress: P.evaluate(db, s),
      contacts: db.prepare('SELECT c.*, u.display_name staff FROM contact_log c LEFT JOIN users u ON u.id=c.staff_id WHERE c.school_no=? ORDER BY attempted_at DESC').all(mno),
      whatsapp: db.prepare('SELECT e.kind,e.at,e.source,u.display_name who FROM whatsapp_events e LEFT JOIN users u ON u.id=e.by_user WHERE e.school_no=? ORDER BY e.id DESC').all(mno),
      corrections: db.prepare('SELECT * FROM corrections WHERE school_no=? ORDER BY id DESC').all(mno).map((c) => ({ ...c, requested_value: c.field === 'phone' ? (isStaff ? sec.dec(c.requested_value) : '•••') : c.requested_value, field_ar: S.CORRECTABLE[c.field] })),
      history: db.prepare('SELECT field,old_value,new_value,source,at FROM school_history WHERE ministry_no=? ORDER BY id DESC').all(mno),
      sections: Object.fromEntries(S.SECTIONS.map((k) => { const x = S.getSection(db, mno, k); return [k, { ...x, meta: S.meta(x), status_ar: S.STATUS_AR[x.status] }]; })),
      students: isStaff ? S.listStudents(db, mno) : [], teachers: isStaff ? S.listTeachers(db, mno) : [], deficits: isStaff ? S.listDeficits(db, mno) : [],
      hr: db.prepare('SELECT * FROM hr_items WHERE school_no=? AND superseded=0 ORDER BY id').all(mno),
      devices: { summary: P.deviceSummary(db, s), batches: db.prepare('SELECT * FROM device_batches WHERE school_no=? ORDER BY received_at').all(mno), followups: db.prepare('SELECT * FROM followups WHERE school_no=? ORDER BY id DESC').all(mno) },
      equipment: db.prepare('SELECT * FROM equipment WHERE school_no=?').all(mno), equipment_items: P.EQUIPMENT_ITEMS,
      tests: db.prepare('SELECT * FROM connection_tests WHERE school_no=? ORDER BY id DESC LIMIT 5').all(mno),
      acks: db.prepare('SELECT doc_kind,doc_version,principal_name,school_name,at FROM acknowledgements WHERE school_no=? ORDER BY id').all(mno),
      approvals: db.prepare('SELECT a.*, u.display_name who FROM approvals a LEFT JOIN users u ON u.id=a.by_user WHERE a.school_no=? ORDER BY a.id DESC').all(mno),
      account: (() => { const a = db.prepare('SELECT initial_password_active,initial_expires,locked_until,active FROM users WHERE school_no=?').get(mno); return a; })(),
      activations: db.prepare('SELECT reference,expires_at,used_at,created_at FROM manual_activations WHERE school_no=? ORDER BY id DESC').all(mno),
    });
  }));
  function pick(s) { const o = { ...s }; delete o.phone_enc; delete o.phone_blind; return o; }

  // ---------- التواصل ----------
  const RESULTS = { success: 'تواصل ناجح', no_answer: 'لم يرد', busy: 'مشغول', unreachable: 'مغلق/خارج التغطية', wrong_number: 'رقم غير صحيح', callback: 'طلب معاودة الاتصال' };
  app.post('/api/admin/schools/:mno/contact', STAFF, h((req, res) => {
    const s = ctx.school(req, req.params.mno), b = req.body;
    if (!RESULTS[b.result]) fail(400, 'اختر نتيجة المحاولة');
    if (!b.attempted_at) fail(400, 'حدد تاريخ المحاولة');
    if (b.result !== 'success' && !b.followup_at) fail(400, 'حدد موعد المتابعة للمحاولة غير الناجحة');
    db.prepare('INSERT INTO contact_log (school_no,staff_id,attempted_at,channel,result,notes,followup_at,created_at) VALUES (?,?,?,?,?,?,?,?)')
      .run(s.ministry_no, req.user.id, new Date(b.attempted_at).toISOString(), clean(b.channel) || 'اتصال', b.result, clean(b.notes), b.followup_at || null, nowIso());
    audit(req, 'contact.logged', s.ministry_no, { result: b.result }); res.json({ ok: true });
  }));

  // ---------- واتساب: معاينة وتوثيق فقط، لا إرسال آلي ----------
  function message(s, kind) {
    const url = ctx.setting('platform_url', ''), support = ctx.setting('support_contact', ''), deadline = ctx.setting('data_deadline', '');
    if (kind === 'reminder') {
      const p = P.evaluate(db, s);
      const miss = p.stages.filter((x) => !x.done && x.state === 'school').map((x) => '• ' + x.label);
      return `السلام عليكم ورحمة الله وبركاته، سعادة مدير مدرسة ${s.name}، نذكّركم باستكمال ما يلي في ${url || '[رابط المنصة]'}:\n${miss.join('\n') || '• لا نواقص مطلوبة من المدرسة حالياً'}${deadline ? `\nقبل ${deadline}.` : ''}${support ? `\nللدعم ${support}.` : ''}`;
    }
    let t = `السلام عليكم ورحمة الله وبركاته، سعادة مدير مدرسة ${s.name}، نرحب بكم في مجمع حائل التعليمي للمدارس المركزية. نأمل الدخول إلى ${url || '[رابط المنصة]'} بالرقم الوزاري، والاطلاع على الدليل ومنهجية العمل، واستكمال بيانات الطلاب والمعلمين ومواد العجز وتحديث حالة الأجهزة`;
    t += deadline ? ` قبل ${deadline}.` : '.'; // تُحذف عبارة الموعد إن لم تحدده الإدارة (لا يُستخدم موعد شحن الأجهزة)
    if (support) t += ` للدعم ${support}.`;
    return t;
  }
  app.get('/api/admin/schools/:mno/whatsapp', STAFF, h((req, res) => {
    const s = ctx.school(req, req.params.mno), kind = req.query.kind === 'reminder' ? 'reminder' : 'invite';
    const text = message(s, kind), phone = sec.dec(s.phone_enc);
    const missing = [];
    if (!ctx.setting('platform_url')) missing.push('رابط المنصة'); if (!ctx.setting('support_contact')) missing.push('وسيلة الدعم');
    db.prepare('INSERT INTO whatsapp_events (school_no,kind,by_user,message_sha,source,at) VALUES (?,?,?,?,?,?)').run(s.ministry_no, kind + '_preview', req.user.id, sec.sha256(text), 'platform', nowIso());
    res.json({ kind, text, sha: sec.sha256(text), phone, link: phone ? 'https://wa.me/' + phone + '?text=' + encodeURIComponent(text) : null, missing_settings: missing });
  }));
  app.post('/api/admin/schools/:mno/whatsapp/opened', STAFF, h((req, res) => {
    const s = ctx.school(req, req.params.mno);
    db.prepare('INSERT INTO whatsapp_events (school_no,kind,by_user,message_sha,source,at) VALUES (?,?,?,?,?,?)').run(s.ministry_no, (req.body.kind === 'reminder' ? 'reminder' : 'invite') + '_opened', req.user.id, req.body.sha || null, 'platform', nowIso());
    res.json({ ok: true, counted: false });
  }));
  app.post('/api/admin/schools/:mno/whatsapp/confirm', STAFF, h((req, res) => {
    const s = ctx.school(req, req.params.mno);
    if (req.body.confirm !== true) fail(400, 'أكّد أنك أرسلت الرسالة فعلاً');
    const kind = req.body.kind === 'reminder' ? 'reminder_confirmed' : 'confirmed_sent';
    db.prepare('INSERT INTO whatsapp_events (school_no,kind,by_user,message_sha,source,at) VALUES (?,?,?,?,?,?)').run(s.ministry_no, kind, req.user.id, req.body.sha || null, 'staff', nowIso());
    audit(req, 'whatsapp.' + kind, s.ministry_no); res.json({ ok: true });
  }));
  // إشعار موثوق من خدمة إرسال (توقيع HMAC). معطّل ما لم يُضبط السر.
  app.post('/api/hooks/whatsapp', express_raw(), h((req, res) => {
    if (!cfg.waWebhookSecret) fail(404, 'غير مفعّل');
    const sig = req.get('x-signature') || '';
    const exp = crypto.createHmac('sha256', cfg.waWebhookSecret).update(req.body).digest('hex');
    if (!sec.safeEq(sig, exp)) fail(401, 'توقيع غير صالح');
    const b = JSON.parse(req.body.toString('utf8'));
    if (b.status !== 'delivered' && b.status !== 'read') return res.json({ ignored: true });
    if (!db.prepare('SELECT 1 FROM schools WHERE ministry_no=?').get(String(b.ministry_no))) fail(404, 'مدرسة غير معروفة');
    db.prepare('INSERT INTO whatsapp_events (school_no,kind,source,provider_ref,at) VALUES (?,?,?,?,?)').run(String(b.ministry_no), 'provider_delivered', 'provider', String(b.ref || '').slice(0, 80), nowIso());
    audit(null, 'whatsapp.provider_delivered', String(b.ministry_no)); res.json({ ok: true });
  }));
  function express_raw() { return require('express').raw({ type: '*/*', limit: '64kb' }); }

  // ---------- مراجعة الأقسام ----------
  app.post('/api/admin/schools/:mno/sections/:section/review', STAFF, h((req, res) => {
    const s = ctx.school(req, req.params.mno), k = req.params.section, mno = s.ministry_no;
    if (!['students', 'teachers'].includes(k)) fail(400, 'هذا القسم يُراجع عبر شؤون المعلمين');
    const cur = S.getSection(db, mno, k);
    if (cur.status !== 'submitted') fail(409, 'القسم ليس بحالة «مرسل»');
    const m = S.meta(cur);
    if (req.body.decision === 'return') {
      const reason = clean(req.body.reason); if (reason.length < 5) fail(400, 'اكتب سبب الإعادة');
      S.putSection(db, mno, k, { status: 'returned', return_reason: reason, reviewed_by: req.user.id, reviewed_at: nowIso() });
      ctx.notify('school', mno, `أُعيد قسم «${S.SECTION_AR[k]}» للتصحيح: ${reason}`);
    } else if (req.body.decision === 'accept') {
      if (k === 'students' && m.count_explanation) {
        const n = db.prepare('SELECT COUNT(*) c FROM students WHERE school_no=?').get(mno).c;
        if (Number(req.body.approved_count) !== n) fail(409, `اعتمد العدد المصحح (${n}) صراحةً قبل القبول`);
        m.approved_count = { count: n, by: req.user.display_name, at: nowIso() };
      }
      S.putSection(db, mno, k, { status: 'accepted', return_reason: null, reviewed_by: req.user.id, reviewed_at: nowIso(), meta_json: JSON.stringify(m) });
      ctx.notify('school', mno, `قُبل قسم «${S.SECTION_AR[k]}»`);
    } else fail(400, 'القرار غير صحيح');
    audit(req, 'section.' + req.body.decision + '.' + k, mno); after(req, mno);
    res.json({ ok: true });
  }));

  // ---------- طلبات التصحيح (يُحفظ الأصل في السجل) ----------
  app.post('/api/admin/corrections/:id/resolve', STAFF, h((req, res) => {
    const c = db.prepare('SELECT * FROM corrections WHERE id=?').get(Number(req.params.id));
    if (!c) fail(404, 'غير موجود');
    const s = ctx.school(req, c.school_no);
    if (c.status !== 'pending') fail(409, 'تم البت في الطلب');
    const resolution = clean(req.body.resolution);
    if (req.body.decision === 'apply') {
      if (c.field === 'phone' && resolution.length < 4) fail(400, 'اكتب مرجع التحقق من الجوال الجديد (مثال: خطاب أو مكالمة موثقة)');
      const val = c.field === 'phone' ? sec.dec(c.requested_value) : c.requested_value;
      const rec = { [c.field]: ['students_expected', 'devices_allocated'].includes(c.field) ? Number(digits(val)) : ['lat', 'lon'].includes(c.field) ? Number(digits(val)) : val };
      if (c.field === 'phone') rec.phone = val;
      I.setField(db, c.school_no, c.field, rec, req.user.id);
      db.prepare("UPDATE school_history SET source='correction' WHERE id=(SELECT MAX(id) FROM school_history WHERE ministry_no=?)").run(c.school_no);
    } else if (req.body.decision !== 'reject') fail(400, 'القرار غير صحيح');
    db.prepare('UPDATE corrections SET status=?, resolution=?, resolved_by=?, resolved_at=? WHERE id=?').run(req.body.decision === 'apply' ? 'applied' : 'rejected', resolution, req.user.id, nowIso(), c.id);
    ctx.notify('school', c.school_no, `البت في طلب تصحيح «${S.CORRECTABLE[c.field]}»: ${req.body.decision === 'apply' ? 'اعتُمد' : 'لم يُعتمد'}`);
    audit(req, 'correction.' + req.body.decision, s.ministry_no, { field: c.field }); after(req, c.school_no);
    res.json({ ok: true });
  }));

  // ---------- تفعيل فردي موثق ----------
  app.post('/api/admin/schools/:mno/activation', MANAGE, h((req, res) => {
    const s = ctx.school(req, req.params.mno), ref = clean(req.body.reference);
    if (ref.length < 4) fail(400, 'اكتب مرجع التوثيق (رقم خطاب، أو محضر مكالمة مع المدير)');
    const code = crypto.randomBytes(6).toString('base64url').toUpperCase().replace(/[^A-Z0-9]/g, 'X').slice(0, 8);
    db.prepare('UPDATE manual_activations SET used_at=? WHERE school_no=? AND used_at IS NULL').run(nowIso(), s.ministry_no);
    db.prepare('INSERT INTO manual_activations (school_no,code_hash,reference,issued_by,expires_at,created_at) VALUES (?,?,?,?,?,?)')
      .run(s.ministry_no, sec.sha256(s.ministry_no + ':' + code), ref, req.user.id, new Date(Date.now() + cfg.manualActivationMinutes * 60e3).toISOString(), nowIso());
    audit(req, 'activation.issued', s.ministry_no, { reference: ref });
    // الإرسال من واتساب المدرسة إلى الجوال المعتمد فقط (الرابط يبنيه الخادم ولا يختار الموظف الرقم)
    const phone = sec.dec(s.phone_enc);
    const url = ctx.setting('platform_url', '') || cfg.platformUrlFallback;
    const text = `السلام عليكم ورحمة الله وبركاته، سعادة مدير مدرسة ${s.name}\nرمز تفعيل حسابكم في المنصة التشغيلية لمتابعة المدارس الملحقة: ${code}\nصالح ${cfg.manualActivationMinutes} دقيقة ولمرة واحدة.\nالدخول: ${url}\nاسم المستخدم وكلمة المرور الأولية: الرقم الوزاري للمدرسة، ثم أدخلوا الرمز في خانة «رمز التفعيل».\nلا تشاركوا هذا الرمز مع أحد.`;
    res.json({ code, minutes: cfg.manualActivationMinutes, wa_link: phone ? 'https://wa.me/' + phone + '?text=' + encodeURIComponent(text) : null, phone_masked: maskPhone(phone), note: 'يظهر الرمز مرة واحدة. أرسله من واتساب المدرسة إلى الجوال المعتمد فقط.' });
  }));
  app.post('/api/admin/schools/:mno/activation/sent', MANAGE, h((req, res) => {
    const s = ctx.school(req, req.params.mno);
    if (req.body.confirm !== true) fail(400, 'أكّد أنك أرسلت الرمز فعلاً');
    audit(req, 'activation.sent_whatsapp', s.ministry_no);
    res.json({ ok: true });
  }));

  // ---------- اعتماد التشغيل ----------
  app.post('/api/admin/schools/:mno/approve', CENTRAL, h((req, res) => {
    const s = ctx.school(req, req.params.mno), p = P.evaluate(db, s);
    if (p.percent !== 100) fail(409, 'لا يُعتمد التشغيل قبل اكتمال جميع المراحل (' + p.percent + '٪)');
    if (p.approved) return res.json({ ok: true, already: true });
    db.prepare('INSERT INTO approvals (school_no,status,by_user,at) VALUES (?,?,?,?)').run(s.ministry_no, 'approved', req.user.id, nowIso());
    ctx.notify('school', s.ministry_no, 'اعتُمدت مدرستكم: جاهزة للتشغيل');
    audit(req, 'approval.approved', s.ministry_no); res.json({ ok: true });
  }));

  // ---------- الأجهزة والمتابعات من جهة الإدارة ----------
  app.post('/api/admin/schools/:mno/devices/batch', STAFF, h((req, res) => { const s = ctx.school(req, req.params.mno); res.json(ctx.addBatch(req, s)); }));
  app.post('/api/admin/followups/:id/close', STAFF, h((req, res) => {
    const f = db.prepare('SELECT * FROM followups WHERE id=?').get(Number(req.params.id)); if (!f) fail(404, 'غير موجود');
    ctx.school(req, f.school_no);
    db.prepare("UPDATE followups SET status='closed', closed_at=?, details=details||? WHERE id=?").run(nowIso(), ' — أُغلقت: ' + clean(req.body.note || ''), f.id);
    audit(req, 'followup.closed', f.school_no, { kind: f.kind }); after(req, f.school_no); res.json({ ok: true });
  }));

  // ---------- كشف السجل المدني للمفوض وللحاجة ----------
  app.post('/api/admin/students/:id/reveal', STAFF, h((req, res) => {
    if (!req.user.can_reveal) { audit(req, 'civil.reveal_denied', null); fail(403, 'كشف السجل المدني مقصور على المفوض'); }
    const st = db.prepare('SELECT * FROM students WHERE id=?').get(Number(req.params.id)); if (!st) fail(404, 'غير موجود');
    ctx.school(req, st.school_no);
    const reason = clean(req.body.reason); if (reason.length < 8) fail(400, 'اكتب سبب الحاجة للكشف');
    audit(req, 'civil.revealed', st.school_no, { student: st.id, reason });
    res.json({ civil_id: sec.dec(st.civil_enc) });
  }));

  // ---------- الاستيراد ----------
  const IMPORTS = 'private/imports/';
  app.get('/api/admin/import/server-files', MANAGE, h(async (req, res) => {
    const files = (await ctx.store.list(IMPORTS)).filter((f) => f.endsWith('.xlsx'));
    res.json({ files, batches: db.prepare('SELECT id,tag,filename,status,stats_json,created_at,applied_at FROM import_batches ORDER BY id DESC').all().map((b) => ({ ...b, stats: JSON.parse(b.stats_json || '{}'), stats_json: undefined })) });
  }));
  app.post('/api/admin/import/preview', MANAGE, ctx.raw(['application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'application/octet-stream'], 10), h(async (req, res) => {
    let buf, name;
    if (Buffer.isBuffer(req.body) && req.body.length) { buf = req.body; name = clean(decodeURIComponent(req.get('x-filename') || 'upload.xlsx')).slice(0, 120); }
    else {
      name = String(req.query.file || '').replace(/[\\/]/g, '');
      if (!name.endsWith('.xlsx')) fail(400, 'اختر ملفاً من مجلد الاستيراد الخاص');
      buf = await ctx.store.get(IMPORTS + name);
      if (!buf) fail(400, 'الملف غير موجود في مجلد الاستيراد الخاص');
    }
    const sha = sec.sha256(buf);
    const dup = db.prepare("SELECT id,tag,applied_at FROM import_batches WHERE file_sha256=? AND status='applied'").get(sha);
    const parsed = await I.parse(buf).catch(() => fail(400, 'تعذّر قراءة ملف Excel'));
    if (parsed.headerErrors.length) return res.status(422).json({ error: 'ترتيب الحقول لا يطابق المطلوب', details: parsed.headerErrors });
    const stats = I.stats(parsed.rows), pv = I.preview(db, parsed);
    const id = db.prepare('INSERT INTO import_batches (tag,filename,file_sha256,status,stats_json,preview_json,created_by,created_at) VALUES (?,?,?,?,?,?,?,?)')
      .run('', name, sha, 'previewed', JSON.stringify(stats), sec.enc(JSON.stringify(parsed.rows)), req.user.id, nowIso()).lastInsertRowid;
    audit(req, 'import.previewed', null, { batch: id, file: name, ...stats, shared_phone_groups: stats.shared_phone_groups.length });
    res.json({ batch_id: id, duplicate_of: dup || null, stats, preview: pv, expected: ctx.setting('expected_counts', null) });
  }));
  app.post('/api/admin/import/:id/apply', MANAGE, h((req, res) => {
    const b = db.prepare('SELECT * FROM import_batches WHERE id=?').get(Number(req.params.id));
    if (!b || b.status !== 'previewed') fail(404, 'لا توجد معاينة بهذا الرقم');
    if (db.prepare("SELECT 1 FROM import_batches WHERE file_sha256=? AND status='applied'").get(b.file_sha256)) fail(409, 'هذا الملف مستورد مسبقاً — مُنع تكرار الاستيراد');
    const tag = clean(req.body.tag); if (tag.length < 3) fail(400, 'اكتب وسم الدفعة (مثال: الدفعة الجديدة – ديسمبر 2026)');
    const rows = JSON.parse(sec.dec(b.preview_json)).filter((r) => !r.errors.length);
    const accept = new Set((req.body.accept || []).map((x) => x.ministry_no + '|' + x.field));
    const activationDays = Number(ctx.setting('activation_days', 14));
    let created = 0, updated = 0;
    db.transaction(() => {
      const now = nowIso();
      const ins = db.prepare(`INSERT INTO schools (ministry_no,seq,name,region,city,central_school,students_expected,devices_allocated,principal_name,phone_enc,phone_blind,phone_last,delivery_method,delivery_due,delivery_due_end,lat,lon,notes,batch_id,batch_tag,created_at,updated_at)
        VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`);
      const insU = db.prepare('INSERT INTO users (username,role,display_name,school_no,password_hash,initial_password_active,initial_expires,created_at) VALUES (?,?,?,?,?,1,?,?)');
      for (const r of rows) {
        const exists = db.prepare('SELECT 1 FROM schools WHERE ministry_no=?').get(r.ministry_no);
        if (!exists) {
          ins.run(r.ministry_no, r.seq, r.name, r.region, r.city, r.central_school, r.students_expected, r.devices_allocated, r.principal_name,
            sec.enc(r.phone), r.phone ? sec.blind(r.phone) : null, r.phone ? r.phone.slice(-3) : null, r.delivery_method, r.delivery_due, dueEnd(r.delivery_due), r.lat, r.lon, r.notes, b.id, tag, now, now);
          // اسم المستخدم وكلمة المرور الأولية = الرقم الوزاري لمدة التفعيل فقط
          if (!db.prepare('SELECT 1 FROM users WHERE username=?').get(r.ministry_no)) insU.run(r.ministry_no, 'annexed_principal', r.principal_name, r.ministry_no, sec.hashPassword(r.ministry_no), new Date(Date.now() + activationDays * 864e5).toISOString(), now);
          created++;
        } else {
          // لا يُستبدل أي شيء في المدارس السابقة إلا ما وافقت عليه الإدارة حقلاً حقلاً
          for (const f of I.FIELDS) if (accept.has(r.ministry_no + '|' + f)) { I.setField(db, r.ministry_no, f, r, req.user.id); updated++; }
        }
      }
      db.prepare("UPDATE import_batches SET status='applied', tag=?, applied_at=?, preview_json=NULL WHERE id=?").run(tag, now, b.id);
    })();
    audit(req, 'import.applied', null, { batch: b.id, tag, created, updated });
    res.json({ ok: true, created, updated });
  }));

  // ---------- الوثائق ----------
  app.get('/api/admin/documents', VIEW, h((req, res) => res.json({ documents: db.prepare('SELECT * FROM documents ORDER BY kind, id DESC').all() })));
  app.post('/api/files', ctx.auth(['central_principal', 'ops_staff', 'site_admin', 'hr']), ctx.raw(['application/pdf', 'image/png', 'image/jpeg'], 25), h(async (req, res) => {
    if (!Buffer.isBuffer(req.body) || !req.body.length) fail(400, 'ارفع ملف PDF أو صورة');
    const mime = req.get('content-type'), head = req.body.subarray(0, 4).toString('latin1');
    if (mime === 'application/pdf' && head !== '%PDF') fail(400, 'الملف ليس PDF صالحاً');
    const id = sec.token(16);
    await ctx.store.put('private/files/' + id, req.body, mime);
    db.prepare('INSERT INTO files (id,name,path,mime,size,by_user,school_no,purpose,at) VALUES (?,?,?,?,?,?,?,?,?)').run(id, clean(decodeURIComponent(req.get('x-filename') || 'file')).slice(0, 120), id, mime, req.body.length, req.user.id, clean(req.get('x-school') || '') || null, clean(req.get('x-purpose') || '') || null, nowIso());
    audit(req, 'file.uploaded', null, { id, purpose: req.get('x-purpose') }); res.json({ id });
  }));
  app.get('/api/files/:id', ctx.auth(null), h(async (req, res) => {
    const f = db.prepare('SELECT * FROM files WHERE id=?').get(String(req.params.id)); if (!f) fail(404, 'غير موجود');
    const isDoc = db.prepare("SELECT 1 FROM documents WHERE file_name=? AND status='published'").get(f.id);
    if (!isDoc) {
      if (req.user.role === 'annexed_principal') fail(403, 'لا تملك صلاحية');
      if (f.school_no && req.user.role !== 'hr') ctx.school(req, f.school_no);
    }
    res.set({ 'Content-Type': f.mime, 'Content-Disposition': 'inline; filename*=UTF-8\'\'' + encodeURIComponent(f.name) });
    const buf = await ctx.store.get('private/files/' + f.path); if (!buf) fail(404, 'الملف غير موجود');
    res.send(buf);
  }));
  app.post('/api/admin/documents', MANAGE, h((req, res) => {
    const b = req.body;
    if (!['guide', 'methodology', 'hr_path'].includes(b.kind)) fail(400, 'نوع الوثيقة غير صحيح');
    if (!clean(b.version)) fail(400, 'اكتب رقم الإصدار');
    if (!clean(b.url) && !b.file_id && !clean(b.body)) fail(400, 'اربط الوثيقة برابط أو ارفعها أو الصق نصها');
    if (b.file_id && !db.prepare('SELECT 1 FROM files WHERE id=?').get(b.file_id)) fail(400, 'الملف غير موجود');
    const id = db.prepare('INSERT INTO documents (kind,version,title,url,file_name,body,origin,status,requires_reack,created_by,created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)')
      .run(b.kind, clean(b.version), clean(b.title), clean(b.url) || null, b.file_id || null, b.body ? String(b.body).slice(0, 60000) : null, ['local', 'guide_summary'].includes(b.origin) ? b.origin : 'local', 'draft', b.requires_reack === false ? 0 : 1, req.user.id, nowIso()).lastInsertRowid;
    audit(req, 'document.created', null, { id, kind: b.kind }); res.json({ id });
  }));
  app.post('/api/admin/documents/:id/publish', MANAGE, h((req, res) => {
    const d = db.prepare('SELECT * FROM documents WHERE id=?').get(Number(req.params.id)); if (!d) fail(404, 'غير موجود');
    if (d.status === 'published') return res.json({ ok: true });
    if (req.body.approval_ref == null || clean(req.body.approval_ref).length < 3) fail(400, 'اكتب مرجع اعتماد الوثيقة قبل نشرها');
    db.prepare("UPDATE documents SET status='superseded' WHERE kind=? AND status='published'").run(d.kind);
    db.prepare("UPDATE documents SET status='published', published_by=?, published_at=?, requires_reack=? WHERE id=?").run(req.user.id, nowIso(), req.body.requires_reack === false ? 0 : 1, d.id);
    audit(req, 'document.published', null, { id: d.id, kind: d.kind, version: d.version, approval_ref: clean(req.body.approval_ref) });
    for (const s of db.prepare('SELECT ministry_no FROM schools').all()) { after(req, s.ministry_no); if (d.kind !== 'hr_path') ctx.notify('school', s.ministry_no, `نُشر إصدار ${d.version} من ${d.kind === 'guide' ? 'الدليل' : 'منهجية العمل'}${req.body.requires_reack === false ? '' : ' ويتطلب إقراراً جديداً'}`); }
    res.json({ ok: true });
  }));

  // ---------- الإعدادات والأوزان ----------
  const SETTINGS = ['platform_url', 'support_contact', 'data_deadline', 'activation_days', 'retention_days', 'expected_counts'];
  app.get('/api/admin/settings', VIEW, h((req, res) => res.json({ settings: Object.fromEntries(SETTINGS.map((k) => [k, ctx.setting(k)])), weights: P.weights(db), labels: P.LABELS })));
  app.put('/api/admin/settings', MANAGE, h((req, res) => {
    for (const k of SETTINGS) if (k in req.body) {
      let v = req.body[k];
      if (k === 'platform_url' && v && !/^https:\/\//.test(v)) fail(400, 'رابط المنصة يبدأ بـ https://');
      if (k === 'data_deadline' && v && !clean(v)) v = '';
      ctx.setSetting(k, typeof v === 'string' ? clean(v) : v);
    }
    audit(req, 'settings.updated', null, { keys: Object.keys(req.body) }); res.json({ ok: true });
  }));
  app.put('/api/admin/weights', MANAGE, h((req, res) => {
    const w = req.body.weights || {}, e = P.validateWeights(w); if (e) fail(400, e);
    ctx.setSetting('weights', w); audit(req, 'weights.updated', null, w);
    for (const s of db.prepare('SELECT ministry_no FROM schools').all()) after(req, s.ministry_no);
    res.json({ ok: true });
  }));

  // ---------- الحسابات (مدير الموقع) ----------
  app.get('/api/admin/users', SITE, h((req, res) => res.json({ users: db.prepare("SELECT id,username,role,display_name,school_no,central_school,active,can_reveal,initial_password_active,must_change,locked_until FROM users ORDER BY role,username").all(), roles: ctx.ROLES })));
  app.post('/api/admin/users', SITE, h((req, res) => {
    const b = req.body, username = clean(b.username).toLowerCase();
    if (!/^[a-z][a-z0-9._-]{2,30}$/.test(username)) fail(400, 'اسم المستخدم حروف إنجليزية وأرقام (3 أحرف فأكثر)');
    if (!['central_principal', 'ops_staff', 'hr', 'site_admin'].includes(b.role)) fail(400, 'الدور غير صحيح');
    if (db.prepare('SELECT 1 FROM users WHERE username=?').get(username)) fail(409, 'اسم المستخدم مستخدم');
    const temp = sec.token(9);
    db.prepare('INSERT INTO users (username,role,display_name,central_school,password_hash,must_change,created_at) VALUES (?,?,?,?,?,1,?)').run(username, b.role, clean(b.display_name), clean(b.central_school) || null, sec.hashPassword(temp), nowIso());
    audit(req, 'user.created', null, { username, role: b.role }); res.json({ username, temp_password: temp, note: 'تظهر مرة واحدة. يغيّرها المستخدم عند أول دخول.' });
  }));
  app.put('/api/admin/users/:id', SITE, h((req, res) => {
    const u = db.prepare('SELECT * FROM users WHERE id=?').get(Number(req.params.id)); if (!u) fail(404, 'غير موجود');
    if ('can_reveal' in req.body) {
      if (u.id === req.user.id) fail(403, 'لا يمنح مدير الموقع نفسه صلاحية الكشف');
      if (!['central_principal', 'ops_staff'].includes(u.role)) fail(400, 'صلاحية الكشف لمدير المركزية أو موظف المتابعة فقط');
      db.prepare('UPDATE users SET can_reveal=? WHERE id=?').run(req.body.can_reveal ? 1 : 0, u.id);
    }
    if ('active' in req.body) { db.prepare('UPDATE users SET active=? WHERE id=?').run(req.body.active ? 1 : 0, u.id); if (!req.body.active) db.prepare('DELETE FROM sessions WHERE user_id=?').run(u.id); }
    if (req.body.unlock) db.prepare('UPDATE users SET failed=0, locked_until=NULL WHERE id=?').run(u.id);
    audit(req, 'user.updated', u.school_no, { id: u.id, keys: Object.keys(req.body) }); res.json({ ok: true });
  }));

  // ---------- التصدير والتقرير ----------
  app.get('/api/admin/export.xlsx', VIEW, h(async (req, res) => {
    const wb = new ExcelJS.Workbook(); wb.creator = 'المنصة التشغيلية لمتابعة المدارس الملحقة';
    const ws = wb.addWorksheet('الجاهزية', { views: [{ rightToLeft: true, state: 'frozen', ySplit: 1 }] });
    const labels = P.LABELS;
    ws.columns = [{ header: 'الرقم الوزاري', key: 'm', width: 12 }, { header: 'المدرسة', key: 'n', width: 32 }, { header: 'المنطقة', key: 'r', width: 14 }, { header: 'الدفعة', key: 'b', width: 22 },
      { header: 'الطلاب المتوقع', key: 'se', width: 10 }, { header: 'الطلاب المدخل', key: 'si', width: 10 }, { header: 'المعلمون', key: 't', width: 9 }, { header: 'مواد العجز', key: 'd', width: 9 },
      { header: 'الأجهزة المخصصة', key: 'da', width: 10 }, { header: 'السليم المستلم', key: 'dk', width: 10 }, { header: 'المتبقي', key: 'dr', width: 9 },
      ...Object.keys(labels).map((k) => ({ header: labels[k], key: 'st_' + k, width: 16 })), { header: 'النسبة ٪', key: 'p', width: 9 }, { header: 'الحالة', key: 's', width: 26 }];
    for (const s of rowsFor(req.user)) {
      const p = P.evaluate(db, s), row = { m: s.ministry_no, n: s.name, r: s.region || NA, b: s.batch_tag || NA, se: s.students_expected ?? NA,
        si: db.prepare('SELECT COUNT(*) c FROM students WHERE school_no=?').get(s.ministry_no).c, t: db.prepare('SELECT COUNT(*) c FROM teachers WHERE school_no=?').get(s.ministry_no).c,
        d: db.prepare('SELECT COUNT(*) c FROM deficits WHERE school_no=?').get(s.ministry_no).c, da: p.devices.allocated, dk: p.devices.ok, dr: p.devices.remaining, p: p.percent, s: p.readiness };
      p.stages.forEach((x) => { row['st_' + x.key] = x.owner; });
      ws.addRow(row);
    }
    ws.getRow(1).font = { bold: true }; ws.getRow(1).alignment = { wrapText: true, vertical: 'middle' };
    const log = wb.addWorksheet('سجل الإجراءات', { views: [{ rightToLeft: true }] });
    log.columns = [{ header: 'التوقيت (الرياض)', key: 'a', width: 20 }, { header: 'الإجراء', key: 'b', width: 30 }, { header: 'المدرسة', key: 'c', width: 12 }, { header: 'الدور', key: 'd', width: 18 }];
    const f = ctx.scopeFilter(req.user);
    for (const a of db.prepare(`SELECT * FROM audit_log WHERE school_no IN (SELECT ministry_no FROM schools WHERE ${f.sql}) ORDER BY id DESC LIMIT 5000`).all(...f.args)) log.addRow({ a: riyadh(a.at), b: a.action, c: a.school_no, d: ctx.ROLES[a.role] || '' });
    audit(req, 'export.xlsx', null);
    res.set({ 'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'Content-Disposition': 'attachment; filename="readiness.xlsx"' });
    res.send(Buffer.from(await wb.xlsx.writeBuffer()));
  }));

  app.get('/api/report/:mno', ctx.auth(['annexed_principal', 'central_principal', 'ops_staff', 'site_admin']), h((req, res) => {
    const s = ctx.school(req, req.params.mno), p = P.evaluate(db, s);
    const esc = (v) => String(v ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
    const acks = db.prepare('SELECT doc_kind,doc_version,principal_name,at FROM acknowledgements WHERE school_no=? ORDER BY id').all(s.ministry_no);
    audit(req, 'report.viewed', s.ministry_no);
    res.set('Content-Type', 'text/html; charset=utf-8');
    res.send(`<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>تقرير جاهزية ${esc(s.name)}</title><style>${REPORT_CSS}</style></head><body>
<div class="tools"><button id="pr" type="button">طباعة / حفظ PDF</button></div>
<article class="a4"><header><img src="${LOGO}" alt=""><div><b>مجمع حائل التعليمي للمدارس المركزية</b><span>المنصة التشغيلية لمتابعة المدارس الملحقة الجديدة</span></div><time>${esc(riyadh(nowIso()))} — بتوقيت الرياض</time></header>
<h1>تقرير جاهزية: ${esc(s.name)}</h1>
<div class="sum"><div><small>الرقم الوزاري</small><b>${esc(s.ministry_no)}</b></div><div><small>نسبة الجاهزية</small><b>${p.percent}٪</b></div><div><small>الحالة</small><b>${esc(p.readiness)}</b></div><div><small>الدفعة</small><b>${esc(s.batch_tag || NA)}</b></div></div>
<div class="bar">${p.stages.map((x) => `<i class="${x.state}" style="flex:${x.weight}"></i>`).join('')}</div>
<table><thead><tr><th>المرحلة</th><th>الوزن</th><th>الحالة</th><th>التاريخ</th><th>الشاهد</th></tr></thead><tbody>
${p.stages.map((x) => `<tr><td>${esc(x.label)}</td><td>${x.weight}٪</td><td class="${x.state}">${esc(x.owner)}</td><td>${x.at ? esc(riyadh(x.at)) : '—'}</td><td>${esc(x.evidence || '—')}</td></tr>`).join('')}
</tbody></table>
<h2>بيانات المدرسة</h2><dl>${S.schoolCard(s).filter((c) => c.label !== 'جوال المدير').map((c) => `<div><dt>${esc(c.label)}</dt><dd>${esc(c.value)}</dd></div>`).join('')}</dl>
<h2>الأجهزة</h2><p>المخصص ${p.devices.allocated} · السليم المستلم ${p.devices.ok} · التالف ${p.devices.damaged} · المتبقي ${p.devices.remaining} · ${esc(p.devices.status)}</p>
<h2>الإقرارات</h2>${acks.length ? '<ul>' + acks.map((a) => `<li>${a.doc_kind === 'guide' ? 'الدليل' : 'منهجية العمل'} — إصدار ${esc(a.doc_version)} — ${esc(a.principal_name)} — ${esc(riyadh(a.at))}</li>`).join('') + '</ul>' : '<p>لا توجد إقرارات بعد.</p>'}
<footer>لا يتضمن التقرير سجلات مدنية أو أرقام جوال.</footer></article><script>document.getElementById("pr").onclick=function(){window.print()}</script></body></html>`);
  }));

  // ---------- السجل والإشعارات ----------
  app.get('/api/admin/audit', MANAGE, h((req, res) => {
    const mno = req.query.school ? String(req.query.school) : null;
    if (mno) ctx.school(req, mno);
    const f = ctx.scopeFilter(req.user);
    const rows = mno ? db.prepare('SELECT * FROM audit_log WHERE school_no=? ORDER BY id DESC LIMIT 500').all(mno)
      : db.prepare(`SELECT * FROM audit_log WHERE school_no IS NULL OR school_no IN (SELECT ministry_no FROM schools WHERE ${f.sql}) ORDER BY id DESC LIMIT 500`).all(...f.args);
    res.json({ rows: rows.map((r) => ({ ...r, at_riyadh: riyadh(r.at), role_ar: ctx.ROLES[r.role] || '' })) });
  }));
  app.get('/api/notifications', ctx.auth(null), h((req, res) => {
    const u = req.user;
    const aud = u.role === 'hr' ? 'hr' : u.role === 'annexed_principal' ? 'school' : 'admin';
    const f = ctx.scopeFilter(u);
    res.json({ rows: db.prepare(`SELECT id,school_no,message,at FROM notifications WHERE audience=? AND (school_no IS NULL OR school_no IN (SELECT ministry_no FROM schools WHERE ${u.role === 'hr' ? '1=1' : f.sql})) ORDER BY id DESC LIMIT 50`).all(aud, ...(u.role === 'hr' ? [] : f.args)) });
  }));
};
