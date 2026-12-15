'use strict';
const ExcelJS = require('exceljs');
const { digits, clean } = require('./util');

const T = {
  students: ['الاسم الكامل', 'السجل المدني', 'الصف', 'الشعبة'],
  teachers: ['اسم المعلم', 'التخصص', 'المادة التي يدرّسها فعلياً', 'الصف', 'الشعبة', 'حصص المادة الأسبوعية', 'النصاب الأسبوعي', 'دوره في مساندة التعليم عن بعد'],
  deficits: ['المادة', 'الصف', 'الشعبة', 'الحصص الأسبوعية', 'الطلاب المستفيدون', 'ملاحظات'],
};
const GRADES = ['الأول', 'الثاني', 'الثالث', 'الرابع', 'الخامس', 'السادس', 'الأول المتوسط', 'الثاني المتوسط', 'الثالث المتوسط'];
const s = (v) => clean(digits(v == null ? '' : v));
const int = (v) => { const x = s(v); return /^\d+$/.test(x) ? Number(x) : null; };

async function readSheet(buffer, kind) {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buffer);
  const ws = wb.worksheets[0];
  const head = [];
  ws.getRow(1).eachCell({ includeEmpty: true }, (c, i) => { head[i - 1] = clean(c.text); });
  const exp = T[kind];
  const bad = exp.filter((x, i) => head[i] !== x);
  if (bad.length) return { headerError: 'رؤوس الأعمدة لا تطابق القالب. نزّل القالب واستخدمه كما هو (متوقع: ' + exp.join('، ') + ')' };
  const rows = [];
  for (let r = 2; r <= ws.rowCount; r++) {
    const row = ws.getRow(r);
    const vals = exp.map((_, i) => row.getCell(i + 1).text);
    if (vals.every((v) => s(v) === '')) continue;
    rows.push({ _row: r, vals });
  }
  if (kind === 'students') return { rows: rows.map((x) => ({ _row: x._row, full_name: x.vals[0], civil_id: x.vals[1], grade: x.vals[2], section: x.vals[3] })) };
  if (kind === 'deficits') return { rows: rows.map((x) => ({ _row: x._row, subject: x.vals[0], grade: x.vals[1], section: x.vals[2], weekly_periods: x.vals[3], beneficiaries: x.vals[4], notes: x.vals[5] })) };
  // المعلمون: صف لكل مادة/شعبة، يُجمَّع حسب الاسم
  const map = new Map();
  for (const x of rows) {
    const name = s(x.vals[0]);
    if (!map.has(name)) map.set(name, { _row: x._row, name, specialty: x.vals[1], weekly_load: x.vals[6], remote_role: x.vals[7], assignments: [] });
    map.get(name).assignments.push({ _row: x._row, subject: x.vals[2], grade: x.vals[3], section: x.vals[4], periods: x.vals[5] });
  }
  return { rows: [...map.values()] };
}

// يعيد { rows: منظَّفة, errors: [{row, field, message}] }
function students(rows, { blindOf, existsElsewhere }) {
  const errors = [], out = [], seen = new Map();
  (rows || []).forEach((r, i) => {
    const row = r._row || i + 1, e = (field, message) => errors.push({ row, field, message });
    const name = s(r.full_name), civil = s(r.civil_id).replace(/\s/g, ''), grade = s(r.grade), section = s(r.section);
    if (name.split(' ').length < 3) e('الاسم الكامل', 'اكتب الاسم ثلاثياً على الأقل');
    if (!/^[12]\d{9}$/.test(civil)) e('السجل المدني', 'السجل المدني عشرة أرقام يبدأ بـ1 أو 2');
    if (!grade) e('الصف', 'الصف مطلوب');
    if (!section) e('الشعبة', 'الشعبة مطلوبة');
    if (/^[12]\d{9}$/.test(civil)) {
      if (seen.has(civil)) e('السجل المدني', 'مكرر مع الصف ' + seen.get(civil));
      else seen.set(civil, row);
      if (existsElsewhere(blindOf(civil))) e('السجل المدني', 'مسجّل في مدرسة أخرى. راجع الإدارة');
    }
    out.push({ _row: row, full_name: name, civil_id: civil, grade, section });
  });
  return { rows: out, errors };
}

function teachers(rows) {
  const errors = [], out = [], names = new Set();
  (rows || []).forEach((t, i) => {
    const row = t._row || i + 1, e = (field, message, rr) => errors.push({ row: rr || row, field, message });
    const name = s(t.name);
    if (name.split(' ').length < 3) e('اسم المعلم', 'اكتب الاسم ثلاثياً على الأقل');
    if (names.has(name)) e('اسم المعلم', 'المعلم مكرر'); names.add(name);
    const load = int(t.weekly_load);
    if (load == null || load > 40) e('النصاب الأسبوعي', 'النصاب عدد صحيح من 0 إلى 40');
    const as = (t.assignments || []).map((a, j) => {
      const rr = a._row || row, subject = s(a.subject), grade = s(a.grade), section = s(a.section), periods = int(a.periods);
      if (!subject) e('المادة', 'المادة مطلوبة', rr);
      if (!grade) e('الصف', 'الصف مطلوب', rr);
      if (!section) e('الشعبة', 'الشعبة مطلوبة', rr);
      if (periods == null || periods < 1) e('حصص المادة الأسبوعية', 'عدد صحيح أكبر من صفر', rr);
      return { subject, grade, section, periods };
    });
    const sum = as.reduce((a, x) => a + (x.periods || 0), 0);
    if (load != null && sum > load) e('النصاب الأسبوعي', `مجموع حصص المواد (${sum}) أكبر من النصاب (${load})`);
    out.push({ _row: row, name, specialty: s(t.specialty), weekly_load: load, remote_role: s(t.remote_role), assignments: as });
  });
  return { rows: out, errors };
}

function deficits(rows, assignments) {
  const errors = [], warnings = [], out = [], seen = new Set();
  const key = (x) => [x.subject, x.grade, x.section].join('|');
  const assigned = new Map((assignments || []).map((a) => [key(a), a.teacher]));
  (rows || []).forEach((d, i) => {
    const row = d._row || i + 1, e = (field, message) => errors.push({ row, field, message });
    const x = { _row: row, subject: s(d.subject), grade: s(d.grade), section: s(d.section), weekly_periods: int(d.weekly_periods), beneficiaries: int(d.beneficiaries), notes: s(d.notes) };
    if (!x.subject) e('المادة', 'المادة مطلوبة');
    if (!x.grade) e('الصف', 'الصف مطلوب');
    if (!x.section) e('الشعبة', 'الشعبة مطلوبة');
    if (x.weekly_periods == null || x.weekly_periods < 1) e('الحصص الأسبوعية', 'عدد صحيح أكبر من صفر');
    if (x.beneficiaries == null) e('الطلاب المستفيدون', 'عدد صحيح');
    if (seen.has(key(x))) e('المادة', 'مكررة لنفس الصف والشعبة'); seen.add(key(x));
    if (assigned.has(key(x))) warnings.push({ row, field: 'المادة', message: `إسناد متعارض: المادة مسندة في جدول المعلمين إلى ${assigned.get(key(x))}` });
    out.push(x);
  });
  return { rows: out, errors, warnings };
}

module.exports = { T, GRADES, readSheet, students, teachers, deficits };
