'use strict';
// يولّد قوالب الاستيراد (public/templates) وملف دفعة وهمية للاختبار (test/fixtures)
const fs = require('fs');
const path = require('path');
const ExcelJS = require('exceljs');
const V = require('../src/validate');
const I = require('../src/importer');

async function sheet(file, headers, rows, textCols = [], note) {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('البيانات', { views: [{ rightToLeft: true, state: 'frozen', ySplit: 1 }] });
  ws.addRow(headers);
  ws.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
  ws.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F5C4E' } };
  headers.forEach((h, i) => { ws.getColumn(i + 1).width = Math.max(14, h.length + 4); });
  textCols.forEach((c) => { ws.getColumn(c).numFmt = '@'; }); // نص حتى لا تضيع الأصفار أو تتحول لأرقام علمية
  rows.forEach((r) => ws.addRow(r));
  if (note) { const n = wb.addWorksheet('تعليمات', { views: [{ rightToLeft: true }] }); note.forEach((t) => n.addRow([t])); n.getColumn(1).width = 110; }
  await wb.xlsx.writeFile(file);
}

(async () => {
  const T = path.join(__dirname, '..', '..', 'github-site', 'annexed', 'templates');
  fs.mkdirSync(T, { recursive: true });
  await sheet(path.join(T, 'قالب-الطلاب.xlsx'), V.T.students, [], [2], [
    'صف لكل طالب. الاسم ثلاثياً على الأقل.', 'السجل المدني عشرة أرقام يبدأ بـ1 أو 2، ويُكتب نصاً (العمود منسّق نصاً).',
    'تُقبل الأرقام العربية والإنجليزية. لا تغيّر عناوين الأعمدة.', 'لا ترسل هذا الملف عبر واتساب أو البريد؛ ارفعه داخل المنصة فقط.']);
  await sheet(path.join(T, 'قالب-المعلمين.xlsx'), V.T.teachers, [], [], [
    'صف لكل مادة يدرّسها المعلم فعلياً في صف وشعبة. كرر اسم المعلم في صفوف مواده.',
    'النصاب الأسبوعي يُكتب بنفس القيمة في كل صفوف المعلم.', 'الدور في مساندة التعليم عن بعد مثل: إدارة الصف الملحق، الدعم التقني، لا يوجد.']);
  await sheet(path.join(T, 'قالب-مواد-العجز.xlsx'), V.T.deficits, [], [], [
    'مادة العجز: مادة لا يوجد لها معلم حالياً في المدرسة.', 'إن لم يوجد عجز فلا ترفع ملفاً فارغاً؛ استخدم إقرار «لا يوجد عجز» في المنصة.']);
  await sheet(path.join(T, 'قالب-المدارس.xlsx'), I.HEADERS, [], [2, 10], ['الترتيب إلزامي كما هو. الرقم الوزاري وجوال المدير نص. اترك الخلية فارغة إن لم تتوفر القيمة.']);

  // دفعة وهمية بنفس البنية: 32 مدرسة، 1154 طالباً، ومدرستان تشتركان في جوال (مثل ساحوت)
  const F = path.join(__dirname, '..', 'test', 'fixtures');
  fs.mkdirSync(F, { recursive: true });
  const rows = []; let st = 0;
  for (let i = 0; i < 32; i++) {
    const n = i === 31 ? 1154 - st : 20 + (i % 7) * 4; st += n;
    const phone = i === 3 ? '966500000002' : '9665000000' + String(i).padStart(2, '0');
    rows.push([i + 1, String(90000 + i), i === 2 ? 'ابتدائية تجريبية أ' : i === 3 ? 'متوسطة تجريبية أ' : 'مدرسة وهمية ' + (i + 1), ['حائل', 'تبوك', 'الجوف'][i % 3], i % 4 ? 'مدينة ' + i : null, 'حائل', n, n,
      'مدير وهمي رقم ' + (i + 1), phone, i < 6 ? 'شركة شحن وسيطة' : null, i < 6 ? new Date(Date.UTC(2026, 11, 13)) : '25/12/2026 – 04/01/2027 (مستهدف)', 26 + i / 10, 40 + i / 10, null]);
  }
  await sheet(path.join(F, 'fake-batch.xlsx'), I.HEADERS, rows, [2, 10]);
  console.log('templates + fixture ready');
})();
