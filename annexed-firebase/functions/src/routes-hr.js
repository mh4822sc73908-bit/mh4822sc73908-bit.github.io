'use strict';
const { h } = require('./app');
const P = require('./progress');
const { nowIso, clean } = require('./util');

// شؤون المعلمين: يرى بيانات الإسناد والعجز والأعداد اللازمة فقط (لا أسماء طلاب ولا سجلات ولا جوالات)
module.exports = function (app, ctx) {
  const { db, fail, audit } = ctx;
  const HR = ctx.auth(['hr']);
  const DECIDE = ctx.auth(['hr', 'central_principal', 'ops_staff']); // المفوض يسجل الردود الخارجية

  app.get('/api/hr/queue', HR, h((req, res) => {
    const rows = db.prepare(`SELECT s.ministry_no, s.name, s.region, s.batch_tag,
      SUM(CASE WHEN i.status='pending' THEN 1 ELSE 0 END) pending, SUM(CASE WHEN i.status='confirmed' THEN 1 ELSE 0 END) confirmed,
      SUM(CASE WHEN i.status='returned' THEN 1 ELSE 0 END) returned, SUM(CASE WHEN i.status='unconfirmed' THEN 1 ELSE 0 END) unconfirmed, COUNT(i.id) total
      FROM schools s JOIN hr_items i ON i.school_no=s.ministry_no AND i.superseded=0 GROUP BY s.ministry_no ORDER BY pending DESC, s.name`).all();
    res.json({ rows });
  }));

  app.get('/api/hr/schools/:mno', HR, h((req, res) => {
    const s = db.prepare('SELECT ministry_no,name,region,city,students_expected FROM schools WHERE ministry_no=?').get(String(req.params.mno));
    if (!s) fail(404, 'غير موجود');
    const items = db.prepare('SELECT id,item_type,snapshot_json,status,reason,reviewer,reviewed_at,reference,source,doc_name,doc_path,round FROM hr_items WHERE school_no=? AND superseded=0 ORDER BY item_type,id').all(s.ministry_no);
    if (!items.length) fail(404, 'لا توجد بنود محالة لهذه المدرسة');
    const teachers = db.prepare('SELECT name,specialty,weekly_load,remote_role FROM teachers WHERE school_no=? ORDER BY name').all(s.ministry_no);
    const meta = JSON.parse((db.prepare("SELECT meta_json FROM sections WHERE school_no=? AND section='deficits'").get(s.ministry_no) || {}).meta_json || '{}');
    res.json({
      school: s, counts: { students: db.prepare('SELECT COUNT(*) c FROM students WHERE school_no=?').get(s.ministry_no).c, teachers: teachers.length },
      teachers, conflicts: meta.conflicts || [], items: items.map((i) => ({ ...i, snapshot: JSON.parse(i.snapshot_json), snapshot_json: undefined })),
      history: db.prepare('SELECT item_type,item_key,status,reason,reviewer,reviewed_at,round FROM hr_items WHERE school_no=? AND superseded=1 ORDER BY id DESC LIMIT 100').all(s.ministry_no),
    });
  }));

  app.post('/api/hr/items/:id/decide', DECIDE, h((req, res) => {
    const it = db.prepare('SELECT * FROM hr_items WHERE id=? AND superseded=0').get(Number(req.params.id));
    if (!it) fail(404, 'البند غير موجود أو استُبدل بنسخة أحدث');
    if (req.user.role !== 'hr') ctx.school(req, it.school_no);
    const b = req.body, status = b.status;
    if (!['confirmed', 'returned', 'unconfirmed'].includes(status)) fail(400, 'اختر القرار');
    const reason = clean(b.reason), reference = clean(b.reference);
    if (status !== 'confirmed' && reason.length < 5) fail(400, 'اكتب السبب');
    const source = b.source === 'external' ? 'external' : 'platform';
    if (req.user.role !== 'hr' && source !== 'external') fail(403, 'غير شؤون المعلمين يسجّل الردود الواردة من خارج الموقع فقط');
    let docName = null;
    if (source === 'external') {
      if (reference.length < 3) fail(400, 'اكتب مرجع الرد (رقم الخطاب أو المعاملة)');
      const f = b.file_id && db.prepare('SELECT * FROM files WHERE id=?').get(b.file_id);
      if (!f) fail(400, 'أرفق المستند المرجعي للرد الخارجي');
      docName = f.name;
    }
    db.prepare('UPDATE hr_items SET status=?, reason=?, reviewer=?, reviewer_id=?, reviewed_at=?, reference=?, source=?, doc_name=?, doc_path=? WHERE id=?')
      .run(status, reason || null, clean(b.reviewer_name) || req.user.display_name, req.user.id, nowIso(), reference || null, source, docName, source === 'external' ? b.file_id : null, it.id);
    const sname = (db.prepare('SELECT name FROM schools WHERE ministry_no=?').get(it.school_no) || {}).name;
    if (status === 'returned') ctx.notify('school', it.school_no, 'أعادت شؤون المعلمين بنداً للتصحيح: ' + reason);
    ctx.notify('admin', it.school_no, `قرار شؤون المعلمين لـ${sname}: ${{ confirmed: 'مؤكد', returned: 'معاد للتصحيح', unconfirmed: 'غير مؤكد' }[status]}`);
    audit(req, 'hr.' + status, it.school_no, { item: it.id, type: it.item_type, source, reference: reference || null });
    P.reconcileApproval(db, it.school_no, (a, m, d) => audit(req, a, m, d));
    res.json({ ok: true });
  }));
};
