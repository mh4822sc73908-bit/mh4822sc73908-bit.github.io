'use strict';
// قاعدة SQLite تعمل في الذاكرة، وتُحفظ نسختها الدائمة في حاوية تخزين خاصة (انظر persist.js).
// يُصدَّر «مقبض» ثابت يُحوِّل إلى النسخة الحالية، فيمكن إعادة تحميلها دون أن تتقادم المراجع.
const Database = require('better-sqlite3');
const SCHEMA = require('./schema');

let cur = null;
const handle = new Proxy({}, {
  get(_, k) {
    if (!cur) throw new Error('قاعدة البيانات غير مفتوحة');
    const v = cur[k];
    return typeof v === 'function' ? v.bind(cur) : v;
  },
});

function prep(d) { d.pragma('foreign_keys = ON'); d.exec(SCHEMA); return d; }
// من ملف محلي (للتشغيل المحلي والاختبار) أو من محتوى ثنائي (من التخزين)
function open(fileOrBuffer) {
  if (cur) cur.close();
  cur = prep(new Database(fileOrBuffer || ':memory:'));
  return handle;
}
const serialize = () => cur.serialize();
const changes = () => cur.prepare('SELECT total_changes() c').get().c;
module.exports = { open, get: () => handle, serialize, changes };
