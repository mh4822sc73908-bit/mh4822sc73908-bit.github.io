'use strict';
const ExcelJS = require('exceljs');
const { digits, clean, nowIso, dueEnd } = require('./util');
const sec = require('./sec');

// الحقول بالترتيب المطلوب
const HEADERS = ['م', 'الرقم الوزاري', 'المدرسة', 'المنطقة', 'المدينة', 'المدرسة المركزية', 'الطلاب', 'عدد أجهزة الطلاب',
  'مدير المدرسة', 'جوال المدير', 'طريقة التوصيل', 'التسليم حتى', 'خط العرض', 'خط الطول', 'ملاحظات'];
const FIELDS = ['seq', 'ministry_no', 'name', 'region', 'city', 'central_school', 'students_expected', 'devices_allocated',
  'principal_name', 'phone', 'delivery_method', 'delivery_due', 'lat', 'lon', 'notes'];
const LABEL = Object.fromEntries(FIELDS.map((f, i) => [f, HEADERS[i]]));
const COMPARE = FIELDS.filter((f) => f !== 'seq' && f !== 'ministry_no');

function cellVal(c) {
  let v = c.value;
  if (v && typeof v === 'object') {
    if (v instanceof Date) return v;
    if ('result' in v) v = v.result;           // صيغة
    else if (v.richText) v = v.richText.map((t) => t.text).join('');
    else if ('text' in v) v = v.text;
  }
  return v;
}
const isoDate = (d) => `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
function text(v) { if (v == null) return null; if (v instanceof Date) return isoDate(v); const s = clean(digits(v)); return s === '' ? null : s; }
function intOrNull(v, errs, label) {
  const s = text(v); if (s == null) return null;
  if (!/^\d+$/.test(s)) { errs.push(label + ' ليس عدداً صحيحاً'); return null; }
  return Number(s);
}
function numOrNull(v, errs, label) {
  const s = text(v); if (s == null) return null;
  const n = Number(s); if (!Number.isFinite(n)) { errs.push(label + ' غير صالح'); return null; } return n;
}

async function parse(buffer) {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buffer);
  const ws = wb.worksheets[0];
  const head = [];
  ws.getRow(1).eachCell({ includeEmpty: true }, (c, i) => { head[i - 1] = clean(cellVal(c)); });
  const headerErrors = [];
  HEADERS.forEach((h, i) => { if (head[i] !== h) headerErrors.push(`العمود ${i + 1}: متوقع «${h}» ووجد «${head[i] || 'فارغ'}»`); });
  const rows = [];
  if (headerErrors.length) return { headerErrors, rows };
  let seq = 0;
  for (let r = 2; r <= ws.rowCount; r++) {
    const row = ws.getRow(r);
    const raw = HEADERS.map((_, i) => cellVal(row.getCell(i + 1)));
    if (raw.slice(1).every((v) => text(v) == null)) continue; // صف فارغ (عمود «م» صيغة فقط)
    seq++;
    const errs = [];
    let mno = text(raw[1]); if (mno) mno = mno.replace(/\.0+$/, '');
    if (!mno) errs.push('الرقم الوزاري مفقود'); else if (!/^\d+$/.test(mno)) errs.push('الرقم الوزاري يجب أن يكون أرقاماً');
    let phone = text(raw[9]); if (phone) phone = phone.replace(/\D/g, '');
    if (phone && !/^9665\d{8}$/.test(phone)) errs.push('جوال المدير بصيغة غير معتمدة (9665XXXXXXXX)');
    const rec = {
      row: r, seq, ministry_no: mno, name: text(raw[2]), region: text(raw[3]), city: text(raw[4]), central_school: text(raw[5]),
      students_expected: intOrNull(raw[6], errs, 'الطلاب'), devices_allocated: intOrNull(raw[7], errs, 'عدد الأجهزة'),
      principal_name: text(raw[8]), phone: phone || null, delivery_method: text(raw[10]), delivery_due: text(raw[11]),
      lat: numOrNull(raw[12], errs, 'خط العرض'), lon: numOrNull(raw[13], errs, 'خط الطول'), notes: text(raw[14]), errors: errs,
    };
    if (!rec.name) errs.push('اسم المدرسة مفقود');
    rows.push(rec);
  }
  const seen = {};
  rows.forEach((x) => { if (x.ministry_no) (seen[x.ministry_no] = seen[x.ministry_no] || []).push(x.row); });
  rows.forEach((x) => { if (x.ministry_no && seen[x.ministry_no].length > 1) x.errors.push('رقم وزاري مكرر في الصفوف ' + seen[x.ministry_no].join('، ')); });
  return { headerErrors, rows };
}

function stats(rows) {
  const ok = rows.filter((r) => !r.errors.length);
  const uniq = new Set(ok.map((r) => r.ministry_no));
  const phones = {};
  ok.forEach((r) => { if (r.phone) (phones[r.phone] = phones[r.phone] || []).push(r.ministry_no); });
  return {
    rows: rows.length, valid: ok.length, errors: rows.length - ok.length, unique_ministry_numbers: uniq.size,
    students: ok.reduce((a, r) => a + (r.students_expected || 0), 0),
    devices: ok.reduce((a, r) => a + (r.devices_allocated || 0), 0),
    shared_phone_groups: Object.values(phones).filter((g) => g.length > 1), // أرقام وزارية فقط
    missing_cells: ok.reduce((a, r) => a + COMPARE.filter((f) => r[f] == null).length, 0),
  };
}

function currentValue(s, f) {
  if (f === 'phone') return s.phone_blind;
  return s[f] == null ? null : String(s[f]);
}
function incomingValue(r, f) {
  if (f === 'phone') return r.phone ? sec.blind(r.phone) : null;
  return r[f] == null ? null : String(r[f]);
}

// معاينة الفروقات دون أي كتابة
function preview(db, parsed) {
  const out = { new: [], changed: [], unchanged: [], errors: [], missing_from_file: [] };
  const get = db.prepare('SELECT * FROM schools WHERE ministry_no=?');
  const inFile = new Set();
  for (const r of parsed.rows) {
    if (r.errors.length) { out.errors.push({ row: r.row, ministry_no: r.ministry_no, name: r.name, errors: r.errors }); continue; }
    inFile.add(r.ministry_no);
    const s = get.get(r.ministry_no);
    if (!s) { out.new.push({ row: r.row, ministry_no: r.ministry_no, name: r.name, students: r.students_expected, devices: r.devices_allocated }); continue; }
    const diffs = [];
    for (const f of COMPARE) {
      const a = currentValue(s, f), b = incomingValue(r, f);
      if ((a ?? null) !== (b ?? null) && !(a != null && b != null && Number(a) === Number(b) && /^-?[\d.]+$/.test(a))) {
        diffs.push({ field: f, label: LABEL[f], current: f === 'phone' ? (s.phone_last ? '…' + s.phone_last : null) : a, incoming: f === 'phone' ? (r.phone ? '…' + r.phone.slice(-3) : null) : b });
      }
    }
    (diffs.length ? out.changed : out.unchanged).push({ row: r.row, ministry_no: r.ministry_no, name: s.name, diffs });
  }
  for (const s of db.prepare('SELECT ministry_no,name FROM schools').all()) if (!inFile.has(s.ministry_no)) out.missing_from_file.push(s);
  return out;
}

function setField(db, mno, f, r, by) {
  const s = db.prepare('SELECT * FROM schools WHERE ministry_no=?').get(mno);
  const now = nowIso();
  if (f === 'phone') {
    db.prepare('INSERT INTO school_history (ministry_no,field,old_value,new_value,source,by_user,at) VALUES (?,?,?,?,?,?,?)')
      .run(mno, 'phone', s.phone_last ? '…' + s.phone_last : null, r.phone ? '…' + r.phone.slice(-3) : null, 'import', by, now);
    db.prepare('UPDATE schools SET phone_enc=?,phone_blind=?,phone_last=?,updated_at=? WHERE ministry_no=?')
      .run(sec.enc(r.phone), r.phone ? sec.blind(r.phone) : null, r.phone ? r.phone.slice(-3) : null, now, mno);
    return;
  }
  db.prepare('INSERT INTO school_history (ministry_no,field,old_value,new_value,source,by_user,at) VALUES (?,?,?,?,?,?,?)')
    .run(mno, f, s[f] == null ? null : String(s[f]), r[f] == null ? null : String(r[f]), 'import', by, now);
  db.prepare(`UPDATE schools SET ${f}=?, ${f === 'delivery_due' ? 'delivery_due_end=?,' : ''} updated_at=? WHERE ministry_no=?`)
    .run(...(f === 'delivery_due' ? [r[f], dueEnd(r[f]), now, mno] : [r[f], now, mno]));
}

module.exports = { HEADERS, FIELDS, LABEL, parse, stats, preview, setField };
