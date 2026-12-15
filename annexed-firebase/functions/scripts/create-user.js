'use strict';
// إنشاء حساب إداري مباشرة في قاعدة البيانات الخاصة (من جهازك، مرة واحدة لكل حساب).
// يتطلب مفتاح حساب خدمة من Firebase (إعدادات المشروع ← حسابات الخدمة) — احذفه بعد الاستخدام.
//   set GOOGLE_APPLICATION_CREDENTIALS=D:\keys\masarat-key.json
//   set ANNEXED_BUCKET=masarat-markaziyah-annexed-private
//   node scripts/create-user.js admin site_admin "محمد هليل الشمري"
//   node scripts/create-user.js central central_principal "مدير المدرسة المركزية" حائل
const cfg = require('../src/config');
const dbmod = require('../src/db');
const sec = require('../src/sec');
const { GcsStore } = require('../src/store');
const { bootstrap } = require('../src/bootstrap');

const [username, role, name, central] = process.argv.slice(2);
if (!username || !['site_admin', 'central_principal', 'ops_staff', 'hr'].includes(role)) {
  console.error('الاستخدام: node scripts/create-user.js <اسم-المستخدم> <site_admin|central_principal|ops_staff|hr> "<الاسم>" [المدرسة المركزية]');
  process.exit(1);
}
(async () => {
  const store = new GcsStore(cfg.bucket());
  for (let attempt = 0; attempt < 3; attempt++) {
    const r = await store.read(cfg.dbObject);
    if (r) dbmod.open(r.buf); else { dbmod.open(); bootstrap(dbmod.get()); }
    const db = dbmod.get();
    if (db.prepare('SELECT 1 FROM users WHERE username=?').get(username.toLowerCase())) { console.error('اسم المستخدم موجود مسبقاً'); process.exit(1); }
    const temp = sec.token(9);
    db.prepare('INSERT INTO users (username,role,display_name,central_school,password_hash,must_change,created_at) VALUES (?,?,?,?,?,1,?)')
      .run(username.toLowerCase(), role, name || username, central || null, sec.hashPassword(temp), new Date().toISOString());
    try {
      await store.write(cfg.dbObject, dbmod.serialize(), r ? r.generation : null);
      console.log('أُنشئ الحساب «' + username + '». كلمة المرور المؤقتة (تظهر مرة واحدة ويجب تغييرها عند أول دخول): ' + temp);
      return;
    } catch (e) { if (e.code !== 'CONFLICT') throw e; }
  }
  console.error('تعذّر الحفظ بسبب تحديث متزامن. أعد المحاولة');
  process.exit(1);
})();
