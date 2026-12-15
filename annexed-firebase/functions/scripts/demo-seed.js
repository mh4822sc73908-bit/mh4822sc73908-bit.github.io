'use strict';
// قاعدة عرض ببيانات وهمية فقط (لا تُستخدم في التشغيل الفعلي)
// تُستدعى من scripts/local-server.js عند DEMO=1
const fs = require('fs');
const path = require('path');
const sec = require('../src/sec');
const I = require('../src/importer');
const S = require('../src/sections');

module.exports = async function seed(db) {
  const buf = fs.readFileSync(path.join(__dirname, '..', 'test', 'fixtures', 'fake-batch.xlsx'));
  const p = await I.parse(buf);
  const now = new Date().toISOString();
  for (const r of p.rows) {
    db.prepare(`INSERT OR IGNORE INTO schools (ministry_no,seq,name,region,city,central_school,students_expected,devices_allocated,principal_name,phone_enc,phone_blind,phone_last,delivery_method,delivery_due,delivery_due_end,lat,lon,batch_tag,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`)
      .run(r.ministry_no, r.seq, r.name, r.region, r.city, r.central_school, r.students_expected, r.devices_allocated, r.principal_name, sec.enc(r.phone), sec.blind(r.phone), r.phone.slice(-3), r.delivery_method, r.delivery_due, require('../src/util').dueEnd(r.delivery_due), r.lat, r.lon, 'الدفعة الجديدة – عرض وهمي', now, now);
    db.prepare('INSERT OR IGNORE INTO users (username,role,display_name,school_no,password_hash,initial_password_active,initial_expires,created_at) VALUES (?,?,?,?,?,1,?,?)').run(r.ministry_no, 'annexed_principal', r.principal_name, r.ministry_no, sec.hashPassword(r.ministry_no), new Date(Date.now() + 14 * 864e5).toISOString(), now);
  }
  const mk = (u, role, name) => db.prepare('INSERT OR IGNORE INTO users (username,role,display_name,central_school,password_hash,created_at) VALUES (?,?,?,?,?,?)').run(u, role, name, role === 'hr' || role === 'site_admin' ? null : 'حائل', sec.hashPassword('Demo-Pass-2026'), now);
  mk('demo.central', 'central_principal', 'مدير المركزية (وهمي)'); mk('demo.ops', 'ops_staff', 'موظف متابعة (وهمي)'); mk('demo.hr', 'hr', 'شؤون المعلمين (وهمي)'); mk('demo.admin', 'site_admin', 'مدير الموقع (وهمي)');
  // مدرسة متقدمة للعرض
  const m = '90005', staff = db.prepare("SELECT id FROM users WHERE username='demo.ops'").get().id;
  db.prepare("UPDATE users SET password_hash=?, initial_password_active=0 WHERE username=?").run(sec.hashPassword('Madrasa-90005x'), m);
  db.prepare('UPDATE schools SET first_login_at=?, card_confirmed_at=? WHERE ministry_no=?').run(now, now, m);
  db.prepare("INSERT INTO contact_log (school_no,staff_id,attempted_at,channel,result,created_at) VALUES (?,?,?,?,?,?)").run(m, staff, now, 'اتصال', 'success', now);
  db.prepare("INSERT INTO whatsapp_events (school_no,kind,by_user,source,at) VALUES (?,?,?,?,?)").run(m, 'confirmed_sent', staff, 'staff', now);
  const g = db.prepare("SELECT * FROM documents WHERE kind='guide'").get();
  db.prepare('INSERT INTO acknowledgements (school_no,doc_kind,doc_id,doc_version,principal_name,school_name,user_id,statement,at) VALUES (?,?,?,?,?,?,?,?,?)').run(m, 'guide', g.id, g.version, 'مدير وهمي', 'مدرسة وهمية 6', 0, S.ACK_TEXT.guide, now);
  const n = db.prepare('SELECT students_expected FROM schools WHERE ministry_no=?').get(m).students_expected;
  S.saveStudents(db, m, Array.from({ length: n }, (_, i) => ({ full_name: 'طالب وهمي رقم ' + i, civil_id: '1' + String(200000000 + i).slice(-9), grade: ['الرابع', 'الخامس', 'السادس'][i % 3], section: '1' })));
  S.putSection(db, m, 'students', { status: 'submitted', submitted_at: now });
  db.prepare("INSERT INTO device_batches (school_no,received_at,receiver,qty_received,qty_ok,qty_damaged,record_ref,created_at) VALUES (?,?,?,?,?,?,?,?)").run(m, '2026-12-14', 'مدير وهمي', 10, 9, 1, 'م-100', now);
  db.prepare("INSERT INTO followups (school_no,kind,details,owner,status,created_at) VALUES (?,?,?,?,?,?)").run(m, 'device_fault', 'جهاز تالف في دفعة 2026-12-14', 'التوريد', 'open', now);
  for (const x of ['90001', '90002', '90007']) db.prepare("INSERT INTO contact_log (school_no,staff_id,attempted_at,channel,result,followup_at,created_at) VALUES (?,?,?,?,?,?,?)").run(x, staff, now, 'اتصال', x === '90007' ? 'success' : 'no_answer', '2026-12-17', now);
  console.log('demo ready');
};
