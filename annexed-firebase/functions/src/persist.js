'use strict';
// حفظ قاعدة البيانات في التخزين الخاص بعد كل طلب يغيّرها، مع:
//  - تسلسل الطلبات داخل النسخة (طلب واحد في كل مرة)
//  - التحقق من رقم إصدار الملف قبل كل طلب وإعادة التحميل إن غيّرته نسخة أخرى
//  - كتابة مشروطة بالإصدار (لا تكتب نسختان فوق بعضهما)؛ عند التعارض تُلغى التغييرات ويُطلب إعادة المحاولة
// يُرسل الرد بعد نجاح الحفظ فقط، فلا يرى المستخدم «تم» لشيء لم يُحفظ.
function createPersistence({ store, dbmod, name, bootstrap }) {
  let gen = null, loaded = false, queue = Promise.resolve();

  async function load() {
    const r = await store.read(name);
    if (r) { dbmod.open(r.buf); gen = r.generation; }
    else { dbmod.open(); bootstrap(dbmod.get()); gen = await store.write(name, dbmod.serialize(), null); }
    loaded = true;
  }
  async function sync() {
    if (!loaded) return load();
    const g = await store.generation(name);
    if (g !== gen) await load();
  }
  async function persist() { gen = await store.write(name, dbmod.serialize(), gen); }

  function middleware(req, res, next) {
    queue = queue.then(() => new Promise((done) => {
      let finished = false;
      const finish = () => { if (!finished) { finished = true; done(); } };
      sync().then(() => {
        const before = dbmod.changes();
        const origEnd = res.end;
        res.end = function (...args) {
          res.end = origEnd;
          if (dbmod.changes() === before) { origEnd.apply(res, args); finish(); return res; }
          persist().then(() => { origEnd.apply(res, args); finish(); }, (e) => {
            console.error('[persist]', e.code || '', String(e.message || '').slice(0, 100));
            load().catch(() => { loaded = false; }).finally(() => {
              if (!res.headersSent) {
                const body = Buffer.from(JSON.stringify({ error: 'تعذّر حفظ التغيير بسبب تحديث متزامن. أعد المحاولة' }));
                res.statusCode = e.code === 'CONFLICT' ? 409 : 503;
                res.setHeader('Content-Type', 'application/json; charset=utf-8');
                res.setHeader('Content-Length', body.length);
                origEnd.call(res, body);
              } else origEnd.apply(res, args);
              finish();
            });
          });
          return res;
        };
        res.on('close', () => setImmediate(finish));
        next();
      }, (e) => {
        console.error('[sync]', String(e.message || '').slice(0, 100));
        res.status(503).json({ error: 'تعذّر الوصول إلى قاعدة البيانات. حاول بعد قليل' });
        finish();
      });
    }));
  }
  return { middleware, load };
}
module.exports = { createPersistence };
