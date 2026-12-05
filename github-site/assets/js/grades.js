/* رصد درجات الطلاب — لكل معلم نموذج بطلاب مادته حسب دليل توزيع الدرجات.
   قوائم الطلاب تصل مشفّرة مع حساب المعلم، والدرجات تُحفظ في Firestore مشفّرة بمفتاح لا يملكه إلا منسوبو المدرسة،
   فلا يستطيع أحد من خارجها قراءتها. كل حفظ يُضاف كنسخة جديدة، ويُعتمد أحدث نسخة سليمة. */
window.GRADES = (function () {
  'use strict';
  var SCHEME = [ /* دليل توزيع الدرجات */
    { k: 'part', label: 'المشاركة', max: 5 },
    { k: 'hw', label: 'الواجبات', max: 5 },
    { k: 'test', label: 'الاختبار', max: 10 }
  ];
  var TOTAL = SCHEME.reduce(function (a, x) { return a + x.max; }, 0);
  var PERIODS = { p1: 'الفترة الأولى', p2: 'الفترة الثانية' };
  var FB = { apiKey: 'AIzaSyBvvZ3itXIu0p-XuGellYVBY-VGjn3yAzU', authDomain: 'masarat-markaziyah.firebaseapp.com', projectId: 'masarat-markaziyah', storageBucket: 'masarat-markaziyah.firebasestorage.app', messagingSenderId: '1061511909502', appId: '1:1061511909502:web:a907f4410b00c54a84082f' };
  var C, G, root, col = null, key = null, docs = [], period = 'p2', cur = null, data = {}, dirty = false, cloudState = 'wait';
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  function tname(id) { var t = (C.teachers || []).filter(function (x) { return x.id === id; })[0]; return t ? t.name : id; }

  /* ---------- crypto ---------- */
  function b64u8(s) { var b = atob(s), a = new Uint8Array(b.length); for (var i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return a; }
  function u8b64(a) { var s = ''; for (var i = 0; i < a.length; i += 0x8000) s += String.fromCharCode.apply(null, a.subarray(i, i + 0x8000)); return btoa(s); }
  function getKey() { return key ? Promise.resolve(key) : crypto.subtle.importKey('raw', b64u8(G.gk), 'AES-GCM', false, ['encrypt', 'decrypt']).then(function (k) { key = k; return k; }); }
  function encrypt(obj) {
    var iv = crypto.getRandomValues(new Uint8Array(12));
    return getKey().then(function (k) { return crypto.subtle.encrypt({ name: 'AES-GCM', iv: iv }, k, new TextEncoder().encode(JSON.stringify(obj))); })
      .then(function (ct) { var o = new Uint8Array(12 + ct.byteLength); o.set(iv); o.set(new Uint8Array(ct), 12); return u8b64(o); });
  }
  function decrypt(b) {
    var a = b64u8(b);
    return getKey().then(function (k) { return crypto.subtle.decrypt({ name: 'AES-GCM', iv: a.subarray(0, 12) }, k, a.subarray(12)); })
      .then(function (pt) { return JSON.parse(new TextDecoder().decode(pt)); });
  }

  /* ---------- cloud ---------- */
  function loadScript(src) { return new Promise(function (res, rej) { var x = document.createElement('script'); x.src = src; x.onload = res; x.onerror = rej; document.head.appendChild(x); }); }
  function cloud() {
    if (col) return Promise.resolve(col);
    var V = 'https://www.gstatic.com/firebasejs/10.12.2/';
    return (window.firebase && firebase.firestore ? Promise.resolve() : loadScript(V + 'firebase-app-compat.js').then(function () { return loadScript(V + 'firebase-firestore-compat.js'); }))
      .then(function () {
        var app = (firebase.apps || []).filter(function (a) { return a.name === 'school'; })[0] || firebase.initializeApp(FB, 'school');
        col = app.firestore().collection('school_grades'); return col;
      });
  }
  function fetchDocs() {
    return cloud().then(function (c) { return c.get(); }).then(function (snap) {
      var raw = snap.docs.map(function (d) { var x = d.data(); return { id: d.id, t: x.t, p: x.p, at: x.at && x.at.toMillis ? x.at.toMillis() : 0, b: x.b }; });
      return Promise.all(raw.map(function (r) { return decrypt(r.b).then(function (v) { r.v = v; return r; }, function () { return null; }); }));
    }).then(function (list) {
      docs = list.filter(function (r) { return r && r.v && r.v.t === r.t && r.v.p === r.p; });
      cloudState = 'ok';
    }, function (e) { console.warn('grades cloud', e); cloudState = 'fail'; });
  }
  function latest(t, p) { return docs.filter(function (d) { return d.t === t && d.p === p; }).sort(function (a, b) { return b.at - a.at; })[0] || null; }

  /* ---------- local draft ---------- */
  function lkey(t, p) { return 'mk-grades-' + t + '-' + p; }
  function loadDraft(t, p) { try { return JSON.parse(localStorage.getItem(lkey(t, p))); } catch (e) { return null; } }
  function saveDraft() { try { localStorage.setItem(lkey(cur, period), JSON.stringify({ at: Date.now(), g: data })); } catch (e) { } }

  /* ---------- helpers ---------- */
  function sid(r) { return r.subj + '|' + r.grade + '|' + r.school + '|' + r.name; }
  function groups(list) {
    var m = {}, order = [];
    list.forEach(function (r) { var k = r.subj + ' — الصف ' + r.grade; if (!m[k]) { m[k] = []; order.push(k); } m[k].push(r); });
    return order.map(function (k) { return { title: k, rows: m[k] }; });
  }
  function total(g) { if (!g) return ''; var n = 0, any = false; SCHEME.forEach(function (s) { if (g[s.k] !== '' && g[s.k] != null) { n += +g[s.k]; any = true; } }); return any ? Math.round(n * 100) / 100 : ''; }
  function complete(g) { return g && SCHEME.every(function (s) { return g[s.k] !== '' && g[s.k] != null; }); }
  function fmtTime(ms) { return ms ? new Date(ms).toLocaleString('ar-SA-u-ca-islamic-umalqura-nu-latn', { dateStyle: 'medium', timeStyle: 'short' }) : ''; }

  /* ---------- views ---------- */
  function shell() {
    var ids = Object.keys(G.roster).filter(function (t) { return G.roster[t].length; });
    if (!cur || ids.indexOf(cur) < 0) cur = (C.SES.teacherId && G.roster[C.SES.teacherId] && G.roster[C.SES.teacherId].length) ? C.SES.teacherId : ids[0];
    root.innerHTML =
      '<div class="card gr-top"><div class="gr-sel">' +
      (G.all ? '<div class="form-row"><label>المعلم</label><select class="input" id="grT">' + ids.map(function (t) { return '<option value="' + t + '"' + (t === cur ? ' selected' : '') + '>' + C.esc(tname(t)) + '</option>'; }).join('') + '</select></div>' : '<div><small class="muted">المعلم</small><b style="display:block;font-size:1.1rem">' + C.esc(tname(cur)) + '</b></div>') +
      '<div class="form-row"><label>الفترة</label><select class="input" id="grP">' + Object.keys(PERIODS).map(function (p) { return '<option value="' + p + '"' + (p === period ? ' selected' : '') + '>' + PERIODS[p] + '</option>'; }).join('') + '</select></div></div>' +
      '<div class="gr-scheme"><b>دليل توزيع الدرجات</b>' + SCHEME.map(function (s) { return '<span class="pill">' + s.label + ' ' + C.ar(s.max) + '</span>'; }).join('') + '<span class="pill gold">المجموع ' + C.ar(TOTAL) + '</span></div>' +
      '<div id="grStatus" class="muted gr-status"></div></div>' +
      (G.all ? '<div id="grOverview"></div>' : '') +
      '<form id="grForm" autocomplete="off"></form>' +
      '<div class="wk-bar"><button class="btn primary" type="button" id="grSave">💾 حفظ وإرسال الدرجات</button><button class="btn ghost" type="button" id="grCsv">⬇ تصدير Excel</button><button class="btn ghost" type="button" id="grPrint">🖨 طباعة الكشف</button>' +
      (G.all ? '<button class="btn ghost" type="button" id="grAll">⬇ تصدير درجات جميع المعلمين</button>' : '') + '<span class="muted" id="grState" style="font-size:.85rem"></span></div>';
    if ($('#grT')) $('#grT').onchange = function () { if (dirty && !confirmLeave()) { this.value = cur; return; } cur = this.value; load(); };
    $('#grP').onchange = function () { if (dirty && !confirmLeave()) { this.value = period; return; } period = this.value; load(); };
    $('#grSave').onclick = save; $('#grCsv').onclick = function () { csv([cur]); }; $('#grPrint').onclick = printSheet;
    if ($('#grAll')) $('#grAll').onclick = function () { csv(ids); };
    var f = $('#grForm');
    f.addEventListener('input', onInput);
    load();
  }
  function confirmLeave() { var b = $('#grState'); if (b && b.dataset.warn) { b.dataset.warn = ''; return true; } if (b) { b.dataset.warn = 1; b.textContent = 'لديك تغييرات غير محفوظة — كرّر الاختيار للمتابعة دون حفظ'; } return false; }
  function load() {
    dirty = false;
    var c = latest(cur, period), d = loadDraft(cur, period);
    data = (d && (!c || d.at > c.at) ? d.g : (c ? c.v.g : {})) || {};
    if (d && c && d.at > c.at) { dirty = true; }
    form(); status(); if (G.all) overview();
  }
  function status() {
    var c = latest(cur, period), s = $('#grStatus');
    var cs = cloudState === 'ok' ? '' : cloudState === 'fail' ? '<span style="color:#B4472F">● تعذّر الاتصال بقاعدة البيانات؛ تُحفظ الدرجات في هذا الجهاز وتُرسل عند عودة الاتصال.</span> ' : '● جارٍ الاتصال… ';
    s.innerHTML = cs + (c ? '● آخر إرسال: ' + C.esc(fmtTime(c.at)) : '● لم تُرسل درجات هذه الفترة بعد.');
    var st = $('#grState'); if (st) st.textContent = dirty ? 'تغييرات غير مرسلة' : (c ? 'مُرسلة' : '');
  }
  function form() {
    var list = G.roster[cur] || [];
    $('#grForm').innerHTML = groups(list).map(function (gp) {
      return '<section class="card wk-sec"><h3>' + C.esc(gp.title) + ' <span class="pill">' + C.ar(gp.rows.length) + ' طلاب</span></h3><div class="table-wrap"><table class="gr-t"><thead><tr><th>#</th><th>اسم الطالب</th><th>المدرسة</th>' +
        SCHEME.map(function (s) { return '<th>' + s.label + '<small>من ' + C.ar(s.max) + '</small></th>'; }).join('') + '<th>المجموع<small>من ' + C.ar(TOTAL) + '</small></th><th>ملاحظات</th></tr></thead><tbody>' +
        gp.rows.map(function (r, i) {
          var id = sid(r), g = data[id] || {};
          return '<tr data-sid="' + C.esc(id) + '"><td>' + C.ar(i + 1) + '</td><td class="nm">' + C.esc(r.name) + '</td><td>' + C.esc(r.school.replace('ابتدائية ', '')) + '</td>' +
            SCHEME.map(function (s) { return '<td><input class="input gr-n" type="number" inputmode="decimal" min="0" max="' + s.max + '" step="0.5" data-f="' + s.k + '" value="' + C.esc(g[s.k] == null ? '' : g[s.k]) + '"></td>'; }).join('') +
            '<td class="gr-sum">' + C.esc(total(g)) + '</td><td><input class="input gr-note" data-f="note" value="' + C.esc(g.note || '') + '" placeholder="—"></td></tr>';
        }).join('') + '</tbody></table></div></section>';
    }).join('') || '<div class="empty">لا يوجد طلاب مسجلون لهذا المعلم.</div>';
  }
  function onInput(e) {
    var el = e.target, tr = el.closest('tr[data-sid]'); if (!tr || !el.dataset.f) return;
    var id = tr.dataset.sid, f = el.dataset.f, g = data[id] || (data[id] = {});
    if (f === 'note') g.note = el.value;
    else {
      var s = SCHEME.filter(function (x) { return x.k === f; })[0], v = el.value;
      if (v !== '' && (isNaN(+v) || +v < 0 || +v > s.max)) { el.classList.add('bad'); el.title = 'القيمة بين ٠ و' + s.max; return; }
      el.classList.remove('bad'); el.title = ''; g[f] = v === '' ? '' : +v;
      tr.querySelector('.gr-sum').textContent = total(g);
    }
    dirty = true; saveDraft(); var st = $('#grState'); if (st) st.textContent = 'تغييرات غير مرسلة';
  }
  function save() {
    if ($$('#grForm .bad').length) { C.toast('صحّح الخانات الملوّنة بالأحمر أولًا'); return; }
    var list = G.roster[cur] || [], missing = list.filter(function (r) { return !complete(data[sid(r)]); }).length;
    var btn = $('#grSave'); btn.disabled = true; btn.textContent = 'جارٍ الإرسال…';
    var payload = { t: cur, p: period, g: data, by: C.SES.name || '', at: Date.now() };
    cloud().then(function (c) {
      return encrypt(payload).then(function (b) { return c.add({ t: cur, p: period, b: b, at: firebase.firestore.FieldValue.serverTimestamp() }); });
    }).then(function () { return fetchDocs(); }).then(function () {
      dirty = false; try { localStorage.removeItem(lkey(cur, period)); } catch (e) { }
      C.toast(missing ? 'أُرسلت الدرجات — بقي ' + missing + ' طالب لم تكتمل درجاتهم' : 'أُرسلت الدرجات كاملة');
      status(); if (G.all) overview();
    }, function (e) { console.warn(e); C.toast('تعذّر الإرسال — الدرجات محفوظة في هذا الجهاز، أعد المحاولة لاحقًا'); })
      .then(function () { btn.disabled = false; btn.textContent = '💾 حفظ وإرسال الدرجات'; });
  }
  function overview() {
    var el = $('#grOverview'); if (!el) return;
    var ids = Object.keys(G.roster).filter(function (t) { return G.roster[t].length; });
    el.innerHTML = '<div class="card" style="margin-bottom:1rem"><h3>متابعة رصد الدرجات — ' + PERIODS[period] + '</h3><div class="table-wrap"><table><thead><tr><th>المعلم</th><th>المادة</th><th>الطلاب</th><th>مكتمل</th><th>آخر إرسال</th><th></th></tr></thead><tbody>' +
      ids.map(function (t) {
        var L = G.roster[t], c = latest(t, period), g = c ? c.v.g : {}, n = L.filter(function (r) { return complete(g[sid(r)]); }).length;
        var subj = L.map(function (r) { return r.subj; }).filter(function (x, i, a) { return a.indexOf(x) === i; }).join('، ');
        return '<tr><td><b>' + C.esc(tname(t)) + '</b></td><td>' + C.esc(subj) + '</td><td>' + C.ar(L.length) + '</td><td><span class="pill' + (n === L.length ? ' gold' : '') + '">' + C.ar(n) + ' / ' + C.ar(L.length) + '</span></td><td>' + (c ? C.esc(fmtTime(c.at)) : '<span class="muted">لم يُرسل</span>') + '</td><td><button class="btn sm ghost" type="button" data-open="' + t + '">عرض</button></td></tr>';
      }).join('') + '</tbody></table></div></div>';
    $$('[data-open]', el).forEach(function (b) { b.onclick = function () { cur = b.dataset.open; if ($('#grT')) $('#grT').value = cur; load(); $('#grForm').scrollIntoView({ behavior: 'smooth' }); }; });
  }
  function rowsFor(t) {
    var c = latest(t, period), g = t === cur ? data : (c ? c.v.g : {});
    return (G.roster[t] || []).map(function (r) { var x = g[sid(r)] || {}; return [tname(t), r.subj, r.name, r.grade, r.school].concat(SCHEME.map(function (s) { return x[s.k] == null ? '' : x[s.k]; }), [total(x), x.note || '']); });
  }
  function csv(ids) {
    var head = ['اسم المعلم', 'المادة', 'اسم الطالب', 'الصف', 'المدرسة'].concat(SCHEME.map(function (s) { return s.label + ' من ' + s.max; }), ['المجموع من ' + TOTAL, 'ملاحظات']);
    var lines = [head].concat([].concat.apply([], ids.map(rowsFor)));
    var txt = '﻿' + lines.map(function (r) { return r.map(function (v) { v = String(v == null ? '' : v); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }).join(','); }).join('\r\n');
    var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([txt], { type: 'text/csv;charset=utf-8' }));
    a.download = 'درجات-' + PERIODS[period] + '-' + (ids.length > 1 ? 'جميع-المعلمين' : tname(ids[0])) + '.csv'; document.body.appendChild(a); a.click(); a.remove();
  }
  function printSheet() {
    var w = document.createElement('div'); w.id = 'wkPrint';
    var list = G.roster[cur] || [];
    w.innerHTML = '<div class="wk-pbar"><b>كشف رصد الدرجات</b><span style="flex:1"></span><button class="btn gold" id="grDoPrint">🖨 طباعة / حفظ PDF</button><button class="btn ghost" id="grClose">إغلاق</button></div><div class="wk-pages">' +
      groups(list).map(function (gp) {
        return '<div class="wk-page gr-page"><div class="gr-ph"><div>المملكة العربية السعودية<br>وزارة التعليم<br>الإدارة العامة للتعليم بمنطقة حائل<br>المدرسة المركزية للبنين بحائل</div><img src="assets/img/logo.jpg" alt=""></div>' +
          '<h1 class="wk-title">كشف رصد درجات ' + C.esc(gp.title) + ' — ' + PERIODS[period] + '</h1><p class="wk-line">المعلم: <b>' + C.esc(tname(cur)) + '</b> &nbsp;·&nbsp; دليل التوزيع: ' + SCHEME.map(function (s) { return s.label + ' ' + s.max; }).join(' + ') + ' = ' + TOTAL + '</p>' +
          '<table class="wk-pt c"><thead><tr><th style="width:6%">م</th><th style="width:30%">اسم الطالب</th><th>المدرسة</th>' + SCHEME.map(function (s) { return '<th>' + s.label + ' (' + s.max + ')</th>'; }).join('') + '<th>المجموع (' + TOTAL + ')</th><th>ملاحظات</th></tr></thead><tbody>' +
          gp.rows.map(function (r, i) { var x = data[sid(r)] || {}; return '<tr><td>' + (i + 1) + '</td><td style="text-align:right">' + C.esc(r.name) + '</td><td>' + C.esc(r.school.replace('ابتدائية ', '')) + '</td>' + SCHEME.map(function (s) { return '<td>' + C.esc(x[s.k] == null ? '' : x[s.k]) + '</td>'; }).join('') + '<td><b>' + C.esc(total(x)) + '</b></td><td>' + C.esc(x.note || '') + '</td></tr>'; }).join('') +
          '</tbody></table><table class="wk-pt wk-sign" style="margin-top:12mm"><thead><tr><th>المعلم</th><th>مدير المدرسة</th></tr></thead><tbody><tr><td>الاسم: ' + C.esc(tname(cur)) + '</td><td>الاسم: أ. طلال خليف الشمري</td></tr><tr><td>التوقيع:</td><td>التوقيع:</td></tr></tbody></table></div>';
      }).join('') + '</div>';
    document.body.appendChild(w); document.body.classList.add('wk-printing');
    $('#grClose').onclick = function () { w.remove(); document.body.classList.remove('wk-printing'); };
    $('#grDoPrint').onclick = function () { window.print(); };
  }

  return {
    mount: function (el, ctx) {
      root = el; C = ctx;
      if (!ctx.AUTH) { el.innerHTML = '<div class="empty">نموذج رصد الدرجات متاح في الموقع المنشور بعد تسجيل الدخول بحساب المعلم.</div>'; return; }
      G = ctx.SES && ctx.SES.grades;
      if (!G) { el.innerHTML = '<div class="empty">سجّل الخروج ثم الدخول مرة أخرى لتحميل قائمة طلابك.</div>'; return; }
      if (!window.crypto || !crypto.subtle) { el.innerHTML = '<div class="empty">افتح الموقع عبر رابط https.</div>'; return; }
      shell();
      fetchDocs().then(function () { if (!dirty) load(); else { status(); if (G.all) overview(); } });
    }
  };
})();
