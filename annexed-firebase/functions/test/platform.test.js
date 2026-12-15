'use strict';
process.env.NODE_ENV = 'test';
const fs = require('fs');
const os = require('os');
const path = require('path');
const test = require('node:test');
const assert = require('node:assert/strict');

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'aops-'));
process.env.DATA_DIR = tmp;
const cfg = require('../src/config');
const dbmod = require('../src/db');
const db = dbmod.get();
const { LocalStore, Conflict } = require('../src/store');
const { createPersistence } = require('../src/persist');
const store = new LocalStore(path.join(tmp, 'bucket'));
const persistence = createPersistence({ store, dbmod, name: cfg.dbObject, bootstrap: require('../src/bootstrap').bootstrap });
const otp = require('../src/otp');
const sec = require('../src/sec');
const { createApp } = require('../src/app');
const ExcelJS = require('exceljs');

let base, server;
const FIX = fs.readFileSync(path.join(__dirname, 'fixtures', 'fake-batch.xlsx'));

function client() {
  let token = '';
  async function call(method, url, body, headers = {}) {
    const h = { origin: 'https://mh4822sc73908-bit.github.io', ...headers };
    if (token) h.authorization = 'Bearer ' + token;
    let payload = body;
    if (body && !Buffer.isBuffer(body)) { h['content-type'] = 'application/json'; payload = JSON.stringify(body); }
    const r = await fetch(base + url, { method, headers: h, body: payload });
    const ct = r.headers.get('content-type') || '';
    const data = ct.includes('json') ? await r.json() : ct.includes('sheet') ? Buffer.from(await r.arrayBuffer()) : await r.text();
    if (data && data.token) token = data.token;
    return { status: r.status, data, raw: JSON.stringify(data) };
  }
  return {
    get: (u) => call('GET', u), post: (u, b, hh) => call('POST', u, b, hh), put: (u, b) => call('PUT', u, b),
    async login(u, p) { return call('POST', '/api/auth/login', { username: u, password: p }); },
    raw: call,
  };
}
function staff(username, role, central) {
  const pw = 'Strong-Pass-123';
  db.prepare('INSERT INTO users (username,role,display_name,central_school,password_hash,must_change,created_at) VALUES (?,?,?,?,?,0,?)').run(username, role, 'موظف ' + username, central || null, sec.hashPassword(pw), new Date().toISOString());
  return pw;
}
async function activatePrincipal(mno) {
  const c = client();
  const r = await c.login(mno, mno);
  assert.equal(r.data.stage, 'otp');
  await c.post('/api/auth/otp/send');
  const code = otp.testOutbox.filter((x) => x.schoolName).pop().code;
  assert.equal((await c.post('/api/auth/otp/verify', { code })).status, 200);
  assert.equal((await c.post('/api/auth/password', { password: 'Madrasa-' + mno + 'x' })).status, 200);
  return c;
}

const admin = client(), central = client(), hr = client(), site = client();
const results = [];
test.after(() => { server.close(); fs.writeFileSync(path.join(__dirname, 'last-results.json'), JSON.stringify(results, null, 1)); });
const it = (name, fn) => test(name, async () => { try { await fn(); results.push({ name, ok: true }); } catch (e) { results.push({ name, ok: false, error: e.message }); throw e; } });

test.before(async () => {
  await persistence.load();
  server = createApp(db, { store, persistence }).listen(0);
  base = 'http://127.0.0.1:' + server.address().port;
  staff('ops1', 'ops_staff', 'حائل'); staff('central1', 'central_principal', 'حائل'); staff('hr1', 'hr'); staff('site1', 'site_admin');
  await admin.login('ops1', 'Strong-Pass-123'); await central.login('central1', 'Strong-Pass-123');
  await hr.login('hr1', 'Strong-Pass-123'); await site.login('site1', 'Strong-Pass-123');
});

let batchId;
it('الاستيراد: معاينة الفروقات تحسب 32 رقماً وزارياً و1154 طالباً و1154 جهازاً', async () => {
  const r = await central.post('/api/admin/import/preview', FIX, { 'content-type': 'application/octet-stream', 'x-filename': 'fake.xlsx' });
  assert.equal(r.status, 200, r.raw);
  assert.equal(r.data.stats.unique_ministry_numbers, 32);
  assert.equal(r.data.stats.students, 1154);
  assert.equal(r.data.stats.devices, 1154);
  assert.deepEqual(r.data.stats.shared_phone_groups, [['90002', '90003']]);
  assert.equal(r.data.preview.new.length, 32);
  assert.ok(!r.raw.includes('966500000002'), 'لا يظهر رقم الجوال كاملاً في المعاينة');
  batchId = r.data.batch_id;
  const a = await central.post('/api/admin/import/' + batchId + '/apply', { tag: 'الدفعة الجديدة – اختبار' });
  assert.equal(a.data.created, 32);
  assert.equal(db.prepare('SELECT COUNT(*) c FROM schools').get().c, 32);
  assert.equal(typeof db.prepare("SELECT ministry_no FROM schools WHERE ministry_no='90000'").get().ministry_no, 'string');
  assert.equal(db.prepare("SELECT city FROM schools WHERE ministry_no='90000'").get().city, null, 'الناقص يبقى فارغاً ويعرض «غير متوفر»');
});

it('منع تكرار الاستيراد لنفس الملف', async () => {
  const r = await central.post('/api/admin/import/preview', FIX, { 'content-type': 'application/octet-stream' });
  assert.ok(r.data.duplicate_of, 'المعاينة تنبّه للتكرار');
  assert.equal(r.data.preview.new.length, 0);
  const a = await central.post('/api/admin/import/' + r.data.batch_id + '/apply', { tag: 'تكرار' });
  assert.equal(a.status, 409);
});

let pA, pB;
it('عزل المدرستين ذواتي الجوال المشترك (90002 و90003)', async () => {
  pA = client(); pB = client();
  await pA.login('90002', '90002'); await pB.login('90003', '90003');
  assert.equal((await pA.get('/api/my/overview')).status, 403, 'لا بيانات قبل التحقق');
  await pA.post('/api/auth/otp/send'); const codeA = otp.testOutbox.at(-1).code;
  await pB.post('/api/auth/otp/send'); const codeB = otp.testOutbox.at(-1).code;
  assert.equal(otp.testOutbox.at(-1).phone, otp.testOutbox.at(-2).phone, 'نفس الجوال');
  if (codeA !== codeB) assert.equal((await pA.post('/api/auth/otp/verify', { code: codeB })).status, 400, 'رمز المدرسة الأخرى لا يفتح هذه المدرسة');
  assert.equal((await pA.post('/api/auth/otp/verify', { code: codeA })).status, 200);
  assert.equal((await pA.post('/api/auth/password', { password: '90002' })).status, 400, 'يُمنع الرقم الوزاري كلمة مرور');
  assert.equal((await pA.post('/api/auth/password', { password: 'Madrasa-90002x' })).status, 200);
  await pB.post('/api/auth/otp/verify', { code: codeB }); await pB.post('/api/auth/password', { password: 'Madrasa-90003x' });
  const oa = await pA.get('/api/my/overview'), ob = await pB.get('/api/my/overview');
  assert.equal(oa.data.school.ministry_no, '90002'); assert.equal(ob.data.school.ministry_no, '90003');
  assert.equal((await pA.get('/api/report/90003')).status, 403);
});

it('إلغاء الكلمة الأولية نهائياً بعد تعيين كلمة خاصة', async () => {
  const c = client();
  assert.equal((await c.login('90002', '90002')).status, 401);
  assert.equal((await c.login('90002', 'Madrasa-90002x')).data.stage, 'full');
});

it('رفض الوصول بتغيير الرابط أو الدور', async () => {
  assert.equal((await pA.get('/api/admin/schools/90003')).status, 403);
  assert.equal((await pA.get('/api/admin/dashboard')).status, 403);
  assert.equal((await pA.get('/api/hr/schools/90003')).status, 403);
  assert.equal((await hr.get('/api/admin/schools/90002')).status, 403);
  assert.equal((await site.post('/api/admin/schools/90002/contact', { result: 'success', attempted_at: '2026-12-15T09:00' })).status, 403);
  const other = await staffCentral('central2', 'تبوك');
  assert.equal((await other.get('/api/admin/schools/90002')).status, 403, 'مدير مركزية أخرى لا يرى مدارس غيره');
});
async function staffCentral(u, c) { staff(u, 'central_principal', c); const x = client(); await x.login(u, 'Strong-Pass-123'); return x; }

it('قفل الحساب بعد 5 محاولات خاطئة', async () => {
  const c = client();
  for (let i = 0; i < 5; i++) await c.login('90010', 'wrong');
  assert.equal((await c.login('90010', '90010')).status, 423);
});

it('التفعيل الفردي الموثق عند تعذر خدمة التحقق', async () => {
  cfg.otpProvider = 'none';
  const c = client();
  const r = await c.login('90011', '90011');
  assert.equal(r.data.otp_available, false);
  assert.equal((await c.post('/api/auth/otp/send')).status, 503);
  assert.equal((await central.post('/api/admin/schools/90011/activation', {})).status, 400, 'يلزم مرجع توثيق');
  const a = await central.post('/api/admin/schools/90011/activation', { reference: 'محضر مكالمة 15/12' });
  assert.ok(a.data.wa_link.startsWith('https://wa.me/966500000011?text='), 'الإرسال من واتساب المدرسة إلى الجوال المعتمد فقط');
  assert.ok(decodeURIComponent(a.data.wa_link).includes(a.data.code));
  assert.equal((await central.post('/api/admin/schools/90011/activation/sent', { confirm: true })).status, 200);
  assert.equal((await c.post('/api/auth/activation', { code: 'WRONG123' })).status, 400);
  assert.equal((await c.post('/api/auth/activation', { code: a.data.code })).status, 200);
  assert.equal((await c.post('/api/auth/activation', { code: a.data.code })).status, 403, 'الرمز لمرة واحدة');
  cfg.otpProvider = 'test';
});

it('سجل التواصل: عدم الرد لا يُحتسب تواصلاً ناجحاً', async () => {
  assert.equal((await admin.post('/api/admin/schools/90002/contact', { result: 'no_answer', attempted_at: '2026-12-15T09:00' })).status, 400, 'يلزم موعد متابعة');
  await admin.post('/api/admin/schools/90002/contact', { result: 'no_answer', attempted_at: '2026-12-15T09:00', followup_at: '2026-12-16' });
  let d = await admin.get('/api/admin/schools/90002');
  assert.equal(d.data.progress.stages.find((x) => x.key === 'contact').done, false);
  await admin.post('/api/admin/schools/90002/contact', { result: 'success', attempted_at: '2026-12-15T10:00', channel: 'اتصال' });
  d = await admin.get('/api/admin/schools/90002');
  assert.equal(d.data.progress.stages.find((x) => x.key === 'contact').done, true);
});

it('واتساب: فتح الرابط لا يثبت الإرسال، والموعد يُحذف إن لم يُحدد', async () => {
  const p = await admin.get('/api/admin/schools/90002/whatsapp');
  assert.ok(!p.data.text.includes('قبل'), 'لا عبارة موعد');
  assert.ok(!p.data.text.includes('2026-12-13') && !p.data.text.includes('13/12'), 'لا يُستخدم موعد شحن الأجهزة');
  assert.ok(p.data.link.startsWith('https://wa.me/966500000002'));
  await admin.post('/api/admin/schools/90002/whatsapp/opened', { sha: p.data.sha });
  let d = await admin.get('/api/admin/schools/90002');
  assert.equal(d.data.progress.stages.find((x) => x.key === 'whatsapp').done, false);
  await admin.post('/api/admin/schools/90002/whatsapp/confirm', { confirm: true, sha: p.data.sha });
  d = await admin.get('/api/admin/schools/90002');
  assert.equal(d.data.progress.stages.find((x) => x.key === 'whatsapp').done, true);
  await central.put('/api/admin/settings', { data_deadline: '1448/07/10هـ', platform_url: 'https://example.test/annexed', support_contact: 'جوال المدرسة 0536067250' });
  const p2 = await admin.get('/api/admin/schools/90002/whatsapp');
  assert.ok(p2.data.text.includes('قبل 1448/07/10هـ.'));
  const rem = await admin.get('/api/admin/schools/90002/whatsapp?kind=reminder');
  assert.ok(!rem.data.text.includes('مدير وهمي'), 'التذكير بلا بيانات شخصية');
});

it('بطاقة المدرسة وطلب التصحيح مع حفظ الأصل', async () => {
  const r = await pA.post('/api/my/card/correction', { field: 'city', requested_value: 'مدينة مصححة', reason: 'الاسم غير دقيق' });
  assert.equal(r.status, 200);
  assert.equal((await pA.post('/api/my/card/confirm')).status, 409, 'لا تأكيد مع طلب معلق');
  const d = await admin.get('/api/admin/schools/90002');
  await admin.post('/api/admin/corrections/' + d.data.corrections[0].id + '/resolve', { decision: 'apply', resolution: 'تم التحقق' });
  const h = db.prepare("SELECT * FROM school_history WHERE ministry_no='90002' AND field='city'").get();
  assert.equal(h.new_value, 'مدينة مصححة'); assert.equal(h.source, 'correction');
  assert.equal((await pA.post('/api/my/card/confirm')).status, 200);
});

it('الإقرار: المنهجية بانتظار النشر، وفتح الوثيقة لا يُحتسب إقراراً', async () => {
  let o = await pA.get('/api/my/overview');
  assert.equal(o.data.docs.methodology_pending, true);
  assert.equal((await pA.post('/api/my/ack', { kind: 'methodology', confirm: true })).status, 409);
  await pA.get('/docs/operational-guide-v4.pdf');
  o = await pA.get('/api/my/overview');
  assert.equal(o.data.progress.stages.find((x) => x.key === 'guide_ack').done, false, 'الفتح ليس إقراراً');
  assert.equal((await pA.post('/api/my/ack', { kind: 'guide', doc_id: o.data.docs.guide.id })).status, 400, 'لا إقرار دون علامة');
  assert.equal((await pA.post('/api/my/ack', { kind: 'guide', confirm: true, doc_id: o.data.docs.guide.id })).status, 200);
  const doc = await central.post('/api/admin/documents', { kind: 'methodology', version: '1.0', title: 'منهجية العمل المعتمدة', body: 'نص المنهجية المحلي' });
  assert.equal((await central.post('/api/admin/documents/' + doc.data.id + '/publish', {})).status, 400, 'يلزم مرجع اعتماد');
  await central.post('/api/admin/documents/' + doc.data.id + '/publish', { approval_ref: 'اعتماد المساعد 1448/1' });
  o = await pA.get('/api/my/overview');
  await pA.post('/api/my/ack', { kind: 'methodology', confirm: true, doc_id: o.data.docs.methodology.id });
  o = await pA.get('/api/my/overview');
  assert.equal(o.data.progress.stages.find((x) => x.key === 'method_ack').done, true);
  const ack = db.prepare("SELECT * FROM acknowledgements WHERE school_no='90002' AND doc_kind='methodology'").get();
  assert.equal(ack.doc_version, '1.0'); assert.ok(ack.principal_name && ack.school_name && ack.at);
});

it('تحديث وثيقة يتطلب إقراراً جديداً لها فقط مع الاحتفاظ بالسابق', async () => {
  const doc = await central.post('/api/admin/documents', { kind: 'methodology', version: '1.1', title: 'منهجية العمل', body: 'نص محدث' });
  await central.post('/api/admin/documents/' + doc.data.id + '/publish', { approval_ref: 'اعتماد 2', requires_reack: true });
  const o = await pA.get('/api/my/overview');
  assert.equal(o.data.progress.stages.find((x) => x.key === 'method_ack').done, false);
  assert.equal(o.data.progress.stages.find((x) => x.key === 'guide_ack').done, true, 'إقرار الدليل باقٍ');
  assert.equal(db.prepare("SELECT COUNT(*) c FROM acknowledgements WHERE school_no='90002' AND doc_kind='methodology'").get().c, 1, 'الإقرار السابق محفوظ');
  await pA.post('/api/my/ack', { kind: 'methodology', confirm: true, doc_id: o.data.docs.methodology.id });
});

const civil = (i) => '1' + String(100000000 + i).slice(-9);
function studentRows(n, start = 0) { return Array.from({ length: n }, (_, i) => ({ full_name: 'طالب وهمي ' + (start + i) + ' الاختبار', civil_id: civil(start + i), grade: 'الرابع', section: '1' })); }

it('الطلاب: أخطاء برقم الصف وتوحيد الأرقام وكشف التكرار', async () => {
  const bad = [{ _row: 2, full_name: 'اسم', civil_id: '123', grade: '', section: '1' }, { _row: 3, full_name: 'طالب تجريبي اول', civil_id: '١٠٠٠٠٠٠٠٠١', grade: 'الرابع', section: '1' }, { _row: 4, full_name: 'طالب تجريبي ثان', civil_id: '1000000001', grade: 'الرابع', section: '1' }];
  const v = await pA.post('/api/my/section/students/validate', { rows: bad });
  assert.ok(v.data.errors.some((e) => e.row === 2 && e.field === 'السجل المدني'));
  assert.ok(v.data.errors.some((e) => e.row === 4 && e.message.includes('مكرر')), 'الأرقام العربية تُوحّد فيُكشف التكرار');
  assert.equal((await pA.put('/api/my/section/students', { rows: bad })).status, 422);
});

it('الطلاب: فرق العدد يتطلب تفسيراً وموافقة الإدارة على العدد المصحح', async () => {
  const s = db.prepare("SELECT students_expected FROM schools WHERE ministry_no='90002'").get().students_expected;
  const r = await pA.put('/api/my/section/students', { rows: studentRows(s - 1) });
  assert.equal(r.status, 200, r.raw);
  assert.ok(!r.raw.includes(civil(0)), 'لا يعود السجل المدني كاملاً');
  assert.equal((await pA.post('/api/my/section/students/submit', {})).status, 422);
  assert.equal((await pA.post('/api/my/section/students/submit', { explanation: 'انتقل طالب إلى مدرسة أخرى' })).status, 200);
  assert.equal((await admin.post('/api/admin/schools/90002/sections/students/review', { decision: 'accept' })).status, 409);
  assert.equal((await admin.post('/api/admin/schools/90002/sections/students/review', { decision: 'accept', approved_count: s - 1 })).status, 200);
  const imp = await pB.put('/api/my/section/students', { rows: studentRows(1, 0) });
  assert.equal(imp.status, 422, 'السجل مسجل في مدرسة أخرى');
});

it('استيراد Excel للطلاب: معاينة وأخطاء برقم الصف قبل الحفظ', async () => {
  const wb = new ExcelJS.Workbook(); const ws = wb.addWorksheet('x');
  ws.addRow(['الاسم الكامل', 'السجل المدني', 'الصف', 'الشعبة']); ws.addRow(['طالب أول تجريبي', '2000000001', 'الخامس', '1']); ws.addRow(['طالب', '99', 'الخامس', '1']);
  const r = await pB.post('/api/my/import/students', Buffer.from(await wb.xlsx.writeBuffer()), { 'content-type': 'application/octet-stream' });
  assert.equal(r.status, 200); assert.equal(r.data.rows.length, 2);
  assert.ok(r.data.errors.every((e) => e.row === 3));
  assert.equal(db.prepare("SELECT COUNT(*) c FROM students WHERE school_no='90003'").get().c, 0, 'لا حفظ عند المعاينة');
});

const teachersRows = [
  { name: 'معلم وهمي أول الاختبار', specialty: 'لغة عربية', weekly_load: 24, remote_role: 'إدارة الصف الملحق', assignments: [{ subject: 'لغتي', grade: 'الرابع', section: '1', periods: 8 }, { subject: 'الرياضيات', grade: 'الرابع', section: '1', periods: 6 }] },
  { name: 'معلم وهمي ثان الاختبار', specialty: 'علوم', weekly_load: 20, remote_role: 'الدعم التقني', assignments: [{ subject: 'العلوم', grade: 'الرابع', section: '1', periods: 4 }] },
];
it('المعلمون ومواد العجز: تنبيه الإسناد المتعارض ورفض النموذج الفارغ', async () => {
  assert.equal((await pA.put('/api/my/section/teachers', { rows: teachersRows })).status, 200);
  assert.equal((await pA.post('/api/my/section/teachers/submit', {})).status, 422, 'يلزم تأكيد اكتمال الحصر');
  assert.equal((await pA.post('/api/my/section/teachers/submit', { complete_confirmed: true })).status, 200);
  await admin.post('/api/admin/schools/90002/sections/teachers/review', { decision: 'accept' });
  const dv = await pA.put('/api/my/section/deficits', { rows: [{ subject: 'العلوم', grade: 'الرابع', section: '1', weekly_periods: 4, beneficiaries: 10 }] });
  assert.ok(dv.data.warnings.some((w) => w.message.includes('إسناد متعارض')));
  await pA.put('/api/my/section/deficits', { rows: [] });
  assert.equal((await pA.post('/api/my/section/deficits/submit', {})).status, 422, 'الفارغ ليس مكتملاً');
  await pA.put('/api/my/section/deficits', { rows: [{ subject: 'الدراسات الإسلامية', grade: 'الرابع', section: '1', weekly_periods: 5, beneficiaries: 10 }, { subject: 'اللغة الإنجليزية', grade: 'الرابع', section: '1', weekly_periods: 3, beneficiaries: 10 }] });
  const s = await pA.post('/api/my/section/deficits/submit', {});
  assert.equal(s.data.hr.changed, 5, '3 إسنادات + 2 عجز');
});

it('شؤون المعلمين: يرى الإسناد والعجز فقط ويقرر مع السبب', async () => {
  const q = await hr.get('/api/hr/queue'); assert.ok(q.data.rows.find((r) => r.ministry_no === '90002'));
  const d = await hr.get('/api/hr/schools/90002');
  assert.ok(!d.raw.includes('طالب وهمي') && !d.raw.includes('966'), 'لا أسماء طلاب ولا جوالات');
  const item = d.data.items[0];
  assert.equal((await hr.post('/api/hr/items/' + item.id + '/decide', { status: 'unconfirmed' })).status, 400, 'يلزم السبب');
  assert.equal((await admin.post('/api/hr/items/' + item.id + '/decide', { status: 'confirmed' })).status, 403, 'المفوض يسجل الردود الخارجية فقط');
  assert.equal((await admin.post('/api/hr/items/' + item.id + '/decide', { status: 'confirmed', source: 'external', reference: 'خطاب 123' })).status, 400, 'يلزم مستند مرجعي');
  const pdf = await admin.post('/api/files', Buffer.from('%PDF-1.4 test'), { 'content-type': 'application/pdf', 'x-filename': 'reply.pdf', 'x-school': '90002' });
  assert.equal((await admin.post('/api/hr/items/' + item.id + '/decide', { status: 'confirmed', source: 'external', reference: 'خطاب 123', file_id: pdf.data.id })).status, 200);
  for (const x of d.data.items.slice(1)) await hr.post('/api/hr/items/' + x.id + '/decide', { status: 'confirmed', reference: 'مراجعة المنصة' });
  assert.equal(db.prepare("SELECT COUNT(*) c FROM teacher_assignments WHERE subject='الدراسات الإسلامية'").get().c, 0, 'لا إسناد تلقائي للعجز المبلغ عنه');
});

it('إعادة الحصر: تعديل مادة عجز واحدة يعيد البند المتأثر فقط للمراجعة', async () => {
  await pA.put('/api/my/section/deficits', { rows: [{ subject: 'الدراسات الإسلامية', grade: 'الرابع', section: '1', weekly_periods: 6, beneficiaries: 10 }, { subject: 'اللغة الإنجليزية', grade: 'الرابع', section: '1', weekly_periods: 3, beneficiaries: 10 }] });
  const s = await pA.post('/api/my/section/deficits/submit', {});
  assert.equal(s.data.hr.changed, 1);
  const live = db.prepare("SELECT status FROM hr_items WHERE school_no='90002' AND superseded=0").all().map((x) => x.status);
  assert.equal(live.filter((x) => x === 'pending').length, 1); assert.equal(live.filter((x) => x === 'confirmed').length, 4);
  assert.ok(db.prepare("SELECT COUNT(*) c FROM notifications WHERE audience='hr' AND school_no='90002'").get().c >= 1, 'إشعار شؤون المعلمين');
});

it('الأجهزة: الاستلام الجزئي دون ازدواج ومتابعة العطل', async () => {
  const s = db.prepare("SELECT devices_allocated FROM schools WHERE ministry_no='90002'").get().devices_allocated;
  assert.equal((await pA.post('/api/my/devices/batch', { received_at: '2026-12-14', receiver: 'المدير', qty_received: 10, qty_ok: 9, qty_damaged: 0 })).status, 400, 'المجموع لا يطابق');
  assert.equal((await pA.post('/api/my/devices/batch', { received_at: '2026-12-14', receiver: 'المدير', qty_received: 10, qty_ok: 9, qty_damaged: 1, record_ref: 'م-1' })).status, 200);
  assert.equal((await pA.post('/api/my/devices/batch', { received_at: '2026-12-14', receiver: 'المدير', qty_received: 10, qty_ok: 10, qty_damaged: 0, record_ref: 'م-1' })).status, 409, 'المحضر لا يُحتسب مرتين');
  let d = await pA.get('/api/my/devices');
  assert.equal(d.data.summary.status, 'استلام جزئي'); assert.equal(d.data.summary.remaining, s - 9);
  assert.ok(d.data.followups.some((f) => f.kind === 'device_fault' && f.status === 'open'));
  assert.equal((await pA.post('/api/my/devices/batch', { received_at: '2026-12-15', receiver: 'المدير', qty_received: s, qty_ok: s, qty_damaged: 0, record_ref: 'م-2' })).status, 409, 'لا يتجاوز السليم المخصص');
});

it('مثال الاختبار: كل شيء عدا تأكيد شؤون المعلمين والأجهزة = 80٪', async () => {
  const items = [];
  for (const it2 of ['internet', 'display', 'laptops', 'headsets', 'mics', 'storage', 'charging', 'printer', 'scanner', 'whiteboard']) items.push({ item: it2, status: 'ok' });
  await pA.put('/api/my/equipment', { items });
  assert.equal((await pA.post('/api/my/connection-test', { latency_ms: 80, mbps: 12, av_confirmed: true })).data.result, 'pass');
  const o = await pA.get('/api/my/overview');
  assert.equal(o.data.progress.percent, 80, JSON.stringify(o.data.progress.stages.filter((x) => !x.done).map((x) => x.key)));
  const rest = o.data.progress.stages.filter((x) => !x.done);
  assert.deepEqual(rest.map((x) => x.key).sort(), ['devices', 'hr']);
  assert.deepEqual(rest.map((x) => x.owner).sort(), ['بانتظار التوريد', 'بانتظار شؤون المعلمين'].sort(), 'لا يُنسب التأخر للمدرسة');
});

it('اعتماد التشغيل عند 100٪ وإعادة فتحه عند تغير شرط جوهري', async () => {
  const d = await hr.get('/api/hr/schools/90002');
  for (const x of d.data.items.filter((i) => i.status === 'pending')) await hr.post('/api/hr/items/' + x.id + '/decide', { status: 'confirmed' });
  const s = db.prepare("SELECT devices_allocated FROM schools WHERE ministry_no='90002'").get().devices_allocated;
  await pA.post('/api/my/devices/batch', { received_at: '2026-12-15', receiver: 'المدير', qty_received: s - 9, qty_ok: s - 9, qty_damaged: 0, record_ref: 'م-2' });
  let o = await pA.get('/api/my/overview');
  assert.equal(o.data.progress.percent, 90, 'العطل المفتوح يبقي الأجهزة غير مكتملة');
  const det = await admin.get('/api/admin/schools/90002');
  await admin.post('/api/admin/followups/' + det.data.devices.followups.find((f) => f.kind === 'device_fault').id + '/close', { note: 'استبدال' });
  o = await pA.get('/api/my/overview');
  assert.equal(o.data.progress.percent, 100); assert.equal(o.data.progress.readiness, 'مكتملة بانتظار اعتماد التشغيل');
  assert.equal((await admin.post('/api/admin/schools/90002/approve')).status, 403, 'الاعتماد لمدير المركزية');
  await central.post('/api/admin/schools/90002/approve');
  o = await pA.get('/api/my/overview'); assert.equal(o.data.progress.readiness, 'جاهزة للتشغيل');
  await pA.put('/api/my/section/teachers', { rows: teachersRows.slice(0, 1) });
  o = await pA.get('/api/my/overview');
  assert.ok(o.data.progress.percent < 100); assert.equal(o.data.progress.readiness, 'قيد الاستكمال');
  assert.equal(db.prepare("SELECT status FROM approvals WHERE school_no='90002' ORDER BY id DESC").get().status, 'reopened');
});

it('الأوزان قابلة للتعديل بشرط مجموع 100', async () => {
  const w = (await central.get('/api/admin/settings')).data.weights;
  assert.equal((await central.put('/api/admin/weights', { weights: { ...w, contact: 6 } })).status, 400);
  assert.equal((await central.put('/api/admin/weights', { weights: { ...w, contact: 6, whatsapp: 4 } })).status, 200);
  await central.put('/api/admin/weights', { weights: w });
});

it('اللوحة: البطاقات والمؤشران المستقلان والتصفية', async () => {
  const d = await admin.get('/api/admin/dashboard');
  assert.equal(d.data.cards.schools, 32);
  assert.ok(d.data.cards.not_contacted >= 31);
  assert.ok('batch_average' in d.data.indicators && 'approved_ratio' in d.data.indicators);
  const f = await admin.get('/api/admin/dashboard?q=90003'); assert.equal(f.data.rows.length, 1);
  const o = await admin.get('/api/admin/dashboard?owner=hr'); assert.ok(o.data.rows.every((r) => r.owners.includes('hr')));
});

it('السجلات المدنية: مخفية عدا آخر أربعة، والكشف للمفوض مع التسجيل، والتصدير خالٍ منها', async () => {
  const d = await admin.get('/api/admin/schools/90002');
  assert.ok(!d.raw.includes(civil(0)));
  assert.ok(d.data.students[0].civil_masked.endsWith(civil(0).slice(-4)) || d.data.students.some((x) => x.civil_last4));
  const sid = d.data.students[0].id;
  assert.equal((await admin.post('/api/admin/students/' + sid + '/reveal', { reason: 'مطابقة مع نظام نور' })).status, 403);
  const sd = await site.get('/api/admin/schools/90002'); assert.equal(sd.data.students.length, 0, 'مدير الموقع لا يرى السجلات افتراضياً');
  const uid = db.prepare("SELECT id FROM users WHERE username='ops1'").get().id;
  assert.equal((await site.put('/api/admin/users/' + db.prepare("SELECT id FROM users WHERE username='site1'").get().id, { can_reveal: true })).status, 403);
  await site.put('/api/admin/users/' + uid, { can_reveal: true });
  const r = await admin.post('/api/admin/students/' + sid + '/reveal', { reason: 'مطابقة مع نظام نور' });
  assert.equal(r.status, 200); assert.equal(r.data.civil_id.length, 10);
  assert.ok(db.prepare("SELECT 1 FROM audit_log WHERE action='civil.revealed'").get());
  const x = await admin.get('/api/admin/export.xlsx');
  const wb = new ExcelJS.Workbook(); await wb.xlsx.load(x.data);
  let txt = ''; wb.eachSheet((ws) => ws.eachRow((row) => { txt += JSON.stringify(row.values); }));
  assert.ok(!txt.includes(civil(0)) && !txt.includes('966500000002'));
  const raw = fs.readFileSync(path.join(tmp, 'bucket', 'private', 'annexed.sqlite')).toString('latin1');
  assert.ok(!raw.includes(civil(0)), 'السجل المدني مشفر في قاعدة البيانات');
});

it('تقرير A4 بتوقيت الرياض وخالٍ من البيانات الشخصية', async () => {
  const r = await pA.get('/api/report/90002');
  assert.equal(r.status, 200); assert.ok(r.data.includes('بتوقيت الرياض')); assert.ok(!r.data.includes('966500000002') && !r.data.includes(civil(0)));
});

it('إشعار خدمة الإرسال مرفوض دون توقيع صحيح', async () => {
  cfg.waWebhookSecret = 's3cret';
  const body = JSON.stringify({ ministry_no: '90004', status: 'delivered' });
  const bad = await fetch(base + '/api/hooks/whatsapp', { method: 'POST', headers: { 'content-type': 'application/json', 'x-signature': 'x' }, body });
  assert.equal(bad.status, 401);
  const sig = require('crypto').createHmac('sha256', 's3cret').update(body).digest('hex');
  const ok = await fetch(base + '/api/hooks/whatsapp', { method: 'POST', headers: { 'content-type': 'application/json', 'x-signature': sig }, body });
  assert.equal(ok.status, 200);
  cfg.waWebhookSecret = '';
});

it('إعادة الاستيراد لا تستبدل الإقرارات ولا بيانات المدارس السابقة', async () => {
  const wb = new ExcelJS.Workbook(); await wb.xlsx.load(FIX);
  const ws = wb.worksheets[0]; ws.getRow(4).getCell(3).value = 'اسم معدل في الملف'; ws.getRow(4).getCell(7).value = 99;
  const r = await central.post('/api/admin/import/preview', Buffer.from(await wb.xlsx.writeBuffer()), { 'content-type': 'application/octet-stream' });
  const ch = r.data.preview.changed.find((x) => x.ministry_no === '90002');
  assert.ok(ch.diffs.some((x) => x.field === 'name')); assert.ok(ch.diffs.some((x) => x.field === 'city'), 'التصحيح المعتمد يظهر فرقاً ولا يُستبدل');
  await central.post('/api/admin/import/' + r.data.batch_id + '/apply', { tag: 'تحديث', accept: [{ ministry_no: '90002', field: 'students_expected' }] });
  const s = db.prepare("SELECT name,city,students_expected,batch_tag FROM schools WHERE ministry_no='90002'").get();
  assert.notEqual(s.name, 'اسم معدل في الملف'); assert.equal(s.city, 'مدينة مصححة'); assert.equal(s.students_expected, 99);
  assert.equal(s.batch_tag, 'الدفعة الجديدة – اختبار', 'الوسم الأصلي للدفعة باقٍ');
  assert.ok(db.prepare("SELECT COUNT(*) c FROM acknowledgements WHERE school_no='90002'").get().c >= 3);
});

it('CORS: يُسمح لنطاق الموقع فقط', async () => {
  const ok = await fetch(base + '/api/auth/login', { method: 'OPTIONS', headers: { origin: 'https://mh4822sc73908-bit.github.io', 'access-control-request-method': 'POST' } });
  assert.equal(ok.status, 204); assert.equal(ok.headers.get('access-control-allow-origin'), 'https://mh4822sc73908-bit.github.io');
  const bad = await fetch(base + '/api/auth/login', { method: 'OPTIONS', headers: { origin: 'https://evil.example', 'access-control-request-method': 'POST' } });
  assert.equal(bad.status, 403);
  const r = await fetch(base + '/api/auth/me', { headers: { origin: 'https://evil.example' } });
  assert.equal(r.headers.get('access-control-allow-origin'), null);
});

it('الحفظ الدائم: كل تغيير يُكتب في التخزين الخاص ويُقرأ عند تشغيل جديد', async () => {
  const Database = require('better-sqlite3');
  const snap = await store.read(cfg.dbObject);
  const copy = new Database(snap.buf);
  assert.equal(copy.prepare('SELECT COUNT(*) c FROM schools').get().c, 32);
  assert.ok(copy.prepare("SELECT COUNT(*) c FROM acknowledgements WHERE school_no='90002'").get().c >= 3);
  copy.close();
});

it('تحديث من نسخة أخرى يُعاد تحميله قبل الطلب التالي', async () => {
  const Database = require('better-sqlite3');
  const snap = await store.read(cfg.dbObject);
  const other = new Database(snap.buf);
  other.prepare("UPDATE schools SET notes='تعديل من نسخة أخرى' WHERE ministry_no='90009'").run();
  await store.write(cfg.dbObject, other.serialize(), snap.generation); other.close();
  const d = await admin.get('/api/admin/schools/90009');
  assert.equal(d.data.school.notes, 'تعديل من نسخة أخرى');
});

it('التعارض في الكتابة يُلغي التغيير ويطلب إعادة المحاولة (لا حفظ صامت)', async () => {
  const orig = store.write.bind(store);
  store.write = async () => { store.write = orig; throw new Conflict(); };
  const r = await admin.post('/api/admin/schools/90012/contact', { result: 'success', attempted_at: '2026-12-15T11:00' });
  assert.equal(r.status, 409);
  assert.equal(db.prepare("SELECT COUNT(*) c FROM contact_log WHERE school_no='90012'").get().c, 0, 'أُلغي التغيير المحلي');
  const again = await admin.post('/api/admin/schools/90012/contact', { result: 'success', attempted_at: '2026-12-15T11:00' });
  assert.equal(again.status, 200);
});

it('رمز التحقق آلياً عبر واتساب المدرسة (WhatsApp Business Platform)', async () => {
  const realFetch = global.fetch; const calls = [];
  global.fetch = async (url, init) => {
    if (String(url).startsWith('https://graph.facebook.com/')) { calls.push({ url: String(url), body: JSON.parse(init.body), auth: init.headers.authorization }); return new Response('{"messages":[{"id":"wamid.x"}]}', { status: 200, headers: { 'content-type': 'application/json' } }); }
    return realFetch(url, init);
  };
  try {
    cfg.otpProvider = 'whatsapp_cloud'; cfg.waPhoneNumberId = '1234'; cfg.waTemplate = 'otp_ar'; process.env.WA_TOKEN = 'tok';
    const c = client();
    assert.equal((await c.login('90014', '90014')).data.otp_available, true);
    const s = await c.post('/api/auth/otp/send', {});
    assert.equal(s.status, 200); assert.ok(!s.raw.includes('966500000014'));
    const b = calls[0].body;
    assert.ok(calls[0].url.includes('/1234/messages')); assert.equal(calls[0].auth, 'Bearer tok');
    assert.equal(b.to, '966500000014'); assert.equal(b.type, 'template'); assert.equal(b.template.name, 'otp_ar');
    const code = b.template.components[0].parameters[0].text;
    assert.equal((await c.post('/api/auth/otp/verify', { code: code === '000000' ? '111111' : '000000' })).status, 400);
    assert.equal((await c.post('/api/auth/otp/verify', { code })).status, 200);
  } finally { global.fetch = realFetch; cfg.otpProvider = 'test'; cfg.waPhoneNumberId = ''; cfg.waTemplate = ''; delete process.env.WA_TOKEN; }
});

it('رمز التحقق عبر Firebase: الجوال لا يغادر الخادم ويجب أن يطابق المعتمد', async () => {
  const realFetch = global.fetch; const calls = [];
  let reply = '+966500000013';
  global.fetch = async (url, init) => {
    if (String(url).startsWith('https://identitytoolkit.googleapis.com/')) {
      calls.push({ url: String(url), body: JSON.parse(init.body) });
      const j = String(url).includes('sendVerificationCode') ? { sessionInfo: 'sess-1' } : { phoneNumber: reply, idToken: 'x' };
      return new Response(JSON.stringify(j), { status: 200, headers: { 'content-type': 'application/json' } });
    }
    return realFetch(url, init);
  };
  try {
    cfg.otpProvider = 'firebase'; cfg.firebaseApiKey = 'test-key';
    const c = client();
    const l = await c.login('90013', '90013');
    assert.equal(l.data.otp_available, true); assert.ok(!l.raw.includes('966500000013'));
    assert.equal((await c.post('/api/auth/otp/send', {})).status, 502, 'يلزم reCAPTCHA');
    const s = await c.post('/api/auth/otp/send', { recaptcha: 'rc-token' });
    assert.equal(s.status, 200); assert.ok(!s.raw.includes('966500000013'));
    assert.equal(calls[0].body.phoneNumber, '+966500000013', 'الخادم يرسل إلى الجوال المعتمد');
    reply = '+966511111111';
    assert.equal((await c.post('/api/auth/otp/verify', { code: '123456' })).status, 400, 'جوال آخر لا يُقبل');
    reply = '+966500000013';
    assert.equal((await c.post('/api/auth/otp/verify', { code: '123456' })).status, 200);
  } finally { global.fetch = realFetch; cfg.otpProvider = 'test'; cfg.firebaseApiKey = ''; }
});

it('لا تُرسل دعوات فعلية أثناء الاختبار', () => {
  assert.equal(db.prepare("SELECT COUNT(*) c FROM whatsapp_events WHERE source='provider' AND school_no<>'90004'").get().c, 0);
  assert.ok(otp.testOutbox.every((m) => m.phone.startsWith('9665000000')), 'رسائل التحقق إلى صندوق الاختبار وأرقام وهمية فقط');
});
