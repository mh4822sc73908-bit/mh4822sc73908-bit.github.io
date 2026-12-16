/* رحلة الالتزام والامتثال اليومي — Daily Compliance AI Agent
   صفحة خاصة بمدير المدرسة ومدير الموقع. البيانات تُحفظ في Firestore مشفّرة (AES-GCM) بمفتاح لا يصل إلا لهذين الحسابين،
   وكل حفظ نسخة جديدة لا تُعدّل ولا تُحذف (سجل تدقيق ونسخ احتياطي تلقائي). المرفقات تُحفظ مشفّرة وفي «المجلد الذكي». */
(function () {
  'use strict';
  var E = window.CMPE;
  /* استقبال بيانات «أداة الجلب من مدرستي» حتى قبل فتح الصفحة */
  window.__mkInbox = window.__mkInbox || [];
  window.addEventListener('message', function (ev) {
    var d = ev.data;
    if (!d || d.type !== 'mk-madrasati') return;
    var host = ''; try { host = new URL(ev.origin).hostname; } catch (e) { }
    if (!/(^|\.)madrasati\.sa$/.test(host)) return;
    try { ev.source.postMessage({ type: 'mk-ack' }, ev.origin); } catch (e) { }
    if (window.__mkInbox.some(function (x) { return x.at === d.at; })) return;
    window.__mkInbox.push({ at: d.at, title: String(d.title || '').slice(0, 200), url: String(d.url || '').slice(0, 300), tables: (d.tables || []).slice(0, 30) });
    if (window.COMPLIANCE && window.COMPLIANCE.inbox) window.COMPLIANCE.inbox();
  });

  var FB = { apiKey: 'AIzaSyBvvZ3itXIu0p-XuGellYVBY-VGjn3yAzU', authDomain: 'masarat-markaziyah.firebaseapp.com', projectId: 'masarat-markaziyah', storageBucket: 'masarat-markaziyah.firebasestorage.app', messagingSenderId: '1061511909502', appId: '1:1061511909502:web:a907f4410b00c54a84082f' };
  var COL = 'school_compliance', CHUNK = 560000, MAXCLOUD = 3 * 1024 * 1024;
  var BG = 'docs/compliance/';
  var TABS = [['home', 'الرئيسية'], ['today', 'رحلة اليوم'], ['agent', 'الوكيل الذكي'], ['evidence', 'الشواهد'], ['form', 'الاستمارة اليومية'], ['actions', 'الإجراءات التصحيحية'], ['recheck', 'إعادة التحقق'], ['reports', 'التقارير والإحصائيات'], ['archive', 'الأرشيف'], ['settings', 'الإعدادات والربط']];
  var DEF_SCHOOLS = [
    { id: 'central', name: 'مجمع حائل التعليمي للمدارس المركزية', keys: ['المركزية'] },
    { id: 'jubbah', name: 'مدرسة جبلة الابتدائية', keys: ['جبلة', 'جبله'] },
    { id: 'jubaili', name: 'مدرسة الجبيلي الابتدائية', keys: ['الجبيلي'] },
    { id: 'hadaq', name: 'مدرسة الحدق الابتدائية', keys: ['الحدق'] }
  ];
  var DEF_SCHED = [
    { id: 'create', t: '06:45', label: 'إنشاء سجل الالتزام اليومي', on: true },
    { id: 'p1', t: '08:25', label: 'بعد الحصة الأولى: جلب الحضور والغياب والتحقق من الإشعارات', on: true },
    { id: 'classes', t: '10:00', label: 'مراجعة تنفيذ الحصص والجدول', on: true },
    { id: 'rest', t: '12:00', label: 'جمع الشواهد المتبقية', on: true },
    { id: 'end', t: '12:55', label: 'نهاية الدوام: تحليل البنود وإعداد الاستمارة', on: true },
    { id: 'after', t: '13:30', label: 'بعد الدوام: عرض النواقص وإشعار المدير بالمراجعة', on: true }
  ];

  var S = null; /* الحالة */
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 8); }
  function now() { return Date.now(); }
  function fmtT(ms) { if (!ms) return '—'; var d = new Date(ms); return d.toLocaleTimeString('ar-SA-u-nu-latn', { hour: '2-digit', minute: '2-digit' }) + ' — ' + E.hijriStr(d); }
  function fmtD(id) { var d = E.fromIso(id); return E.DAYN[d.getDay()] + ' ' + E.hijriStr(d) + ' (' + d.toLocaleDateString('en-GB') + 'م)'; }
  function toast(m) { S && S.ctx.toast ? S.ctx.toast(m) : alert(m); }
  function me() { return S.ctx.SES ? S.ctx.SES.name : 'مدير الموقع'; }
  function isAdmin() { return S.role === 'admin'; }
  function today() { return E.iso(new Date()); }
  function redact(s) { return String(s || '').replace(/(\+?966|0)5\d{8}\b/g, '05••••••••').replace(/\b[12]\d{9}\b/g, '••••••••••'); }

  /* ================= التشفير ================= */
  function b64u8(s) { var b = atob(s), a = new Uint8Array(b.length); for (var i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return a; }
  function u8b64(a) { var s = ''; for (var i = 0; i < a.length; i += 0x8000) s += String.fromCharCode.apply(null, a.subarray(i, i + 0x8000)); return btoa(s); }
  function enc(obj) {
    var iv = crypto.getRandomValues(new Uint8Array(12));
    return crypto.subtle.encrypt({ name: 'AES-GCM', iv: iv }, S.key, new TextEncoder().encode(JSON.stringify(obj))).then(function (ct) { var o = new Uint8Array(12 + ct.byteLength); o.set(iv); o.set(new Uint8Array(ct), 12); return u8b64(o); });
  }
  function dec(b) { var a = b64u8(b); return crypto.subtle.decrypt({ name: 'AES-GCM', iv: a.subarray(0, 12) }, S.key, a.subarray(12)).then(function (pt) { return JSON.parse(new TextDecoder().decode(pt)); }); }

  /* ================= السحابة (Firestore، إلحاق فقط) ================= */
  function loadScript(src) { return new Promise(function (res, rej) { var x = document.createElement('script'); x.src = src; x.onload = res; x.onerror = rej; document.head.appendChild(x); }); }
  function cloud() {
    if (S.col) return Promise.resolve(S.col);
    var V = 'https://www.gstatic.com/firebasejs/10.12.2/';
    return (window.firebase && firebase.firestore ? Promise.resolve() : loadScript(V + 'firebase-app-compat.js').then(function () { return loadScript(V + 'firebase-firestore-compat.js'); }))
      .then(function () { var app = (firebase.apps || []).filter(function (a) { return a.name === 'school'; })[0] || firebase.initializeApp(FB, 'school'); S.col = app.firestore().collection(COL); return S.col; });
  }
  function ingest(snap, into) {
    var raw = snap.docs.map(function (d) { var x = d.data(); return { k: x.k, b: x.b, at: x.at && x.at.toMillis ? x.at.toMillis() : 0 }; });
    return Promise.all(raw.map(function (r) { return dec(r.b).then(function (v) { r.v = v; return r; }, function () { return null; }); })).then(function (L) {
      L.forEach(function (r) { if (!r || !r.k) return; var o = into[r.k]; if (!o || o.at <= r.at) into[r.k] = { at: r.at, v: r.v }; });
      return L.filter(Boolean).length;
    });
  }
  function loadAll() {
    S.cloudState = 'sync';
    return cloud().then(function (c) {
      var into = {};
      return Promise.all([c.where('k', '<', 'blob:').get(), c.where('k', '>', 'blob;').get()]).then(function (ss) { return ingest(ss[0], into).then(function () { return ingest(ss[1], into); }); }).then(function () { return into; });
    }).then(function (R) {
      S.days = {}; S.ev = {}; S.cor = {}; S.audit = []; S.srv = []; S.alertsSrv = [];
      Object.keys(R).forEach(function (k) {
        var v = R[k].v;
        if (k === 'settings') S.settings = fixSettings(v);
        else if (k.indexOf('day:') === 0) S.days[k.slice(4)] = fixDay(v, k.slice(4));
        else if (k.indexOf('ev:') === 0) S.ev[k.slice(3)] = v;
        else if (k.indexOf('cor:') === 0) S.cor[k.slice(4)] = v;
        else if (k.indexOf('audit:') === 0) S.audit.push(v);
        else if (k.indexOf('srv:') === 0) S.srv.push(Object.assign({ at: R[k].at }, v));
        else if (k.indexOf('alert:') === 0) S.alertsSrv.push(Object.assign({ at: R[k].at, k: k }, v));
      });
      if (!S.settings) S.settings = fixSettings({});
      S.audit.sort(function (a, b) { return b.at - a.at; });
      S.cloudState = 'ok'; S.lastSync = now(); S.syncErr = null;
      return flushQueue();
    }, function (e) { S.cloudState = 'fail'; S.syncErr = String(e && e.message || e); throw e; });
  }
  function put(k, obj) {
    return enc(obj).then(function (b) {
      return cloud().then(function (c) { return c.add({ k: k, b: b, at: firebase.firestore.FieldValue.serverTimestamp() }); })
        .then(function () { S.lastSync = now(); S.cloudState = 'ok'; S.syncErr = null; },
          function (e) { S.cloudState = 'fail'; S.syncErr = String(e && e.message || e); queue(k, b); throw e; });
    });
  }
  /* الحفظ غير المتزامن: يُحفظ مشفّرًا محليًا ويُعاد إرساله عند عودة الاتصال */
  function queue(k, b) { try { var q = JSON.parse(localStorage.getItem('mk-cmp-q') || '[]'); q.push({ k: k, b: b }); localStorage.setItem('mk-cmp-q', JSON.stringify(q.slice(-200))); } catch (e) { } }
  function flushQueue() {
    var q = []; try { q = JSON.parse(localStorage.getItem('mk-cmp-q') || '[]'); } catch (e) { }
    if (!q.length) return Promise.resolve();
    return cloud().then(function (c) { return Promise.all(q.map(function (x) { return c.add({ k: x.k, b: x.b, at: firebase.firestore.FieldValue.serverTimestamp() }); })); })
      .then(function () { localStorage.removeItem('mk-cmp-q'); audit('مزامنة', 'أُرسلت ' + q.length + ' عمليات محفوظة محليًا'); }, function () { });
  }
  function audit(act, detail, day) {
    var a = { at: now(), by: me(), role: S.role, act: act, detail: String(detail || '').slice(0, 400), day: day || null };
    S.audit.unshift(a);
    return put('audit:' + a.at + '-' + uid(), a).catch(function () { });
  }
  function saveDay(d, why) { d.upd = now(); d.updBy = me(); return put('day:' + d.id, d).then(function () { if (why) audit(why, '', d.id); }); }
  function saveEv(ev) { S.ev[ev.id] = ev; return put('ev:' + ev.id, ev); }
  function saveCor(c) { S.cor[c.id] = c; return put('cor:' + c.id, c); }
  function saveSettings(why) { return put('settings', S.settings).then(function () { audit('تعديل الإعدادات', why || ''); }); }

  /* المرفقات: مشفّرة على أجزاء */
  function putBlob(evid, buf) {
    var a = new Uint8Array(buf), n = Math.ceil(a.length / CHUNK), ps = [];
    for (var i = 0; i < n; i++) ps.push(put('blob:' + evid + ':' + i, { i: i, n: n, d: u8b64(a.subarray(i * CHUNK, (i + 1) * CHUNK)) }));
    return Promise.all(ps).then(function () { return n; });
  }
  function getBlob(ev) {
    return idb('files', 'get', ev.id).then(function (b) {
      if (b) return b;
      if (!ev.blob) return null;
      return cloud().then(function (c) { return c.where('k', '>=', 'blob:' + ev.id + ':').where('k', '<', 'blob:' + ev.id + ';').get(); }).then(function (snap) {
        var into = {}; return ingest(snap, into).then(function () {
          var parts = Object.keys(into).map(function (k) { return into[k].v; }).sort(function (x, y) { return x.i - y.i; });
          if (parts.length < ev.blob) return null;
          var blob = new Blob(parts.map(function (p) { return b64u8(p.d); }), { type: ev.mime || '' });
          idb('files', 'put', ev.id, blob); return blob;
        });
      });
    });
  }

  /* IndexedDB: نسخة محلية للمرفقات ومقبض المجلد الذكي */
  var IDBP = null;
  function idbOpen() { if (IDBP) return IDBP; IDBP = new Promise(function (res, rej) { var r = indexedDB.open('mk-compliance', 1); r.onupgradeneeded = function () { r.result.createObjectStore('files'); r.result.createObjectStore('meta'); }; r.onsuccess = function () { res(r.result); }; r.onerror = function () { rej(r.error); }; }); return IDBP; }
  function idb(store, op, key, val) {
    return idbOpen().then(function (db) { return new Promise(function (res, rej) { var tx = db.transaction(store, op === 'get' ? 'readonly' : 'readwrite'), s = tx.objectStore(store), r = op === 'get' ? s.get(key) : op === 'del' ? s.delete(key) : s.put(val, key); r.onsuccess = function () { res(r.result); }; r.onerror = function () { rej(r.error); }; }); }).catch(function () { return null; });
  }

  /* ================= النماذج ================= */
  function fixSettings(s) {
    s = s || {};
    var D = S.ctx.D || {};
    return {
      principal: s.principal || (D.school && D.school.principal) || 'طلال خليف الشمري',
      supervisor: s.supervisor || '', admin: s.admin || 'الإدارة العامة للتعليم بمنطقة حائل', ministryNo: s.ministryNo || '',
      schoolName: s.schoolName || 'مجمع حائل التعليمي للمدارس المركزية', stage: s.stage || 'الابتدائية',
      target: s.target || 90, days: s.days || [0, 1, 2, 3, 4], holidays: s.holidays || [],
      schools: s.schools && s.schools.length ? s.schools : DEF_SCHOOLS.slice(),
      sched: s.sched && s.sched.length ? s.sched : DEF_SCHED.map(function (x) { return Object.assign({}, x); }),
      folderName: s.folderName || 'شواهد الالتزام والامتثال اليومي',
      archiveCopy: s.archiveCopy !== false, notify: !!s.notify
    };
  }
  function studentsCount() { var D = S.ctx.D || {}; return (D.annexed || []).reduce(function (a, x) { return a + (+x.students || 0); }, 0); }
  function defVisit(id) { var st = S.settings, d = E.fromIso(id); return { date: E.hijriStr(d), admin: st.admin, ministryNo: st.ministryNo, school: st.schoolName, stage: st.stage, students: studentsCount(), supervisor: st.supervisor, principal: st.principal, type: 'follow', day: E.DAYN[d.getDay()] }; }
  function newDay(id) { return fixDay({ id: id, created: now(), createdBy: me(), status: 'draft', notes: '', actions: '', log: [], tasks: {} }, id); }
  function fixDay(d, id) {
    d.id = d.id || id; d.items = d.items || []; if (!d.visit) d.visit = defVisit(d.id); d.notes = d.notes || ''; d.actions = d.actions || '';
    for (var i = 0; i < 10; i++) { var x = d.items[i] = d.items[i] || {}; x.n = i + 1; x.checks = x.checks || {}; if (x.appr === undefined) x.appr = null; if (x.sug === undefined) x.sug = null; x.note = x.note || ''; x.action = x.action || ''; }
    d.log = d.log || []; d.tasks = d.tasks || {}; d.reopen = d.reopen || [];
    return d;
  }
  function day(id) { id = id || S.dayId; if (!S.days[id]) S.days[id] = newDay(id); return S.days[id]; }
  function dayEv(id) { return Object.keys(S.ev).map(function (k) { return S.ev[k]; }).filter(function (e) { return e.day === id && !e.removed; }); }
  /* البند المستبعد (لا ينطبق على المدرسة): لا يدخل في البسط ولا في المقام */
  function apl(d) { return d.items.filter(function (x) { return !x.excl; }); }
  function vOf(x) { return x.excl ? 'x' : x.appr != null ? x.appr : x.sug; }
  function result(d) {
    var A = apl(d), max = A.length * 2;
    var vals = A.map(function (x) { return x.appr; }), done = A.length > 0 && vals.every(function (v) { return v === 0 || v === 1 || v === 2; });
    var sum = vals.reduce(function (a, v) { return a + (v || 0); }, 0);
    var prov = A.map(function (x) { return x.appr != null ? x.appr : x.sug; }), pdone = prov.filter(function (v) { return v != null; }).length, psum = prov.reduce(function (a, v) { return a + (v || 0); }, 0);
    var pc = function (s) { return max ? Math.round(s / max * 1000) / 10 : 0; };
    return { done: done, total: done ? sum : null, pct: done ? pc(sum) : null, level: done ? E.level(sum / max * 100) : null, max: max, count: A.length, excl: d.items.length - A.length,
      approvedCount: vals.filter(function (v) { return v != null; }).length, provPct: pc(psum), provDone: pdone };
  }
  function evStats(d) {
    var evs = dayEv(d.id), complete = 0, missing = 0;
    apl(d).forEach(function (x) { var ok = evs.some(function (e) { return e.item === x.n && e.status !== 'dup' && e.status !== 'old'; }); if (ok) complete++; else missing++; });
    return { complete: complete, missing: missing, review: evs.filter(function (e) { return e.status === 'review'; }).length, total: evs.length };
  }
  function isSchoolDay(id) { var d = E.fromIso(id); return S.settings.days.indexOf(d.getDay()) > -1 && S.settings.holidays.indexOf(id) < 0; }
  function locked(d) { return d.status === 'approved'; }

  /* ================= الوكيل: معالجة الملفات ================= */
  function agentLog(msg, kind) { S.agentLog.unshift({ at: now(), msg: msg, kind: kind || 'i' }); S.agentLog = S.agentLog.slice(0, 120); var el = $('#cmAgentLog'); if (el) el.innerHTML = agentLogHTML(); }
  function agentLogHTML() { return S.agentLog.slice(0, 40).map(function (l) { return '<li class="lg-' + l.kind + '"><time>' + new Date(l.at).toLocaleTimeString('ar-SA-u-nu-latn', { hour: '2-digit', minute: '2-digit' }) + '</time>' + esc(l.msg) + '</li>'; }).join('') || '<li class="lg-i">لم يُنفّذ الوكيل أي مهمة في هذه الجلسة بعد.</li>'; }
  function setBusy(t) { S.busy = t; var b = $('#cmBusy'); if (b) { b.textContent = t || ''; b.hidden = !t; } }
  /* opts: {source, item, school, date, folderPath} */
  function processFiles(files, opts) {
    opts = opts || {}; var d = day(opts.date || S.dayId);
    if (locked(d)) { toast('الاستمارة معتمدة — أعد فتحها أولًا لإضافة شواهد'); return Promise.resolve([]); }
    var out = [];
    return files.reduce(function (p, f) { return p.then(function () { return one(f).then(function (r) { if (r) out = out.concat(r); }); }); }, Promise.resolve())
      .then(function () { setBusy(''); return analyzeDay(d, true); }).then(function () { return out; });
    function one(f) {
      var e = E.ext(f.name);
      if (e === 'zip') { agentLog('فك ضغط ' + f.name); return E.unzip(f).then(function (fs) { return fs.reduce(function (p, x) { return p.then(function (acc) { return one(x).then(function (r) { return acc.concat(r || []); }); }); }, Promise.resolve([])); }); }
      if (!/^(pdf|xlsx|xls|csv|docx|png|jpe?g|webp|txt)$/.test(e)) { agentLog('تخطّي ' + f.name + ': صيغة غير مدعومة', 'w'); return Promise.resolve(null); }
      setBusy('يقرأ: ' + f.name);
      return f.arrayBuffer().then(function (buf) {
        return E.sha256(buf).then(function (hash) {
          var dup = Object.keys(S.ev).map(function (k) { return S.ev[k]; }).filter(function (x) { return x.hash === hash && !x.removed; })[0];
          if (dup && dup.day === d.id) { agentLog('مكرر: ' + f.name + ' (موجود ضمن البند ' + dup.item + ')', 'w'); return null; }
          return E.extract(f, function (pc) { setBusy('قراءة ضوئية (OCR) ' + f.name + ' ' + pc + '%'); }).then(function (X) { return [X, null]; }, function (err) { return [{ text: '', kind: 'err' }, err]; }).then(function (pr) {
            var X = pr[0], parsed = X.sheets ? E.parseSheets(X.sheets) : null;
            if (pr[1]) agentLog('تعذّرت قراءة محتوى ' + f.name + ': ' + (pr[1].message || pr[1]) + ' — صُنّف من اسمه فقط', 'w');
            var tm = E.parseTeamsText(X.text); if (tm) { parsed = parsed || {}; parsed.teamsSummary = tm; }
            if (X.kind === 'pdf') { var mt = E.parseMadrasatiText(X.text); if (mt) { parsed = parsed || {}; Object.keys(mt).forEach(function (k) { parsed[k] = mt[k]; }); } }
            var cls = opts.item ? { item: opts.item, conf: 1 } : E.classify(f.name, X.text, parsed);
            var dates = E.findDates(f.name + ' ' + (X.text || '').slice(0, 30000));
            if (parsed && parsed.attendance) dates = Object.keys(parsed.attendance.days).concat(dates);
            var sch = opts.school ? [opts.school] : E.detectSchool(f.name, X.text, S.settings.schools);
            var ev = { id: uid(), day: d.id, item: cls.item, conf: cls.conf, alt: cls.second || null, school: sch[0] || '', schools: sch, source: opts.source || 'upload', name: f.name, ext: e, mime: f.type || '', size: f.size, hash: hash,
              docDates: dates.slice(0, 8), excerpt: redact((X.text || '').slice(0, 1800)), ocr: !!X.ocr, kind: X.kind, parsed: slimParsed(parsed), by: me(), at: now(), folderPath: opts.folderPath || '', mtime: f.lastModified || null,
              virtual: /teams|meeting|madrasati|مدرستي/i.test(f.name) || !!(parsed && (parsed.teams || parsed.teamsSummary)) };
            ev.status = statusOf(ev, d.id, dup);
            if (!ev.item) ev.status = 'review';
            S.ev[ev.id] = ev;
            idb('files', 'put', ev.id, new Blob([buf], { type: f.type || '' }));
            var up = f.size <= MAXCLOUD ? putBlob(ev.id, buf).then(function (n) { ev.blob = n; }, function () { ev.blob = 0; }) : Promise.resolve(ev.blob = 0);
            return up.then(function () { return archiveCopy(ev, f); }).then(function () { return saveEv(ev); }).then(function () {
              agentLog((ev.item ? 'صُنّف «' + f.name + '» ضمن البند ' + ev.item + ' (' + E.ITEMS[ev.item - 1].short + ') بدقة ' + Math.round(ev.conf * 100) + '%' : 'لم يُحدَّد بند «' + f.name + '» — يحتاج مراجعة يدوية') + (ev.status === 'old' ? ' — تاريخه لا يخص اليوم' : '') + (ev.status === 'review' ? ' — بانتظار المراجعة' : ''), ev.status === 'ok' ? 'ok' : 'w');
              audit('إضافة شاهد', f.name + ' ← البند ' + (ev.item || '؟'), d.id); return [ev];
            });
          });
        });
      });
    }
  }
  function slimParsed(P) {
    if (!P) return null; var o = {};
    if (P.attendance) { o.attendance = { days: {} }; Object.keys(P.attendance.days).forEach(function (k) { var x = P.attendance.days[k]; o.attendance.days[k] = { present: x.present, absent: x.absent, late: x.late, bySchool: x.bySchool, absentees: x.absentees.slice(0, 60), periods: x.periods, partial: x.partial, periodAbsences: x.periodAbsences, unexcused: x.unexcused, recorded: x.recorded, expected: x.expected }; }); }
    if (P.messages) o.messages = { list: P.messages.list.slice(0, 400).map(function (m) { return { date: m.date, absence: m.absence, to: m.to, channel: m.channel, time: m.time }; }) };
    if (P.prep) o.prep = P.prep; if (P.plans) o.plans = P.plans; if (P.timetables) o.timetables = P.timetables;
    if (P.homework) o.homework = P.homework;
    if (P.teams) o.teams = { participants: P.teams.participants, organizers: P.teams.organizers };
    if (P.teamsSummary) o.teamsSummary = P.teamsSummary;
    return o;
  }
  function statusOf(ev, dayId, dup) {
    if (dup) return 'dup';
    if (ev.conf < 0.45) return 'review';
    var it = ev.item; if (!it) return 'review';
    var ds = ev.docDates || []; if (!ds.length) return 'ok';
    if (ds.indexOf(dayId) > -1) return 'ok';
    var newest = ds.slice().sort().pop(), age = (E.fromIso(dayId) - E.fromIso(newest)) / 864e5;
    if (it === 1 || it === 2) return age === 0 ? 'ok' : 'old';
    if (it === 5 || it === 9) return age > 10 || age < -7 ? 'old' : 'ok';
    if (it === 3 || it === 6 || it === 7) return 'ok';
    return age > 200 ? 'old' : 'ok';
  }
  function reclassify(ev, item) {
    ev.item = item; ev.conf = 1; ev.status = statusOf(ev, ev.day, null); ev.manual = me();
    return saveEv(ev).then(function () { audit('إعادة تصنيف شاهد', ev.name + ' ← البند ' + item, ev.day); return analyzeDay(day(ev.day), true); });
  }

  /* المجلد الذكي (File System Access API) — يُفضّل اختيار مجلد داخل OneDrive المتزامن على الجهاز */
  function folderSupported() { return 'showDirectoryPicker' in window; }
  function connectFolder() {
    if (!folderSupported()) { toast('المتصفح لا يدعم المجلد الذكي — استخدم Chrome أو Edge على الحاسب'); return Promise.resolve(); }
    return window.showDirectoryPicker({ id: 'mk-compliance', mode: 'readwrite' }).then(function (h) {
      S.folder = h; return idb('meta', 'put', 'folder', h).then(function () { S.settings.folderName = h.name; audit('ربط المجلد الذكي', h.name); agentLog('رُبط المجلد الذكي: ' + h.name, 'ok'); return saveSettings('المجلد الذكي: ' + h.name).catch(function () { }); });
    }, function () { });
  }
  function folderPerm(ask) {
    if (!S.folder) return Promise.resolve(false);
    var o = { mode: 'readwrite' };
    return S.folder.queryPermission(o).then(function (p) { if (p === 'granted') return true; if (!ask) return false; return S.folder.requestPermission(o).then(function (q) { return q === 'granted'; }); }).catch(function () { return false; });
  }
  function scanFolder(ask) {
    return folderPerm(ask).then(function (ok) {
      if (!ok) { agentLog(S.folder ? 'المجلد الذكي يحتاج إذنًا — اضغط «جلب شواهد اليوم» للسماح' : 'المجلد الذكي غير مربوط بعد (الإعدادات والربط)', 'w'); return []; }
      var files = [], seen = {}; Object.keys(S.ev).forEach(function (k) { seen[S.ev[k].hash] = 1; });
      function walk(dir, path, depth) {
        var it = dir.values(), acc = [];
        function next() { return it.next().then(function (r) { if (r.done) return; var h = r.value; if (h.kind === 'directory') { if (h.name === 'الأرشيف' || h.name.charAt(0) === '.' || depth > 2) return next(); return walk(h, path + h.name + '/', depth + 1).then(next); } return h.getFile().then(function (f) { acc.push([f, path]); return next(); }); }); }
        return next().then(function () { files = files.concat(acc); });
      }
      return walk(S.folder, '', 0).then(function () {
        return Promise.all(files.map(function (fp) { return fp[0].arrayBuffer().then(E.sha256).then(function (h) { return seen[h] ? null : fp; }); }));
      }).then(function (L) {
        L = L.filter(Boolean);
        agentLog('فحص المجلد الذكي: ' + files.length + ' ملفات، الجديد منها ' + L.length, 'i');
        S.settings.lastFolderScan = now();
        return L.reduce(function (p, fp) { return p.then(function (acc) { return processFiles([fp[0]], { source: 'folder', folderPath: fp[1] }).then(function (r) { return acc.concat(r); }); }); }, Promise.resolve([]));
      });
    });
  }
  function archiveCopy(ev, f) { /* نسخة منظمة: الأرشيف/السنة/الشهر/اليوم/البند */
    if (!S.folder || !S.settings.archiveCopy || ev.source === 'folder' && !ev.item) return Promise.resolve();
    return folderPerm(false).then(function (ok) {
      if (!ok) return;
      var d = E.fromIso(ev.day), h = E.hijriParts(d) || { y: '', m: '' };
      var parts = ['الأرشيف', String(h.y) + 'هـ', 'شهر ' + h.m, ev.day, ev.item ? 'البند ' + (ev.item < 10 ? '0' : '') + ev.item + ' - ' + E.ITEMS[ev.item - 1].short : 'بانتظار التصنيف'];
      return parts.reduce(function (p, n) { return p.then(function (dir) { return dir.getDirectoryHandle(n.replace(/[\\/:*?"<>|]/g, '-'), { create: true }); }); }, Promise.resolve(S.folder))
        .then(function (dir) { return dir.getFileHandle(f.name, { create: true }); }).then(function (fh) { return fh.createWritable(); }).then(function (w) { return w.write(f).then(function () { return w.close(); }); })
        .then(function () { ev.archived = parts.join('/'); }, function () { });
    });
  }

  /* «أداة الجلب من مدرستي»: جداول الصفحة المفتوحة في جلسة المدير نفسه */
  function processInbox() {
    if (!S || !window.__mkInbox.length) return;
    var L = window.__mkInbox.splice(0);
    L.reduce(function (p, x) {
      return p.then(function () {
        var csv = x.tables.map(function (t) { return t.map(function (r) { return r.map(function (c) { return '"' + String(c).replace(/"/g, '""') + '"'; }).join(','); }).join('\n'); }).join('\n\n');
        var f = new File(['﻿' + csv], 'مدرستي - ' + (x.title || 'تقرير').replace(/[\\/:*?"<>|]/g, '-').slice(0, 60) + ' - ' + today() + '.csv', { type: 'text/csv' });
        agentLog('وصلت بيانات من مدرستي: ' + x.title, 'ok');
        return processFiles([f], { source: 'madrasati' });
      });
    }, Promise.resolve()).then(render);
  }

  /* ================= التحليل واقتراح الدرجات ================= */
  function analyzeDay(d, silent) {
    var evs = dayEv(d.id);
    d.items.forEach(function (x, i) {
      var r = E.suggest(i + 1, d, evs);
      x.ai = { score: r.score, conf: r.conf, reasons: r.reasons, missing: r.missing, blocks: r.blocks, at: now() };
      if (d.status !== 'approved') x.sug = r.score;
      if (!x.action && r.actions.length && r.score != null && r.score < 2) x.actionSug = r.actions[0];
    });
    d.analyzedAt = now();
    if (!silent) agentLog('حُلّلت البنود العشرة: ' + d.items.filter(function (x) { return x.sug != null; }).length + ' بنود لها درجة مقترحة', 'ok');
    return saveDay(d).catch(function () { }).then(function () { render(); });
  }
  function buildDraft(d) {
    d.items.forEach(function (x) { if (!x.note && x.ai) x.noteSug = (x.ai.reasons[0] || '') ; });
    if (!d.notes) d.notes = d.items.filter(function (x) { return x.ai && x.ai.missing.length; }).map(function (x) { return 'البند ' + x.n + ': ' + x.ai.missing[0]; }).join('\n');
    d.draftAt = now();
    return saveDay(d, 'إعداد مسودة الاستمارة').catch(function () { });
  }
  function approve(d) {
    var pend = d.items.filter(function (x) { return x.appr == null && !x.excl; });
    if (pend.length) { toast('لا يمكن الاعتماد: بنود بانتظار التقييم — ' + pend.map(function (x) { return x.n; }).join('، ')); return Promise.resolve(false); }
    d.status = 'approved'; d.approvedBy = me(); d.approvedAt = now();
    var r = result(d); d.final = { total: r.total, pct: r.pct, level: r.level.k };
    var ps = d.items.filter(function (x) { return !x.excl && x.appr != null && x.appr < 2; }).map(function (x) {
      var exist = Object.keys(S.cor).map(function (k) { return S.cor[k]; }).filter(function (c) { return c.day === d.id && c.item === x.n; })[0];
      if (exist) return null;
      return saveCor({ id: uid(), day: d.id, item: x.n, lv: x.appr, note: x.note || (x.ai && x.ai.reasons.join('؛ ')) || '', action: x.action || x.actionSug || E.actionFor(x.n, x.appr), owner: '', due: E.addDays(d.id, 7), newEv: [], re: null, reDate: '', closed: false, created: now(), by: me() });
    }).filter(Boolean);
    return Promise.all(ps).then(function () { return saveDay(d, 'اعتماد الاستمارة'); }).then(function () { toast('اعتُمدت الاستمارة — النسبة ' + r.pct + '%'); return true; });
  }
  function reopen(d) {
    var why = prompt('سبب إعادة فتح الاستمارة المعتمدة (يُسجَّل في سجل التدقيق):'); if (!why) return Promise.resolve();
    d.reopen.push({ by: me(), at: now(), reason: why, prev: d.final }); d.status = 'reopened';
    return saveDay(d, 'إعادة فتح الاستمارة: ' + why).then(render);
  }

  /* ================= الأوامر ================= */
  function runCommand(text, files) {
    var c = E.parseCommand(text), d = day(), ans = function (h) { chatAdd('agent', h); };
    chatAdd('me', esc(text) + (files && files.length ? '<small>📎 ' + files.map(function (f) { return esc(f.name); }).join('، ') + '</small>' : ''));
    if (!c.cmd && files && files.length) c = { cmd: 'add', item: E.itemFromText(text) };
    switch (c.cmd) {
      case 'fetch': return fetchAll(true).then(function () { var st = evStats(d); ans('جلبتُ شواهد اليوم من المصادر المتاحة. البنود المكتملة الشواهد: <b>' + st.complete + '</b> من 10، والناقصة: <b>' + st.missing + '</b>.' + srcNote()); });
      case 'attendance': return analyzeDay(d, true).then(function () { var a = attToday(d); ans(a ? 'سجل الحضور لليوم: حاضر <b>' + a.present + '</b>، غائب <b>' + a.absent + '</b>' + (a.absent ? ' — ' + Object.keys(a.bySchool).map(function (k) { return esc(k) + ': ' + a.bySchool[k]; }).join('، ') : '') + '.<br>مطابقة الرصد للواقع الفعلي تحتاج تأكيدك في بطاقة البند الأول.' : 'لا يوجد سجل حضور وغياب بتاريخ اليوم بين الشواهد. ارفع إحصائية الغياب من مدرستي أو استخدم أداة الجلب من مدرستي.'); });
      case 'match': return analyzeDay(d, true).then(function () { var ai = d.items[1].ai; ans('<b>مطابقة الغياب مع الإشعارات:</b><br>' + (ai.reasons.concat(ai.missing).map(esc).join('<br>') || 'لا توجد بيانات كافية.')); });
      case 'missing': return Promise.resolve(ans(missingHTML(d)));
      case 'analyzeMadrasati': case 'analyze':
        return (files && files.length ? processFiles(files, { source: 'upload' }) : analyzeDay(d)).then(function () { ans('اكتمل التحليل. ' + d.items.filter(function (x) { return x.sug != null; }).length + ' بنود لها درجة مقترحة، والبقية بانتظار شواهد أو تأكيدات.'); });
      case 'add':
        if (!files || !files.length) return Promise.resolve(ans('أرفق الملف أولًا بزر 📎 ثم اكتب الأمر، مثل: «أضف هذا التقرير ضمن شواهد تنفيذ الجدول الدراسي لمدرسة جبلة لهذا اليوم».'));
        var sch = c.school ? (S.settings.schools.filter(function (s) { return s.id === c.school; })[0] || {}).id : null;
        return processFiles(files, { source: 'command', item: c.item || null, school: sch, date: c.date && S.days[c.date] ? c.date : null }).then(function (r) { ans('حفظتُ ' + r.length + ' ملفات' + (c.item ? ' ضمن البند ' + c.item + ' (' + E.ITEMS[c.item - 1].short + ')' : ' وصنّفتها تلقائيًا') + (sch ? ' — ' + esc(schoolName(sch)) : '') + '، وسجّلتُ العملية.'); });
      case 'week': var ws = E.weekStart(S.dayId), L = Object.keys(S.ev).map(function (k) { return S.ev[k]; }).filter(function (e) { return !e.removed && e.day >= ws && e.day <= E.addDays(ws, 6); });
        return Promise.resolve(ans('شواهد الأسبوع الحالي: <b>' + L.length + '</b> شاهدًا.<br>' + E.ITEMS.map(function (it) { var n = L.filter(function (e) { return e.item === it.n; }).length; return 'البند ' + it.n + ': ' + n; }).join(' · ') + '<br><button class="cm-btn sm" data-act="zipweek">تنزيل شواهد الأسبوع ZIP</button>'));
      case 'blockers': var B = apl(d).filter(function (x) { var v = x.appr != null ? x.appr : x.sug; return v !== 2; });
        return Promise.resolve(ans(B.length ? 'البنود التي تمنع الوصول إلى 100%:<ul>' + B.map(function (x) { var v = x.appr != null ? x.appr : x.sug; return '<li><b>البند ' + x.n + '</b> — ' + esc(E.ITEMS[x.n - 1].short) + ': ' + E.scoreName(v) + (x.ai && x.ai.missing[0] ? ' (' + esc(x.ai.missing[0]) + ')' : '') + '</li>'; }).join('') + '</ul>' : 'كل البنود متحققة (2) — لا شيء يمنع 100%.'));
      case 'actions': apl(d).forEach(function (x) { var v = x.appr != null ? x.appr : x.sug; if (v != null && v < 2 && !x.action) x.action = E.actionFor(x.n, v); });
        return saveDay(d, 'اقتراح إجراءات تصحيحية').then(function () { var L2 = d.items.filter(function (x) { return x.action; }); ans(L2.length ? 'جهّزتُ الإجراءات التصحيحية (قابلة للتعديل في بطاقات البنود):<ul>' + L2.map(function (x) { return '<li><b>البند ' + x.n + ':</b> ' + esc(x.action) + '</li>'; }).join('') + '</ul>' : 'لا توجد بنود بدرجة أقل من 2 حتى الآن.'); });
      case 'form': return buildDraft(d).then(function () { ans('أعددتُ مسودة الاستمارة اليومية. راجع البنود واعتمدها، ثم افتح تبويب «الاستمارة اليومية» للمعاينة والطباعة.<br><button class="cm-btn sm" data-go="form">فتح الاستمارة</button>'); });
      case 'compare': var cw = weekAvg(E.weekStart(S.dayId)), pw = weekAvg(E.addDays(E.weekStart(S.dayId), -7));
        return Promise.resolve(ans(cw == null && pw == null ? 'لا توجد استمارات معتمدة كافية للمقارنة بعد.' : 'متوسط الالتزام هذا الأسبوع: <b>' + (cw == null ? '—' : cw + '%') + '</b> — الأسبوع الماضي: <b>' + (pw == null ? '—' : pw + '%') + '</b>' + (cw != null && pw != null ? ' (' + (cw >= pw ? '+' : '') + Math.round((cw - pw) * 10) / 10 + ')' : '') + '. المقارنة تعتمد الاستمارات المعتمدة فقط.'));
      case 'visitFile': return exportZip(d).then(function () { ans('جهّزتُ ملف الزيارة الإشرافية (الاستمارة + الشواهد مرتبة حسب البنود + سجل المتابعة) وبدأ التنزيل.'); }, function (e) { ans('تعذّر تجهيز الملف: ' + esc(e.message || e)); });
      case 'help': default:
        return Promise.resolve(ans((c.cmd ? '' : 'لم أفهم الأمر بدقة. ') + 'أستطيع تنفيذ: اجلب شواهد اليوم · تحقق من الحضور والغياب · طابق الغياب مع الإشعارات · اعرض الشواهد الناقصة · حلل تقارير مدرستي المرفقة · أضف هذا الملف شاهدًا للبند الخامس · استخرج شواهد الأسبوع · ما البنود التي تمنع 100%؟ · جهز الإجراءات التصحيحية · أنشئ الاستمارة اليومية · قارن بالأسبوع الماضي · جهز ملف الزيارة الإشرافية.<br><small>جلب البيانات من نظام نور غير متاح (نور غير متاح لمجمع حائل التعليمي للمدارس المركزية)، والجلب من مدرستي يتم عبر ملفات التقارير أو «أداة الجلب من مدرستي» داخل جلستك.</small>'));
    }
  }
  function srcNote() { return '<br><small>المصادر: المجلد الذكي ' + (S.folder ? '✓' : '✗ غير مربوط') + ' · أداة مدرستي ' + (S.inboxCount ? '✓' : '— لم تُستخدم اليوم') + ' · نور: غير متاح لمجمع حائل التعليمي للمدارس المركزية</small>'; }
  function attToday(d) { var a = null; dayEv(d.id).forEach(function (e) { if (e.parsed && e.parsed.attendance && e.parsed.attendance.days[d.id]) a = e.parsed.attendance.days[d.id]; }); return a; }
  function missingHTML(d) { var L = d.items.filter(function (x) { return x.ai && x.ai.missing.length; }); return L.length ? 'الشواهد الناقصة لهذا اليوم:<ul>' + L.map(function (x) { return '<li><b>البند ' + x.n + '</b>: ' + x.ai.missing.map(esc).join('؛ ') + '</li>'; }).join('') + '</ul>' : 'لا توجد نواقص مسجلة — شغّل التحليل أولًا إن لم تفعل.'; }
  function weekAvg(ws) { var L = Object.keys(S.days).filter(function (k) { return k >= ws && k <= E.addDays(ws, 6) && S.days[k].final; }).map(function (k) { return S.days[k].final.pct; }); return L.length ? Math.round(L.reduce(function (a, b) { return a + b; }, 0) / L.length * 10) / 10 : null; }
  function schoolName(id) { var s = S.settings.schools.filter(function (x) { return x.id === id; })[0]; return s ? s.name : (id || '—'); }
  function chatAdd(who, html) { S.chat.push({ who: who, html: html, at: now() }); var el = $('#cmChat'); if (el) { el.innerHTML = chatHTML(); el.scrollTop = el.scrollHeight; } }
  function chatHTML() { return S.chat.map(function (m) { return '<div class="msg ' + m.who + '">' + m.html + '</div>'; }).join(''); }

  /* الجلب الشامل */
  function fetchAll(ask) {
    var d = day(); setBusy('جلب الشواهد…'); agentLog('بدء جلب شواهد ' + fmtD(d.id));
    processInbox();
    return scanFolder(ask).then(function () { return analyzeDay(d); }).then(function () { setBusy(''); S.lastRun = now(); }, function (e) { setBusy(''); agentLog('تعذّر الجلب: ' + (e.message || e), 'e'); });
  }

  /* ================= الجدولة (داخل المتصفح + الخادم عبر GitHub Actions) ================= */
  function tick() {
    if (!S || !S.ready) return;
    var t = today(); if (!isSchoolDay(t)) return;
    var d = new Date(), hm = ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2), D = S.days[t];
    S.settings.sched.forEach(function (s) {
      if (!s.on || hm < s.t) return;
      D = D || (S.days[t] = newDay(t));
      if (D.tasks[s.id]) return;
      D.tasks[s.id] = { at: now(), by: 'المتصفح' };
      agentLog('مهمة مجدولة: ' + s.label, 'i');
      var p = Promise.resolve();
      if (s.id === 'create') p = saveDay(D, 'إنشاء سجل الالتزام اليومي (مجدول)');
      else if (s.id === 'p1' || s.id === 'rest' || s.id === 'classes') p = (S.dayId === t ? scanFolder(false) : Promise.resolve()).then(function () { return analyzeDay(D, true); });
      else if (s.id === 'end') p = analyzeDay(D, true).then(function () { return buildDraft(D); });
      else if (s.id === 'after') { p = saveDay(D); notifyPrincipal(D); }
      p.catch(function () { });
    });
  }
  function notifyPrincipal(D) {
    var st = evStats(D), msg = 'الاستمارة اليومية بانتظار مراجعتك — الشواهد الناقصة في ' + st.missing + ' بنود';
    if (S.settings.notify && 'Notification' in window && Notification.permission === 'granted') try { new Notification('رحلة الالتزام والامتثال اليومي', { body: msg, icon: 'assets/img/logo.jpg' }); } catch (e) { }
  }

  /* ================= التنبيهات ================= */
  function alerts() {
    var d = day(), L = [], st = evStats(d), t = today();
    if (S.cloudState === 'fail') L.push({ k: 'sync', lv: 'no', t: 'تعذّرت المزامنة مع قاعدة البيانات — العمليات محفوظة محليًا وستُرسل عند عودة الاتصال.', go: 'settings' });
    if (S.folder === null && S.ready) L.push({ k: 'folder', lv: 'wait', t: 'المجلد الذكي غير مربوط — اربطه لجلب التقارير اليومية تلقائيًا.', go: 'settings' });
    if (st.missing && isSchoolDay(d.id)) L.push({ k: 'miss', lv: 'part', t: 'توجد ' + st.missing + ' بنود بلا شواهد اليوم.', go: 'today' });
    if (st.review) L.push({ k: 'rev', lv: 'part', t: 'يوجد ' + st.review + ' شاهد بانتظار تأكيد التصنيف.', go: 'evidence' });
    var i9 = d.items[8]; if (!dayEv(d.id).some(function (e) { return e.item === 9; }) && d.items[8].appr == null && !d.items[8].excl) L.push({ k: 'i9', lv: 'part', t: 'لم يتم العثور على شاهد مشاركة الخطة الأسبوعية.', go: 'item-9' });
    var a = attToday(d); if (a && a.absent && !dayEv(d.id).some(function (e) { return e.parsed && e.parsed.messages; })) L.push({ k: 'i2', lv: 'no', t: 'توجد ' + a.absent + ' حالات غياب تحتاج إلى مطابقة مع إشعارات أولياء الأمور.', go: 'item-2' });
    if (d.items[3].ai && d.items[3].ai.reasons.some(function (r) { return /تعارض/.test(r); })) L.push({ k: 'i4', lv: 'part', t: 'يوجد تعارض بين الجدول المدرسي وتقارير الحصص.', go: 'item-4' });
    Object.keys(S.cor).map(function (k) { return S.cor[k]; }).filter(function (c) { return !c.closed && c.due; }).forEach(function (c) { var left = (E.fromIso(c.due) - E.fromIso(t)) / 864e5; if (left <= 2) L.push({ k: 'cor' + c.id, lv: left < 0 ? 'no' : 'part', t: (left < 0 ? 'تجاوز ' : 'اقترب ') + 'موعد الإجراء التصحيحي للبند ' + c.item + ' (' + c.due + ').', go: 'actions' }); });
    if (d.status !== 'approved' && d.items.every(function (x) { return x.appr != null || x.excl; }) && apl(d).length) L.push({ k: 'ready', lv: 'ok', t: 'الاستمارة اليومية جاهزة للاعتماد.', go: 'form' });
    S.alertsSrv.filter(function (x) { return x.day === t; }).forEach(function (x) { L.push({ k: x.k, lv: 'wait', t: x.text + ' (من الخادم)', go: 'today' }); });
    return L;
  }

  /* ================= العرض ================= */
  function ring(pct, size, label) {
    var r = 46, c = 2 * Math.PI * r, v = pct == null ? 0 : Math.max(0, Math.min(100, pct)), lv = pct == null ? 'wait' : E.level(pct).cls;
    return '<svg class="cm-ring lv-' + lv + '" viewBox="0 0 120 120" width="' + size + '" height="' + size + '" role="img" aria-label="نسبة الالتزام ' + (pct == null ? 'غير مكتملة' : pct + '%') + '"><circle cx="60" cy="60" r="' + r + '" class="bg"/><circle cx="60" cy="60" r="' + r + '" class="fg" stroke-dasharray="' + c + '" stroke-dashoffset="' + (c * (1 - v / 100)) + '"/>' +
      '<text x="60" y="58" class="v">' + (pct == null ? '—' : pct + '%') + '</text><text x="60" y="78" class="l">' + esc(label || '') + '</text></svg>';
  }
  function chip(v) { return '<span class="cm-chip s-' + E.scoreCls(v) + '">' + E.scoreName(v) + (v != null && v !== 'x' ? ' (' + v + ')' : '') + '</span>'; }
  function hdr() {
    var d = new Date(), st = S.settings;
    var agentOk = S.cloudState === 'ok', srvLast = S.srv.length ? S.srv.slice().sort(function (a, b) { return b.at - a.at; })[0] : null, al = alerts();
    return '<header class="cm-hdr"><div class="cm-id"><img src="assets/img/logo.jpg" alt="شعار مجمع حائل التعليمي للمدارس المركزية"><div><small>الإدارة العامة للتعليم بمنطقة حائل · مجمع حائل التعليمي للمدارس المركزية</small><h1>رحلة الالتزام والامتثال اليومي</h1><p>Daily Compliance AI Agent</p></div></div>' +
      '<div class="cm-meta"><div><span>مدير المدرسة</span><b id="cmPrin" title="اضغط للتعديل" tabindex="0" role="button">' + esc(st.principal) + ' ✎</b></div><div><span>اليوم</span><b>' + E.DAYN[d.getDay()] + ' ' + E.hijriStr(d) + '</b><small>' + d.toLocaleDateString('ar-SA-u-ca-gregory-nu-latn', { day: 'numeric', month: 'long', year: 'numeric' }) + 'م</small></div>' +
      '<div><span>وكيل الذكاء الاصطناعي</span><b class="st-' + (agentOk ? 'ok' : S.cloudState === 'fail' ? 'no' : 'wait') + '">● ' + (agentOk ? 'متصل ويعمل' : S.cloudState === 'fail' ? 'غير متزامن' : 'جارٍ الاتصال') + '</b><small>آخر مزامنة ناجحة: ' + fmtT(S.lastSync) + '</small></div>' +
      '<button class="cm-bell" data-go="alerts" aria-label="التنبيهات">🔔<i>' + (al.length || '') + '</i></button></div></header>';
  }
  function nav() { return '<nav class="cm-tabs" role="tablist">' + TABS.map(function (t) { return '<button role="tab" aria-selected="' + (S.tab === t[0]) + '" data-tab="' + t[0] + '">' + t[1] + '</button>'; }).join('') + '</nav>'; }
  function dayBar() {
    var d = day();
    return '<div class="cm-daybar"><label>يوم السجل <input type="date" id="cmDay" value="' + S.dayId + '"></label><span>' + fmtD(S.dayId) + '</span>' +
      (isSchoolDay(S.dayId) ? '' : '<span class="cm-chip s-wait">ليس يومًا دراسيًا حسب الإعدادات</span>') +
      '<span class="cm-chip s-' + (d.status === 'approved' ? 'ok' : 'wait') + '">' + (d.status === 'approved' ? 'معتمدة 🔒 — ' + esc(d.approvedBy || '') : d.status === 'reopened' ? 'أُعيد فتحها' : 'مسودة') + '</span>' +
      '<span id="cmBusy" class="cm-busy" ' + (S.busy ? '' : 'hidden') + '>' + esc(S.busy || '') + '</span></div>';
  }
  function render() {
    if (!S || !S.root || !document.body.contains(S.root)) return;
    var x = S.root.scrollTop;
    try { S.root.innerHTML = '<div class="cm">' + hdr() + nav() + dayBar() + '<main class="cm-body">' + (VIEWS[S.tab] || VIEWS.home)() + '</main></div>'; bind(); }
    catch (e) { console.error(e); S.root.innerHTML = '<div class="cm"><section class="cm-card"><h3>تعذّر عرض الصفحة</h3><p>' + esc(e && e.message || e) + '</p><button class="cm-btn" onclick="location.reload()">إعادة المحاولة</button></section></div>'; }
  }
  var VIEWS = {};
  VIEWS.home = function () {
    var d = day(), r = result(d), st = evStats(d), corOpen = Object.keys(S.cor).filter(function (k) { return !S.cor[k].closed; }).length;
    var pend = d.items.filter(function (x) { return x.appr == null && !x.excl; }).length;
    return '<section class="cm-hero"><div class="cm-steps">' +
      '<button class="cm-step" data-act="fetch"><b>①</b><span>جلب الشواهد وتحليلها</span><small>المجلد الذكي · تقارير مدرستي · المرفقات</small></button>' +
      '<button class="cm-step" data-go="today"><b>②</b><span>مراجعة النتائج واعتمادها</span><small>' + (r.count - pend) + ' من ' + r.count + ' بنود معتمدة' + (r.excl ? ' · ' + r.excl + ' مستبعدة' : '') + '</small></button>' +
      '<button class="cm-step" data-go="form"><b>③</b><span>طباعة الاستمارة وحفظها</span><small>' + (d.status === 'approved' ? 'جاهزة للطباعة' : 'تُطبع بعد الاعتماد أو كمسودة') + '</small></button></div>' +
      '<div class="cm-score">' + ring(r.pct, 190, r.done ? r.level.name : 'بانتظار اكتمال التقييم') + '<div><p>' + (r.done ? 'نسبة الالتزام المعتمدة لليوم' : 'لا تُحتسب النتيجة النهائية قبل اعتماد ' + (r.excl ? 'البنود المنطبقة (' + r.count + ')' : 'البنود العشرة') + '. النسبة المؤقتة وفق المقترح: <b>' + r.provPct + '%</b>') + '</p><p class="cm-target">المستهدف المدرسي: أعلى من ' + S.settings.target + '%</p></div></div></section>' +
      agentCard(true) +
      '<section class="cm-kpis">' + [['إجمالي بنود الالتزام' + (r.excl ? ' (المنطبقة)' : ''), r.count], ['الدرجة الكلية', r.max], ['الدرجة المحققة', r.total == null ? '—' : r.total], ['نسبة الالتزام', r.pct == null ? '—' : r.pct + '%'], ['الشواهد المكتملة', st.complete + ' / ' + r.count], ['الشواهد الناقصة', st.missing], ['الإجراءات التصحيحية', corOpen], ['البنود بانتظار المراجعة', pend]].map(function (k) { return '<div><b>' + k[1] + '</b><span>' + k[0] + '</span></div>'; }).join('') + '</section>' +
      '<p class="cm-note">نسبة اكتمال الشواهد (' + (r.count ? Math.round(st.complete / r.count * 100) : 0) + '%) منفصلة عن نسبة الالتزام الفعلية؛ وجود ملف لا يمنح الدرجة.</p>' +
      track(d) + '<section class="cm-grid2"><div class="cm-card"><h3>مستوى الالتزام — آخر 7 أيام دراسية</h3>' + chartDays(7) + '</div><div class="cm-card"><h3>التنبيهات</h3>' + alertsHTML() + '</div></section>';
  };
  function track(d) {
    return '<section class="cm-track" aria-label="مسار البنود العشرة">' + d.items.map(function (x) { var v = vOf(x); return '<button class="tk s-' + E.scoreCls(v) + (x.appr != null || x.excl ? ' appr' : '') + '" data-go="item-' + x.n + '" title="' + esc(E.ITEMS[x.n - 1].short) + ' — ' + E.scoreName(v) + (x.excl ? '' : x.appr != null ? ' (معتمد)' : x.sug != null ? ' (مقترح)' : '') + '"><b>' + x.n + '</b><span>' + esc(E.ITEMS[x.n - 1].short) + '</span></button>'; }).join('') + '</section>';
  }
  function agentCard(compact) {
    var B = [['start', '🤖 بدء رحلة الالتزام اليومية'], ['fetch', '🔄 جلب شواهد اليوم'], ['import', '📥 استيراد تقارير مدرستي'], ['bulk', '📂 رفع الشواهد دفعة واحدة'], ['analyze', '🔍 تحليل الشواهد'], ['missing', '⚠️ اكتشاف النواقص'], ['draft', '📝 إعداد الاستمارة اليومية'], ['approve', '✅ اعتماد التقرير'], ['print', '🖨️ طباعة الاستمارة']];
    return '<section class="cm-agent"><div class="cm-agent-h"><div class="cm-bot" aria-hidden="true"></div><div><h2>مساعد المدير الذكي للالتزام والامتثال</h2><p>يعمل داخل متصفحك على ملفات المدرسة دون إرسالها لأي خدمة خارجية، ويقترح ولا يعتمد — الاعتماد لمدير المدرسة.</p>' +
      '<small>آخر تشغيل: ' + fmtT(S.lastRun) + ' · آخر مهمة خادم: ' + (S.srv.length ? fmtT(Math.max.apply(null, S.srv.map(function (x) { return x.at; }))) : 'لم تُفعّل جدولة الخادم بعد') + '</small></div></div>' +
      '<div class="cm-agent-b">' + B.map(function (b) { return '<button class="cm-btn" data-act="' + b[0] + '">' + b[1] + '</button>'; }).join('') + '</div>' +
      (compact ? '' : '') + '<input type="file" id="cmFiles" multiple hidden accept=".pdf,.xlsx,.xls,.csv,.docx,.png,.jpg,.jpeg,.zip,.txt">' + '</section>';
  }
  function alertsHTML() { var L = alerts(); return L.length ? '<ul class="cm-alerts">' + L.map(function (a) { return '<li class="s-' + a.lv + '"><button data-go="' + a.go + '">' + esc(a.t) + '</button></li>'; }).join('') + '</ul>' : '<p class="cm-empty">لا توجد تنبيهات الآن.</p>'; }

  VIEWS.today = function () {
    var d = day(), evs = dayEv(d.id), L = locked(d);
    return track(d) + '<div class="cm-bar"><button class="cm-btn" data-act="fetch">🔄 جلب وتحليل</button><button class="cm-btn" data-act="acceptAll"' + (L ? ' disabled' : '') + '>قبول كل المقترحات المكتملة</button>' +
      (L ? '<button class="cm-btn warn" data-act="reopen">إعادة فتح موثّقة</button>' : '<button class="cm-btn pri" data-act="approve">✅ اعتماد التقرير</button>') + '</div>' +
      '<section class="cm-items">' + d.items.map(function (x) { return itemCard(d, x, evs.filter(function (e) { return e.item === x.n; }), L); }).join('') + '</section>' + visitBox(d, L);
  };
  function itemCard(d, x, evs, L) {
    var it = E.ITEMS[x.n - 1], ai = x.ai || { reasons: [], missing: [], blocks: [] }, ck = x.checks, dis = L ? ' disabled' : '';
    var checks = '';
    if (x.n === 1) checks = '<fieldset><legend>المطابقة مع الواقع الفعلي</legend><label><input type="radio" name="rl' + x.n + '" data-ck="reality" value="1"' + (ck.reality === true ? ' checked' : '') + dis + '> الرصد مطابق للواقع (تحقق المدير/الميسّر)</label><label><input type="radio" name="rl' + x.n + '" data-ck="reality" value="0"' + (ck.reality === false ? ' checked' : '') + dis + '> يوجد اختلاف</label></fieldset>';
    else if (it.sample) {
      var smp = ck.sample || []; checks = '<fieldset><legend>العينة العشوائية (' + it.sample + ' حالات' + (x.n !== 7 ? '، مسجلة قبل أسبوعين فأكثر' : '') + ') — بدون أسماء</legend><div class="cm-sample">';
      for (var i = 0; i < it.sample; i++) { var s = smp[i] || {}; checks += '<div><span>' + (i + 1) + '</span><input data-smp="' + i + '" data-f="ref" placeholder="مرجع الحالة/التاريخ" value="' + esc(s.ref || '') + '"' + dis + '><select data-smp="' + i + '" data-f="ok"' + dis + '><option value="">—</option><option value="1"' + (s.ok === true ? ' selected' : '') + '>مستوفية</option><option value="0"' + (s.ok === false ? ' selected' : '') + '>غير مستوفية</option></select></div>'; }
      checks += '</div>' + (x.n === 7 ? '<label><input type="checkbox" data-ck="unrecorded"' + (ck.unrecorded ? ' checked' : '') + dis + '> ثبتت مخالفات زي غير مرصودة في النظام</label>' : '') + '</fieldset>';
    } else if (x.n !== 2) {
      checks = '<fieldset><legend>الشواهد المطلوبة (يؤكدها المدير بعد المعاينة)</legend>' + it.need.map(function (n, i) { return '<label><input type="checkbox" data-have="' + i + '"' + ((ck.have || {})[i] ? ' checked' : '') + dis + '> ' + esc(n) + '</label>'; }).join('') +
        '<label class="cm-row"><span>التنفيذ الفعلي:</span><select data-ck="exec"' + dis + '><option value="">—</option><option value="1"' + (ck.exec === true ? ' selected' : '') + '>مُنفَّذ</option><option value="0"' + (ck.exec === false ? ' selected' : '') + '>غير مُنفَّذ</option></select></label><input data-ck="issue" placeholder="ملاحظة محدودة (تعارض، تأخر، نقص توثيق…) تجعل البند جزئيًا" value="' + esc(ck.issue || '') + '"' + dis + '></fieldset>';
    }
    var v = vOf(x);
    return '<article class="cm-item s-' + E.scoreCls(v) + (x.excl ? ' is-ex' : '') + '" id="item-' + x.n + '"><header><b class="n">' + x.n + '</b><div><h3>' + esc(it.short) + '</h3><p>' + esc(it.text) + '</p></div>' + chip(v) + '</header>' +
      '<details><summary>كيف يتحقق البند والشواهد المطلوبة وسلّم التقدير</summary><p><b>كيف يتحقق:</b> ' + esc(it.how) + '</p><p><b>يبحث الوكيل عن:</b> ' + esc(it.seek) + '</p><ul>' + it.need.map(function (n) { return '<li>' + esc(n) + '</li>'; }).join('') + '</ul><p class="cm-sup">' + esc(it.sup) + '</p>' +
      '<div class="cm-rub"><div class="s-ok"><b>متحقق (2)</b>' + esc(it.r2).replace(/\n/g, '<br>') + '</div><div class="s-part"><b>متحقق جزئيًا (1)</b>' + esc(it.r1).replace(/\n/g, '<br>') + '</div><div class="s-no"><b>غير متحقق (0)</b>' + esc(it.r0).replace(/\n/g, '<br>') + '</div></div>' + (it.field ? '<p class="cm-note">بند ميداني: يُستورد شاهده من المدرسة الملحقة مع تحديد الجهة المسؤولة عن التنفيذ.</p>' : '') + '</details>' +
      '<div class="cm-ev"><h4>الشواهد التي تم جمعها (' + evs.length + ')</h4>' + (evs.length ? '<ul>' + evs.map(function (e) { return '<li class="es-' + e.status + '"><span>' + esc(e.name) + '</span><small>' + srcName(e.source) + ' · ' + esc(schoolName(e.school)) + ' · ' + fmtT(e.at) + ' · ' + statusName(e.status) + '</small><button class="lnk" data-prev="' + e.id + '">معاينة</button></li>'; }).join('') + '</ul>' : '<p class="cm-empty">لم يُجمع شاهد بعد — ' + (ai.missing[0] ? esc(ai.missing[0]) : 'ارفع الشاهد أو اجلبه') + '</p>') + '</div>' +
      checks +
      '<div class="cm-ai"><h4>نتيجة تحليل الوكيل</h4>' + (x.ai ? '<p>الدرجة المقترحة: ' + chip(x.sug) + (ai.conf ? ' <small>ثقة ' + Math.round(ai.conf * 100) + '%</small>' : '') + '</p>' + (ai.reasons.length ? '<p><b>المبررات:</b> ' + ai.reasons.map(esc).join('؛ ') + '</p>' : '') + (ai.missing.length ? '<p class="t-part"><b>ينقص:</b> ' + ai.missing.map(esc).join('؛ ') + '</p>' : '') + (ai.blocks.length ? '<p class="t-no">' + ai.blocks.map(esc).join('<br>') + '</p>' : '') : '<p class="cm-empty">لم يُحلَّل بعد.</p>') + '</div>' +
      '<div class="cm-appr"><span>الدرجة المعتمدة:</span>' + [2, 1, 0].map(function (s) { var no = it.noPartial && s === 1; return '<label class="s-' + E.scoreCls(s) + (no ? ' off' : '') + '"><input type="radio" name="ap' + x.n + '" data-appr="' + s + '"' + (x.appr === s ? ' checked' : '') + (no || L ? ' disabled' : '') + '> ' + E.scoreName(s) + ' (' + s + ')' + (no ? ' — لا يوجد مستوى جزئي' : '') + '</label>'; }).join('') +
      '<label class="s-ex" title="البند لا ينطبق على المدرسة؛ لا يدخل في الدرجة الكلية ولا في نسبة الالتزام"><input type="radio" name="ap' + x.n + '" data-excl="1"' + (x.excl ? ' checked' : '') + dis + '> مستبعد (لا ينطبق)</label>' +
      ((x.appr != null || x.excl) && !L ? '<button class="lnk" data-clear="' + x.n + '">إلغاء</button>' : '') + (x.sug != null && x.appr == null && !x.excl && !L && !(it.noPartial && x.sug === 1) ? '<button class="cm-btn sm" data-accept="' + x.n + '">اعتماد المقترح</button>' : '') + '</div>' +
      '<div class="cm-2"><label>الملاحظات<textarea data-f="note" rows="2"' + dis + ' placeholder="' + esc(x.noteSug || '') + '">' + esc(x.note) + '</textarea></label><label>الإجراء التصحيحي<textarea data-f="action" rows="2"' + dis + ' placeholder="' + esc(x.actionSug || '') + '">' + esc(x.action) + '</textarea></label></div>' +
      '<footer><button class="cm-btn sm" data-add="' + x.n + '"' + dis + '>＋ إضافة شاهد</button><button class="cm-btn sm" data-fetchi="' + x.n + '"' + dis + '>⤓ جلب الشاهد</button><button class="cm-btn sm" data-previ="' + x.n + '">👁 معاينة الشواهد</button><button class="cm-btn sm" data-recheck="' + x.n + '"' + dis + '>↻ إعادة التحقق</button></footer></article>';
  }
  function srcName(s) { return { upload: 'رفع يدوي', folder: 'المجلد الذكي', madrasati: 'مدرستي', command: 'أمر نصي', teams: 'Teams' }[s] || s; }
  function statusName(s) { return { ok: 'مكتمل', review: 'بانتظار تأكيد التصنيف', dup: 'مكرر', old: 'قديم/يوم آخر' }[s] || s; }
  function visitBox(d, L) {
    var v = d.visit, dis = L ? ' disabled' : '', F = [['date', 'تاريخ الزيارة'], ['admin', 'إدارة التعليم'], ['ministryNo', 'الرقم الوزاري'], ['school', 'اسم المدرسة'], ['stage', 'المرحلة الدراسية'], ['students', 'عدد طلبة المدرسة'], ['supervisor', 'مشرف الالتزام التعليمي'], ['principal', 'مدير المدرسة'], ['day', 'يوم الزيارة']];
    return '<section class="cm-card"><h3>بيانات الزيارة (الصفحة الأولى من الاستمارة)</h3><div class="cm-visit">' + F.map(function (f) { return '<label>' + f[1] + '<input data-visit="' + f[0] + '" value="' + esc(v[f[0]]) + '"' + dis + '></label>'; }).join('') +
      '<label>نوع الزيارة<select data-visit="type"' + dis + '><option value="follow"' + (v.type === 'follow' ? ' selected' : '') + '>متابعة امتثال والتزام</option><option value="recheck"' + (v.type === 'recheck' ? ' selected' : '') + '>إعادة تحقق</option></select></label></div>' +
      '<div class="cm-2"><label>الملاحظات (الصفحة الثانية)<textarea data-day="notes" rows="4"' + dis + '>' + esc(d.notes) + '</textarea></label><label>الإجراءات التصحيحية المتخذة<textarea data-day="actions" rows="4"' + dis + '>' + esc(d.actions) + '</textarea></label></div></section>';
  }
  VIEWS.agent = function () {
    return agentCard(false) + '<section class="cm-grid2"><div class="cm-card cm-chatbox"><h3>كيف يمكنني مساعدتك في رحلة الالتزام اليوم؟</h3><div id="cmChat" class="cm-chat" aria-live="polite">' + chatHTML() + '</div>' +
      '<form id="cmCmd" class="cm-cmd"><button type="button" class="cm-btn" id="cmAttach" aria-label="إرفاق ملف">📎</button><input id="cmCmdT" placeholder="اكتب أمرًا، مثل: اعرض الشواهد الناقصة لهذا اليوم" autocomplete="off"><button class="cm-btn pri">تنفيذ</button><input type="file" id="cmCmdF" multiple hidden></form>' +
      '<div class="cm-sugg">' + ['اجلب جميع شواهد اليوم', 'تحقق من حضور الطلاب وغيابهم', 'طابق الغياب مع إشعارات أولياء الأمور', 'اعرض الشواهد الناقصة لهذا اليوم', 'ما البنود التي تمنع وصول المدرسة إلى نسبة 100%؟', 'جهز الإجراءات التصحيحية للبنود الناقصة', 'أنشئ استمارة الالتزام اليومية', 'قارن مستوى الالتزام بالأسبوع الماضي', 'استخرج شواهد الأسبوع الحالي', 'جهز ملف الزيارة الإشرافية بجميع شواهده'].map(function (s) { return '<button class="sg">' + esc(s) + '</button>'; }).join('') + '</div></div>' +
      '<div class="cm-card"><h3>سجل عمل الوكيل</h3><ul id="cmAgentLog" class="cm-log">' + agentLogHTML() + '</ul><h3>الجدولة اليومية (بتوقيت المملكة)</h3><table class="cm-tbl"><tr><th>الوقت</th><th>المهمة</th><th>اليوم</th></tr>' + S.settings.sched.map(function (s) { var t = day().tasks[s.id]; return '<tr><td>' + s.t + '</td><td>' + esc(s.label) + '</td><td>' + (t ? '✓ ' + new Date(t.at).toLocaleTimeString('ar-SA-u-nu-latn', { hour: '2-digit', minute: '2-digit' }) + ' <small>' + esc(t.by || '') + '</small>' : s.on ? '—' : 'متوقفة') + '</td></tr>'; }).join('') + '</table></div></section>';
  };
  VIEWS.evidence = function () {
    var d = day(), all = Object.keys(S.ev).map(function (k) { return S.ev[k]; }).filter(function (e) { return !e.removed; }), f = S.evf || {};
    var L = all.filter(function (e) { return (f.scope === 'all' || e.day === d.id) && (!f.item || e.item === +f.item) && (!f.school || e.school === f.school) && (!f.status || e.status === f.status) && (!f.q || (e.name + ' ' + e.excerpt).indexOf(f.q) > -1); }).sort(function (a, b) { return b.at - a.at; });
    return '<section class="cm-drop" id="cmDrop" tabindex="0"><b>اسحب ملفات الشواهد وأفلتها هنا دفعة واحدة</b><span>PDF – XLSX – CSV – DOCX – PNG – JPG – ZIP · يقرأها الوكيل ويصنّفها على البنود العشرة، ويطلب المراجعة عند انخفاض دقة التصنيف.</span><button class="cm-btn" data-act="bulk">اختيار الملفات</button></section>' +
      '<div class="cm-filters"><select data-evf="scope"><option value="">شواهد اليوم</option><option value="all"' + (f.scope === 'all' ? ' selected' : '') + '>كل الأيام</option></select><select data-evf="item"><option value="">كل البنود</option>' + E.ITEMS.map(function (it) { return '<option value="' + it.n + '"' + (+f.item === it.n ? ' selected' : '') + '>' + it.n + ' — ' + esc(it.short) + '</option>'; }).join('') + '</select><select data-evf="school"><option value="">كل المدارس</option>' + S.settings.schools.map(function (s) { return '<option value="' + s.id + '"' + (f.school === s.id ? ' selected' : '') + '>' + esc(s.name) + '</option>'; }).join('') + '</select><select data-evf="status"><option value="">كل الحالات</option>' + ['ok', 'review', 'old', 'dup'].map(function (s) { return '<option value="' + s + '"' + (f.status === s ? ' selected' : '') + '>' + statusName(s) + '</option>'; }).join('') + '</select><input data-evf="q" placeholder="بحث" value="' + esc(f.q || '') + '"></div>' +
      '<table class="cm-tbl cm-evt"><thead><tr><th>الملف</th><th>البند</th><th>المدرسة</th><th>المصدر</th><th>تاريخ الشاهد</th><th>أُضيف</th><th>الحالة</th><th></th></tr></thead><tbody>' + (L.map(function (e) {
        return '<tr class="es-' + e.status + '"><td>' + esc(e.name) + (e.ocr ? ' <small>OCR</small>' : '') + '</td><td><select data-recl="' + e.id + '"><option value="">؟</option>' + E.ITEMS.map(function (it) { return '<option value="' + it.n + '"' + (e.item === it.n ? ' selected' : '') + '>' + it.n + '</option>'; }).join('') + '</select>' + (e.conf < 1 ? ' <small>' + Math.round(e.conf * 100) + '%</small>' : '') + '</td><td><select data-esch="' + e.id + '"><option value="">—</option>' + S.settings.schools.map(function (s) { return '<option value="' + s.id + '"' + (e.school === s.id ? ' selected' : '') + '>' + esc(s.name) + '</option>'; }).join('') + '</select></td><td>' + srcName(e.source) + '</td><td>' + esc((e.docDates || [])[0] || '—') + '</td><td>' + fmtT(e.at) + '<br><small>' + esc(e.by) + '</small></td><td>' + statusName(e.status) + '</td><td><button class="lnk" data-prev="' + e.id + '">معاينة</button>' + (isAdmin() ? ' <button class="lnk t-no" data-rm="' + e.id + '">إزالة</button>' : '') + '</td></tr>';
      }).join('') || '<tr><td colspan="8" class="cm-empty">لا توجد شواهد مطابقة.</td></tr>') + '</tbody></table>';
  };
  VIEWS.form = function () {
    var d = day(), r = result(d);
    return '<div class="cm-bar"><button class="cm-btn pri" data-print="1,2,3,4,5">🖨️ طباعة الاستمارة كاملة</button><button class="cm-btn" data-print="1,2">طباعة الصفحتين الأولى والثانية</button><button class="cm-btn" data-print="4,5">طباعة نموذج إعادة التحقق</button><button class="cm-btn" data-act="pdf">تصدير PDF مطابق</button><button class="cm-btn" data-act="xlsx">تصدير Excel لسجل المتابعة</button><button class="cm-btn" data-act="evpdf">PDF مستقل للشواهد</button><button class="cm-btn" data-act="zip">ZIP منظم حسب البنود</button></div>' +
      (r.done ? '' : '<p class="cm-note t-part">الاستمارة غير مكتملة: ' + (r.count - r.approvedCount) + ' بنود لم تُعتمد بعد. تُطبع البنود المعتمدة فقط، ولا تُحتسب النتيجة قبل اكتمال التقييم.</p>') +
      '<div class="pf-wrap" id="cmPreview">' + formPages(d, [1, 2, 3, 4, 5]) + '</div>';
  };
  function corForDay(d) { var a = []; Object.keys(S.cor).forEach(function (k) { var c = S.cor[k]; if (c.day === d.id) a[c.item - 1] = { lv: c.lv, re: c.re, closed: c.closed, action: c.action, owner: c.owner, due: c.due }; }); return a; }
  function formPages(d, which) {
    var r = result(d), rc = recheckResult(d);
    var acts = d.actions || apl(d).filter(function (x) { return x.appr != null && x.appr < 2 && (x.action || x.actionSug); }).map(function (x) { return 'البند ' + x.n + ': ' + (x.action || x.actionSug); }).join('\n');
    return E.pages({ esc: esc, bg: BG, which: which, visit: d.visit, items: d.items.map(function (x) { return { v: x.excl ? 'x' : x.appr, note: x.note }; }), notes: d.notes, actions: acts, total: r.total, max: r.max, pct: r.pct, level: r.level, recheckLevel: rc ? rc.level : null, cor: corForDay(d) });
  }
  function recheckResult(d) {
    var C = Object.keys(S.cor).map(function (k) { return S.cor[k]; }).filter(function (c) { return c.day === d.id; });
    if (!C.length || !C.some(function (c) { return c.re != null; }) || !result(d).done) return null;
    var A = apl(d), max = A.length * 2, sum = A.reduce(function (a, x) { var c = C.filter(function (y) { return y.item === x.n && y.re != null; })[0]; return a + (c ? c.re : x.appr); }, 0);
    return { total: sum, pct: Math.round(sum / max * 1000) / 10, level: E.level(sum / max * 100) };
  }
  VIEWS.actions = function () {
    var L = Object.keys(S.cor).map(function (k) { return S.cor[k]; }).sort(function (a, b) { return a.closed - b.closed || (a.due > b.due ? 1 : -1); });
    return '<p class="cm-note">يُضاف كل بند اعتُمد بدرجة أقل من (2) تلقائيًا إلى سجل متابعة المعالجة. النتيجة الأصلية تُحفظ مستقلة عن نتيجة إعادة التحقق.</p><div class="cm-bar"><button class="cm-btn" data-act="xlsx">تصدير Excel لسجل المتابعة</button></div>' +
      '<table class="cm-tbl cm-cor"><thead><tr><th>اليوم</th><th>البند</th><th>مستوى التحقق في الزيارة</th><th>الملاحظة</th><th>الإجراء التصحيحي المطلوب</th><th>الجهة المسؤولة</th><th>موعد المعالجة</th><th>الشاهد الجديد</th><th>نتيجة إعادة التحقق</th><th>تاريخ إعادة التحقق</th><th>الإغلاق</th></tr></thead><tbody>' +
      (L.map(function (c) {
        return '<tr data-cor="' + c.id + '" class="' + (c.closed ? 'closed' : '') + '"><td>' + esc(c.day) + '</td><td>' + c.item + ' — ' + esc(E.ITEMS[c.item - 1].short) + '</td><td>' + chip(c.lv) + '</td><td><textarea data-cf="note" rows="2">' + esc(c.note) + '</textarea></td><td><textarea data-cf="action" rows="2">' + esc(c.action) + '</textarea></td><td><input data-cf="owner" value="' + esc(c.owner) + '" placeholder="مثال: المعلم الميسّر بجبلة"></td><td><input type="date" data-cf="due" value="' + esc(c.due) + '"></td>' +
          '<td>' + (c.newEv || []).map(function (id) { var e = S.ev[id]; return e ? '<button class="lnk" data-prev="' + id + '">' + esc(e.name) + '</button>' : ''; }).join('<br>') + '<button class="cm-btn sm" data-corev="' + c.id + '">＋ شاهد</button></td>' +
          '<td><select data-cf="re"><option value="">—</option>' + [2, 1, 0].map(function (s) { return '<option value="' + s + '"' + (c.re === s ? ' selected' : '') + (E.ITEMS[c.item - 1].noPartial && s === 1 ? ' disabled' : '') + '>' + E.scoreName(s) + '</option>'; }).join('') + '</select></td><td><input type="date" data-cf="reDate" value="' + esc(c.reDate) + '"></td><td><label><input type="checkbox" data-cf="closed"' + (c.closed ? ' checked' : '') + '> مغلق</label></td></tr>';
      }).join('') || '<tr><td colspan="11" class="cm-empty">لا توجد إجراءات تصحيحية — تُنشأ تلقائيًا عند اعتماد بند بدرجة أقل من 2.</td></tr>') + '</tbody></table><input type="file" id="cmCorF" multiple hidden>';
  };
  VIEWS.recheck = function () {
    var d = day(), rc = recheckResult(d), r = result(d), C = Object.keys(S.cor).map(function (k) { return S.cor[k]; }).filter(function (c) { return c.day === d.id; });
    return '<section class="cm-grid2"><div class="cm-card"><h3>نتيجة الزيارة الأصلية</h3>' + ring(r.pct, 150, r.done ? r.level.name : 'غير مكتملة') + '</div><div class="cm-card"><h3>المستوى بعد إعادة التحقق</h3>' + ring(rc ? rc.pct : null, 150, rc ? rc.level.name : 'لم تُجرَ إعادة تحقق') + '</div></section>' +
      '<div class="cm-bar"><button class="cm-btn pri" data-print="4,5">🖨️ طباعة نموذج إعادة التحقق</button><button class="cm-btn" data-go="actions">تحديث سجل المتابعة</button></div>' +
      (C.length ? '<table class="cm-tbl"><tr><th>البند</th><th>في الزيارة</th><th>الإجراء</th><th>بعد إعادة التحقق</th><th>التاريخ</th><th>الحالة</th></tr>' + C.map(function (c) { return '<tr><td>' + c.item + ' — ' + esc(E.ITEMS[c.item - 1].short) + '</td><td>' + chip(c.lv) + '</td><td>' + esc(c.action) + '</td><td>' + (c.re != null ? chip(c.re) : '—') + '</td><td>' + esc(c.reDate || '—') + '</td><td>' + (c.closed ? 'مغلق' : 'مفتوح') + '</td></tr>'; }).join('') + '</table>' : '<p class="cm-empty">لا توجد بنود تحتاج إعادة تحقق لهذا اليوم.</p>') +
      '<div class="pf-wrap">' + formPages(d, [4, 5]) + '</div>';
  };
  VIEWS.reports = function () {
    var ap = Object.keys(S.days).filter(function (k) { return S.days[k].final; }).sort();
    var per = E.ITEMS.map(function (it) { var v = ap.map(function (k) { return S.days[k].items[it.n - 1]; }).filter(function (x) { return !x.excl; }).map(function (x) { return x.appr; }), ok = v.filter(function (x) { return x === 2; }).length; return [it, v.length ? Math.round(ok / v.length * 100) : null]; });
    return '<section class="cm-grid2"><div class="cm-card"><h3>آخر 7 أيام دراسية</h3>' + chartDays(7) + '</div><div class="cm-card"><h3>آخر 30 يومًا</h3>' + chartDays(30) + '</div></section>' +
      '<section class="cm-grid2"><div class="cm-card"><h3>مقارنة بين الأسابيع</h3>' + chartWeeks() + '</div><div class="cm-card"><h3>نسبة التحقق الكامل لكل بند (الاستمارات المعتمدة: ' + ap.length + ')</h3><div class="cm-hbars">' + per.map(function (p) { return '<div><span>' + p[0].n + '. ' + esc(p[0].short) + '</span><i><u style="width:' + (p[1] || 0) + '%" class="s-' + (p[1] == null ? 'wait' : E.level(p[1]).cls) + '"></u></i><b>' + (p[1] == null ? '—' : p[1] + '%') + '</b></div>'; }).join('') + '</div></div></section>' +
      '<div class="cm-bar"><button class="cm-btn" data-act="xlsxAll">تصدير Excel لكل الاستمارات</button><button class="cm-btn" data-act="backup">نسخة احتياطية (مشفّرة)</button></div>';
  };
  function series(n) {
    var L = [], d = S.dayId, guard = 0;
    while (L.length < n && guard++ < 120) { if (isSchoolDay(d)) L.unshift(d); d = E.addDays(d, -1); }
    return L.map(function (k) { var x = S.days[k]; return { k: k, v: x && x.final ? x.final.pct : null }; });
  }
  function chartDays(n) {
    var P = series(n), W = 560, H = 190, pl = 30, pb = 24, bw = (W - pl) / P.length, y = function (v) { return H - pb - (v / 100) * (H - pb - 10); };
    var t = S.settings.target, s = '<svg class="cm-chart" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="نسبة الالتزام اليومية">';
    [0, 50, 70, 90, 100].forEach(function (g) { s += '<line x1="' + pl + '" x2="' + W + '" y1="' + y(g) + '" y2="' + y(g) + '" class="g' + (g === t ? ' tgt' : '') + '"/><text x="' + (pl - 4) + '" y="' + (y(g) + 4) + '" class="ax">' + g + '</text>'; });
    if ([0, 50, 70, 90, 100].indexOf(t) < 0) s += '<line x1="' + pl + '" x2="' + W + '" y1="' + y(t) + '" y2="' + y(t) + '" class="g tgt"/>';
    P.forEach(function (p, i) {
      var x = pl + i * bw + bw * 0.2, w = bw * 0.6;
      if (p.v == null) s += '<rect x="' + x + '" y="' + (H - pb - 3) + '" width="' + w + '" height="3" class="b s-wait"><title>' + p.k + ': لا توجد استمارة معتمدة</title></rect>';
      else s += '<rect x="' + x + '" y="' + y(p.v) + '" width="' + w + '" height="' + (H - pb - y(p.v)) + '" rx="3" class="b s-' + E.level(p.v).cls + '"><title>' + p.k + ': ' + p.v + '%</title></rect>';
      if (n <= 10 || i % 5 === 0) s += '<text x="' + (x + w / 2) + '" y="' + (H - 6) + '" class="ax">' + E.hijriStr(E.fromIso(p.k)).replace('هـ', '').split('/').slice(0, 2).join('/') + '</text>';
    });
    return s + '</svg>' + (P.every(function (p) { return p.v == null; }) ? '<p class="cm-empty">لا توجد استمارات معتمدة في هذه الفترة بعد.</p>' : '');
  }
  function chartWeeks() {
    var ws = E.weekStart(S.dayId), W = [];
    for (var i = 5; i >= 0; i--) { var w = E.addDays(ws, -7 * i); W.push({ w: w, v: weekAvg(w) }); }
    return '<div class="cm-hbars">' + W.map(function (x) { return '<div><span>أسبوع ' + E.hijriStr(E.fromIso(x.w)) + '</span><i><u style="width:' + (x.v || 0) + '%" class="s-' + (x.v == null ? 'wait' : E.level(x.v).cls) + '"></u></i><b>' + (x.v == null ? '—' : x.v + '%') + '</b></div>'; }).join('') + '</div>';
  }
  VIEWS.archive = function () {
    var m = S.month || S.dayId.slice(0, 7), first = E.fromIso(m + '-01'), start = E.addDays(m + '-01', -first.getDay()), cells = '';
    for (var i = 0; i < 42; i++) {
      var k = E.addDays(start, i), x = S.days[k], inm = k.slice(0, 7) === m, cls = !inm ? 'out' : !isSchoolDay(k) ? 'off' : x && x.final ? 's-' + E.level(x.final.pct).cls : x ? 's-wait' : 'none';
      cells += '<button class="cal ' + cls + (k === S.dayId ? ' cur' : '') + '" data-day="' + k + '"' + (inm ? '' : ' tabindex="-1"') + '><b>' + E.fromIso(k).getDate() + '</b><small>' + (E.hijriParts(E.fromIso(k)) || {}).d + '</small>' + (x && x.final ? '<i>' + x.final.pct + '%</i>' : x ? '<i>مسودة</i>' : '') + '</button>';
    }
    var f = S.arf || {}, rows = Object.keys(S.days).sort().reverse().filter(function (k) { var x = S.days[k], r = result(x); return (!f.from || k >= f.from) && (!f.to || k <= f.to) && (!f.level || (r.level && r.level.k === f.level)) && (!f.school || dayEv(k).some(function (e) { return e.school === f.school; })) && (!f.type || dayEv(k).some(function (e) { return e.item === +f.type; })); });
    return '<section class="cm-grid2"><div class="cm-card"><div class="cm-calh"><button class="cm-btn sm" data-mon="-1">‹ السابق</button><h3>' + first.toLocaleDateString('ar-SA-u-ca-gregory-nu-latn', { month: 'long', year: 'numeric' }) + ' — ' + E.hijri(first, { month: 'long', year: 'numeric' }) + '</h3><button class="cm-btn sm" data-mon="1">التالي ›</button></div>' +
      '<div class="cm-cal">' + E.DAYN.map(function (d) { return '<span>' + d + '</span>'; }).join('') + cells + '</div><p class="cm-legend"><i class="s-ok"></i>مرتفع <i class="s-part"></i>متوسط <i class="s-no"></i>منخفض <i class="s-wait"></i>مسودة</p></div>' +
      '<div class="cm-card"><h3>البحث في الأرشيف</h3><div class="cm-filters"><label>من<input type="date" data-arf="from" value="' + esc(f.from || '') + '"></label><label>إلى<input type="date" data-arf="to" value="' + esc(f.to || '') + '"></label><select data-arf="school"><option value="">كل المدارس</option>' + S.settings.schools.map(function (s) { return '<option value="' + s.id + '"' + (f.school === s.id ? ' selected' : '') + '>' + esc(s.name) + '</option>'; }).join('') + '</select><select data-arf="type"><option value="">كل أنواع الشواهد</option>' + E.ITEMS.map(function (it) { return '<option value="' + it.n + '"' + (+f.type === it.n ? ' selected' : '') + '>' + esc(it.short) + '</option>'; }).join('') + '</select><select data-arf="level"><option value="">كل المستويات</option><option value="high"' + (f.level === 'high' ? ' selected' : '') + '>مرتفع</option><option value="mid"' + (f.level === 'mid' ? ' selected' : '') + '>متوسط</option><option value="low"' + (f.level === 'low' ? ' selected' : '') + '>منخفض</option></select></div>' +
      '<table class="cm-tbl"><tr><th>اليوم</th><th>الأسبوع</th><th>الحالة</th><th>النسبة</th><th>الشواهد</th></tr>' + (rows.map(function (k) { var x = S.days[k], r = result(x); return '<tr><td><button class="lnk" data-day="' + k + '">' + fmtD(k) + '</button></td><td>' + esc(E.hijriStr(E.fromIso(E.weekStart(k)))) + '</td><td>' + (x.status === 'approved' ? 'معتمدة' : 'مسودة') + '</td><td>' + (r.pct == null ? '—' : r.pct + '% ' + r.level.name) + '</td><td>' + dayEv(k).length + '</td></tr>'; }).join('') || '<tr><td colspan="5" class="cm-empty">لا توجد سجلات مطابقة.</td></tr>') + '</table></div></section>';
  };
  VIEWS.settings = function () {
    var st = S.settings, A = isAdmin(), dis = A ? '' : ' disabled';
    var bm = "javascript:(function(){var T=[].map.call(document.querySelectorAll('table'),function(t){return [].map.call(t.rows,function(r){return [].map.call(r.cells,function(c){return (c.innerText||'').trim()})})});if(!T.length){alert('لا توجد جداول في هذه الصفحة');return}var d={type:'mk-madrasati',title:document.title,url:location.href,at:new Date().toISOString(),tables:T},u='" + location.origin + location.pathname + "#compliance',w=window.open(u,'mkc'),n=0,ok=0;window.addEventListener('message',function(e){if(e.data&&e.data.type==='mk-ack')ok=1});var i=setInterval(function(){if(ok||++n>60)return clearInterval(i);try{w.postMessage(d,'" + location.origin + "')}catch(e){}},700)})();";
    var conn = [
      ['منصة مدرستي', 'جلب مباشر من جلستك عبر «أداة الجلب من مدرستي» + استيراد تقارير Excel/CSV المصدّرة', S.inboxCount ? 'ok' : 'wait', S.inboxCount ? 'استُخدمت في هذه الجلسة' : 'جاهزة — لم تُستخدم بعد'],
      ['نظام نور', 'غير متاح لمجمع حائل التعليمي للمدارس المركزية — تُعتمد سجلات مدرستي والمدارس الملحقة بديلًا، ولا يُستبعد أي بند', 'no', 'غير متاح'],
      ['Microsoft Teams', 'استيراد تقارير حضور الاجتماعات (CSV/XLSX) عبر المجلد الذكي أو الرفع', 'wait', 'استيراد ملفات'],
      ['OneDrive — المجلد الذكي', 'مجلد «' + esc(st.folderName) + '» داخل OneDrive المتزامن على الحاسب', S.folder ? 'ok' : 'wait', S.folder ? 'مربوط: ' + esc(S.folder.name) : 'غير مربوط على هذا الجهاز'],
      ['SharePoint / Graph API', 'يتطلب تسجيل تطبيق في Microsoft Entra ID بحساب الوزارة', 'no', 'غير مهيأ'],
      ['قاعدة البيانات (Firestore — مشفّرة)', 'سجلات إلحاقية مشفّرة AES-GCM، سجل تدقيق ونسخ تلقائي', S.cloudState === 'ok' ? 'ok' : 'no', S.cloudState === 'ok' ? 'متصلة — آخر مزامنة ' + fmtT(S.lastSync) : 'غير متصلة' + (S.syncErr ? ': ' + esc(S.syncErr) : '')],
      ['جدولة الخادم (GitHub Actions)', 'إنشاء السجل اليومي 6:45 وتنبيه المراجعة بعد الدوام حتى مع إغلاق المتصفح', S.srv.length ? 'ok' : 'wait', S.srv.length ? 'آخر تشغيل: ' + fmtT(Math.max.apply(null, S.srv.map(function (x) { return x.at; }))) : 'لم يُسجَّل تشغيل بعد (يتطلب مفتاح COMPLIANCE_KEY في GitHub)'],
      ['الذكاء الاصطناعي اللغوي (LLM)', 'غير مفعّل: لا توجد خدمة معتمدة على الخادم، والوكيل يعمل بقواعد التحليل والقراءة الضوئية داخل المتصفح', 'wait', 'محلي']
    ];
    return '<section class="cm-card"><h3>حالة الربط الحقيقية</h3><table class="cm-tbl">' + conn.map(function (c) { return '<tr><td><b>' + c[0] + '</b><br><small>' + c[1] + '</small></td><td class="t-' + c[2] + '">● ' + c[3] + '</td></tr>'; }).join('') + '</table>' +
      '<div class="cm-bar"><button class="cm-btn pri" data-act="folder">📁 ربط المجلد الذكي</button>' + (S.folder ? '<button class="cm-btn" data-act="scan">فحص المجلد الآن</button>' : '') + '<a class="cm-btn" href="' + esc(bm) + '" onclick="event.preventDefault();alert(\'اسحب هذا الزر إلى شريط الإشارات المرجعية، ثم افتح تقرير الغياب أو الرسائل في مدرستي واضغط الإشارة.\')">📥 أداة الجلب من مدرستي (اسحبها للإشارات)</a></div>' +
      '<details><summary>طريقة عمل المجلد الذكي</summary><ol><li>أنشئ في OneDrive مجلدًا باسم «' + esc(st.folderName) + '» (أو اختره إن وُجد).</li><li>اضغط «ربط المجلد الذكي» واختره — يتذكّره المتصفح على هذا الجهاز.</li><li>ضع فيه التقارير اليومية كما هي دون إعادة تسمية.</li><li>عند «جلب شواهد اليوم» أو في المواعيد المجدولة يقرأ الوكيل الملفات الجديدة، ويصنّفها، وينسخها إلى «الأرشيف/السنة/الشهر/اليوم/البند».</li></ol></details></section>' +
      '<section class="cm-card"><h3>بيانات الاستمارة</h3><div class="cm-visit">' + [['principal', 'مدير المدرسة'], ['supervisor', 'مشرف الالتزام التعليمي'], ['admin', 'إدارة التعليم'], ['ministryNo', 'الرقم الوزاري'], ['schoolName', 'اسم المدرسة'], ['stage', 'المرحلة الدراسية'], ['target', 'المستهدف المدرسي %'], ['folderName', 'اسم المجلد الذكي']].map(function (f) { return '<label>' + f[1] + '<input data-set="' + f[0] + '" value="' + esc(st[f[0]]) + '"' + (f[0] === 'principal' ? '' : dis) + '></label>'; }).join('') + '</div>' +
      '<h4>الأيام الدراسية</h4><div class="cm-days">' + E.DAYN.map(function (n, i) { return '<label><input type="checkbox" data-sday="' + i + '"' + (st.days.indexOf(i) > -1 ? ' checked' : '') + dis + '> ' + n + '</label>'; }).join('') + '</div>' +
      '<h4>الإجازات (لا يعمل فيها الوكيل)</h4><div class="cm-hol">' + st.holidays.map(function (h) { return '<span>' + h + (A ? ' <button class="lnk" data-hol-rm="' + h + '">×</button>' : '') + '</span>'; }).join('') + (A ? '<input type="date" id="cmHol"><button class="cm-btn sm" data-act="addHol">إضافة</button>' : '') + '</div>' +
      '<h4>المدارس</h4><table class="cm-tbl">' + st.schools.map(function (s) { return '<tr><td>' + esc(s.name) + '</td><td><small>كلمات التعرف: ' + esc((s.keys || []).join('، ')) + '</small></td></tr>'; }).join('') + '</table>' + (A ? '<div class="cm-row"><input id="cmNewSch" placeholder="اسم مدرسة جديدة"><input id="cmNewSchK" placeholder="كلمات التعرف (مفصولة بفاصلة)"><button class="cm-btn sm" data-act="addSch">إضافة مدرسة</button></div>' : '') +
      '<h4>الجدولة اليومية (بتوقيت المملكة العربية السعودية)</h4><table class="cm-tbl">' + st.sched.map(function (s, i) { return '<tr><td><input type="time" data-sch="' + i + '" value="' + s.t + '"' + dis + '></td><td>' + esc(s.label) + '</td><td><label><input type="checkbox" data-schon="' + i + '"' + (s.on ? ' checked' : '') + dis + '> مفعّلة</label></td></tr>'; }).join('') + '</table>' +
      '<label class="cm-row"><input type="checkbox" data-set-b="notify"' + (st.notify ? ' checked' : '') + '> إشعار المتصفح للمدير بعد الدوام</label><label class="cm-row"><input type="checkbox" data-set-b="archiveCopy"' + (st.archiveCopy ? ' checked' : '') + dis + '> نسخ الشواهد المصنفة إلى مجلد الأرشيف</label>' +
      '<div class="cm-bar"><button class="cm-btn pri" data-act="saveSet">حفظ الإعدادات</button><button class="cm-btn" data-act="backup">نسخة احتياطية</button>' + (A ? '<button class="cm-btn" data-act="restore">استعادة من نسخة</button><input type="file" id="cmRestore" hidden accept=".json">' : '') + '</div></section>' +
      '<section class="cm-card"><h3>سجل التدقيق</h3><table class="cm-tbl"><tr><th>الوقت</th><th>المستخدم</th><th>العملية</th><th>التفاصيل</th></tr>' + S.audit.slice(0, 150).map(function (a) { return '<tr><td>' + fmtT(a.at) + '</td><td>' + esc(a.by) + '</td><td>' + esc(a.act) + '</td><td>' + esc(a.detail) + (a.day ? ' <small>(' + a.day + ')</small>' : '') + '</td></tr>'; }).join('') + '</table></section>';
  };
  VIEWS.alerts = function () { return '<section class="cm-card"><h3>مركز التنبيهات</h3>' + alertsHTML() + '</section>'; };

  /* ================= الأحداث ================= */
  function bind() {
    var R = S.root;
    R.onclick = function (e) {
      var t = e.target.closest('button,a,[data-go]'); if (!t) return;
      var D = t.dataset, d = day();
      if (D.tab) { S.tab = D.tab; render(); return; }
      if (D.go) { goTo(D.go); return; }
      if (D.act) { act(D.act, t); return; }
      if (D.prev) { preview(S.ev[D.prev]); return; }
      if (D.previ) { var L = dayEv(d.id).filter(function (x) { return x.item === +D.previ; }); if (!L.length) toast('لا توجد شواهد لهذا البند'); else preview(L[0], L); return; }
      if (D.add) { pick(function (fs) { processFiles(fs, { item: +D.add, source: 'upload' }); }); return; }
      if (D.fetchi) { fetchAll(true).then(function () { goTo('item-' + D.fetchi); }); return; }
      if (D.recheck) { analyzeDay(d).then(function () { goTo('item-' + D.recheck); }); return; }
      if (D.accept) { var x = d.items[+D.accept - 1]; x.appr = x.sug; x.apprBy = me(); x.apprAt = now(); saveDay(d, 'اعتماد مقترح البند ' + D.accept + ': ' + E.scoreName(x.appr)).catch(function () { }); render(); goTo('item-' + D.accept, true); return; }
      if (D.clear) { d.items[+D.clear - 1].appr = null; d.items[+D.clear - 1].excl = false; saveDay(d, 'إلغاء اعتماد البند ' + D.clear).catch(function () { }); render(); goTo('item-' + D.clear, true); return; }
      if (D.print) { printPages(d, D.print.split(',').map(Number)); return; }
      if (D.day) { S.dayId = D.day; S.tab = 'today'; render(); return; }
      if (D.mon) { var m = E.fromIso((S.month || S.dayId.slice(0, 7)) + '-15'); m.setMonth(m.getMonth() + +D.mon); S.month = E.iso(m).slice(0, 7); render(); return; }
      if (D.rm) { if (confirm('إزالة الشاهد من السجل؟ يبقى في سجل التدقيق والنسخ السابقة.')) { var ev = S.ev[D.rm]; ev.removed = true; saveEv(ev).then(function () { audit('إزالة شاهد', ev.name, ev.day); return analyzeDay(day(ev.day), true); }); } return; }
      if (D.corev) { S.corPick = D.corev; $('#cmCorF').click(); return; }
      if (D.holRm) { S.settings.holidays = S.settings.holidays.filter(function (h) { return h !== D.holRm; }); render(); return; }
      if (t.classList.contains('sg')) { $('#cmCmdT').value = t.textContent; $('#cmCmd').requestSubmit(); return; }
      if (t.id === 'cmPrin') return;
    };
    var pr = $('#cmPrin', R); if (pr) pr.onclick = pr.onkeydown = function (e) { if (e.type === 'keydown' && e.key !== 'Enter') return; var n = prompt('اسم مدير المدرسة:', S.settings.principal); if (n && n.trim()) { S.settings.principal = n.trim(); day().visit.principal = n.trim(); saveSettings('اسم مدير المدرسة: ' + n).catch(function () { }); render(); } };
    R.onchange = function (e) {
      var t = e.target, D = t.dataset, d = day(), item = t.closest('.cm-item'), n = item ? +item.id.slice(5) : null;
      if (t.id === 'cmDay') { S.dayId = t.value || today(); render(); return; }
      if (t.id === 'cmFiles') { var fs = [].slice.call(t.files); t.value = ''; if (fs.length) processFiles(fs, { source: 'upload' }); return; }
      if (t.id === 'cmCorF') { var fs2 = [].slice.call(t.files), c = S.cor[S.corPick]; t.value = ''; if (!fs2.length || !c) return; processFiles(fs2, { item: c.item, source: 'upload' }).then(function (L) { c.newEv = (c.newEv || []).concat(L.map(function (x) { return x.id; })); return saveCor(c); }).then(render); return; }
      if (t.id === 'cmRestore') { restore(t.files[0]); return; }
      if (D.excl && n) { var xe = d.items[n - 1]; xe.excl = true; xe.appr = null; xe.apprBy = me(); xe.apprAt = now(); saveDay(d, 'استبعاد البند ' + n + ' (لا ينطبق)').catch(function () { }); render(); goTo('item-' + n, true); return; }
      if (D.appr != null && n) { var x = d.items[n - 1]; x.excl = false; x.appr = +D.appr; x.apprBy = me(); x.apprAt = now(); saveDay(d, 'اعتماد البند ' + n + ': ' + E.scoreName(x.appr)).catch(function () { }); render(); goTo('item-' + n, true); return; }
      if (D.ck && n) { var ck = d.items[n - 1].checks, v = t.type === 'checkbox' ? t.checked : t.type === 'radio' ? t.value === '1' : t.tagName === 'SELECT' ? (t.value === '' ? undefined : t.value === '1') : t.value; ck[D.ck] = v; analyzeDay(d, true).then(function () { goTo('item-' + n, true); }); return; }
      if (D.have != null && n) { var c2 = d.items[n - 1].checks; c2.have = c2.have || {}; c2.have[D.have] = t.checked; analyzeDay(d, true).then(function () { goTo('item-' + n, true); }); return; }
      if (D.smp != null && n) { var c3 = d.items[n - 1].checks; c3.sample = c3.sample || []; var s = c3.sample[+D.smp] = c3.sample[+D.smp] || {}; s[D.f] = D.f === 'ok' ? (t.value === '' ? null : t.value === '1') : t.value; analyzeDay(d, true).then(function () { goTo('item-' + n, true); }); return; }
      if (D.f && n) { d.items[n - 1][D.f] = t.value; saveDay(d, (D.f === 'note' ? 'ملاحظة' : 'إجراء تصحيحي') + ' للبند ' + n).catch(function () { }); return; }
      if (D.visit) { d.visit[D.visit] = t.value; saveDay(d).catch(function () { }); return; }
      if (D.day) { d[D.day] = t.value; saveDay(d).catch(function () { }); return; }
      if (D.recl) { reclassify(S.ev[D.recl], +t.value || null); return; }
      if (D.esch) { var ev = S.ev[D.esch]; ev.school = t.value; saveEv(ev).then(function () { audit('تحديد مدرسة شاهد', ev.name + ' ← ' + schoolName(t.value), ev.day); }); return; }
      if (D.evf) { S.evf = S.evf || {}; S.evf[D.evf] = t.value; render(); return; }
      if (D.arf) { S.arf = S.arf || {}; S.arf[D.arf] = t.value; render(); return; }
      var cr = t.closest('[data-cor]'); if (cr && D.cf) { var co = S.cor[cr.dataset.cor]; co[D.cf] = D.cf === 'closed' ? t.checked : D.cf === 're' ? (t.value === '' ? null : +t.value) : t.value; if (D.cf === 're' && co.re != null && !co.reDate) co.reDate = today(); saveCor(co).then(function () { audit('تحديث سجل المتابعة', 'البند ' + co.item + ': ' + D.cf, co.day); }); if (D.cf === 'closed' || D.cf === 're') render(); return; }
      if (D.set) { S.settings[D.set] = D.set === 'target' ? +t.value || 90 : t.value; return; }
      if (D.setB) { S.settings[D.setB] = t.checked; if (D.setB === 'notify' && t.checked && 'Notification' in window) Notification.requestPermission(); return; }
      if (D.sday != null) { var i = +D.sday, L = S.settings.days.filter(function (x) { return x !== i; }); if (t.checked) L.push(i); S.settings.days = L.sort(); return; }
      if (D.sch != null) { S.settings.sched[+D.sch].t = t.value; return; }
      if (D.schon != null) { S.settings.sched[+D.schon].on = t.checked; return; }
    };
    var dz = $('#cmDrop', R);
    if (dz) { dz.ondragover = function (e) { e.preventDefault(); dz.classList.add('over'); }; dz.ondragleave = function () { dz.classList.remove('over'); }; dz.ondrop = function (e) { e.preventDefault(); dz.classList.remove('over'); var fs = [].slice.call(e.dataTransfer.files); if (fs.length) processFiles(fs, { source: 'upload' }); }; }
    var cf = $('#cmCmd', R);
    if (cf) {
      $('#cmAttach', R).onclick = function () { $('#cmCmdF', R).click(); };
      $('#cmCmdF', R).onchange = function () { S.cmdFiles = [].slice.call(this.files); $('#cmAttach', R).textContent = '📎 ' + S.cmdFiles.length; };
      cf.onsubmit = function (e) { e.preventDefault(); var v = $('#cmCmdT', R).value.trim(); if (!v) return; $('#cmCmdT', R).value = ''; var fs = S.cmdFiles; S.cmdFiles = null; runCommand(v, fs).then(function () { if ($('#cmAttach')) $('#cmAttach').textContent = '📎'; }).catch(function (er) { chatAdd('agent', 'تعذّر التنفيذ: ' + esc(er && er.message || er)); }); };
      var ch = $('#cmChat', R); if (ch) ch.scrollTop = ch.scrollHeight;
    }
  }
  function goTo(g, keep) {
    if (g.indexOf('item-') === 0) { if (S.tab !== 'today') { S.tab = 'today'; render(); } var el = document.getElementById(g); if (el) { el.scrollIntoView({ behavior: keep ? 'auto' : 'smooth', block: keep ? 'nearest' : 'start' }); if (!keep) { el.classList.add('flash'); setTimeout(function () { el.classList.remove('flash'); }, 1500); } } return; }
    S.tab = g; render(); window.scrollTo({ top: S.root.offsetTop - 10 });
  }
  function pick(cb) { var i = document.createElement('input'); i.type = 'file'; i.multiple = true; i.accept = '.pdf,.xlsx,.xls,.csv,.docx,.png,.jpg,.jpeg,.zip,.txt'; i.onchange = function () { cb([].slice.call(i.files)); }; i.click(); }
  function act(a, btn) {
    var d = day();
    switch (a) {
      case 'start': S.tab = 'today'; if (!S.days[d.id] || !d.created) d = S.days[d.id] = newDay(d.id); saveDay(d, 'بدء رحلة الالتزام اليومية').catch(function () { }); fetchAll(true); render(); return;
      case 'fetch': fetchAll(true); return;
      case 'import': case 'bulk': pick(function (fs) { processFiles(fs, { source: a === 'import' ? 'madrasati' : 'upload' }); }); return;
      case 'analyze': analyzeDay(d); return;
      case 'missing': S.tab = 'agent'; render(); runCommand('اعرض الشواهد الناقصة لهذا اليوم'); return;
      case 'draft': buildDraft(d).then(function () { S.tab = 'form'; render(); }); return;
      case 'approve': approve(d).then(function (ok) { if (ok) { S.tab = 'form'; } render(); }); return;
      case 'reopen': reopen(d); return;
      case 'print': printPages(d, [1, 2, 3, 4, 5]); return;
      case 'acceptAll': d.items.forEach(function (x) { if (x.appr == null && !x.excl && x.sug != null) { x.appr = x.sug; x.apprBy = me(); x.apprAt = now(); } }); saveDay(d, 'قبول المقترحات المكتملة').catch(function () { }); render(); return;
      case 'pdf': exportPdf(d, [1, 2, 3, 4, 5]).catch(err); return;
      case 'xlsx': exportXlsx(false).catch(err); return;
      case 'xlsxAll': exportXlsx(true).catch(err); return;
      case 'evpdf': exportEvPdf(d).catch(err); return;
      case 'zip': exportZip(d).catch(err); return;
      case 'zipweek': exportZip(d, true).catch(err); return;
      case 'folder': connectFolder().then(render); return;
      case 'scan': fetchAll(true); return;
      case 'saveSet': saveSettings('حفظ الإعدادات').then(function () { toast('حُفظت الإعدادات'); render(); }, err); return;
      case 'addHol': var h = $('#cmHol').value; if (h && S.settings.holidays.indexOf(h) < 0) S.settings.holidays.push(h); render(); return;
      case 'addSch': var nm = $('#cmNewSch').value.trim(); if (!nm) return; S.settings.schools.push({ id: 's' + uid(), name: nm, keys: $('#cmNewSchK').value.split(/[،,]/).map(function (x) { return x.trim(); }).filter(Boolean) }); render(); return;
      case 'backup': backup(); return;
      case 'restore': $('#cmRestore').click(); return;
    }
  }
  function err(e) { toast('تعذّر التنفيذ: ' + (e && e.message || e)); }

  /* ================= المعاينة والطباعة والتصدير ================= */
  function preview(ev, list) {
    if (!ev) return;
    var m = document.createElement('div'); m.className = 'cm-modal'; m.innerHTML = '<div class="cm-mbox" role="dialog" aria-modal="true"><header><b>' + esc(ev.name) + '</b><button class="cm-btn sm" data-x>إغلاق</button></header><div class="cm-mbody"><p>البند ' + (ev.item || '؟') + ' · ' + esc(schoolName(ev.school)) + ' · ' + srcName(ev.source) + ' · ' + fmtT(ev.at) + ' · ' + statusName(ev.status) + (ev.archived ? '<br><small>في المجلد: ' + esc(ev.archived) + '</small>' : '') + '</p><div class="cm-pv">جارٍ التحميل…</div>' + (ev.excerpt ? '<details><summary>النص المستخرج (بعد حجب الأرقام الحساسة)</summary><pre>' + esc(ev.excerpt) + '</pre></details>' : '') + (list && list.length > 1 ? '<p>' + list.map(function (x) { return '<button class="lnk" data-pv="' + x.id + '">' + esc(x.name) + '</button>'; }).join(' · ') + '</p>' : '') + '</div></div>';
    document.body.appendChild(m);
    m.onclick = function (e) { if (e.target === m || e.target.hasAttribute('data-x')) { m.remove(); } var p = e.target.dataset && e.target.dataset.pv; if (p) { m.remove(); preview(S.ev[p], list); } };
    getBlob(ev).then(function (b) {
      var box = $('.cm-pv', m); if (!b) { box.textContent = 'الملف الأصلي غير محفوظ في السحابة (أكبر من 3 م.ب) — يوجد في المجلد الذكي على الجهاز الذي أُضيف منه.'; return; }
      var u = URL.createObjectURL(b);
      box.innerHTML = /^(png|jpe?g|webp|gif)$/.test(ev.ext) ? '<img src="' + u + '" alt="">' : ev.ext === 'pdf' ? '<iframe src="' + u + '" title="معاينة"></iframe>' : '<a class="cm-btn" download="' + esc(ev.name) + '" href="' + u + '">تنزيل الملف</a>';
    });
  }
  function printCss() { return '@page{size:A4 portrait;margin:0}html,body{margin:0;padding:0;background:#fff}' + PF_CSS + '.pf-page{margin:0 auto;box-shadow:none;page-break-after:always;break-after:page}.pf-page:last-child{page-break-after:auto;break-after:auto}'; }
  var PF_CSS = '.pf-page{position:relative;width:595.2pt;height:841.92pt;overflow:hidden;background:#fff}.pf-bg{position:absolute;inset:0;width:100%;height:100%}.pf-ov{position:absolute;inset:0;font-family:Arial,"IBM Plex Sans Arabic",Tahoma,sans-serif;direction:rtl;color:#0b2b46}' +
    '.pf-mk{position:absolute;font:700 11pt/1 Arial,sans-serif;color:#0a5c36}.pf-tx{position:absolute;display:flex;align-items:center;justify-content:center;text-align:center;overflow:hidden;font-size:7pt;line-height:1.25}.pf-tx.pf-c{font-size:7.5pt}.pf-tx.pf-n{font-size:6.3pt;align-items:center;justify-content:flex-start;text-align:right}.pf-tx.pf-b{font-size:9pt;align-items:flex-start;justify-content:flex-start;text-align:right;line-height:1.6}.pf-big{font-size:12pt}';
  function printPages(d, which) {
    if (d.status !== 'approved' && !confirm('الاستمارة غير معتمدة بعد — ستُطبع كمسودة بالبنود المعتمدة فقط. متابعة؟')) return;
    var html = formPages(d, which), base = location.href.replace(/#.*$/, '').replace(/[^\/]*$/, '');
    var w = window.open('', '_blank'); if (!w) { toast('اسمح بالنوافذ المنبثقة للطباعة'); return; }
    w.document.write('<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><base href="' + base + '"><title>استمارة الالتزام والامتثال — ' + d.id + '</title><style>' + printCss() + '</style></head><body>' + html + '<script>var im=[].slice.call(document.images),n=0;function go(){if(++n>=im.length)setTimeout(function(){window.print()},300)}im.forEach(function(i){i.complete?go():(i.onload=i.onerror=go)});if(!im.length)window.print();<\/script></body></html>');
    w.document.close(); audit('طباعة الاستمارة', 'الصفحات ' + which.join('، '), d.id);
  }
  function renderPagesToCanvas(d, which) {
    var host = document.createElement('div'); host.style.cssText = 'position:fixed;left:-10000px;top:0'; host.innerHTML = '<style>' + PF_CSS + '</style>' + formPages(d, which); document.body.appendChild(host);
    var imgs = $$('img', host);
    return Promise.all(imgs.map(function (i) { return i.complete ? 1 : new Promise(function (r) { i.onload = i.onerror = r; }); })).then(function () { return E.lib('h2c'); }).then(function (h2c) {
      return $$('.pf-page', host).reduce(function (p, pg) { return p.then(function (acc) { return h2c(pg, { scale: 2, useCORS: true, backgroundColor: '#fff' }).then(function (c) { acc.push(c); return acc; }); }); }, Promise.resolve([]));
    }).then(function (cs) { host.remove(); return cs; }, function (e) { host.remove(); throw e; });
  }
  function formPdf(d, which) {
    return Promise.all([renderPagesToCanvas(d, which), E.lib('jspdf')]).then(function (r) {
      var pdf = new r[1]({ unit: 'pt', format: 'a4', orientation: 'portrait' });
      r[0].forEach(function (c, i) { if (i) pdf.addPage(); pdf.addImage(c.toDataURL('image/jpeg', 0.92), 'JPEG', 0, 0, 595.28, 841.89); });
      return pdf.output('blob');
    });
  }
  function save(blob, name) { var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 4000); }
  function exportPdf(d, which) { setBusy('تجهيز PDF…'); return formPdf(d, which).then(function (b) { setBusy(''); save(b, 'استمارة الالتزام والامتثال - ' + d.id + '.pdf'); audit('تصدير PDF', '', d.id); }, function (e) { setBusy(''); throw e; }); }
  function corRows(all) {
    return Object.keys(S.cor).map(function (k) { return S.cor[k]; }).filter(function (c) { return all || c.day === S.dayId || !c.closed; }).map(function (c) { return [c.day, c.item, E.ITEMS[c.item - 1].short, E.scoreName(c.lv) + ' (' + c.lv + ')', c.note, c.action, c.owner, c.due, (c.newEv || []).map(function (id) { return S.ev[id] ? S.ev[id].name : ''; }).join('، '), c.re == null ? '' : E.scoreName(c.re) + ' (' + c.re + ')', c.reDate, c.closed ? 'مغلق' : 'مفتوح']; });
  }
  function exportXlsx(all) {
    return E.lib('xlsx').then(function (X) {
      var wb = X.utils.book_new();
      var ws = X.utils.aoa_to_sheet([['اليوم', 'رقم البند', 'بند التحقق', 'مستوى التحقق في الزيارة', 'الملاحظة', 'الإجراء التصحيحي المطلوب', 'الجهة المسؤولة', 'موعد المعالجة', 'الشاهد الجديد', 'نتيجة إعادة التحقق', 'تاريخ إعادة التحقق', 'حالة الإغلاق']].concat(corRows(true)));
      ws['!cols'] = [12, 8, 34, 18, 40, 50, 22, 12, 30, 18, 14, 10].map(function (w) { return { wch: w }; });
      X.utils.book_append_sheet(wb, ws, 'سجل المتابعة');
      if (all) {
        var rows = [['اليوم', 'الهجري', 'الحالة'].concat(E.ITEMS.map(function (it) { return 'البند ' + it.n; })).concat(['المجموع', 'النسبة %', 'المستوى', 'اعتمدها'])];
        Object.keys(S.days).sort().forEach(function (k) { var x = S.days[k], r = result(x); rows.push([k, E.hijriStr(E.fromIso(k)), x.status === 'approved' ? 'معتمدة' : 'مسودة'].concat(x.items.map(function (i) { return i.excl ? 'مستبعد' : i.appr == null ? '' : i.appr; })).concat([r.total == null ? '' : r.total, r.pct == null ? '' : r.pct, r.level ? r.level.name : '', x.approvedBy || ''])); });
        var w2 = X.utils.aoa_to_sheet(rows); X.utils.book_append_sheet(wb, w2, 'الاستمارات اليومية');
      }
      wb.Workbook = { Views: [{ RTL: true }] };
      save(new Blob([X.write(wb, { type: 'array', bookType: 'xlsx' })], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), (all ? 'سجل الالتزام والامتثال' : 'سجل متابعة المعالجة') + ' - ' + today() + '.xlsx');
      audit('تصدير Excel', all ? 'كل الاستمارات' : 'سجل المتابعة');
    });
  }
  function evCover(d, evs) {
    var host = document.createElement('div'); host.style.cssText = 'position:fixed;left:-10000px;top:0;width:794px;padding:40px;background:#fff;font-family:"IBM Plex Sans Arabic",Tahoma,sans-serif;direction:rtl;color:#0b2b46';
    host.innerHTML = '<h1 style="font-size:24px;margin:0 0 6px">ملف شواهد الالتزام والامتثال</h1><p style="margin:0 0 18px;color:#476">' + esc(S.settings.schoolName) + ' — ' + esc(fmtD(d.id)) + '</p><table style="width:100%;border-collapse:collapse;font-size:13px">' + E.ITEMS.map(function (it) { var L = evs.filter(function (e) { return e.item === it.n; }); return '<tr><td style="border:1px solid #cdd;padding:6px;width:30px;background:#0b3d4f;color:#fff;text-align:center">' + it.n + '</td><td style="border:1px solid #cdd;padding:6px">' + esc(it.short) + '</td><td style="border:1px solid #cdd;padding:6px">' + (L.map(function (e) { return esc(e.name); }).join('<br>') || '—') + '</td><td style="border:1px solid #cdd;padding:6px;text-align:center">' + E.scoreName(d.items[it.n - 1].excl ? 'x' : d.items[it.n - 1].appr) + '</td></tr>'; }).join('') + '</table>';
    document.body.appendChild(host);
    return E.lib('h2c').then(function (h) { return h(host, { scale: 2, backgroundColor: '#fff' }); }).then(function (c) { host.remove(); return c; });
  }
  function exportEvPdf(d) {
    setBusy('تجميع PDF الشواهد…'); var evs = dayEv(d.id).filter(function (e) { return e.item; }).sort(function (a, b) { return a.item - b.item; });
    return Promise.all([E.lib('pdflib'), evCover(d, evs)]).then(function (r) {
      var PL = r[0];
      return PL.PDFDocument.create().then(function (doc) {
        return fetch(r[1].toDataURL('image/png')).then(function (x) { return x.arrayBuffer(); }).then(function (png) { return doc.embedPng(png); }).then(function (im) { var pg = doc.addPage([595.28, 841.89]), sc = Math.min(595.28 / im.width, 841.89 / im.height); pg.drawImage(im, { x: 0, y: 841.89 - im.height * sc, width: im.width * sc, height: im.height * sc }); })
          .then(function () {
            return evs.reduce(function (p, ev) {
              return p.then(function () {
                return getBlob(ev).then(function (b) {
                  if (!b) return;
                  return b.arrayBuffer().then(function (buf) {
                    if (ev.ext === 'pdf') return PL.PDFDocument.load(buf, { ignoreEncryption: true }).then(function (src) { return doc.copyPages(src, src.getPageIndices()); }).then(function (ps) { ps.forEach(function (x) { doc.addPage(x); }); }).catch(function () { });
                    if (/^(png|jpe?g)$/.test(ev.ext)) return (ev.ext === 'png' ? doc.embedPng(buf) : doc.embedJpg(buf)).then(function (im) { var pg = doc.addPage([595.28, 841.89]), sc = Math.min(555 / im.width, 800 / im.height); pg.drawImage(im, { x: (595.28 - im.width * sc) / 2, y: (841.89 - im.height * sc) / 2, width: im.width * sc, height: im.height * sc }); }).catch(function () { });
                  });
                });
              });
            }, Promise.resolve());
          }).then(function () { return doc.save(); });
      });
    }).then(function (bytes) { setBusy(''); save(new Blob([bytes], { type: 'application/pdf' }), 'شواهد الالتزام - ' + d.id + '.pdf'); audit('تصدير PDF الشواهد', evs.length + ' شاهدًا', d.id); }, function (e) { setBusy(''); throw e; });
  }
  function exportZip(d, week) {
    setBusy('تجهيز ZIP…');
    var ws = E.weekStart(d.id), evs = Object.keys(S.ev).map(function (k) { return S.ev[k]; }).filter(function (e) { return !e.removed && (week ? e.day >= ws && e.day <= E.addDays(ws, 6) : e.day === d.id); });
    return Promise.all([E.lib('jszip'), week ? null : formPdf(d, [1, 2, 3, 4, 5])]).then(function (r) {
      var z = new r[0]();
      if (r[1]) z.file('01 - الاستمارة اليومية ' + d.id + '.pdf', r[1]);
      var miss = [];
      return evs.reduce(function (p, ev) { return p.then(function () { return getBlob(ev).then(function (b) { var dir = (ev.item ? 'البند ' + (ev.item < 10 ? '0' : '') + ev.item + ' - ' + E.ITEMS[ev.item - 1].short : 'بانتظار التصنيف') + (week ? '/' + ev.day : ''); if (b) z.file(dir + '/' + ev.name, b); else miss.push(ev.name); }); }); }, Promise.resolve()).then(function () {
        z.file('ملخص.txt', 'رحلة الالتزام والامتثال اليومي\n' + S.settings.schoolName + '\n' + (week ? 'شواهد الأسبوع من ' + ws : fmtD(d.id)) + '\n\n' + E.ITEMS.map(function (it) { return 'البند ' + it.n + ' — ' + it.short + ': ' + evs.filter(function (e) { return e.item === it.n; }).length + ' شواهد' + (week ? '' : ' — ' + E.scoreName(d.items[it.n - 1].excl ? 'x' : d.items[it.n - 1].appr)); }).join('\n') + (miss.length ? '\n\nملفات غير متاحة على هذا الجهاز (موجودة في المجلد الذكي): ' + miss.join('، ') : ''));
        return z.generateAsync({ type: 'blob' });
      });
    }).then(function (b) { setBusy(''); save(b, (week ? 'شواهد الأسبوع - ' + ws : 'ملف الزيارة - ' + d.id) + '.zip'); audit('تنزيل ZIP', evs.length + ' شاهدًا', d.id); }, function (e) { setBusy(''); throw e; });
  }
  function backup() {
    var data = { v: 1, at: now(), settings: S.settings, days: S.days, ev: S.ev, cor: S.cor };
    enc(data).then(function (b) { save(new Blob([JSON.stringify({ app: 'mk-compliance', enc: b })], { type: 'application/json' }), 'نسخة احتياطية - الالتزام والامتثال - ' + today() + '.json'); audit('نسخة احتياطية', ''); });
  }
  function restore(f) {
    if (!f || !confirm('استعادة البيانات من النسخة؟ تُضاف كنسخ جديدة دون حذف أي سجل حالي.')) return;
    f.text().then(function (t) { return dec(JSON.parse(t).enc); }).then(function (data) {
      var ps = [put('settings', data.settings)];
      Object.keys(data.days || {}).forEach(function (k) { ps.push(put('day:' + k, data.days[k])); });
      Object.keys(data.ev || {}).forEach(function (k) { ps.push(put('ev:' + k, data.ev[k])); });
      Object.keys(data.cor || {}).forEach(function (k) { ps.push(put('cor:' + k, data.cor[k])); });
      return Promise.all(ps);
    }).then(function () { audit('استعادة نسخة احتياطية', f.name); return loadAll(); }).then(function () { toast('اكتملت الاستعادة'); render(); }, function (e) { toast('تعذّرت الاستعادة: ' + (e.message || 'الملف لا يخص هذه المدرسة')); });
  }

  /* ================= التركيب ================= */
  window.COMPLIANCE = {
    inbox: function () { if (S && S.ready) { S.inboxCount = (S.inboxCount || 0) + 1; processInbox(); } },
    mount: function (root, ctx) {
      var ses = ctx.SES || {}, role = ctx.role;
      if (role !== 'principal' && role !== 'admin') { root.innerHTML = '<p class="cm-empty">هذه الصفحة خاصة بمدير المدرسة ومدير الموقع.</p>'; return; }
      if (!ses.compliance || !ses.compliance.ck) { root.innerHTML = '<div class="cm"><section class="cm-card"><h3>يلزم تسجيل الدخول من جديد</h3><p>مفتاح تشفير سجلات الالتزام يصل مع حسابك عند تسجيل الدخول. سجّل الخروج ثم الدخول مرة أخرى لتفعيل الصفحة.</p></section></div>'; return; }
      var keep = S && S.key && S.role === role ? S : null;
      S = keep || { ctx: ctx, role: role, tab: 'home', dayId: today(), days: {}, ev: {}, cor: {}, audit: [], srv: [], alertsSrv: [], agentLog: [], chat: [{ who: 'agent', html: 'أهلًا ' + esc(ses.name || '') + '. أنا مساعد المدير الذكي للالتزام والامتثال. اكتب أمرًا أو اختر من الاقتراحات أدناه.' }], cloudState: 'wait', folder: null };
      S.ctx = ctx; S.root = root;
      if (keep) { render(); return; }
      root.innerHTML = '<div class="cm"><section class="cm-card"><p>جارٍ فتح السجلات المشفّرة…</p></section></div>';
      S.settings = fixSettings({});
      function tmo(p, ms, v) { return Promise.race([p, new Promise(function (r) { setTimeout(function () { r(v); }, ms); })]); }
      crypto.subtle.importKey('raw', b64u8(ses.compliance.ck), 'AES-GCM', false, ['encrypt', 'decrypt']).then(function (k) { S.key = k; return tmo(idb('meta', 'get', 'folder'), 3000, null); })
        .then(function (h) { S.folder = h || null; return tmo(loadAll().catch(function () { }), 15000, 'timeout'); })
        .then(function (t) { if (t === 'timeout' && S.cloudState !== 'ok') { S.cloudState = 'fail'; S.syncErr = 'انتهت مهلة الاتصال بقاعدة البيانات'; } S.ready = true; if (!S.days[S.dayId] && isSchoolDay(S.dayId)) S.days[S.dayId] = newDay(S.dayId); render(); processInbox(); tick(); if (!S.timer) S.timer = setInterval(function () { tick(); var b = $('.cm-hdr .cm-bell i'); if (b) b.textContent = alerts().length || ''; }, 30000); });
    }
  };
  /* ملخص للرئيسية ولوحة المؤشرات (لمدير المدرسة ومدير الموقع فقط — يتطلب مفتاح الحساب) */
  window.COMPLIANCE.summary = function (ck, from) {
    var key;
    function d64(b) { var a = b64u8(b); return crypto.subtle.decrypt({ name: 'AES-GCM', iv: a.subarray(0, 12) }, key, a.subarray(12)).then(function (pt) { return JSON.parse(new TextDecoder().decode(pt)); }); }
    var V = 'https://www.gstatic.com/firebasejs/10.12.2/';
    return crypto.subtle.importKey('raw', b64u8(ck), 'AES-GCM', false, ['decrypt']).then(function (k) { key = k; })
      .then(function () { return window.firebase && firebase.firestore ? null : loadScript(V + 'firebase-app-compat.js').then(function () { return loadScript(V + 'firebase-firestore-compat.js'); }); })
      .then(function () {
        var app = (firebase.apps || []).filter(function (a) { return a.name === 'school'; })[0] || firebase.initializeApp(FB, 'school'), c = app.firestore().collection(COL);
        return Promise.all([c.where('k', '>=', 'day:' + from).where('k', '<', 'day;').get(), c.where('k', '>=', 'cor:').where('k', '<', 'cor;').get(), c.where('k', '==', 'settings').get()]);
      }).then(function (ss) {
        var L = {};
        return Promise.all(ss.map(function (snap) { return Promise.all(snap.docs.map(function (d) { var x = d.data(), at = x.at && x.at.toMillis ? x.at.toMillis() : 0; return d64(x.b).then(function (v) { if (!L[x.k] || L[x.k].at <= at) L[x.k] = { at: at, v: v }; }, function () { }); })); })).then(function () { return L; });
      }).then(function (L) {
        var st = (L.settings && L.settings.v) || {}, sdays = st.days || [0, 1, 2, 3, 4], hol = st.holidays || [], out = [], corOpen = 0;
        Object.keys(L).forEach(function (k) {
          if (k.indexOf('cor:') === 0 && !L[k].v.closed) corOpen++;
          if (k.indexOf('day:') !== 0) return;
          var d = L[k].v, items = (d.items || []).filter(function (x) { return !x.excl; }), max = items.length * 2;
          var appr = items.filter(function (x) { return x.appr === 0 || x.appr === 1 || x.appr === 2; }), done = items.length > 0 && appr.length === items.length;
          var sum = appr.reduce(function (a, x) { return a + x.appr; }, 0), prov = items.reduce(function (a, x) { var v = x.appr != null ? x.appr : x.sug; return a + (v || 0); }, 0);
          var pct = done && max ? Math.round(sum / max * 1000) / 10 : null;
          out.push({ id: d.id || k.slice(4), status: d.status || 'draft', pct: pct, prov: max ? Math.round(prov / max * 1000) / 10 : null, level: pct == null ? null : E.level(pct), approved: appr.length, count: items.length, by: d.approvedBy || '' });
        });
        out.sort(function (a, b) { return a.id < b.id ? -1 : 1; });
        return { days: out, schoolDays: sdays, holidays: hol, target: st.target || 90, corOpen: corOpen };
      });
  };

})();
