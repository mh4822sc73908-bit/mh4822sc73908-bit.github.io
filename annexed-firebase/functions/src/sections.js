'use strict';
const sec = require('./sec');
const V = require('./validate');
const P = require('./progress');
const { nowIso, NA, maskId } = require('./util');

const SECTIONS = ['students', 'teachers', 'deficits'];
const SECTION_AR = { students: 'الطلاب', teachers: 'المعلمون', deficits: 'مواد العجز' };
const STATUS_AR = { draft: 'مسودة', submitted: 'مرسل', returned: 'معاد للتصحيح', accepted: 'مقبول' };
const ACK_TEXT = {
  guide: 'أقر بصفتي مدير المدرسة الملحقة بأنني اطلعت على «دليل النموذج التشغيلي للمدرسة المركزية» بإصداره المعروض.',
  methodology: 'أقر بصفتي مدير المدرسة الملحقة بأنني اطلعت على منهجية العمل وفهمت مسؤوليات المدرسة المركزية والمدرسة الملحقة',
};

const getSection = (db, mno, s) => db.prepare('SELECT * FROM sections WHERE school_no=? AND section=?').get(mno, s) || { school_no: mno, section: s, status: 'draft', version: 0, meta_json: '{}' };
function putSection(db, mno, s, patch) {
  const cur = getSection(db, mno, s), x = { ...cur, ...patch };
  db.prepare(`INSERT INTO sections (school_no,section,status,return_reason,submitted_at,reviewed_by,reviewed_at,version,meta_json) VALUES (?,?,?,?,?,?,?,?,?)
    ON CONFLICT(school_no,section) DO UPDATE SET status=excluded.status,return_reason=excluded.return_reason,submitted_at=excluded.submitted_at,reviewed_by=excluded.reviewed_by,reviewed_at=excluded.reviewed_at,version=excluded.version,meta_json=excluded.meta_json`)
    .run(mno, s, x.status, x.return_reason || null, x.submitted_at || null, x.reviewed_by || null, x.reviewed_at || null, x.version || 0, x.meta_json || '{}');
  return x;
}
const meta = (x) => JSON.parse(x.meta_json || '{}');

// أي تعديل على قسم مرسل/مقبول يعيده مسودة ويُحتسب من جديد
function touch(db, mno, s) {
  const cur = getSection(db, mno, s);
  const m = meta(cur);
  if (s === 'students') { delete m.count_explanation; delete m.approved_count; }
  putSection(db, mno, s, { status: 'draft', version: (cur.version || 0) + 1, return_reason: cur.status === 'returned' ? cur.return_reason : null, meta_json: JSON.stringify(m) });
  return cur.status;
}

function listStudents(db, mno) {
  return db.prepare('SELECT id,full_name,civil_last4,grade,section FROM students WHERE school_no=? ORDER BY grade,section,full_name').all(mno)
    .map((r) => ({ ...r, civil_masked: maskId(r.civil_last4) }));
}
function listTeachers(db, mno) {
  const ts = db.prepare('SELECT * FROM teachers WHERE school_no=? ORDER BY name').all(mno);
  const as = db.prepare('SELECT * FROM teacher_assignments WHERE school_no=?').all(mno);
  return ts.map((t) => ({ id: t.id, name: t.name, specialty: t.specialty, weekly_load: t.weekly_load, remote_role: t.remote_role, assignments: as.filter((a) => a.teacher_id === t.id).map(({ subject, grade, section, periods }) => ({ subject, grade, section, periods })) }));
}
const listDeficits = (db, mno) => db.prepare('SELECT id,subject,grade,section,weekly_periods,beneficiaries,notes FROM deficits WHERE school_no=? ORDER BY grade,section,subject').all(mno);
function allAssignments(db, mno) {
  return db.prepare('SELECT a.subject,a.grade,a.section,t.name teacher FROM teacher_assignments a JOIN teachers t ON t.id=a.teacher_id WHERE a.school_no=?').all(mno);
}

function validateStudents(db, mno, rows) {
  return V.students(rows, {
    blindOf: sec.blind,
    existsElsewhere: (b) => !!db.prepare('SELECT 1 FROM students WHERE civil_blind=? AND school_no<>?').get(b, mno),
  });
}

function saveStudents(db, mno, rows) {
  const v = validateStudents(db, mno, rows);
  if (v.errors.length) return v;
  db.transaction(() => {
    db.prepare('DELETE FROM students WHERE school_no=?').run(mno);
    const ins = db.prepare('INSERT INTO students (school_no,full_name,civil_enc,civil_blind,civil_last4,grade,section,created_at) VALUES (?,?,?,?,?,?,?,?)');
    for (const r of v.rows) ins.run(mno, r.full_name, sec.enc(r.civil_id), sec.blind(r.civil_id), r.civil_id.slice(-4), r.grade, r.section, nowIso());
    touch(db, mno, 'students');
  })();
  return { rows: listStudents(db, mno), errors: [] };
}

function saveTeachers(db, mno, rows) {
  const v = V.teachers(rows);
  if (v.errors.length) return v;
  db.transaction(() => {
    db.prepare('DELETE FROM teacher_assignments WHERE school_no=?').run(mno);
    db.prepare('DELETE FROM teachers WHERE school_no=?').run(mno);
    const it = db.prepare('INSERT INTO teachers (school_no,name,specialty,weekly_load,remote_role,created_at) VALUES (?,?,?,?,?,?)');
    const ia = db.prepare('INSERT INTO teacher_assignments (teacher_id,school_no,subject,grade,section,periods) VALUES (?,?,?,?,?,?)');
    for (const t of v.rows) {
      const id = it.run(mno, t.name, t.specialty, t.weekly_load, t.remote_role, nowIso()).lastInsertRowid;
      for (const a of t.assignments) ia.run(id, mno, a.subject, a.grade, a.section, a.periods);
    }
    const cur = getSection(db, mno, 'teachers'); const m = meta(cur); delete m.complete_confirmed; putSection(db, mno, 'teachers', { meta_json: JSON.stringify(m) });
    touch(db, mno, 'teachers');
  })();
  return { rows: listTeachers(db, mno), errors: [], warnings: [] };
}

function saveDeficits(db, mno, rows, noDeficit) {
  const asg = allAssignments(db, mno);
  if (noDeficit && rows && rows.length) return { rows: [], errors: [{ row: 0, field: 'الإفادة', message: 'لا يمكن الجمع بين «لا يوجد عجز» ومواد عجز مسجلة' }] };
  const v = V.deficits(noDeficit ? [] : rows, asg);
  if (v.errors.length) return v;
  db.transaction(() => {
    db.prepare('DELETE FROM deficits WHERE school_no=?').run(mno);
    const ins = db.prepare('INSERT INTO deficits (school_no,subject,grade,section,weekly_periods,beneficiaries,notes,created_at) VALUES (?,?,?,?,?,?,?,?)');
    for (const d of v.rows) ins.run(mno, d.subject, d.grade, d.section, d.weekly_periods, d.beneficiaries, d.notes, nowIso());
    touch(db, mno, 'deficits');
    const cur = getSection(db, mno, 'deficits');
    putSection(db, mno, 'deficits', { meta_json: JSON.stringify({ ...meta(cur), no_deficit: !!noDeficit, conflicts: v.warnings }) });
  })();
  return { rows: listDeficits(db, mno), errors: [], warnings: v.warnings };
}

// متطلبات الإرسال لكل قسم
function canSubmit(db, s, section, body) {
  const mno = s.ministry_no;
  if (section === 'students') {
    const n = db.prepare('SELECT COUNT(*) c FROM students WHERE school_no=?').get(mno).c;
    if (!n) return { error: 'أدخل بيانات الطلاب قبل الإرسال' };
    const expected = s.students_expected;
    if (expected != null && n !== expected) {
      const ex = String((body && body.explanation) || '').trim();
      if (ex.length < 10) return { error: `عدد المدخل (${n}) يختلف عن المتوقع (${expected}). اكتب تفسيراً للفرق قبل الإرسال`, mismatch: { entered: n, expected } };
      return { meta: { count_explanation: { entered: n, expected, explanation: ex } } };
    }
    return { meta: {} };
  }
  if (section === 'teachers') {
    const n = db.prepare('SELECT COUNT(*) c FROM teachers WHERE school_no=?').get(mno).c;
    if (!n) return { error: 'أضف المعلمين قبل الإرسال' };
    if (!(body && body.complete_confirmed)) return { error: 'أكّد اكتمال حصر المعلمين قبل الإرسال' };
    return { meta: { complete_confirmed: true } };
  }
  if (section === 'deficits') {
    const cur = getSection(db, mno, 'deficits');
    const n = db.prepare('SELECT COUNT(*) c FROM deficits WHERE school_no=?').get(mno).c;
    if (!n && !meta(cur).no_deficit) return { error: 'سجّل مواد العجز أو أقرّ بـ«لا يوجد عجز». النموذج الفارغ لا يُعد مكتملاً' };
    return { meta: {} };
  }
  return { error: 'قسم غير معروف' };
}

// مزامنة بنود شؤون المعلمين بعد إرسال الحصر: البنود المتغيرة فقط تعود للمراجعة
function syncHr(db, mno) {
  const t = getSection(db, mno, 'teachers'), d = getSection(db, mno, 'deficits');
  const ready = ['submitted', 'accepted'];
  if (!ready.includes(t.status) || !ready.includes(d.status)) return { changed: 0, ready: false };
  const items = [];
  for (const a of allAssignments(db, mno)) items.push({ type: 'assignment', key: ['asg', a.teacher, a.subject, a.grade, a.section].join('|'), snap: a });
  const defs = listDeficits(db, mno);
  for (const x of defs) items.push({ type: 'deficit', key: ['def', x.subject, x.grade, x.section].join('|'), snap: { subject: x.subject, grade: x.grade, section: x.section, weekly_periods: x.weekly_periods, beneficiaries: x.beneficiaries, notes: x.notes } });
  if (meta(d).no_deficit) items.push({ type: 'no_deficit', key: 'none', snap: { statement: 'إفادة المدرسة: لا يوجد عجز في المواد' } });
  const live = db.prepare('SELECT * FROM hr_items WHERE school_no=? AND superseded=0').all(mno);
  const byKey = new Map(live.map((x) => [x.item_key, x]));
  let changed = 0; const now = nowIso();
  const ins = db.prepare('INSERT INTO hr_items (school_no,item_type,item_key,snapshot_json,snapshot_sha,status,round,created_at) VALUES (?,?,?,?,?,?,?,?)');
  const sup = db.prepare('UPDATE hr_items SET superseded=1 WHERE id=?');
  const keys = new Set();
  for (const it of items) {
    keys.add(it.key);
    const json = JSON.stringify(it.snap), sha = sec.sha256(json), old = byKey.get(it.key);
    if (old && old.snapshot_sha === sha && old.status !== 'returned') continue;
    if (old) sup.run(old.id);
    ins.run(mno, it.type, it.key, json, sha, 'pending', old ? old.round + 1 : 1, now); changed++;
  }
  for (const old of live) if (!keys.has(old.item_key)) { sup.run(old.id); changed++; }
  return { changed, ready: true };
}

function schoolCard(s) {
  const v = (x) => (x == null || x === '' ? NA : x);
  return [
    ['م', v(s.seq)], ['الرقم الوزاري', s.ministry_no], ['المدرسة', v(s.name)], ['المنطقة', v(s.region)], ['المدينة', v(s.city)],
    ['المدرسة المركزية', v(s.central_school)], ['الطلاب', v(s.students_expected)], ['عدد أجهزة الطلاب', v(s.devices_allocated)],
    ['مدير المدرسة', v(s.principal_name)], ['جوال المدير', s.phone_last ? '•••••••••' + s.phone_last : NA], ['طريقة التوصيل', v(s.delivery_method)],
    ['التسليم حتى', v(s.delivery_due)], ['خط العرض', v(s.lat)], ['خط الطول', v(s.lon)], ['ملاحظات', v(s.notes)],
  ].map(([label, value]) => ({ label, value }));
}
const CORRECTABLE = { name: 'المدرسة', region: 'المنطقة', city: 'المدينة', students_expected: 'الطلاب', devices_allocated: 'عدد أجهزة الطلاب', principal_name: 'مدير المدرسة', phone: 'جوال المدير', delivery_method: 'طريقة التوصيل', delivery_due: 'التسليم حتى', lat: 'خط العرض', lon: 'خط الطول', notes: 'ملاحظات' };

module.exports = { SECTIONS, SECTION_AR, STATUS_AR, ACK_TEXT, CORRECTABLE, getSection, putSection, meta, touch, listStudents, listTeachers, listDeficits, allAssignments, validateStudents, saveStudents, saveTeachers, saveDeficits, canSubmit, syncHr, schoolCard, P };
