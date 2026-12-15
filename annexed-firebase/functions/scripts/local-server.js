'use strict';
// تشغيل محلي للتجربة بتخزين على القرص بدل الحاوية: 
//   NODE_ENV=test LOCAL_DIR=/tmp/annexed DEMO=1 PORT=8099 ALLOWED_ORIGINS=http://localhost:8100 node scripts/local-server.js
const path = require('path');
const cfg = require('../src/config');
const dbmod = require('../src/db');
const { LocalStore } = require('../src/store');
const { createPersistence } = require('../src/persist');
const { bootstrap } = require('../src/bootstrap');
const { createApp } = require('../src/app');
(async () => {
  const store = new LocalStore(process.env.LOCAL_DIR || path.join(__dirname, '..', '.local-data'));
  const persistence = createPersistence({ store, dbmod, name: cfg.dbObject, bootstrap });
  await persistence.load();
  const db = dbmod.get();
  if (process.env.DEMO === '1' && !db.prepare('SELECT COUNT(*) c FROM schools').get().c) {
    await require('./demo-seed')(db);
    await store.write(cfg.dbObject, dbmod.serialize(), await store.generation(cfg.dbObject));
    await persistence.load();
  }
  createApp(dbmod.get(), { store, persistence }).listen(Number(process.env.PORT || 8099), () => console.log('local api ready'));
})();
