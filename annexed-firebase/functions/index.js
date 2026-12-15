'use strict';
// نقطة التشغيل على Firebase Cloud Functions (الجيل الثاني)
const { onRequest } = require('firebase-functions/v2/https');
const { defineSecret } = require('firebase-functions/params');

const DATA_KEY = defineSecret('DATA_KEY');
const INDEX_KEY = defineSecret('INDEX_KEY');
// رمز WhatsApp Business Platform لرقم المدرسة (اكتب none إن لم يُستخدم الإرسال الآلي)
const WA_TOKEN = defineSecret('WA_TOKEN');
// رمز الإعداد الأولي لمرة واحدة (scripts/setup-remote.js). يتعطل تلقائياً بعد إنشاء مدير الموقع.
const SETUP_TOKEN = defineSecret('SETUP_TOKEN');
// الدوحة — أقرب منطقة متاحة. إن رُفض النشر في هذه المنطقة غيّرها هنا.
const REGION = 'me-central1';

let ready = null;
function init() {
  if (ready) return ready;
  const cfg = require('./src/config');
  cfg.dataKey(); cfg.indexKey(); // يتوقف إن لم تُضبط المفاتيح
  const dbmod = require('./src/db');
  const { GcsStore } = require('./src/store');
  const { createPersistence } = require('./src/persist');
  const { bootstrap } = require('./src/bootstrap');
  const { createApp } = require('./src/app');
  const store = new GcsStore(cfg.bucket());
  const persistence = createPersistence({ store, dbmod, name: cfg.dbObject, bootstrap });
  ready = createApp(dbmod.get(), { store, persistence });
  return ready;
}

exports.annexedApi = onRequest({
  region: REGION,
  secrets: [DATA_KEY, INDEX_KEY, WA_TOKEN, SETUP_TOKEN],
  memory: '512MiB',
  timeoutSeconds: 120,
  maxInstances: 2,
  concurrency: 40,
  invoker: 'public',
}, (req, res) => init()(req, res));
