'use strict';
// حساب الجاهزية على الخادم فقط: مجموع أوزان المراحل المكتملة
const DEFAULT_WEIGHTS = {
  contact: 5, whatsapp: 5, first_login: 10, guide_ack: 5, method_ack: 10, students: 15, teachers: 10,
  deficits: 10, hr: 10, devices: 10, equipment: 10,
};
const LABELS = {
  contact: 'نجاح التواصل مع الإدارة', whatsapp: 'تأكيد إرسال دعوة واتساب', first_login: 'أول دخول موثق وتأكيد بطاقة المدرسة',
  guide_ack: 'إقرار الدليل', method_ack: 'إقرار المنهجية', students: 'قبول بيانات الطلاب', teachers: 'قبول بيانات المعلمين',
  deficits: 'اكتمال إرسال حصر العجز أو إفادة عدمه', hr: 'تأكيد شؤون المعلمين لجميع البنود',
  devices: 'اكتمال استلام الأجهزة الصالحة وتوثيقها', equipment: 'اجتياز فحص التجهيزات والاتصال',
};
const OWNER = { done: 'مكتملة', school: 'مطلوب من المدرسة', admin: 'بانتظار الإدارة', hr: 'بانتظار شؤون المعلمين', supply: 'بانتظار التوريد' };
const EQUIPMENT_ITEMS = [
  ['internet', 'اتصال إنترنت'], ['display', 'جهاز عرض (شاشة تلفزيونية أو جهاز عرض)'], ['laptops', 'حاسوب محمول بكامل ملحقاته لكل طالب'],
  ['headsets', 'سماعة مع لاقط صوتي لكل طالب'], ['mics', 'الميكروفونات'], ['storage', 'صندوق لحفظ الأجهزة'], ['charging', 'شحن الأجهزة'],
  ['printer', 'طابعة'], ['scanner', 'ماسح ضوئي'], ['whiteboard', 'سبورة بيضاء'],
];

function weights(db) {
  const r = db.prepare("SELECT value FROM settings WHERE key='weights'").get();
  return r ? JSON.parse(r.value) : { ...DEFAULT_WEIGHTS };
}
function validateWeights(w) {
  const keys = Object.keys(DEFAULT_WEIGHTS);
  for (const k of keys) if (!Number.isInteger(w[k]) || w[k] < 0) return 'وزن «' + LABELS[k] + '» يجب أن يكون عدداً صحيحاً غير سالب';
  if (Object.keys(w).some((k) => !keys.includes(k))) return 'مرحلة غير معروفة';
  const sum = keys.reduce((a, k) => a + w[k], 0);
  return sum === 100 ? null : 'مجموع الأوزان ' + sum + ' ويجب أن يساوي 100';
}

function currentDoc(db, kind) {
  return db.prepare("SELECT * FROM documents WHERE kind=? AND status='published' ORDER BY published_at DESC, id DESC LIMIT 1").get(kind);
}
function ackFor(db, mno, doc) {
  if (!doc) return null;
  const a = db.prepare('SELECT * FROM acknowledgements WHERE school_no=? AND doc_id=? ORDER BY id DESC LIMIT 1').get(mno, doc.id);
  if (a || doc.requires_reack) return a;
  // تحديث لا يتطلب إعادة إقرار: يبقى آخر إقرار سابق للنوع نفسه سارياً
  return db.prepare('SELECT * FROM acknowledgements WHERE school_no=? AND doc_kind=? ORDER BY id DESC LIMIT 1').get(mno, doc.kind);
}
const section = (db, mno, s) => db.prepare('SELECT * FROM sections WHERE school_no=? AND section=?').get(mno, s) || { status: 'draft' };

function deviceSummary(db, s) {
  const b = db.prepare('SELECT COALESCE(SUM(qty_received),0) rec, COALESCE(SUM(qty_ok),0) ok, COALESCE(SUM(qty_damaged),0) dmg, COUNT(*) n, SUM(CASE WHEN record_ref IS NULL OR record_ref=\'\' THEN 1 ELSE 0 END) undocumented, MAX(received_at) last FROM device_batches WHERE school_no=?').get(s.ministry_no);
  const alloc = s.devices_allocated || 0;
  const remaining = Math.max(alloc - b.ok, 0);
  const openFault = db.prepare("SELECT COUNT(*) c FROM followups WHERE school_no=? AND kind='device_fault' AND status='open'").get(s.ministry_no).c;
  let status = 'لم تستلم';
  if (b.rec > 0 && b.ok === 0) status = 'استلام جزئي';
  if (b.ok > 0 && remaining > 0) status = 'استلام جزئي';
  if (alloc > 0 && remaining === 0) status = 'استلام كامل';
  return { allocated: alloc, received: b.rec, ok: b.ok, damaged: b.dmg, remaining, batches: b.n, undocumented: b.undocumented || 0, fault: openFault > 0, openFault, status, last: b.last };
}

function evaluate(db, s) {
  const w = weights(db), mno = s.ministry_no, st = [];
  const add = (key, state, extra) => st.push({ key, label: LABELS[key], weight: w[key], done: state === 'done', state, owner: OWNER[state], ...extra });

  const c = db.prepare("SELECT c.*, u.display_name staff FROM contact_log c LEFT JOIN users u ON u.id=c.staff_id WHERE c.school_no=? AND result='success' ORDER BY attempted_at LIMIT 1").get(mno);
  add('contact', c ? 'done' : 'admin', { at: c && c.attempted_at, by: c && c.staff, evidence: c ? 'سجل التواصل' : null, next: c ? null : 'سجّل محاولة تواصل ناجحة' });

  const wa = db.prepare("SELECT e.*, u.display_name who FROM whatsapp_events e LEFT JOIN users u ON u.id=e.by_user WHERE e.school_no=? AND kind IN ('confirmed_sent','provider_delivered') ORDER BY at LIMIT 1").get(mno);
  add('whatsapp', wa ? 'done' : 'admin', { at: wa && wa.at, by: wa && (wa.who || wa.source), evidence: wa ? (wa.kind === 'provider_delivered' ? 'إشعار خدمة الإرسال' : 'تأكيد الموظف') : null, next: wa ? null : 'عاين الدعوة وأكّد إرسالها' });

  const pendingCorr = db.prepare("SELECT COUNT(*) c FROM corrections WHERE school_no=? AND status='pending'").get(mno).c;
  const fl = s.first_login_at && s.card_confirmed_at;
  add('first_login', fl ? 'done' : (s.first_login_at && pendingCorr ? 'admin' : 'school'), { at: s.card_confirmed_at, by: s.principal_name, evidence: fl ? 'دخول موثق + تأكيد البطاقة' : null, next: fl ? null : (pendingCorr ? 'مراجعة طلب التصحيح' : s.first_login_at ? 'أكّد صحة بيانات البطاقة' : 'الدخول الأول والتحقق') });

  const g = currentDoc(db, 'guide'), ga = ackFor(db, mno, g);
  add('guide_ack', ga ? 'done' : (g ? 'school' : 'admin'), { at: ga && ga.at, by: ga && ga.principal_name, evidence: ga ? 'إقرار ' + ga.doc_version : null, next: ga ? null : g ? 'أقرّ بالاطلاع على الدليل' : 'انشر الدليل' });

  const m = currentDoc(db, 'methodology'), ma = ackFor(db, mno, m);
  add('method_ack', ma ? 'done' : (m ? 'school' : 'admin'), { at: ma && ma.at, by: ma && ma.principal_name, evidence: ma ? 'إقرار ' + ma.doc_version : null, next: ma ? null : m ? 'أقرّ بالاطلاع على المنهجية' : 'بانتظار نشر المنهجية' });

  for (const key of ['students', 'teachers']) {
    const x = section(db, mno, key);
    const state = x.status === 'accepted' ? 'done' : x.status === 'submitted' ? 'admin' : 'school';
    add(key, state, { at: x.reviewed_at || x.submitted_at, section_status: x.status, reason: x.return_reason, evidence: x.status === 'accepted' ? 'قبول الإدارة' : null,
      next: { accepted: null, submitted: 'مراجعة الإدارة', returned: 'صحّح وأعد الإرسال', draft: 'أكمل وأرسل' }[x.status] });
  }

  const d = section(db, mno, 'deficits');
  const dDone = d.status === 'submitted' || d.status === 'accepted';
  add('deficits', dDone ? 'done' : 'school', { at: d.submitted_at, section_status: d.status, reason: d.return_reason, evidence: dDone ? (JSON.parse(d.meta_json || '{}').no_deficit ? 'إفادة «لا يوجد عجز»' : 'حصر العجز') : null, next: dDone ? null : 'أرسل حصر العجز أو إفادة عدمه' });

  const items = db.prepare('SELECT status FROM hr_items WHERE school_no=? AND superseded=0').all(mno);
  let hs = 'school', hnext = 'أرسل الحصر أولاً';
  if (items.length && items.every((i) => i.status === 'confirmed')) { hs = 'done'; hnext = null; }
  else if (items.some((i) => i.status === 'returned')) { hs = 'school'; hnext = 'صحّح البنود المعادة'; }
  else if (items.some((i) => i.status === 'unconfirmed')) { hs = 'admin'; hnext = 'متابعة البنود غير المؤكدة'; }
  else if (items.length) { hs = 'hr'; hnext = 'مراجعة شؤون المعلمين'; }
  const lastHr = db.prepare('SELECT MAX(reviewed_at) m FROM hr_items WHERE school_no=? AND superseded=0').get(mno).m;
  add('hr', hs, { at: lastHr, counts: countBy(items), evidence: hs === 'done' ? 'قرارات المراجع ومرجع الرد' : null, next: hnext });

  const dv = deviceSummary(db, s);
  let ds;
  if (dv.allocated > 0 && dv.remaining === 0 && !dv.fault && dv.undocumented === 0) ds = 'done';
  else if (dv.allocated > 0 && dv.remaining === 0 && !dv.fault && dv.undocumented > 0) ds = 'school';
  else ds = 'supply';
  add('devices', ds, { at: dv.last, devices: dv, evidence: ds === 'done' ? 'محاضر الاستلام' : null, next: ds === 'done' ? null : ds === 'school' ? 'أرفق مرجع محضر الاستلام' : dv.fault ? 'معالجة العطل/التالف' : 'استكمال التوريد' });

  const eq = db.prepare('SELECT item,status FROM equipment WHERE school_no=?').all(mno);
  const allOk = EQUIPMENT_ITEMS.every(([k]) => (eq.find((e) => e.item === k) || {}).status === 'ok');
  const ct = db.prepare('SELECT * FROM connection_tests WHERE school_no=? ORDER BY id DESC LIMIT 1').get(mno);
  const ePass = allOk && ct && ct.result === 'pass';
  add('equipment', ePass ? 'done' : 'school', { at: ct && ct.at, evidence: ePass ? 'قائمة الفحص + اختبار اتصال ناجح' : null, next: ePass ? null : !allOk ? 'أكمل قائمة فحص التجهيزات' : 'نفّذ اختبار الاتصال التجريبي' });

  const percent = st.filter((x) => x.done).reduce((a, x) => a + x.weight, 0);
  const appr = db.prepare('SELECT * FROM approvals WHERE school_no=? ORDER BY id DESC LIMIT 1').get(mno);
  let readiness = 'قيد الاستكمال';
  if (percent === 100) readiness = appr && appr.status === 'approved' ? 'جاهزة للتشغيل' : 'مكتملة بانتظار اعتماد التشغيل';
  const nextStage = st.find((x) => x.state === 'school') || st.find((x) => !x.done);
  return { ministry_no: mno, percent, stages: st, readiness, approved: readiness === 'جاهزة للتشغيل', approval: appr || null, next: nextStage ? { key: nextStage.key, label: nextStage.label, owner: nextStage.owner, action: nextStage.next } : null, devices: dv };
}
function countBy(items) { const o = {}; items.forEach((i) => { o[i.status] = (o[i.status] || 0) + 1; }); return o; }

// عند تغيّر شرط جوهري: إن كانت المدرسة معتمدة ولم تعد 100٪ يُعاد فتح الاعتماد
function reconcileApproval(db, mno, audit) {
  const s = db.prepare('SELECT * FROM schools WHERE ministry_no=?').get(mno);
  if (!s) return;
  const appr = db.prepare('SELECT * FROM approvals WHERE school_no=? ORDER BY id DESC LIMIT 1').get(mno);
  if (!appr || appr.status !== 'approved') return;
  const p = evaluate(db, s);
  if (p.percent < 100) {
    const missing = p.stages.filter((x) => !x.done).map((x) => x.label).join('، ');
    db.prepare('INSERT INTO approvals (school_no,status,by_user,at,reason) VALUES (?,?,?,?,?)').run(mno, 'reopened', null, new Date().toISOString(), 'تغيّر شرط جوهري: ' + missing);
    audit && audit('approval.reopened', mno, { missing });
  }
}

module.exports = { DEFAULT_WEIGHTS, LABELS, OWNER, EQUIPMENT_ITEMS, weights, validateWeights, evaluate, currentDoc, deviceSummary, reconcileApproval };
