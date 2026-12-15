'use strict';
// تهيئة أولية آمنة وقابلة للتكرار: لا تُنشئ بيانات مدارس ولا حسابات حقيقية.
const { nowIso } = require('./util');

function bootstrap(db) {
  const has = (k) => db.prepare('SELECT 1 FROM settings WHERE key=?').get(k);
  const set = (k, v) => db.prepare('INSERT OR REPLACE INTO settings (key,value) VALUES (?,?)').run(k, JSON.stringify(v));
  if (!has('expected_counts')) set('expected_counts', { schools: 32, students: 1154, devices: 1154 });
  if (!has('activation_days')) set('activation_days', 14);
  if (!has('data_deadline')) set('data_deadline', ''); // تحدده الإدارة — لا يُستخدم موعد شحن الأجهزة

  // الدليل الرسمي منشور (الإصدار الرابع، أغسطس 2025)
  if (!db.prepare("SELECT 1 FROM documents WHERE kind='guide'").get()) {
    db.prepare("INSERT INTO documents (kind,version,title,url,origin,status,requires_reack,created_at,published_at) VALUES ('guide','الإصدار الرابع – أغسطس 2025','دليل النموذج التشغيلي للمدرسة المركزية – الإصدار الرابع، أغسطس 2025','https://mh4822sc73908-bit.github.io/github-site/docs/guides/operational-guide-v4.pdf','guide_summary','published',1,?,?)").run(nowIso(), nowIso());
  }
  // منهجية العمل الموجودة في الموقع ما زالت «بانتظار الاعتماد» وموجهة للمدارس الثلاث السابقة:
  // تُسجَّل مرشحةً مرتبطة دون نشر، فتظهر «بانتظار نشر المنهجية» ولا يُحتسب أي إقرار.
  if (!db.prepare("SELECT 1 FROM documents WHERE kind='methodology'").get()) {
    db.prepare("INSERT INTO documents (kind,version,title,url,origin,status,requires_reack,created_at) VALUES ('methodology','مسودة 1448هـ','وثيقة تنظيم العمل وتكامل المسؤوليات لتطبيق نموذج المدرسة المركزية (بانتظار الاعتماد)','https://mh4822sc73908-bit.github.io/markazia/markazia-approval.html','local','draft',1,?)").run(nowIso());
  }
}
module.exports = { bootstrap };
