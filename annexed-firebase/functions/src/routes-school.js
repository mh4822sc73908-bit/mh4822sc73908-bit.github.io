'use strict';
const { h } = require('./app');
const S = require('./sections');
const P = require('./progress');
const V = require('./validate');
const { nowIso, digits, clean } = require('./util');

module.exports = function (app, ctx) {
  const { db, fail, audit } = ctx;
  const P_ONLY = ctx.auth(['annexed_principal']);
  const mine = (req) => ctx.school(req, req.user.school_no); // المدرسة من الجلسة فقط وليس من الرابط
  const after = (req, mno) => P.reconcileApproval(db, mno, (a, m, d) => audit(req, a, m, d));

  function docsState(mno) {
    const guide = P.currentDoc(db, 'guide'), meth = P.currentDoc(db, 'methodology'), hrp = P.currentDoc(db, 'hr_path');
    const pendingMeth = db.prepare("SELECT id,title,url,version,status,origin FROM documents WHERE kind='methodology' AND status<>'published' ORDER BY id DESC LIMIT 1").get();
    const acks = db.prepare('SELECT doc_kind,doc_version,principal_name,school_name,at FROM acknowledgements WHERE school_no=? ORDER BY id').all(mno);
    const pub = (d) => d && { id: d.id, kind: d.kind, version: d.version, title: d.title, url: d.url, file: d.file_name ? '/api/files/' + d.file_name : null, body: d.body, origin: d.origin, published_at: d.published_at };
    const ackOf = (d) => d && db.prepare('SELECT at,doc_version FROM acknowledgements WHERE school_no=? AND doc_id=?').get(mno, d.id);
    return {
      guide: pub(guide), guide_ack: ackOf(guide), methodology: pub(meth), methodology_ack: ackOf(meth),
      methodology_pending: !meth, methodology_candidate: !meth && pendingMeth ? { title: pendingMeth.title, status: pendingMeth.status } : null,
      hr_path: pub(hrp), ack_text: S.ACK_TEXT, history: acks,
    };
  }

  app.get('/api/my/overview', P_ONLY, h((req, res) => {
    const s = mine(req), mno = s.ministry_no;
    const prog = P.evaluate(db, s);
    const drafts = db.prepare('SELECT section,saved_at FROM drafts WHERE school_no=?').all(mno);
    const sections = Object.fromEntries([...S.SECTIONS, 'devices', 'equipment'].map((k) => {
      const x = S.getSection(db, mno, k); return [k, { status: x.status, status_ar: S.STATUS_AR[x.status], reason: x.return_reason, submitted_at: x.submitted_at, meta: S.meta(x) }];
    }));
    res.json({
      school: { ministry_no: mno, name: s.name, lat: s.lat, lon: s.lon, batch_tag: s.batch_tag, card_confirmed_at: s.card_confirmed_at, students_expected: s.students_expected, devices_allocated: s.devices_allocated, delivery_method: s.delivery_method, delivery_due: s.delivery_due },
      card: S.schoolCard(s), progress: prog, sections, drafts, docs: docsState(mno),
      corrections: db.prepare('SELECT id,field,requested_value,reason,status,resolution,created_at,resolved_at FROM corrections WHERE school_no=? ORDER BY id DESC').all(mno).map((c) => ({ ...c, field_ar: S.CORRECTABLE[c.field] })),
      correctable: S.CORRECTABLE,
      counts: { students: db.prepare('SELECT COUNT(*) c FROM students WHERE school_no=?').get(mno).c, teachers: db.prepare('SELECT COUNT(*) c FROM teachers WHERE school_no=?').get(mno).c, deficits: db.prepare('SELECT COUNT(*) c FROM deficits WHERE school_no=?').get(mno).c },
      hr: db.prepare('SELECT id,item_type,snapshot_json,status,reason,reviewer,reviewed_at,reference,source,round FROM hr_items WHERE school_no=? AND superseded=0 ORDER BY id').all(mno),
      notifications: db.prepare("SELECT id,message,at FROM notifications WHERE audience='school' AND school_no=? ORDER BY id DESC LIMIT 20").all(mno),
    });
  }));

  app.post('/api/my/card/confirm', P_ONLY, h((req, res) => {
    const s = mine(req);
    if (db.prepare("SELECT COUNT(*) c FROM corrections WHERE school_no=? AND status='pending'").get(s.ministry_no).c) fail(409, 'لديك طلب تصحيح قيد مراجعة الإدارة. يمكنك التأكيد بعد البت فيه');
    db.prepare('UPDATE schools SET card_confirmed_at=?, card_confirmed_by=? WHERE ministry_no=?').run(nowIso(), req.user.id, s.ministry_no);
    audit(req, 'card.confirmed', s.ministry_no); res.json({ ok: true });
  }));

  app.post('/api/my/card/correction', P_ONLY, h((req, res) => {
    const s = mine(req), f = String(req.body.field || '');
    if (!S.CORRECTABLE[f]) fail(400, 'اختر الحقل المطلوب تصحيحه');
    const v = clean(digits(req.body.requested_value || '')), reason = clean(req.body.reason || '');
    if (!v) fail(400, 'اكتب القيمة الصحيحة'); if (reason.length < 5) fail(400, 'اكتب سبب التصحيح');
    if (f === 'phone' && !/^9665\d{8}$/.test(v.replace(/\D/g, ''))) fail(400, 'اكتب الجوال بصيغة 9665XXXXXXXX');
    const cur = f === 'phone' ? (s.phone_last ? '…' + s.phone_last : null) : s[f];
    // الجوال يُخزَّن مشفراً حتى في الطلب
    const stored = f === 'phone' ? ctx.sec.enc(v.replace(/\D/g, '')) : v;
    db.prepare('INSERT INTO corrections (school_no,field,current_value,requested_value,reason,created_by,created_at) VALUES (?,?,?,?,?,?,?)')
      .run(s.ministry_no, f, cur == null ? null : String(cur), stored, reason, req.user.id, nowIso());
    db.prepare('UPDATE schools SET card_confirmed_at=NULL WHERE ministry_no=?').run(s.ministry_no);
    ctx.notify('admin', s.ministry_no, `طلب تصحيح «${S.CORRECTABLE[f]}» من ${s.name}`);
    audit(req, 'card.correction_requested', s.ministry_no, { field: f }); after(req, s.ministry_no);
    res.json({ ok: true });
  }));

  // الإقرارات: منفصلان، لا يُحتسب الفتح أو العرض إقراراً
  app.post('/api/my/ack', P_ONLY, h((req, res) => {
    const s = mine(req), kind = String(req.body.kind || '');
    if (!['guide', 'methodology'].includes(kind)) fail(400, 'نوع الإقرار غير صحيح');
    if (req.body.confirm !== true) fail(400, 'ضع علامة الإقرار أولاً');
    const doc = P.currentDoc(db, kind);
    if (!doc) fail(409, kind === 'methodology' ? 'بانتظار نشر المنهجية. لا يمكن الإقرار قبل نشرها' : 'الدليل غير منشور');
    if (Number(req.body.doc_id) !== doc.id) fail(409, 'صدر إصدار أحدث من الوثيقة. حدّث الصفحة واطلع عليه');
    if (db.prepare('SELECT 1 FROM acknowledgements WHERE school_no=? AND doc_id=?').get(s.ministry_no, doc.id)) return res.json({ ok: true, already: true });
    db.prepare('INSERT INTO acknowledgements (school_no,doc_kind,doc_id,doc_version,principal_name,school_name,user_id,statement,at) VALUES (?,?,?,?,?,?,?,?,?)')
      .run(s.ministry_no, kind, doc.id, doc.version, s.principal_name || req.user.display_name, s.name, req.user.id, S.ACK_TEXT[kind], nowIso());
    audit(req, 'ack.' + kind, s.ministry_no, { version: doc.version }); res.json({ ok: true });
  }));

  // المسودات التلقائية
  const DRAFTABLE = ['students', 'teachers', 'deficits', 'devices', 'equipment', 'correction'];
  app.get('/api/my/draft/:section', P_ONLY, h((req, res) => {
    const s = mine(req); if (!DRAFTABLE.includes(req.params.section)) fail(400, 'قسم غير معروف');
    const d = db.prepare('SELECT data_json,saved_at FROM drafts WHERE school_no=? AND section=?').get(s.ministry_no, req.params.section);
    res.json(d ? { data: JSON.parse(d.data_json), saved_at: d.saved_at } : { data: null });
  }));
  app.put('/api/my/draft/:section', P_ONLY, h((req, res) => {
    const s = mine(req); if (!DRAFTABLE.includes(req.params.section)) fail(400, 'قسم غير معروف');
    const json = JSON.stringify(req.body.data ?? null); if (json.length > 1.5e6) fail(413, 'المسودة كبيرة جداً');
    // مسودة الطلاب تحفظ مشفرة لاحتوائها على السجلات المدنية
    const stored = req.params.section === 'students' ? JSON.stringify({ enc: ctx.sec.enc(json) }) : json;
    const at = nowIso();
    db.prepare('INSERT OR REPLACE INTO drafts (school_no,section,data_json,saved_at) VALUES (?,?,?,?)').run(s.ministry_no, req.params.section, stored, at);
    res.json({ saved_at: at });
  }));
  // فك تشفير مسودة الطلاب عند الطلب
  app.get('/api/my/draft-students', P_ONLY, h((req, res) => {
    const s = mine(req);
    const d = db.prepare("SELECT data_json,saved_at FROM drafts WHERE school_no=? AND section='students'").get(s.ministry_no);
    if (!d) return res.json({ data: null });
    const o = JSON.parse(d.data_json);
    res.json({ data: o.enc ? JSON.parse(ctx.sec.dec(o.enc)) : o, saved_at: d.saved_at });
  }));

  app.get('/api/my/section/:section', P_ONLY, h((req, res) => {
    const s = mine(req), k = req.params.section, mno = s.ministry_no;
    const x = S.getSection(db, mno, k);
    const data = k === 'students' ? S.listStudents(db, mno) : k === 'teachers' ? S.listTeachers(db, mno) : k === 'deficits' ? S.listDeficits(db, mno) : fail(400, 'قسم غير معروف');
    res.json({ status: x.status, status_ar: S.STATUS_AR[x.status], reason: x.return_reason, meta: S.meta(x), rows: data, expected: k === 'students' ? s.students_expected : undefined, assignments: k === 'deficits' ? S.allAssignments(db, mno) : undefined });
  }));

  // معاينة ملف Excel بأخطاء برقم الصف — دون حفظ
  app.post('/api/my/import/:section', P_ONLY, ctx.raw(['application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'application/octet-stream'], 5), h(async (req, res) => {
    const s = mine(req), k = req.params.section;
    if (!S.SECTIONS.includes(k)) fail(400, 'قسم غير معروف');
    if (!Buffer.isBuffer(req.body) || !req.body.length) fail(400, 'ارفع ملف Excel');
    let parsed; try { parsed = await V.readSheet(req.body, k); } catch (e) { fail(400, 'تعذّر قراءة الملف. استخدم القالب بصيغة xlsx'); }
    if (parsed.headerError) fail(400, parsed.headerError);
    const v = k === 'students' ? S.validateStudents(db, s.ministry_no, parsed.rows) : k === 'teachers' ? V.teachers(parsed.rows) : V.deficits(parsed.rows, S.allAssignments(db, s.ministry_no));
    audit(req, 'import.preview.' + k, s.ministry_no, { rows: parsed.rows.length, errors: v.errors.length });
    // السجل المدني يعود للمستخدم نفسه الذي رفعه فقط لإكمال المعاينة
    res.json({ rows: v.rows, errors: v.errors, warnings: v.warnings || [] });
  }));

  app.post('/api/my/section/:section/validate', P_ONLY, h((req, res) => {
    const s = mine(req), k = req.params.section, rows = req.body.rows || [];
    const v = k === 'students' ? S.validateStudents(db, s.ministry_no, rows) : k === 'teachers' ? V.teachers(rows) : k === 'deficits' ? V.deficits(rows, S.allAssignments(db, s.ministry_no)) : fail(400, 'قسم غير معروف');
    res.json({ errors: v.errors, warnings: v.warnings || [] });
  }));

  app.put('/api/my/section/:section', P_ONLY, h((req, res) => {
    const s = mine(req), k = req.params.section, mno = s.ministry_no, rows = req.body.rows;
    if (!Array.isArray(rows)) fail(400, 'البيانات غير صالحة');
    const prev = S.getSection(db, mno, k).status;
    const r = k === 'students' ? S.saveStudents(db, mno, rows) : k === 'teachers' ? S.saveTeachers(db, mno, rows) : k === 'deficits' ? S.saveDeficits(db, mno, rows, req.body.no_deficit === true) : fail(400, 'قسم غير معروف');
    if (r.errors.length) return res.status(422).json({ error: 'صحّح الأخطاء قبل الحفظ', errors: r.errors });
    db.prepare('DELETE FROM drafts WHERE school_no=? AND section=?').run(mno, k);
    audit(req, 'section.saved.' + k, mno, { rows: rows.length, previous: prev });
    if (prev !== 'draft' && prev !== 'returned') {
      ctx.notify('admin', mno, `عدّلت ${s.name} قسم «${S.SECTION_AR[k]}» بعد إرساله، فعاد مسودة`);
      if (k !== 'students') ctx.notify('hr', mno, `تعديل في ${S.SECTION_AR[k]} لدى ${s.name}: ستُعاد البنود المتأثرة للمراجعة بعد الإرسال`);
    }
    after(req, mno);
    res.json({ ok: true, rows: r.rows, warnings: r.warnings || [] });
  }));

  app.post('/api/my/section/:section/submit', P_ONLY, h((req, res) => {
    const s = mine(req), k = req.params.section, mno = s.ministry_no;
    const cur = S.getSection(db, mno, k);
    if (cur.status === 'submitted' || cur.status === 'accepted') fail(409, 'القسم مرسل مسبقاً');
    const c = S.canSubmit(db, s, k, req.body);
    if (c.error) return res.status(422).json({ error: c.error, mismatch: c.mismatch });
    S.putSection(db, mno, k, { status: 'submitted', submitted_at: nowIso(), return_reason: null, meta_json: JSON.stringify({ ...S.meta(cur), ...c.meta }) });
    let hr = null;
    if (k === 'teachers' || k === 'deficits') {
      hr = S.syncHr(db, mno);
      if (hr.ready && hr.changed) { ctx.notify('hr', mno, `${s.name}: ${hr.changed} بند بانتظار مراجعة شؤون المعلمين`); ctx.notify('school', mno, 'أُحيل حصر المعلمين والعجز إلى شؤون المعلمين'); }
    }
    ctx.notify('admin', mno, `أرسلت ${s.name} قسم «${S.SECTION_AR[k]}»`);
    audit(req, 'section.submitted.' + k, mno, { hr });
    res.json({ ok: true, hr });
  }));

  // الأجهزة: مستقلة عن إرسال البيانات
  app.get('/api/my/devices', P_ONLY, h((req, res) => {
    const s = mine(req);
    res.json({ summary: P.deviceSummary(db, s), delivery_method: s.delivery_method, delivery_due: s.delivery_due, batches: db.prepare('SELECT * FROM device_batches WHERE school_no=? ORDER BY received_at,id').all(s.ministry_no), followups: db.prepare("SELECT * FROM followups WHERE school_no=? AND kind LIKE 'device%' ORDER BY id DESC").all(s.ministry_no) });
  }));
  app.post('/api/my/devices/batch', P_ONLY, h((req, res) => { const s = mine(req); res.json(addBatch(req, s)); }));

  function addBatch(req, s) {
    const b = req.body, n = (v) => { const x = digits(v ?? '').trim(); return /^\d+$/.test(x) ? Number(x) : null; };
    const rec = n(b.qty_received), ok = n(b.qty_ok), dmg = n(b.qty_damaged);
    if (!b.received_at || !/^\d{4}-\d{2}-\d{2}$/.test(b.received_at)) fail(400, 'حدد تاريخ الاستلام');
    if (!clean(b.receiver)) fail(400, 'اكتب اسم المستلم');
    if (rec == null || rec < 1) fail(400, 'عدد المستلم عدد صحيح أكبر من صفر');
    if (ok == null || dmg == null || ok + dmg !== rec) fail(400, 'مجموع السليم والتالف يجب أن يساوي المستلم في الدفعة');
    const ref = clean(b.record_ref);
    if (ref && db.prepare('SELECT 1 FROM device_batches WHERE school_no=? AND record_ref=?').get(s.ministry_no, ref)) fail(409, 'محضر الاستلام مسجّل مسبقاً — لا تُحتسب الدفعة مرتين');
    const sum = P.deviceSummary(db, s);
    // البدائل عن التالف مسموحة؛ لكن مجموع السليم لا يتجاوز المخصص (منع الازدواج)
    if (s.devices_allocated != null && sum.ok + ok > s.devices_allocated) fail(409, `السليم سيتجاوز المخصص (${s.devices_allocated}). المتبقي ${sum.remaining}`);
    db.prepare('INSERT INTO device_batches (school_no,received_at,receiver,qty_received,qty_ok,qty_damaged,record_ref,notes,created_by,created_at) VALUES (?,?,?,?,?,?,?,?,?,?)')
      .run(s.ministry_no, b.received_at, clean(b.receiver), rec, ok, dmg, ref || null, clean(b.notes), req.user.id, nowIso());
    const now = P.deviceSummary(db, s);
    if (dmg > 0) db.prepare('INSERT INTO followups (school_no,kind,details,owner,status,created_at) VALUES (?,?,?,?,?,?)').run(s.ministry_no, 'device_fault', `${dmg} جهاز تالف في دفعة ${b.received_at}`, 'التوريد', 'open', nowIso());
    if (now.remaining > 0) {
      const open = db.prepare("SELECT id FROM followups WHERE school_no=? AND kind='device_shortage' AND status='open'").get(s.ministry_no);
      const det = `متبقٍ ${now.remaining} جهاز صالح من ${now.allocated}`;
      if (open) db.prepare('UPDATE followups SET details=? WHERE id=?').run(det, open.id);
      else db.prepare('INSERT INTO followups (school_no,kind,details,owner,status,created_at) VALUES (?,?,?,?,?,?)').run(s.ministry_no, 'device_shortage', det, 'التوريد', 'open', nowIso());
    } else db.prepare("UPDATE followups SET status='closed', closed_at=? WHERE school_no=? AND kind='device_shortage' AND status='open'").run(nowIso(), s.ministry_no);
    ctx.audit(req, 'devices.batch', s.ministry_no, { rec, ok, dmg });
    P.reconcileApproval(db, s.ministry_no, (a, m, d) => ctx.audit(req, a, m, d));
    return { ok: true, summary: now };
  }
  ctx.addBatch = addBatch;

  // التجهيزات وفق صفحة 9
  app.get('/api/my/equipment', P_ONLY, h((req, res) => {
    const s = mine(req);
    const rows = db.prepare('SELECT * FROM equipment WHERE school_no=?').all(s.ministry_no);
    res.json({ items: P.EQUIPMENT_ITEMS.map(([k, label]) => ({ item: k, label, ...(rows.find((r) => r.item === k) || { status: '' }) })), tests: db.prepare('SELECT result,details,at FROM connection_tests WHERE school_no=? ORDER BY id DESC LIMIT 5').all(s.ministry_no) });
  }));
  app.put('/api/my/equipment', P_ONLY, h((req, res) => {
    const s = mine(req), items = req.body.items || [];
    const errs = [];
    const up = db.prepare('INSERT OR REPLACE INTO equipment (school_no,item,status,owner,due,notes,updated_at) VALUES (?,?,?,?,?,?,?)');
    db.transaction(() => {
      for (const it of items) {
        const label = (P.EQUIPMENT_ITEMS.find(([k]) => k === it.item) || [])[1];
        if (!label) continue;
        if (!['ok', 'missing', 'faulty', ''].includes(it.status)) { errs.push(label + ': حالة غير صحيحة'); continue; }
        if ((it.status === 'missing' || it.status === 'faulty') && (!clean(it.owner) || !it.due)) errs.push(label + ': حدد مسؤول المعالجة وموعدها');
        up.run(s.ministry_no, it.item, it.status, clean(it.owner), it.due || null, clean(it.notes), nowIso());
      }
    })();
    audit(req, 'equipment.saved', s.ministry_no); after(req, s.ministry_no);
    res.json({ ok: true, warnings: errs });
  }));
  app.post('/api/my/connection-test', P_ONLY, h((req, res) => {
    const s = mine(req), b = req.body;
    const latency = Number(b.latency_ms), mbps = Number(b.mbps);
    if (!Number.isFinite(latency) || !Number.isFinite(mbps)) fail(400, 'نتيجة الاختبار غير مكتملة');
    // الحد الأدنى المقترح للبث: زمن استجابة ≤ 300ms وسرعة ≥ 2Mbps مع تأكيد الصوت والصورة من المدير
    const pass = latency <= 300 && mbps >= 2 && b.av_confirmed === true;
    db.prepare('INSERT INTO connection_tests (school_no,result,details,by_user,at) VALUES (?,?,?,?,?)').run(s.ministry_no, pass ? 'pass' : 'fail', JSON.stringify({ latency_ms: Math.round(latency), mbps: Math.round(mbps * 10) / 10, av_confirmed: b.av_confirmed === true }), req.user.id, nowIso());
    audit(req, 'equipment.connection_test', s.ministry_no, { pass }); after(req, s.ministry_no);
    res.json({ result: pass ? 'pass' : 'fail' });
  }));
};
