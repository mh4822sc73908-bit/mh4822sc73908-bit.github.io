'use strict';
// إنشاء أول حسابين (مدير الموقع ومدير المركزية) عبر الخادم المنشور، لمرة واحدة.
//   node scripts\setup-remote.js D:\keys\SETUP_TOKEN.txt
const fs = require('fs');
const API = 'https://me-central1-masarat-markaziyah.cloudfunctions.net/annexedApi';
const file = process.argv[2];
if (!file) { console.error('الاستخدام: node scripts\\setup-remote.js D:\\keys\\SETUP_TOKEN.txt'); process.exit(1); }
const token = fs.readFileSync(file, 'utf8').trim();
(async () => {
  const r = await fetch(API + '/api/setup', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ token, admin: { username: 'admin', name: 'محمد هليل الشمري' }, central: { username: 'central', name: 'مدير المدرسة المركزية', central_school: 'حائل' } }),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) { console.error('تعذّر الإعداد:', j.error || r.status); process.exit(1); }
  console.log('\nأُنشئ الحسابان. كلمات المرور المؤقتة تظهر الآن فقط — انسخها، وسيُطلب تغييرها عند أول دخول:\n');
  for (const u of j.users) console.log('  ' + u.username + '  (' + (u.role === 'site_admin' ? 'مدير الموقع' : 'مدير المدرسة المركزية') + ')  كلمة المرور المؤقتة: ' + u.temp_password);
  console.log('');
})();
