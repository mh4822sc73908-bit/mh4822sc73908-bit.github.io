/* المنصة التشغيلية لمتابعة المدارس الملحقة الجديدة — الواجهة
   لا تُخزَّن أي بيانات في المتصفح؛ كل قراءة وكتابة عبر الخادم وبصلاحيات يتحقق منها الخادم. */
(function () {
  'use strict';
  var app = document.getElementById('app');
  var ME = null;
  var SHORT_OWN = { school: 'المدرسة', admin: 'الإدارة', hr: 'الشؤون', supply: 'التوريد' };
  var OWN = { done: 'مكتملة', school: 'مطلوب من المدرسة', admin: 'بانتظار الإدارة', hr: 'بانتظار شؤون المعلمين', supply: 'بانتظار التوريد' };

  /* ---------- أدوات ---------- */
  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function esc(v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function fmt(iso, dateOnly) {
    if (!iso) return '—';
    try { return new Intl.DateTimeFormat('ar-SA-u-ca-gregory-nu-latn', dateOnly ? { timeZone: 'Asia/Riyadh', year: 'numeric', month: '2-digit', day: '2-digit' } : { timeZone: 'Asia/Riyadh', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date(iso)); } catch (e) { return iso; }
  }
  function toast(m, err) { var t = $('#toast'); t.textContent = m; t.className = 'toast' + (err ? ' err' : ''); t.hidden = false; clearTimeout(t._h); t._h = setTimeout(function () { t.hidden = true; }, 4200); }
  var API = (window.ANNEXED && window.ANNEXED.api || '').replace(/\/$/, '');
  var TK = 'aops-t';
  function token(t) { try { if (t === undefined) return sessionStorage.getItem(TK) || ''; if (t) sessionStorage.setItem(TK, t); else sessionStorage.removeItem(TK); } catch (e) { } return t; }
  function api(method, url, body, opt) {
    opt = opt || {};
    var h = {}, t = token();
    if (t) h.authorization = 'Bearer ' + t;
    var b = body;
    if (body && !(body instanceof Blob) && !(body instanceof ArrayBuffer)) { h['content-type'] = 'application/json'; b = JSON.stringify(body); }
    if (opt.type) h['content-type'] = opt.type;
    if (opt.headers) Object.keys(opt.headers).forEach(function (k) { h[k] = opt.headers[k]; });
    return fetch(API + url, { method: method, headers: h, body: b, mode: 'cors', credentials: 'omit' }).then(function (r) {
      var ct = r.headers.get('content-type') || '';
      var p = ct.indexOf('json') > -1 ? r.json() : opt.text ? r.text() : r.blob();
      return p.then(function (d) {
        if (d && d.token) token(d.token);
        if (!r.ok) { var e = new Error((d && d.error) || 'تعذّر تنفيذ الطلب'); e.status = r.status; e.data = d; throw e; }
        return d;
      });
    }, function () { throw new Error('تعذّر الاتصال بالخادم. تحقق من الإنترنت'); });
  }
  // روابط تحتاج صلاحية (تقرير، تصدير، ملفات): تُجلب بالرمز ثم تُفتح أو تُنزّل
  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('[data-auth]'); if (!a) return;
    e.preventDefault();
    var url = a.getAttribute('data-auth'), dl = a.getAttribute('data-download');
    var w = dl ? null : window.open('', '_blank');
    api('GET', url, null, { text: url.indexOf('/api/report/') === 0 }).then(function (d) {
      var blob = typeof d === 'string' ? new Blob([d], { type: 'text/html;charset=utf-8' }) : d;
      var u = URL.createObjectURL(blob);
      if (dl) { var x = document.createElement('a'); x.href = u; x.download = dl; document.body.appendChild(x); x.click(); x.remove(); }
      else if (w) w.location.href = u; else location.href = u;
      setTimeout(function () { URL.revokeObjectURL(u); }, 60000);
    }).catch(function (er) { if (w) w.close(); fail(er); });
  });
  function fail(e) { toast(e.message || 'تعذّر تنفيذ الطلب', true); if (e.status === 401) { token(null); boot(); } }
  function debounce(fn, ms) { var t; return function () { var a = arguments; clearTimeout(t); t = setTimeout(function () { fn.apply(null, a); }, ms); }; }
  function rail(stages, mini) { return '<div class="rail' + (mini ? ' mini' : '') + '" role="img" aria-label="سكة الجاهزية">' + stages.map(function (x) { return '<i class="' + (x.done ? 'done' : x.state) + '" style="flex:' + x.weight + '" title="' + esc((x.label || '') + ' — ' + OWN[x.done ? 'done' : x.state]) + '"></i>'; }).join('') + '</div>'; }
  function legend() { return '<div class="legend">' + Object.keys(OWN).map(function (k) { return '<span class="' + k + '">' + OWN[k] + '</span>'; }).join('') + '</div>'; }
  function v(x) { return x == null || x === '' ? '<span class="muted">غير متوفر</span>' : esc(x); }
  function digits(s) { return String(s == null ? '' : s).replace(/[٠-٩]/g, function (d) { return '٠١٢٣٤٥٦٧٨٩'.indexOf(d); }); }

  /* ---------- الترويسة ---------- */
  $('#burger').onclick = function () { $('#nav').classList.toggle('open'); };
  $('#themeBtn').onclick = function () { var d = document.documentElement, n = d.dataset.theme === 'dark' ? '' : 'dark'; d.dataset.theme = n; try { localStorage.setItem('mk-theme', n); } catch (e) { } };
  function fs(delta) { var cur = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--fs')) || 16; var n = Math.max(13, Math.min(21, cur + delta)); document.documentElement.style.setProperty('--fs', n + 'px'); try { localStorage.setItem('mk-fs', n); } catch (e) { } }
  $('#fsUp').onclick = function () { fs(1); }; $('#fsDown').onclick = function () { fs(-1); };
  function chip() {
    var c = $('#chip');
    if (!ME || !ME.user || ME.stage !== 'full') { c.innerHTML = ''; return; }
    c.innerHTML = '<span class="chip"><span>' + esc(ME.user.display_name || ME.user.username) + ' · ' + esc(ME.user.role_ar) + '</span><button type="button" id="logout">خروج</button></span>';
    $('#logout').onclick = function () { api('POST', '/api/auth/logout').finally(function () { ME = null; token(null); location.hash = '#/'; boot(); }); };
  }

  /* ---------- الإقلاع ---------- */
  function boot() {
    api('GET', '/api/auth/me').then(function (m) {
      ME = m;
      if (!m.user) token(null);
      chip();
      if (!m.user) return loginView();
      if (m.stage === 'otp') return otpView({});
      if (m.stage === 'set_password') return passwordView();
      route();
    }).catch(function () { app.innerHTML = '<div class="notice err">تعذّر الاتصال بالخادم. تحقق من الإنترنت ثم أعد تحميل الصفحة.</div>'; });
  }
  function route() {
    if (!ME || !ME.user || ME.stage !== 'full') return boot();
    var r = ME.user.role;
    if (r === 'annexed_principal') return principal();
    if (r === 'hr') return hrView();
    return adminView();
  }
  window.addEventListener('hashchange', function () { if (ME && ME.stage === 'full') route(); });

  /* ---------- الدخول ---------- */
  function loginView() {
    app.innerHTML = '<section class="login"><h1>المنصة التشغيلية لمتابعة المدارس الملحقة الجديدة</h1>' +
      '<p class="muted">يحضر الطلاب في المدرسة الملحقة، ويتلقون دروس المواد المسندة عن بُعد من المدرسة المركزية. من هنا تستكمل المدرسة بياناتها وتتابع الإدارة جاهزيتها.</p>' +
      '<div class="entries">' +
      '<form class="card entry" id="fP"><h2>دخول مدير المدرسة الملحقة</h2><div class="grid">' +
      '<label class="f">الرقم الوزاري<input type="text" inputmode="numeric" autocomplete="username" name="u" required></label>' +
      '<label class="f">كلمة المرور<span class="h">عند التفعيل الأول: الرقم الوزاري نفسه</span><input type="password" autocomplete="current-password" name="p" required></label>' +
      '<button class="btn primary">دخول</button><button class="btn ghost" type="button" id="recover">نسيت كلمة المرور</button></div><p class="errs" id="eP"></p></form>' +
      '<form class="card entry admin" id="fA"><h2>دخول الإدارة</h2><p class="muted">مدير المدرسة المركزية، موظف المتابعة، شؤون المعلمين، مدير الموقع.</p><div class="grid">' +
      '<label class="f">اسم المستخدم<input type="text" autocomplete="username" name="u" required class="ltr"></label>' +
      '<label class="f">كلمة المرور<input type="password" autocomplete="current-password" name="p" required></label>' +
      '<button class="btn gold">دخول الإدارة</button></div><p class="errs" id="eA"></p></form>' +
      '</div>' + guideCard() + '</section>';
    function bind(id, eid) {
      $(id).onsubmit = function (e) {
        e.preventDefault(); var f = e.target, b = $('button', f); b.disabled = true; $(eid).textContent = '';
        api('POST', '/api/auth/login', { username: digits(f.u.value), password: digits(f.p.value) }).then(function (r) { if (r.stage === 'otp') api('GET', '/api/auth/me').then(function (m) { ME = m; otpView(r); }); else boot(); })
          .catch(function (er) { $(eid).textContent = er.message; b.disabled = false; });
      };
    }
    bind('#fP', '#eP'); bind('#fA', '#eA');
    $('#recover').onclick = function () {
      var u = digits($('#fP').u.value).trim();
      if (!u) { $('#eP').textContent = 'اكتب الرقم الوزاري أولاً ثم اضغط «نسيت كلمة المرور»'; return; }
      api('POST', '/api/auth/recover', { username: u }).then(function (r) { api('GET', '/api/auth/me').then(function (m) { ME = m; otpView(r); }, function () { otpView(r); }); }).catch(function (er) { $('#eP').textContent = er.message; });
    };
  }

  var SUPPORT_WA = 'https://wa.me/966536067250';
  function guideCard() {
    var steps = [
      ['افتح المنصة', 'من هذه الصفحة اختر بطاقة «دخول مدير المدرسة الملحقة».'],
      ['اكتب الرقم الوزاري في الخانتين', 'اسم المستخدم = الرقم الوزاري، وكلمة المرور الأولية = الرقم الوزاري نفسه.'],
      ['أدخل رمز التفعيل', 'يصلك على واتساب من المدرسة المركزية إلى جوالك المعتمد. صالح 60 دقيقة ولمرة واحدة.'],
      ['عيّن كلمة مرور خاصة بك', '10 أحرف على الأقل تجمع حروفاً وأرقاماً. تتوقف الكلمة الأولية بعدها نهائياً.'],
      ['راجع بطاقة مدرستك', 'اضغط «أؤكد صحة البيانات» أو «طلب تصحيح» إن وجدت خطأً.'],
      ['اتبع الخطوة التالية', 'اقرأ الدليل وأقرّ به، ثم أكمل الطلاب والمعلمين ومواد العجز والأجهزة. تُحفظ مسوداتك تلقائياً.'],
    ];
    return '<details class="card guide" style="margin-top:1rem" open><summary><h2 style="display:inline">طريقة الدخول لأول مرة</h2> <span class="muted">— لمديري المدارس الملحقة</span></summary>' +
      '<ol class="howto">' + steps.map(function (x, i) { return '<li><span class="num">' + (i + 1) + '</span><div><b>' + esc(x[0]) + '</b><p class="muted">' + esc(x[1]) + '</p></div></li>'; }).join('') + '</ol>' +
      '<div class="row" style="margin-top:.8rem"><a class="btn ghost sm" href="login-guide.jpg" target="_blank" rel="noopener">عرض الصورة التعريفية</a><a class="btn ghost sm" href="login-guide.jpg" download="دليل-الدخول-للمنصة-التشغيلية.jpg">تنزيل الصورة</a>' +
      '<a class="btn gold sm" href="' + SUPPORT_WA + '" target="_blank" rel="noopener">تواصل مع المدرسة المركزية عبر واتساب <span dir="ltr">0536067250</span></a></div>' +
      '<p class="notice" style="margin-top:.8rem">لا تشارك رمز التفعيل أو كلمة المرور مع أحد. لن تطلبهما المدرسة المركزية منك.</p></details>';
  }

  function otpView(r) {
    app.innerHTML = '<section class="login"><div class="card"><h1>التحقق من الجوال المعتمد</h1>' +
      '<p>لحماية بيانات المدرسة، يُرسل رمز تحقق لمرة واحدة عبر واتساب المدرسة إلى جوال المدير المعتمد لدى الإدارة' + (r.phone ? ' <b dir="ltr">' + esc(r.phone) + '</b>' : '') + '. لا يمكن تغيير هذا الرقم من هنا.</p>' +
      (r.otp_available === false ? '<div class="notice">يصلك رمز التفعيل من الإدارة على <b>واتساب المدرسة</b> إلى جوالك المعتمد. أدخله في خانة «رمز التفعيل». إن لم يصلك فتواصل مع المدرسة المركزية.</div>' : '') +
      '<div class="grid g2" style="margin-top:1rem"><div><button class="btn primary" id="send" type="button"' + (r.otp_available === false ? ' hidden' : '') + '>أرسل رمز التحقق على واتساب</button>' +
      '<form id="fO" style="margin-top:.8rem"><label class="f"' + (r.otp_available === false ? ' hidden' : '') + '>رمز التحقق (6 أرقام)<input class="otp" name="c" inputmode="numeric" autocomplete="one-time-code" maxlength="6" required></label><button class="btn primary" style="margin-top:.6rem"' + (r.otp_available === false ? ' hidden' : '') + '>تحقق</button></form></div>' +
      '<form id="fM"><label class="f">رمز التفعيل من الإدارة<input name="c" class="ltr" maxlength="12" autocomplete="off" required></label><button class="btn ghost" style="margin-top:.6rem">تفعيل</button></form></div>' +
      '<p class="muted" style="margin-top:.6rem">لم يصلك الرمز؟ <a href="' + SUPPORT_WA + '" target="_blank" rel="noopener">تواصل مع المدرسة المركزية عبر واتساب <span dir="ltr">0536067250</span></a></p><p class="errs" id="eO"></p><div id="rc"></div><button class="btn ghost sm" type="button" id="back">رجوع</button></div></section>';
    $('#send').onclick = function () { var b = this; b.disabled = true; recaptcha().then(function (rc) { return api('POST', '/api/auth/otp/send', { recaptcha: rc }); }).then(function (x) { toast('أُرسل الرمز. صالح ' + x.minutes + ' دقائق'); setTimeout(function () { b.disabled = false; }, 30000); }).catch(function (e) { $('#eO').textContent = e.message; b.disabled = false; }); };
    $('#fO').onsubmit = function (e) { e.preventDefault(); api('POST', '/api/auth/otp/verify', { code: digits(e.target.c.value) }).then(passwordView).catch(function (er) { $('#eO').textContent = er.message; }); };
    $('#fM').onsubmit = function (e) { e.preventDefault(); api('POST', '/api/auth/activation', { code: e.target.c.value.trim() }).then(passwordView).catch(function (er) { $('#eO').textContent = er.message; }); };
    $('#back').onclick = function () { api('POST', '/api/auth/logout').finally(function () { token(null); loginView(); }); };
  }

  // reCAPTCHA غير مرئي من Firebase (يلزم فقط عند تفعيل مصادقة الجوال في Firebase)
  var RC = null;
  function loadScript(src) { return new Promise(function (ok, no) { var x = document.createElement('script'); x.src = src; x.onload = ok; x.onerror = no; document.head.appendChild(x); }); }
  function recaptcha() {
    var fb = window.ANNEXED && window.ANNEXED.firebase;
    if (!ME || ME.otp_mode !== 'firebase' || !fb) return Promise.resolve(null);
    var V = 'https://www.gstatic.com/firebasejs/10.12.2/';
    return (window.firebase && firebase.auth ? Promise.resolve() : loadScript(V + 'firebase-app-compat.js').then(function () { return loadScript(V + 'firebase-auth-compat.js'); })).then(function () {
      var app = (firebase.apps || []).filter(function (a) { return a.name === 'annexed'; })[0] || firebase.initializeApp(fb, 'annexed');
      if (!RC) RC = new firebase.auth.RecaptchaVerifier('rc', { size: 'invisible' }, app);
      return RC.verify();
    }).catch(function () { RC = null; throw new Error('تعذّر التحقق من reCAPTCHA. أعد تحميل الصفحة'); });
  }

  function passwordView() {
    app.innerHTML = '<section class="login"><form class="card" id="fS" style="max-width:520px;margin:auto"><h1>عيّن كلمة مرور خاصة</h1>' +
      '<p class="muted">بعد الحفظ تتوقف الكلمة الأولية نهائياً. استخدم 10 أحرف على الأقل تجمع حروفاً وأرقاماً، ولا تستخدم الرقم الوزاري أو رقم الجوال.</p>' +
      '<label class="f">كلمة المرور الجديدة<input type="password" name="a" autocomplete="new-password" required minlength="10"></label>' +
      '<label class="f" style="margin-top:.6rem">أعد كتابتها<input type="password" name="b" autocomplete="new-password" required></label>' +
      '<button class="btn primary" style="margin-top:1rem">حفظ كلمة المرور</button><p class="errs" id="eS"></p></form></section>';
    $('#fS').onsubmit = function (e) {
      e.preventDefault(); var f = e.target;
      if (f.a.value !== f.b.value) { $('#eS').textContent = 'الكلمتان غير متطابقتين'; return; }
      api('POST', '/api/auth/password', { password: f.a.value }).then(function () { toast('حُفظت كلمة المرور'); boot(); }).catch(function (er) { $('#eS').textContent = er.message; });
    };
  }

  /* =====================================================================
     مدير المدرسة الملحقة
     ===================================================================== */
  var TABS = [['card', 'بطاقة المدرسة'], ['docs', 'الدليل والمنهجية'], ['students', 'الطلاب'], ['teachers', 'المعلمون'], ['deficits', 'مواد العجز'], ['devices', 'الأجهزة'], ['equipment', 'التجهيزات'], ['report', 'تقرير الجاهزية']];
  var STAGE_TAB = { contact: 'card', whatsapp: 'card', first_login: 'card', guide_ack: 'docs', method_ack: 'docs', students: 'students', teachers: 'teachers', deficits: 'deficits', hr: 'teachers', devices: 'devices', equipment: 'equipment' };
  var OV = null;

  function principal() {
    var tab = (location.hash.match(/^#\/(\w+)/) || [])[1] || 'card';
    api('GET', '/api/my/overview').then(function (o) {
      OV = o; var p = o.progress;
      var secMap = { students: o.sections.students, teachers: o.sections.teachers, deficits: o.sections.deficits };
      app.innerHTML = '<section class="hello"><div><h1>مرحباً بكم في ' + esc(o.school.name) + '</h1><div class="muted">الرقم الوزاري ' + esc(o.school.ministry_no) + (o.school.batch_tag ? ' · ' + esc(o.school.batch_tag) : '') + '</div></div>' +
        '<div class="pct">' + p.percent + '<small>٪</small></div></section>' +
        '<div class="card">' + rail(p.stages) + '<div style="margin-top:.5rem">' + legend() + '</div>' +
        '<div class="nextstep"><div><b>' + esc(p.readiness) + '</b>' + (p.next ? '<div class="muted">الخطوة التالية: ' + esc(p.next.action || p.next.label) + ' — <span class="st ' + stateOf(p, p.next.key) + '">' + esc(p.next.owner) + '</span></div>' : '') + '</div>' +
        (p.next && STAGE_TAB[p.next.key] ? '<a class="btn primary" href="#/' + STAGE_TAB[p.next.key] + '">انتقل إلى الخطوة التالية</a>' : '') + '</div>' +
        '<details style="margin-top:.6rem"><summary>تفاصيل المراحل</summary>' + stagesList(p.stages, true) + '</details></div>' +
        (o.notifications.length ? '<div class="notice" style="margin-top:1rem">' + esc(o.notifications[0].message) + ' <span class="muted">' + fmt(o.notifications[0].at) + '</span></div>' : '') +
        '<nav class="tabs" aria-label="أقسام المدرسة">' + TABS.map(function (t) { var s = secMap[t[0]]; return '<a href="#/' + t[0] + '" class="' + (t[0] === tab ? 'on' : '') + '">' + t[1] + (s ? ' <span class="pill ' + (s.status === 'accepted' ? '' : s.status === 'returned' ? 'red' : 'grey') + '">' + esc(s.status_ar) + '</span>' : '') + '</a>'; }).join('') + '</nav>' +
        '<div id="tab"></div>';
      $$('.stages button.go').forEach(function (b) { b.onclick = function () { location.hash = '#/' + (STAGE_TAB[b.dataset.k] || 'card'); }; });
      ({ card: tCard, docs: tDocs, students: tStudents, teachers: tTeachers, deficits: tDeficits, devices: tDevices, equipment: tEquipment, report: tReport }[tab] || tCard)($('#tab'));
    }).catch(fail);
  }
  function stateOf(p, k) { var s = p.stages.filter(function (x) { return x.key === k; })[0]; return s ? (s.done ? 'done' : s.state) : ''; }
  function stagesList(st, clickable) {
    return '<ul class="stages">' + st.map(function (x) {
      return '<li class="' + (x.done ? 'done' : '') + '"><span class="w">' + x.weight + '٪</span><div><b>' + esc(x.label) + '</b><div class="meta"><span class="st ' + (x.done ? 'done' : x.state) + '">' + esc(x.owner) + '</span>' +
        (x.at ? ' · ' + fmt(x.at) : '') + (x.by ? ' · ' + esc(x.by) : '') + (x.evidence ? ' · الشاهد: ' + esc(x.evidence) : '') + (x.reason ? ' · سبب الإعادة: ' + esc(x.reason) : '') + (!x.done && x.next ? ' · ' + esc(x.next) : '') + '</div></div>' +
        (clickable && !x.done ? '<button class="go" type="button" data-k="' + x.key + '">فتح</button>' : '<span></span>') + '</li>';
    }).join('') + '</ul>';
  }

  /* ----- بطاقة المدرسة ----- */
  function tCard(el) {
    var o = OV, s = o.school, pend = o.corrections.filter(function (c) { return c.status === 'pending'; }).length;
    var map = s.lat != null && s.lon != null ? '<iframe class="map" title="موقع المدرسة" loading="lazy" referrerpolicy="no-referrer" src="https://www.openstreetmap.org/export/embed.html?bbox=' + (s.lon - .05) + '%2C' + (s.lat - .03) + '%2C' + (s.lon + .05) + '%2C' + (s.lat + .03) + '&layer=mapnik&marker=' + s.lat + '%2C' + s.lon + '"></iframe>' : '<p class="muted">الإحداثيات غير متوفرة، فلا تُعرض الخريطة.</p>';
    el.innerHTML = '<div class="grid g2"><div class="card"><h2>بيانات المدرسة كما وردت للإدارة</h2><dl class="card-fields">' +
      o.card.map(function (c) { return '<div><dt>' + esc(c.label) + '</dt><dd class="' + (c.value === 'غير متوفر' ? 'na' : '') + '">' + esc(c.value) + '</dd></div>'; }).join('') + '</dl>' +
      '<div class="row" style="margin-top:1rem">' + (s.card_confirmed_at ? '<span class="pill">أكّدتَ صحة البيانات ' + fmt(s.card_confirmed_at) + '</span>' : '<button class="btn primary" id="confirm"' + (pend ? ' disabled title="بانتظار البت في طلب التصحيح"' : '') + '>أؤكد صحة البيانات</button>') +
      '<button class="btn ghost" id="corrBtn">طلب تصحيح</button></div>' + (pend ? '<p class="notice" style="margin-top:.8rem">لديك طلب تصحيح بانتظار الإدارة. تبقى القيمة الأصلية محفوظة حتى البت فيه.</p>' : '') + '</div>' +
      '<div class="card"><h2>الموقع</h2>' + map + '</div></div>' +
      '<form class="card" id="corr" hidden><h2>طلب تصحيح</h2><div class="grid g3"><label class="f">الحقل<select name="field">' + Object.keys(o.correctable).map(function (k) { return '<option value="' + k + '">' + esc(o.correctable[k]) + '</option>'; }).join('') + '</select></label>' +
      '<label class="f">القيمة الصحيحة<input name="value" required></label><label class="f">السبب<input name="reason" required></label></div><div class="row end" style="margin-top:.8rem"><button class="btn primary">أرسل الطلب للإدارة</button></div></form>' +
      (o.corrections.length ? '<div class="card"><h2>طلبات التصحيح</h2><div class="tbl-wrap"><table class="t"><thead><tr><th>الحقل</th><th>المطلوب</th><th>الحالة</th><th>رد الإدارة</th><th>التاريخ</th></tr></thead><tbody>' +
        o.corrections.map(function (c) { return '<tr><td>' + esc(c.field_ar) + '</td><td>' + (c.field === 'phone' ? '•••' : esc(c.requested_value)) + '</td><td>' + ({ pending: 'بانتظار الإدارة', applied: 'اعتُمد', rejected: 'لم يُعتمد' }[c.status]) + '</td><td>' + v(c.resolution) + '</td><td>' + fmt(c.created_at) + '</td></tr>'; }).join('') + '</tbody></table></div></div>' : '');
    if ($('#confirm')) $('#confirm').onclick = function () { api('POST', '/api/my/card/confirm').then(function () { toast('أكّدتَ صحة البيانات'); principal(); }).catch(fail); };
    $('#corrBtn').onclick = function () { $('#corr').hidden = !$('#corr').hidden; };
    $('#corr').onsubmit = function (e) { e.preventDefault(); var f = e.target; api('POST', '/api/my/card/correction', { field: f.field.value, requested_value: f.value.value, reason: f.reason.value }).then(function () { toast('أُرسل طلب التصحيح للإدارة'); principal(); }).catch(fail); };
  }

  /* ----- الدليل والمنهجية ----- */
  var MATRIX = [
    ['التدريس عن بُعد', 'تنفيذ المهام التدريسية عن بُعد عبر منصة مدرستي للمقررات المسندة، بجدول مركزي موحد.', 'تدريس المقررات الحضورية (لغتي، الرياضيات، العلوم) وإدارة الصف الملحق أثناء البث بمعلم يُسند ضمن نصابه.', 'الجدول المركزي في مدرستي', 'ص7، 10، 12', true],
    ['إعداد الأنشطة والاختبارات', 'إعداد الاختبارات والأنشطة التعليمية والتنسيق مع معلمي الملحقة لدعم تنفيذها.', 'تنفيذ الأنشطة وأوراق العمل التي يقدمها المعلم المركزي.', 'الأنشطة والاختبارات المدرجة في مدرستي', 'ص10، 12', true],
    ['متابعة التعلم والخطط العلاجية', 'متابعة الطلبة وتقويمهم، وإعداد الخطط العلاجية، ومتابعة الأداء على المنصة.', 'متابعة تنفيذ الخطط العلاجية المرسلة من المعلم المركزي.', 'الخطط العلاجية وتقارير المنصة', 'ص10–12', true],
    ['تهيئة الفصل والتجهيزات', 'متابعة الجوانب الفنية مع المدارس الملحقة.', 'تهيئة الفصل بالمتطلبات التقنية، وتقديم الدعم التقني للطلاب في استعمال الأجهزة.', 'قائمة فحص التجهيزات واختبار الاتصال في هذه المنصة', 'ص9، 11، 12', true],
    ['مساندة الطلاب أثناء الدرس', 'فتح قنوات التواصل مع معلمي الملحقة وتقديم الدعم اللازم.', 'متابعة الطلاب وتحفيزهم على المشاركة والتواصل الإيجابي مع المعلم المركزي.', 'ملاحظة الحصة وتقرير المعلم', 'ص10، 12', true],
    ['تنظيم الحضور', 'تسجيل حضور الطلبة وغيابهم على منصة مدرستي بالتنسيق مع معلم الملحقة.', 'متابعة حضور طلبة الفصل الملحق، وإبلاغ المركزية وأولياء الأمور بالغياب.', 'سجل الحضور في مدرستي', 'ص10، 13', true],
    ['تنفيذ الاختبارات', 'تنظيم جداول الاختبارات وآلية تنفيذها، ومتابعة تسليم الأسئلة وتسلمها.', 'تنفيذ الاختبارات حضورياً لجميع المقررات والإشراف عليها، واستلام نماذج الأسئلة عبر إدارة التعليم، بالتنسيق مع المركزية.', 'جدول الاختبارات ومحاضر اللجان', 'ص9، 11–13', true],
    ['الجدول ومنصة مدرستي', 'إعداد الجدول المركزي بالتنسيق مع مديري الملحقة، وضبط إعدادات منصة مدرستي.', 'التنسيق في الجدول وتوفير بيانات الطلاب والمعلمين.', 'نماذج الطلاب والمعلمين في هذه المنصة', 'ص11، 14', false],
  ];
  var JUMPS = [[7, 'النموذج — ص7'], [9, 'التجهيزات والضوابط — ص9'], [10, 'مسؤوليات المركزية — ص10–11'], [12, 'مسؤوليات الملحقة — ص12–13'], [14, 'إعدادات مدرستي — ص14']];

  function tDocs(el) {
    var d = OV.docs, g = d.guide, m = d.methodology;
    el.innerHTML = '<div class="card"><h2>' + esc(g ? g.title : 'الدليل') + '</h2>' +
      '<p>يقوم النموذج على التعليم المدمج: <b>يحضر الطلاب في المدرسة الملحقة، ويتلقون دروس المواد المسندة عن بُعد من المدرسة المركزية</b>، بوجود معلم من الملحقة يدير الصف ضمن نصابه.</p>' +
      '<div class="pdf" id="pdf"><div class="bar"><button class="btn ghost sm" id="pPrev" type="button" style="color:#fff">السابقة</button><input id="pNum" type="number" min="1" value="7" aria-label="رقم الصفحة"><span id="pTot"></span><button class="btn ghost sm" id="pNext" type="button" style="color:#fff">التالية</button>' +
      '<a class="btn gold sm" href="' + esc(g ? g.url : '#') + '" download>تحميل الدليل</a></div><div class="jump">' + JUMPS.map(function (j) { return '<button type="button" data-p="' + j[0] + '">' + j[1] + '</button>'; }).join('') + '</div><div id="pWrap" style="margin-top:.6rem"><p>جارٍ تحميل الدليل…</p></div></div>' +
      ackBox('guide', g, d.guide_ack) + '</div>' +
      '<div class="card"><h2>مصفوفة المسؤوليات</h2><p class="muted"><span class="src">ملخص من الدليل</span> هذا تلخيص للصفحات 7 و9–14. راجع التفاصيل في الدليل عبر روابط الصفحات.</p>' +
      '<div class="tbl-wrap"><table class="t matrix"><thead><tr><th>المهمة</th><th>مسؤولية المركزية</th><th>مسؤولية الملحقة</th><th>دليل التنفيذ</th><th>المرجع</th></tr></thead><tbody>' +
      MATRIX.map(function (r) { return '<tr class="' + (r[5] ? 'key' : '') + '"><td>' + esc(r[0]) + '</td><td class="c">' + esc(r[1]) + '</td><td class="a">' + esc(r[2]) + '</td><td>' + esc(r[3]) + '</td><td><button class="btn ghost sm" type="button" data-p="' + parseInt(r[4].replace(/\D+/, ''), 10) + '">' + esc(r[4]) + '</button></td></tr>'; }).join('') +
      '</tbody></table></div></div>' +
      '<div class="card"><h2>منهجية العمل مع المدارس الملحقة</h2>' + (m
        ? '<p><span class="src">نص محلي معتمد</span> الإصدار ' + esc(m.version) + ' — نُشر ' + fmt(m.published_at) + '</p>' + (m.body ? '<div style="white-space:pre-wrap;max-width:75ch">' + esc(m.body) + '</div>' : '') + (m.url ? '<p><a href="' + esc(m.url) + '" target="_blank" rel="noopener">فتح وثيقة المنهجية</a></p>' : '') + (m.file ? '<p><a href="#" data-auth="' + esc(m.file) + '">فتح ملف المنهجية</a></p>' : '') + ackBox('methodology', m, d.methodology_ack)
        : '<div class="notice"><b>بانتظار نشر المنهجية.</b> ستظهر هنا بعد اعتمادها ونشرها من الإدارة، ويُطلب إقرارها حينئذ. يمكنك متابعة استكمال البيانات وحفظ المسودات.' + (d.methodology_candidate ? '<br><span class="muted">الوثيقة المرتبطة حالياً: ' + esc(d.methodology_candidate.title) + '</span>' : '') + '</div>') +
      (d.hr_path ? '<h3 style="margin-top:1rem">مسار شؤون المعلمين</h3><p><span class="src">نص محلي</span> ' + esc(d.hr_path.title || '') + ' — ' + (d.hr_path.url ? '<a href="' + esc(d.hr_path.url) + '" target="_blank" rel="noopener">فتح</a>' : d.hr_path.file ? '<a href="#" data-auth="' + esc(d.hr_path.file) + '">فتح</a>' : '') + '</p>' : '') + '</div>';
    $$('[data-ack]', el).forEach(bindAck);
    if (g) pdfViewer(g.url, 7);
  }
  function ackBox(kind, doc, ack) {
    if (!doc) return '';
    if (ack) return '<p class="notice ok" style="margin-top:1rem">سُجّل إقرارك بالإصدار ' + esc(ack.doc_version) + ' في ' + fmt(ack.at) + '.</p>';
    return '<form data-ack="' + kind + '" data-id="' + doc.id + '" style="margin-top:1rem"><label class="check"><input type="checkbox" name="c"><span>' + esc(OV.docs.ack_text[kind]) + ' <span class="muted">(الإصدار ' + esc(doc.version) + ')</span></span></label><div class="row end" style="margin-top:.6rem"><button class="btn primary">سجّل الإقرار</button></div></form>';
  }
  function bindAck(f) {
    f.onsubmit = function (e) {
      e.preventDefault();
      if (!f.c.checked) { toast('ضع علامة الإقرار أولاً', true); return; }
      api('POST', '/api/my/ack', { kind: f.dataset.ack, doc_id: Number(f.dataset.id), confirm: true }).then(function () { toast('سُجّل الإقرار'); principal(); }).catch(fail);
    };
  }
  function pdfViewer(url, start) {
    var lib = window.pdfjsLib, wrap = $('#pWrap');
    if (!lib) { wrap.innerHTML = '<p>تعذّر تحميل القارئ. <a href="' + esc(url) + '" style="color:#fff">افتح الدليل مباشرة</a></p>'; return; }
    lib.GlobalWorkerOptions.workerSrc = '../assets/vendor/pdf.worker.min.js';
    var doc = null, cur = start, busy = false;
    lib.getDocument({ url: url, rangeChunkSize: 262144 }).promise.then(function (d) { doc = d; $('#pTot').textContent = 'من ' + d.numPages; go(start); }).catch(function () { wrap.innerHTML = '<p>تعذّر عرض الدليل. <a style="color:#fff" href="' + esc(url) + '">حمّله</a></p>'; });
    function go(n) {
      if (!doc || busy) return; n = Math.max(1, Math.min(doc.numPages, n)); cur = n; busy = true; $('#pNum').value = n;
      $$('#pdf .jump button').forEach(function (b) { b.classList.toggle('on', +b.dataset.p === n); });
      doc.getPage(n).then(function (pg) {
        var w = Math.min(wrap.clientWidth || 800, 900), vp0 = pg.getViewport({ scale: 1 }), sc = w / vp0.width, ratio = window.devicePixelRatio || 1, vp = pg.getViewport({ scale: sc * ratio });
        var c = document.createElement('canvas'); c.width = vp.width; c.height = vp.height; c.style.width = (vp.width / ratio) + 'px';
        c.setAttribute('aria-label', 'صفحة ' + n + ' من الدليل');
        return pg.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise.then(function () { wrap.innerHTML = ''; wrap.appendChild(c); });
      }).finally(function () { busy = false; });
    }
    $('#pPrev').onclick = function () { go(cur - 1); }; $('#pNext').onclick = function () { go(cur + 1); };
    $('#pNum').onchange = function () { go(+this.value); };
    $$('[data-p]').forEach(function (b) { b.onclick = function () { go(+b.dataset.p); $('#pdf').scrollIntoView({ behavior: 'smooth' }); }; });
  }

  /* ----- محرر جدولي عام مع مسودة تلقائية واستيراد Excel ----- */
  function sheetEditor(el, cfg) {
    // cfg: {section, cols:[[key,label,type,opts]], rows, expected, status, intro, extra, toPayload, fromRows, template}
    var rows = cfg.rows.slice(), errs = [], warns = [], savedAt = null;
    function render() {
      var eMap = {}; errs.forEach(function (e) { (eMap[e.row] = eMap[e.row] || []).push(e.field + ': ' + e.message); });
      var wMap = {}; warns.forEach(function (e) { (wMap[e.row] = wMap[e.row] || []).push(e.message); });
      el.innerHTML = '<div class="card"><div class="row" style="justify-content:space-between"><h2 style="margin:0">' + esc(cfg.title) + '</h2><span class="pill ' + (cfg.status.status === 'accepted' ? '' : cfg.status.status === 'returned' ? 'red' : 'grey') + '">' + esc(cfg.status.status_ar) + '</span></div>' +
        (cfg.intro || '') + (cfg.status.reason ? '<p class="notice err">سبب الإعادة: ' + esc(cfg.status.reason) + '</p>' : '') +
        (cfg.status.status === 'submitted' || cfg.status.status === 'accepted' ? '<p class="notice">القسم ' + esc(cfg.status.status_ar) + '. أي تعديل وحفظ يعيده مسودة ويلزم إرساله مجدداً.</p>' : '') +
        '<div class="row" style="margin:.8rem 0"><a class="btn ghost sm" href="' + esc(cfg.template) + '" download>تنزيل القالب</a><label class="btn ghost sm">استيراد Excel<input type="file" accept=".xlsx" hidden id="xl"></label>' +
        '<button class="btn ghost sm" type="button" id="add">إضافة صف</button><span class="saved" id="saved">' + (savedAt ? 'آخر حفظ للمسودة: ' + fmt(savedAt) : '') + '</span></div>' +
        (cfg.counter ? cfg.counter(rows) : '') +
        '<div class="tbl-wrap"><table class="t"><thead><tr><th>#</th>' + cfg.cols.map(function (c) { return '<th>' + esc(c[1]) + '</th>'; }).join('') + '<th></th></tr></thead><tbody>' +
        rows.map(function (r, i) {
          var rn = r._row || i + 1;
          return '<tr class="' + (eMap[rn] ? 'err' : wMap[rn] ? 'warn' : '') + '"><td class="num">' + rn + '</td>' + cfg.cols.map(function (c) {
            var val = r[c[0]] == null ? '' : r[c[0]];
            if (c[2] === 'select') {
              var opt = function (o) { return '<option' + (o === val ? ' selected' : '') + '>' + esc(o) + '</option>'; };
              var known = c[3].indexOf(val) > -1 || !val;
              return '<td><select data-i="' + i + '" data-k="' + c[0] + '"' + (c[0] === 'subject' ? ' style="min-width:210px"' : '') + '><option value="">' + (c[0] === 'subject' ? 'اختر المادة' : '') + '</option>' +
                (known ? '' : '<option selected value="' + esc(val) + '">' + esc(val) + ' (غير معتمدة)</option>') +
                (c[4] ? c[4].map(function (g) { return '<optgroup label="' + esc(g[0]) + '">' + g[1].map(opt).join('') + '</optgroup>'; }).join('') : c[3].map(opt).join('')) + '</select></td>';
            }
            if (c[2] === 'ro') return '<td>' + esc(val) + '</td>';
            return '<td><input type="text" ' + (c[2] === 'num' ? 'inputmode="numeric" ' : '') + 'data-i="' + i + '" data-k="' + c[0] + '" value="' + esc(val) + '"></td>';
          }).join('') + '<td><button class="btn danger sm" type="button" data-del="' + i + '" aria-label="حذف الصف">حذف</button></td></tr>' +
            (eMap[rn] || wMap[rn] ? '<tr><td></td><td colspan="' + (cfg.cols.length + 1) + '"><ul class="errs">' + (eMap[rn] || []).map(function (m) { return '<li>' + esc(m) + '</li>'; }).join('') + (wMap[rn] || []).map(function (m) { return '<li style="color:#8A6214">' + esc(m) + '</li>'; }).join('') + '</ul></td></tr>' : '');
        }).join('') + (rows.length ? '' : '<tr><td colspan="' + (cfg.cols.length + 2) + '" class="muted">لا توجد صفوف بعد. أضف صفاً أو استورد ملف Excel من القالب.</td></tr>') + '</tbody></table></div>' +
        (errs.length ? '<p class="notice err">يوجد ' + errs.length + ' خطأ. صحّح الصفوف المظللة ثم احفظ.</p>' : '') +
        (cfg.extra ? cfg.extra() : '') +
        '<div class="row end" style="margin-top:1rem"><button class="btn ghost" type="button" id="check">تحقق دون حفظ</button><button class="btn primary" type="button" id="save">حفظ</button><button class="btn gold" type="button" id="submit">إرسال للإدارة</button></div></div>';
      $$('input[data-i],select[data-i]', el).forEach(function (inp) { inp.oninput = inp.onchange = function () { rows[+inp.dataset.i][inp.dataset.k] = inp.value; autosave(); }; });
      $$('[data-del]', el).forEach(function (b) { b.onclick = function () { rows.splice(+b.dataset.del, 1); renum(); autosave(); render(); }; });
      $('#add', el).onclick = function () { var r = {}; cfg.cols.forEach(function (c) { r[c[0]] = ''; }); rows.push(r); renum(); render(); };
      $('#xl', el).onchange = function () {
        var f = this.files[0]; if (!f) return;
        f.arrayBuffer().then(function (buf) { return api('POST', '/api/my/import/' + cfg.section, buf, { type: 'application/octet-stream' }); }).then(function (r) {
          rows = cfg.fromRows ? cfg.fromRows(r.rows) : r.rows; errs = r.errors; warns = r.warnings || [];
          toast('معاينة ' + rows.length + ' صفاً' + (errs.length ? ' مع ' + errs.length + ' خطأ' : ' دون أخطاء') + '. لم يُحفظ شيء بعد'); autosave(); render();
        }).catch(fail);
      };
      $('#check', el).onclick = function () { var pl; try { pl = cfg.toPayload(rows); } catch (e) { return; } api('POST', '/api/my/section/' + cfg.section + '/validate', pl).then(function (r) { errs = r.errors; warns = r.warnings || []; render(); toast(errs.length ? 'يوجد ' + errs.length + ' خطأ' : 'لا توجد أخطاء'); }).catch(fail); };
      $('#save', el).onclick = save;
      $('#submit', el).onclick = function () { save().then(function (ok) { if (ok) cfg.submit(); }); };
      if (cfg.bind) cfg.bind(el, rows, autosave);
    }
    function renum() { rows.forEach(function (r, i) { r._row = i + 1; }); }
    function save() {
      var payload; try { payload = cfg.toPayload(rows); } catch (e) { return Promise.resolve(false); }
      return api('PUT', '/api/my/section/' + cfg.section, payload).then(function (r) { errs = []; warns = r.warnings || []; toast('حُفظ القسم'); if (warns.length) toast(warns[0].message); principal(); return true; })
        .catch(function (e) { if (e.data && e.data.errors) { errs = e.data.errors; render(); } fail(e); return false; });
    }
    var autosave = debounce(function () {
      api('PUT', '/api/my/draft/' + cfg.section, { data: { rows: rows, extra: cfg.extraState ? cfg.extraState() : null } }).then(function (r) { savedAt = r.saved_at; var s = $('#saved', el); if (s) s.textContent = 'آخر حفظ للمسودة: ' + fmt(savedAt); }).catch(function () { });
    }, 1500);
    // استرجاع المسودة إن كانت أحدث
    var url = cfg.section === 'students' ? '/api/my/draft-students' : '/api/my/draft/' + cfg.section;
    api('GET', url).then(function (d) {
      if (d.data && d.data.rows && d.data.rows.length) { rows = d.data.rows; savedAt = d.saved_at; if (cfg.restore) cfg.restore(d.data.extra); toast('استُرجعت مسودة غير محفوظة من ' + fmt(d.saved_at)); }
      if (!rows.length && cfg.rows.length === 0) { var r = {}; cfg.cols.forEach(function (c) { r[c[0]] = ''; }); rows.push(r); }
      renum(); render();
    }).catch(function () { renum(); render(); });
  }

  var GRADES = ['الأول', 'الثاني', 'الثالث', 'الرابع', 'الخامس', 'السادس', 'الأول المتوسط', 'الثاني المتوسط', 'الثالث المتوسط'];

  function tStudents(el) {
    api('GET', '/api/my/section/students').then(function (d) {
      var exp = d.expected;
      sheetEditor(el, {
        section: 'students', title: 'بيانات الطلاب', template: 'templates/students-template.xlsx', status: OV.sections.students,
        intro: '<p class="muted">الاسم الكامل، والسجل المدني (عشرة أرقام)، والصف والشعبة. تُقبل الأرقام العربية والإنجليزية. تُعرض السجلات المحفوظة مخفاة عدا آخر أربعة أرقام.</p>',
        cols: [['full_name', 'الاسم الكامل'], ['civil_id', 'السجل المدني', 'num'], ['grade', 'الصف', 'select', d.grades || GRADES], ['section', 'الشعبة']],
        rows: d.rows.map(function (r) { return { full_name: r.full_name, civil_id: r.civil_masked, grade: r.grade, section: r.section, _saved: true }; }),
        counter: function (rows) { var n = rows.filter(function (r) { return r.full_name; }).length; return '<div class="row" style="margin-bottom:.6rem"><span class="pill">المدخل ' + n + '</span><span class="pill gold">المتوقع ' + (exp == null ? 'غير متوفر' : exp) + '</span>' + (exp != null && n !== exp ? '<span class="pill red">فرق ' + (n - exp) + '</span>' : '') + '</div>'; },
        extra: function () { return exp != null ? '<label class="f" style="margin-top:1rem">تفسير الفرق بين المدخل والمتوقع (إن وُجد)<textarea id="expl" placeholder="مثال: انتقل طالبان إلى مدرسة أخرى في الأسبوع الثاني">' + esc((OV.sections.students.meta.count_explanation || {}).explanation || '') + '</textarea></label>' : ''; },
        toPayload: function (rows) {
          var masked = rows.some(function (r) { return /•/.test(r.civil_id || ''); });
          if (masked) throw toastErr('السجلات المحفوظة مخفاة. لتعديل الطلاب أعد استيراد الملف كاملاً أو أدخل السجلات كاملة.');
          return { rows: rows.filter(function (r) { return r.full_name || r.civil_id; }) };
        },
        submit: function () { api('POST', '/api/my/section/students/submit', { explanation: ($('#expl') || {}).value }).then(function () { toast('أُرسل قسم الطلاب للإدارة'); principal(); }).catch(fail); },
      });
    }).catch(fail);
  }
  function toastErr(m) { toast(m, true); return new Error(m); }

  function tTeachers(el) {
    api('GET', '/api/my/section/teachers').then(function (d) {
      var flat = []; d.rows.forEach(function (t) { (t.assignments.length ? t.assignments : [{}]).forEach(function (a) { flat.push({ name: t.name, specialty: t.specialty, subject: a.subject, grade: a.grade, section: a.section, periods: a.periods, weekly_load: t.weekly_load, remote_role: t.remote_role }); }); });
      var hr = OV.hr.filter(function (x) { return x.item_type === 'assignment'; });
      sheetEditor(el, {
        section: 'teachers', title: 'المعلمون والإسناد الفعلي', template: 'templates/teachers-template.xlsx', status: OV.sections.teachers, rows: flat,
        intro: '<p class="muted">صف لكل مادة يدرّسها المعلم فعلياً في صف وشعبة. كرّر اسم المعلم في صفوف مواده، واكتب نصابه الأسبوعي ودوره في مساندة التعليم عن بُعد.</p>',
        cols: [['name', 'اسم المعلم'], ['specialty', 'التخصص'], ['subject', 'المادة التي يدرّسها فعلياً'], ['grade', 'الصف', 'select', d.grades || GRADES], ['section', 'الشعبة'], ['periods', 'حصص المادة', 'num'], ['weekly_load', 'النصاب الأسبوعي', 'num'], ['remote_role', 'دوره في مساندة التعليم عن بعد']],
        fromRows: function (teachers) { var f = []; teachers.forEach(function (t) { t.assignments.forEach(function (a) { f.push({ name: t.name, specialty: t.specialty, subject: a.subject, grade: a.grade, section: a.section, periods: a.periods, weekly_load: t.weekly_load, remote_role: t.remote_role }); }); }); return f; },
        toPayload: function (rows) { return { rows: groupTeachers(rows) }; },
        extra: function () { return '<label class="check" style="margin-top:1rem"><input type="checkbox" id="complete"><span>أؤكد اكتمال حصر المعلمين في المدرسة والمواد التي يدرّسونها فعلياً.</span></label>' + hrTable(hr); },
        submit: function () { api('POST', '/api/my/section/teachers/submit', { complete_confirmed: $('#complete').checked }).then(function (r) { toast(r.hr && r.hr.ready ? 'أُرسل الحصر وأُحيل إلى شؤون المعلمين' : 'أُرسل قسم المعلمين. يُحال إلى شؤون المعلمين بعد إرسال حصر العجز'); principal(); }).catch(fail); },
      });
    }).catch(fail);
  }
  function groupTeachers(rows) {
    var m = {}, out = [];
    rows.forEach(function (r, i) {
      if (!r.name && !r.subject) return;
      var k = (r.name || '').trim();
      if (!m[k]) { m[k] = { _row: r._row || i + 1, name: r.name, specialty: r.specialty, weekly_load: r.weekly_load, remote_role: r.remote_role, assignments: [] }; out.push(m[k]); }
      m[k].assignments.push({ _row: r._row || i + 1, subject: r.subject, grade: r.grade, section: r.section, periods: r.periods });
    });
    return out;
  }
  function hrTable(items) {
    if (!items.length) return '';
    var S = { pending: 'بانتظار شؤون المعلمين', confirmed: 'مؤكد', returned: 'معاد للتصحيح', unconfirmed: 'غير مؤكد' };
    return '<h3 style="margin-top:1.2rem">قرارات شؤون المعلمين</h3><div class="tbl-wrap"><table class="t"><thead><tr><th>البند</th><th>القرار</th><th>السبب</th><th>المراجع والتاريخ</th><th>المصدر</th></tr></thead><tbody>' +
      items.map(function (x) { var s = JSON.parse(x.snapshot_json); return '<tr><td>' + esc(x.item_type === 'no_deficit' ? 'إفادة لا يوجد عجز' : [s.teacher, s.subject, s.grade, s.section].filter(Boolean).join(' · ')) + '</td><td>' + esc(S[x.status]) + '</td><td>' + v(x.reason) + '</td><td>' + (x.reviewer ? esc(x.reviewer) + ' · ' + fmt(x.reviewed_at) : '—') + '</td><td>' + (x.source === 'external' ? 'رد خارجي · ' + esc(x.reference) : x.reviewed_at ? 'المنصة' : '—') + '</td></tr>'; }).join('') + '</tbody></table></div>';
  }

  function tDeficits(el) {
    api('GET', '/api/my/section/deficits').then(function (d) {
      var noDef = !!d.meta.no_deficit;
      var hr = OV.hr.filter(function (x) { return x.item_type !== 'assignment'; });
      sheetEditor(el, {
        section: 'deficits', title: 'مواد العجز', template: 'templates/deficits-template.xlsx', status: OV.sections.deficits, rows: d.rows,
        intro: '<p><b>مادة العجز</b> هي المادة التي لا يوجد لها معلم حالياً في المدرسة. الإبلاغ عن العجز لا يُسند المادة للتدريس تلقائياً؛ تؤكده شؤون المعلمين أولاً.</p><p class="muted">اختر المادة من قائمة <b>' + esc(d.stage_label || '') + '</b> المعتمدة (' + (d.subjects || []).length + ' مادة). عند الاستيراد من Excel تُكتب المادة بالاسم نفسه كما في القائمة.</p>' + (d.stage ? '' : '<p class="notice">لم تُحدَّد مرحلة المدرسة من اسمها، فتظهر مواد المراحل كلها. أبلغ الإدارة لتصحيح اسم المدرسة.</p>'),
        cols: [['subject', 'المادة', 'select', d.subjects || [], d.subject_groups], ['grade', 'الصف', 'select', d.grades || GRADES], ['section', 'الشعبة'], ['weekly_periods', 'الحصص الأسبوعية', 'num'], ['beneficiaries', 'الطلاب المستفيدون', 'num'], ['notes', 'ملاحظات']],
        extra: function () { return '<label class="check" style="margin-top:1rem"><input type="checkbox" id="nodef"' + (noDef ? ' checked' : '') + '><span>أقر بأنه <b>لا يوجد عجز</b> في مواد المدرسة حالياً. (النموذج الفارغ لا يُعد مكتملاً دون هذا الإقرار)</span></label>' + hrTable(hr); },
        extraState: function () { return { noDef: noDef }; }, restore: function (x) { if (x) noDef = !!x.noDef; },
        bind: function (root, rows, autosave) { $('#nodef', root).onchange = function () { noDef = this.checked; autosave(); }; },
        toPayload: function (rows) { var r = rows.filter(function (x) { return x.subject || x.grade || x.weekly_periods; }); return { rows: noDef ? [] : r, no_deficit: noDef }; },
        submit: function () { api('POST', '/api/my/section/deficits/submit', {}).then(function (r) { toast(r.hr && r.hr.ready ? 'أُرسل الحصر وأُحيل إلى شؤون المعلمين' : 'أُرسل حصر العجز. يُحال بعد إرسال قسم المعلمين'); principal(); }).catch(fail); },
      });
    }).catch(fail);
  }

  /* ----- الأجهزة ----- */
  function tDevices(el) {
    api('GET', '/api/my/devices').then(function (d) {
      var s = d.summary;
      el.innerHTML = '<div class="card"><h2>أجهزة الطلاب</h2><div class="grid g4">' +
        [['المخصص', s.allocated], ['السليم المستلم', s.ok], ['التالف', s.damaged], ['المتبقي', s.remaining]].map(function (x) { return '<div class="kpi" style="cursor:default"><b>' + x[1] + '</b><span>' + x[0] + '</span></div>'; }).join('') + '</div>' +
        '<p class="row" style="margin-top:.8rem"><span class="pill ' + (s.status === 'استلام كامل' ? '' : 'gold') + '">' + esc(s.status) + '</span>' + (s.fault ? '<span class="pill red">وجود عطل</span>' : '') + '<span class="muted">طريقة التوصيل: ' + v(d.delivery_method) + ' · التسليم حتى: ' + v(d.delivery_due) + '</span></p>' +
        '<p class="muted">تحديث الاستلام مستقل عن إرسال بيانات المدرسة. يُحسب المتبقي من مجموع الدفعات، ولا يُقبل محضر مسجّل مرتين.</p></div>' +
        '<form class="card" id="fB"><h2>تسجيل دفعة مستلمة</h2><div class="grid g4">' +
        '<label class="f">تاريخ الاستلام<input type="date" name="received_at" required></label><label class="f">المستلم<input name="receiver" required></label>' +
        '<label class="f">عدد المستلم<input name="qty_received" inputmode="numeric" required></label><label class="f">السليم<input name="qty_ok" inputmode="numeric" required></label>' +
        '<label class="f">التالف<input name="qty_damaged" inputmode="numeric" value="0" required></label><label class="f">رقم محضر الاستلام<input name="record_ref"></label>' +
        '<label class="f" style="grid-column:span 2">ملاحظات<input name="notes"></label></div><div class="row end" style="margin-top:.8rem"><button class="btn primary">تسجيل الدفعة</button></div></form>' +
        '<div class="card"><h2>الدفعات</h2>' + (d.batches.length ? '<div class="tbl-wrap"><table class="t"><thead><tr><th>التاريخ</th><th>المستلم</th><th>العدد</th><th>السليم</th><th>التالف</th><th>المحضر</th></tr></thead><tbody>' +
          d.batches.map(function (b) { return '<tr><td>' + esc(b.received_at) + '</td><td>' + esc(b.receiver) + '</td><td class="num">' + b.qty_received + '</td><td class="num">' + b.qty_ok + '</td><td class="num">' + b.qty_damaged + '</td><td>' + (b.record_ref ? esc(b.record_ref) : '<span class="pill red">بلا محضر</span>') + '</td></tr>'; }).join('') + '</tbody></table></div>' : '<p class="muted">لم تُسجّل دفعات بعد.</p>') +
        (d.followups.length ? '<h3 style="margin-top:1rem">المتابعات</h3><ul>' + d.followups.map(function (f) { return '<li>' + esc(f.details) + ' — <span class="pill ' + (f.status === 'open' ? 'gold' : '') + '">' + (f.status === 'open' ? 'مفتوحة · ' + esc(f.owner) : 'مغلقة') + '</span></li>'; }).join('') + '</ul>' : '') + '</div>';
      $('#fB').onsubmit = function (e) {
        e.preventDefault(); var f = e.target, b = {}; ['received_at', 'receiver', 'qty_received', 'qty_ok', 'qty_damaged', 'record_ref', 'notes'].forEach(function (k) { b[k] = digits(f[k].value); });
        api('POST', '/api/my/devices/batch', b).then(function () { toast('سُجّلت الدفعة'); principal(); }).catch(fail);
      };
    }).catch(fail);
  }

  /* ----- التجهيزات واختبار الاتصال ----- */
  function tEquipment(el) {
    api('GET', '/api/my/equipment').then(function (d) {
      el.innerHTML = '<form class="card" id="fE"><h2>قائمة فحص التجهيزات</h2><p class="muted">وفق المتطلبات التقنية للفصل في المدرسة الملحقة (الدليل ص9). لكل بند ناقص أو معطل حدّد مسؤول المعالجة وموعدها.</p>' +
        '<div class="tbl-wrap"><table class="t"><thead><tr><th>البند</th><th>الحالة</th><th>مسؤول المعالجة</th><th>موعد المعالجة</th><th>ملاحظات</th></tr></thead><tbody>' +
        d.items.map(function (it) {
          return '<tr data-item="' + it.item + '"><td>' + esc(it.label) + '</td><td><select name="status"><option value="">لم يُفحص</option>' + [['ok', 'متوفر وسليم'], ['missing', 'غير متوفر'], ['faulty', 'معطل']].map(function (o) { return '<option value="' + o[0] + '"' + (it.status === o[0] ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') + '</select></td>' +
            '<td><input name="owner" value="' + esc(it.owner || '') + '"></td><td><input type="date" name="due" value="' + esc(it.due || '') + '"></td><td><input name="notes" value="' + esc(it.notes || '') + '"></td></tr>';
        }).join('') + '</tbody></table></div><div class="row end" style="margin-top:.8rem"><span class="saved" id="eqSaved"></span><button class="btn primary">حفظ القائمة</button></div></form>' +
        '<div class="card"><h2>اختبار اتصال تجريبي</h2><p class="muted">شغّله من جهاز الفصل نفسه. يقيس زمن الاستجابة وسرعة التنزيل إلى خادم المنصة، ثم أكّد أنك سمعت وشاهدت حصة تجريبية بوضوح.</p>' +
        '<label class="check"><input type="checkbox" id="av"><span>جرّبنا الصوت والصورة والميكروفون في الفصل مع المدرسة المركزية وكانت واضحة.</span></label>' +
        '<div class="row" style="margin-top:.8rem"><button class="btn gold" type="button" id="runTest">ابدأ الاختبار</button><span id="testOut" class="muted"></span></div>' +
        (d.tests.length ? '<ul style="margin-top:.8rem">' + d.tests.map(function (t) { var x = JSON.parse(t.details); return '<li>' + fmt(t.at) + ' — ' + (t.result === 'pass' ? '<span class="pill">ناجح</span>' : '<span class="pill red">غير ناجح</span>') + ' زمن ' + x.latency_ms + 'ms · ' + x.mbps + ' Mbps</li>'; }).join('') + '</ul>' : '') + '</div>';
      var autosave = debounce(function () { api('PUT', '/api/my/draft/equipment', { data: collect() }).then(function (r) { $('#eqSaved').textContent = 'آخر حفظ للمسودة: ' + fmt(r.saved_at); }); }, 1500);
      function collect() { return $$('tr[data-item]', el).map(function (tr) { return { item: tr.dataset.item, status: $('[name=status]', tr).value, owner: $('[name=owner]', tr).value, due: $('[name=due]', tr).value, notes: $('[name=notes]', tr).value }; }); }
      $$('#fE input,#fE select').forEach(function (i) { i.addEventListener('change', autosave); });
      $('#fE').onsubmit = function (e) { e.preventDefault(); api('PUT', '/api/my/equipment', { items: collect() }).then(function (r) { toast(r.warnings.length ? r.warnings[0] : 'حُفظت القائمة'); principal(); }).catch(fail); };
      $('#runTest').onclick = function () { connectionTest($('#testOut'), $('#av').checked); };
    }).catch(fail);
  }
  function connectionTest(out, av) {
    out.textContent = 'جارٍ القياس…';
    var lat = [], i = 0;
    function ping() {
      var t = performance.now();
      return fetch(API + '/api/ping?' + Math.random(), { cache: 'no-store' }).then(function () { lat.push(performance.now() - t); i++; return i < 5 ? ping() : null; });
    }
    ping().then(function () {
      var t = performance.now();
      return fetch(API + '/api/speedtest?' + Math.random(), { cache: 'no-store' }).then(function (r) { return r.arrayBuffer(); }).then(function (b) {
        var sec = (performance.now() - t) / 1000, mbps = (b.byteLength * 8 / 1e6) / sec;
        lat.sort(function (a, b) { return a - b; });
        var med = lat[2];
        return api('POST', '/api/my/connection-test', { latency_ms: med, mbps: mbps, av_confirmed: av }).then(function (r) {
          out.textContent = 'زمن الاستجابة ' + Math.round(med) + 'ms · السرعة ' + mbps.toFixed(1) + ' Mbps — ' + (r.result === 'pass' ? 'ناجح' : 'غير ناجح' + (av ? '' : ' (لم تؤكد تجربة الصوت والصورة)'));
          toast('سُجّلت نتيجة الاختبار'); setTimeout(principal, 1500);
        });
      });
    }).catch(function (e) { out.textContent = 'تعذّر الاختبار: ' + (e.message || ''); });
  }

  function tReport(el) {
    el.innerHTML = '<div class="card"><h2>تقرير الجاهزية</h2><p>تقرير A4 بحالة كل مرحلة وتاريخها وشاهدها، بتوقيت الرياض، دون سجلات مدنية أو أرقام جوال.</p><a class="btn primary" href="#" data-auth="/api/report/' + encodeURIComponent(OV.school.ministry_no) + '">فتح التقرير للطباعة</a></div>';
  }

  /* =====================================================================
     الإدارة
     ===================================================================== */
  var DASH = { q: '', region: '', batch: '', owner: '', flag: '' };
  var ATABS = function () {
    var r = ME.user.role, t = [['dash', 'لوحة المتابعة'], ['import', 'استيراد المدارس'], ['bulk', 'تسجيل جماعي للدعوات'], ['docs', 'الوثائق'], ['settings', 'الإعدادات والأوزان']];
    if (r === 'site_admin') t.push(['users', 'الحسابات']);
    if (r !== 'ops_staff') t.push(['audit', 'سجل الإجراءات']);
    if (r === 'ops_staff') t = t.filter(function (x) { return x[0] === 'dash' || x[0] === 'docs' || x[0] === 'bulk'; });
    return t;
  };
  function adminView() {
    var tab = (location.hash.match(/^#\/(\w+)/) || [])[1] || 'dash';
    var tabs = ATABS(); if (!tabs.some(function (t) { return t[0] === tab; })) tab = 'dash';
    app.innerHTML = '<section class="hello"><div><h1>المنصة التشغيلية لمتابعة المدارس الملحقة الجديدة</h1><div class="muted">' + esc(ME.user.role_ar) + '</div></div></section>' +
      '<nav class="tabs">' + tabs.map(function (t) { return '<a href="#/' + t[0] + '" class="' + (t[0] === tab ? 'on' : '') + '">' + t[1] + '</a>'; }).join('') + '</nav><div id="tab"></div>';
    ({ dash: aDash, bulk: aBulk, import: aImport, docs: aDocs, settings: aSettings, users: aUsers, audit: aAudit }[tab])($('#tab'));
  }

  function aBulk(el) {
    el.innerHTML = '<form class="card" id="fB"><h2>تسجيل جماعي للتواصل والدعوة</h2>' +
      '<p class="muted">الصق جوالات المديرين من تقرير الإرسال، وارفع التقرير شاهداً. تُطابَق الجوالات مع المدارس، ثم تُعرض المعاينة قبل التسجيل.</p>' +
      '<label class="f">جوالات تقرير الإرسال<span class="h">جوال في كل سطر، بصيغة 9665XXXXXXXX أو 05XXXXXXXX</span><textarea name="ph" rows="8" class="ltr" required></textarea></label>' +
      '<div class="grid g2"><label class="f">تاريخ ووقت الإرسال<input type="datetime-local" name="at" required></label>' +
      '<label class="f">مرجع الشاهد<input name="ref" placeholder="مثال: تقرير الرسائل المرسلة 1448/07/19" required></label></div>' +
      '<label class="f">ملف الشاهد (PDF)<input type="file" name="file" accept="application/pdf"></label>' +
      '<label class="check"><input type="checkbox" name="contact" checked><span>تسجيل «تواصل ناجح» أيضاً لكل مدرسة</span></label>' +
      '<div class="row end" style="margin-top:.6rem"><button class="btn ghost">معاينة المطابقة</button></div><div id="bOut"></div></form>' +
      '<form class="card" id="fK"><h2>رموز التفعيل دفعة واحدة</h2><p class="muted">يُصدر رمزاً جديداً لكل مدرسة لم يُفعَّل حساب مديرها بعد، ويُنزَّل ملف Excel فيه الرمز ورابط واتساب برسالة جاهزة لكل مدير. يُلغى أي رمز سابق لم يُستخدم. احفظ الملف في مكان خاص ولا تشاركه.</p>' +
      '<div class="grid g2"><label class="f">مرجع التوثيق<input name="ref" placeholder="مثال: تقرير الرسائل المرسلة 1448/07/19" required></label><label class="f">مدة الصلاحية بالأيام<input type="number" name="days" min="1" max="14" value="3"></label></div>' +
      '<div class="row end" style="margin-top:.6rem"><button class="btn gold">إصدار الرموز وتنزيل Excel</button></div></form>';
    var f = $('#fB'), out = $('#bOut'), fileId = null;
    var k = $('#fK');
    k.addEventListener('submit', function (e) {
      e.preventDefault();
      if (!confirm('سيُصدر رمز جديد لكل مدرسة لم تُفعَّل، ويُلغى أي رمز سابق لم يُستخدم. متابعة؟')) return;
      var btn = k.querySelector('button'); btn.disabled = true;
      api('POST', '/api/admin/activations/bulk.xlsx', { reference: k.ref.value, days: Number(k.days.value) }).then(function (blob) {
        var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'رموز-التفعيل.xlsx'; document.body.appendChild(a); a.click();
        setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
        toast('نُزّل ملف رموز التفعيل');
      }).catch(function (er) { toast(er.message, true); }).then(function () { btn.disabled = false; });
    });
    function body(extra) {
      var o = { phones: f.ph.value, at: f.at.value ? new Date(f.at.value).toISOString() : null, reference: f.ref.value, contact: f.contact.checked };
      for (var k in extra) o[k] = extra[k]; return o;
    }
    f.addEventListener('submit', function (e) {
      e.preventDefault();
      api('POST', '/api/admin/bulk-sent', body({ dry_run: true })).then(function (d) {
        var todo = d.schools.filter(function (s) { return !s.invite_done || (f.contact.checked && !s.contact_done); }).length;
        out.innerHTML = '<h3 style="margin-top:1rem">المطابقة: ' + d.schools.length + ' مدرسة' + (d.unmatched.length ? ' · غير مطابق: ' + d.unmatched.length : '') + '</h3>' +
          '<div class="tbl-wrap"><table class="t"><thead><tr><th>الرقم الوزاري</th><th>المدرسة</th><th>الدعوة</th><th>التواصل</th></tr></thead><tbody>' +
          d.schools.map(function (s) { return '<tr><td>' + esc(s.ministry_no) + '</td><td>' + esc(s.name) + '</td><td>' + (s.invite_done ? 'مسجّلة سابقاً' : 'ستُسجَّل') + '</td><td>' + (s.contact_done ? 'مسجّل سابقاً' : (f.contact.checked ? 'سيُسجَّل' : '—')) + '</td></tr>'; }).join('') + '</tbody></table></div>' +
          (d.unmatched.length ? '<p class="errs">جوالات لا تطابق أي مدرسة: <span dir="ltr">' + d.unmatched.map(esc).join('، ') + '</span></p>' : '') +
          (todo ? '<div class="row" style="margin-top:.8rem"><label class="check" style="flex:1"><input type="checkbox" id="bC"><span>أؤكد أن هذه الرسائل أُرسلت فعلاً من واتساب المدرسة، وأن التقرير المرفق شاهد عليها.</span></label><button class="btn primary" type="button" id="bOk">تسجيل ' + todo + ' مدرسة</button></div>' : '<p class="muted">كل المدارس المطابقة مسجّلة سابقاً.</p>');
        var ok = $('#bOk'); if (!ok) return;
        ok.addEventListener('click', function () {
          if (!$('#bC').checked) return toast('ضع علامة التأكيد أولاً', true);
          ok.disabled = true;
          var file = f.file.files[0];
          (file && !fileId ? file.arrayBuffer().then(function (b) { return api('POST', '/api/files', b, { type: 'application/pdf', headers: { 'x-filename': encodeURIComponent(file.name), 'x-purpose': 'bulk_sent_evidence' } }); }).then(function (r) { fileId = r.id; }) : Promise.resolve())
            .then(function () { return api('POST', '/api/admin/bulk-sent', body({ dry_run: false, confirm: true, evidence_file_id: fileId })); })
            .then(function (r) { toast('سُجّلت الدعوة لـ ' + r.invites + ' مدرسة، والتواصل لـ ' + r.contacts + ' مدرسة'); f.dispatchEvent(new Event('submit')); })
            .catch(function () { ok.disabled = false; });
        });
      });
    });
  }

  var CARDS = [['schools', '', 'المدارس'], ['not_contacted', 'not_contacted', 'لم يتم التواصل معهم'], ['not_logged_in', 'not_logged_in', 'لم يدخلوا'], ['waiting_hr', 'waiting_hr', 'تنتظر شؤون المعلمين'], ['devices_late', 'devices_late', 'متأخرة في الأجهزة'], ['ready', 'ready', 'جاهزة للتشغيل']];
  function aDash(el) {
    var qs = Object.keys(DASH).filter(function (k) { return DASH[k]; }).map(function (k) { return k + '=' + encodeURIComponent(DASH[k]); }).join('&');
    api('GET', '/api/admin/dashboard?' + qs).then(function (d) {
      var keys = Object.keys(d.labels);
      el.innerHTML = '<div class="kpis">' + CARDS.map(function (c) { return '<button type="button" class="kpi' + (DASH.flag === c[1] && (c[1] || !DASH.flag) ? ' on' : '') + '" data-flag="' + c[1] + '"><b>' + d.cards[c[0]] + '</b><span>' + c[2] + '</span></button>'; }).join('') + '</div>' +
        '<div class="indicators"><div><b>' + d.indicators.batch_average + '٪</b>متوسط جاهزية ' + (DASH.batch ? 'الدفعة' : 'المدارس') + '</div><div><b>' + d.indicators.approved_ratio + '٪</b>نسبة المدارس المعتمدة للتشغيل</div>' +
        '<div class="row" style="margin-inline-start:auto"><a class="btn ghost sm" href="#" data-auth="/api/admin/export.xlsx" data-download="جاهزية-المدارس-الملحقة.xlsx">تصدير Excel (دون سجلات مدنية)</a></div></div>' +
        '<div class="filters"><input type="search" class="q" id="q" placeholder="ابحث باسم المدرسة أو الرقم الوزاري" value="' + esc(DASH.q) + '">' +
        sel('region', 'كل المناطق', d.filters.regions) + sel('batch', 'كل الدفعات', d.filters.batches) +
        '<select id="owner"><option value="">كل المسؤولين</option>' + Object.keys(OWN).filter(function (k) { return k !== 'done'; }).map(function (k) { return '<option value="' + k + '"' + (DASH.owner === k ? ' selected' : '') + '>' + OWN[k] + '</option>'; }).join('') + '</select>' +
        '<button class="btn ghost" type="button" id="clr">مسح التصفية</button></div>' + legend() +
        '<div class="tbl-wrap" style="margin-top:.6rem"><table class="t dash"><thead><tr><th>المدرسة</th><th>النسبة</th><th>المراحل</th>' + keys.map(function (k) { return '<th title="' + esc(d.labels[k]) + '">' + esc(short(d.labels[k])) + ' <span class="muted">' + d.weights[k] + '٪</span></th>'; }).join('') + '<th>الحالة</th><th>الخطوة التالية</th></tr></thead><tbody>' +
        d.rows.map(function (r) {
          return '<tr class="click" data-m="' + esc(r.ministry_no) + '" tabindex="0"><td><b>' + esc(r.name) + '</b><div class="muted" style="font-size:.78rem">' + esc(r.ministry_no) + ' · ' + esc(r.region) + (r.batch_tag ? ' · ' + esc(r.batch_tag) : '') + '</div></td>' +
            '<td class="num"><b>' + r.percent + '٪</b></td><td>' + rail(r.stages.map(function (x) { return Object.assign({ label: d.labels[x.key] }, x); }), true) + '</td>' +
            r.stages.map(function (x) { return '<td><span class="st ' + (x.done ? 'done' : x.state) + '" title="' + esc(OWN[x.done ? 'done' : x.state]) + '">' + (x.done ? '✓ مكتملة' : esc(SHORT_OWN[x.state])) + '</span></td>'; }).join('') +
            '<td>' + esc(r.readiness) + '</td><td>' + (r.next ? esc(r.next.action || r.next.label) : '—') + '</td></tr>';
        }).join('') + (d.rows.length ? '' : '<tr><td colspan="20" class="muted">لا توجد مدارس مطابقة. ' + (d.cards.schools ? 'غيّر التصفية.' : 'ابدأ باستيراد ملف المدارس من تبويب «استيراد المدارس».') + '</td></tr>') + '</tbody></table></div>';
      $$('.kpi', el).forEach(function (b) { b.onclick = function () { DASH.flag = b.dataset.flag; aDash(el); }; });
      $('#q').oninput = debounce(function () { DASH.q = $('#q').value; aDash(el); }, 400);
      ['region', 'batch', 'owner'].forEach(function (k) { $('#' + k).onchange = function () { DASH[k] = this.value; aDash(el); }; });
      $('#clr').onclick = function () { DASH = { q: '', region: '', batch: '', owner: '', flag: '' }; aDash(el); };
      $$('tr[data-m]', el).forEach(function (tr) { tr.onclick = function () { schoolDrawer(tr.dataset.m, function () { aDash(el); }); }; tr.onkeydown = function (e) { if (e.key === 'Enter') tr.onclick(); }; });
    }).catch(fail);
    function sel(id, all, list) { return '<select id="' + id + '"><option value="">' + all + '</option>' + list.map(function (x) { return '<option' + (DASH[id] === x ? ' selected' : '') + '>' + esc(x) + '</option>'; }).join('') + '</select>'; }
  }
  function short(l) { return { 'نجاح التواصل مع الإدارة': 'التواصل', 'تأكيد إرسال دعوة واتساب': 'الدعوة', 'أول دخول موثق وتأكيد بطاقة المدرسة': 'الدخول والبطاقة', 'إقرار الدليل': 'إقرار الدليل', 'إقرار المنهجية': 'إقرار المنهجية', 'قبول بيانات الطلاب': 'الطلاب', 'قبول بيانات المعلمين': 'المعلمون', 'اكتمال إرسال حصر العجز أو إفادة عدمه': 'العجز', 'تأكيد شؤون المعلمين لجميع البنود': 'شؤون المعلمين', 'اكتمال استلام الأجهزة الصالحة وتوثيقها': 'الأجهزة', 'اجتياز فحص التجهيزات والاتصال': 'التجهيزات' }[l] || l; }

  /* ----- تفاصيل مدرسة (نافذة جانبية) ----- */
  function schoolDrawer(mno, onClose) {
    var d = document.createElement('div'); d.className = 'drawer'; d.innerHTML = '<div class="panel" role="dialog" aria-modal="true" aria-label="تفاصيل المدرسة"><p>جارٍ التحميل…</p></div>'; document.body.appendChild(d);
    function close() { d.remove(); document.removeEventListener('keydown', esck); onClose && onClose(); }
    function esck(e) { if (e.key === 'Escape') close(); }
    document.addEventListener('keydown', esck);
    d.onclick = function (e) { if (e.target === d) close(); };
    var tab = 'stages';
    function load() {
      api('GET', '/api/admin/schools/' + encodeURIComponent(mno)).then(function (x) {
        var p = x.progress, s = x.school, role = ME.user.role, staff = true;
        var T = [['stages', 'المراحل'], ['contact', 'التواصل والدعوة'], ['card', 'البطاقة والتصحيح'], ['data', 'الطلاب والمعلمون'], ['devices', 'الأجهزة والتجهيزات'], ['access', 'الدخول والاعتماد']];
        $('.panel', d).innerHTML = '<div class="head"><div><h2 style="margin:0">' + esc(s.name) + '</h2><div class="muted">' + esc(s.ministry_no) + ' · ' + v(s.region) + ' · ' + esc(s.batch_tag || '') + '</div></div><div class="row"><span class="pct" style="font-size:2rem">' + p.percent + '<small>٪</small></span><a class="btn ghost sm" href="#" data-auth="/api/report/' + encodeURIComponent(s.ministry_no) + '">تقرير A4</a><button class="btn ghost sm" id="x" type="button">إغلاق</button></div></div>' +
          rail(p.stages) + '<p><b>' + esc(p.readiness) + '</b></p>' +
          '<nav class="tabs" style="top:3.5rem">' + T.map(function (t) { return '<a href="#" data-t="' + t[0] + '" class="' + (t[0] === tab ? 'on' : '') + '">' + t[1] + '</a>'; }).join('') + '</nav><div id="dt"></div>';
        $('#x', d).onclick = close;
        $$('[data-t]', d).forEach(function (a) { a.onclick = function (e) { e.preventDefault(); tab = a.dataset.t; load(); }; });
        var dt = $('#dt', d);
        if (tab === 'stages') dt.innerHTML = '<div class="card">' + stagesList(p.stages) + '</div>';
        if (tab === 'contact') dContact(dt, x, staff, load);
        if (tab === 'card') dCard(dt, x, staff, load);
        if (tab === 'data') dData(dt, x, staff, load);
        if (tab === 'devices') dDevices(dt, x, staff, load);
        if (tab === 'access') dAccess(dt, x, role, load);
      }).catch(function (e) { fail(e); close(); });
    }
    load();
  }

  var RES = { success: 'تواصل ناجح', no_answer: 'لم يرد', busy: 'مشغول', unreachable: 'مغلق/خارج التغطية', wrong_number: 'رقم غير صحيح', callback: 'طلب معاودة الاتصال' };
  var WAK = { invite_preview: 'معاينة الدعوة', invite_opened: 'فتح واتساب (لا يثبت الإرسال)', confirmed_sent: 'تأكيد الموظف للإرسال', provider_delivered: 'إشعار خدمة الإرسال', reminder_preview: 'معاينة التذكير', reminder_opened: 'فتح واتساب للتذكير', reminder_confirmed: 'تأكيد إرسال التذكير' };
  function dContact(el, x, staff, reload) {
    var s = x.school;
    el.innerHTML = '<div class="card"><h3>جوال المدير المعتمد</h3><p dir="ltr" style="text-align:right">' + v(s.phone) + '</p>' + (s.phone_shared_with.length ? '<p class="notice">الرقم مشترك مع: ' + s.phone_shared_with.map(function (o) { return esc(o.name) + ' (' + esc(o.ministry_no) + ')'; }).join('، ') + '. لكل مدرسة حساب ورمز تحقق مستقل.</p>' : '') + '</div>' +
      (staff ? '<form class="card" id="fC"><h3>تسجيل محاولة تواصل</h3><div class="grid g4"><label class="f">التاريخ والوقت<input type="datetime-local" name="at" required></label><label class="f">الوسيلة<select name="ch"><option>اتصال</option><option>واتساب</option><option>زيارة</option><option>خطاب</option></select></label>' +
        '<label class="f">النتيجة<select name="res">' + Object.keys(RES).map(function (k) { return '<option value="' + k + '">' + RES[k] + '</option>'; }).join('') + '</select></label><label class="f">موعد المتابعة<input type="date" name="fu"></label></div>' +
        '<label class="f" style="margin-top:.6rem">ملاحظات<input name="notes"></label><div class="row end" style="margin-top:.6rem"><button class="btn primary">تسجيل</button></div></form>' : '') +
      '<div class="card"><h3>سجل التواصل</h3>' + (x.contacts.length ? '<div class="tbl-wrap"><table class="t"><thead><tr><th>الموظف</th><th>تاريخ المحاولة</th><th>الوسيلة</th><th>النتيجة</th><th>موعد المتابعة</th><th>ملاحظات</th></tr></thead><tbody>' +
        x.contacts.map(function (c) { return '<tr><td>' + esc(c.staff) + '</td><td>' + fmt(c.attempted_at) + '</td><td>' + esc(c.channel) + '</td><td>' + (c.result === 'success' ? '<span class="pill">' + RES[c.result] + '</span>' : esc(RES[c.result])) + '</td><td>' + (c.followup_at ? esc(c.followup_at) : '—') + '</td><td>' + v(c.notes) + '</td></tr>'; }).join('') + '</tbody></table></div>' : '<p class="muted">لا توجد محاولات بعد.</p>') + '</div>' +
      (staff ? '<div class="card"><h3>دعوة واتساب</h3><div class="row"><button class="btn gold" type="button" data-wa="invite">معاينة دعوة واتساب</button><button class="btn ghost" type="button" data-wa="reminder">معاينة تذكير بالنواقص</button></div><div id="waBox"></div>' +
        '<h4 style="margin-top:1rem">سجل الدعوة</h4>' + (x.whatsapp.length ? '<ul>' + x.whatsapp.map(function (w) { return '<li>' + esc(WAK[w.kind] || w.kind) + ' — ' + esc(w.who || w.source || '') + ' · ' + fmt(w.at) + '</li>'; }).join('') + '</ul>' : '<p class="muted">لا يوجد.</p>') + '</div>' : '');
    if ($('#fC', el)) $('#fC', el).onsubmit = function (e) {
      e.preventDefault(); var f = e.target;
      api('POST', '/api/admin/schools/' + s.ministry_no + '/contact', { attempted_at: f.at.value, channel: f.ch.value, result: f.res.value, followup_at: f.fu.value || null, notes: f.notes.value }).then(function () { toast('سُجّلت المحاولة'); reload(); }).catch(fail);
    };
    $$('[data-wa]', el).forEach(function (b) {
      b.onclick = function () {
        var kind = b.dataset.wa;
        api('GET', '/api/admin/schools/' + s.ministry_no + '/whatsapp?kind=' + kind).then(function (w) {
          $('#waBox', el).innerHTML = (w.missing_settings.length ? '<p class="notice">لم تُضبط بعد: ' + esc(w.missing_settings.join('، ')) + ' (من تبويب الإعدادات).</p>' : '') +
            '<p class="muted" style="margin-top:.8rem">إلى: <span dir="ltr">' + esc(w.phone || 'غير متوفر') + '</span></p><div class="wa">' + esc(w.text) + '</div>' +
            '<div class="row" style="margin-top:.8rem">' + (w.link ? '<a class="btn ghost" id="waOpen" target="_blank" rel="noopener" href="' + esc(w.link) + '">فتح في واتساب</a>' : '') +
            '<label class="check" style="flex:1"><input type="checkbox" id="waC"><span>أؤكد أنني أرسلت هذه الرسالة فعلاً إلى المدير المعتمد.</span></label><button class="btn primary" id="waOk" type="button">تسجيل الإرسال</button></div>' +
            '<p class="muted" style="font-size:.82rem">فتح واتساب وحده لا يثبت الإرسال؛ يُحتسب الإرسال بتأكيدك أو بإشعار موثوق من خدمة الإرسال.</p>';
          if ($('#waOpen', el)) $('#waOpen', el).onclick = function () { api('POST', '/api/admin/schools/' + s.ministry_no + '/whatsapp/opened', { kind: kind, sha: w.sha }); };
          $('#waOk', el).onclick = function () { if (!$('#waC', el).checked) { toast('ضع علامة التأكيد أولاً', true); return; } api('POST', '/api/admin/schools/' + s.ministry_no + '/whatsapp/confirm', { kind: kind, sha: w.sha, confirm: true }).then(function () { toast('سُجّل الإرسال'); reload(); }).catch(fail); };
        }).catch(fail);
      };
    });
  }

  function dCard(el, x, staff, reload) {
    var s = x.school;
    el.innerHTML = '<div class="card"><h3>البطاقة المستوردة</h3><dl class="card-fields">' + x.card.map(function (c) { return '<div><dt>' + esc(c.label) + '</dt><dd class="' + (c.value === 'غير متوفر' ? 'na' : '') + '">' + esc(c.value) + '</dd></div>'; }).join('') + '</dl>' +
      '<p class="muted" style="margin-top:.6rem">تأكيد المدير: ' + (s.card_confirmed_at ? fmt(s.card_confirmed_at) : 'لم يؤكد بعد') + '</p></div>' +
      '<div class="card"><h3>طلبات التصحيح</h3>' + (x.corrections.length ? x.corrections.map(function (c) {
        return '<div style="border-bottom:1px solid var(--line);padding:.6rem 0"><b>' + esc(c.field_ar) + '</b>: ' + v(c.current_value) + ' ← <b>' + esc(c.requested_value) + '</b><div class="muted">السبب: ' + esc(c.reason) + ' · ' + fmt(c.created_at) + '</div>' +
          (c.status === 'pending' ? '<form class="row" data-c="' + c.id + '" style="margin-top:.4rem"><input name="r" placeholder="' + (c.field === 'phone' ? 'مرجع التحقق من الجوال الجديد (إلزامي)' : 'ملاحظة القرار') + '" style="flex:1"><button class="btn primary sm" data-d="apply">اعتماد</button><button class="btn danger sm" data-d="reject">رفض</button></form>' : '<span class="pill ' + (c.status === 'applied' ? '' : 'grey') + '">' + ({ pending: 'بانتظار الإدارة', applied: 'اعتُمد', rejected: 'رُفض' }[c.status]) + '</span> ' + v(c.resolution)) + '</div>';
      }).join('') : '<p class="muted">لا توجد طلبات.</p>') + '</div>' +
      '<div class="card"><h3>سجل تغييرات البطاقة (الأصل محفوظ)</h3>' + (x.history.length ? '<div class="tbl-wrap"><table class="t"><thead><tr><th>الحقل</th><th>السابق</th><th>الجديد</th><th>المصدر</th><th>التاريخ</th></tr></thead><tbody>' + x.history.map(function (h) { return '<tr><td>' + esc(h.field) + '</td><td>' + v(h.old_value) + '</td><td>' + v(h.new_value) + '</td><td>' + (h.source === 'import' ? 'استيراد' : 'تصحيح') + '</td><td>' + fmt(h.at) + '</td></tr>'; }).join('') + '</tbody></table></div>' : '<p class="muted">لا تغييرات.</p>') + '</div>';
    $$('form[data-c]', el).forEach(function (f) {
      $$('button', f).forEach(function (b) { b.onclick = function (e) { e.preventDefault(); api('POST', '/api/admin/corrections/' + f.dataset.c + '/resolve', { decision: b.dataset.d, resolution: f.r.value }).then(function () { toast('تم البت'); reload(); }).catch(fail); }; });
    });
  }

  function dData(el, x, staff, reload) {
    if (!staff) { el.innerHTML = '<div class="card"><p class="muted">بيانات الطلاب والمعلمين متاحة لمدير المركزية وموظف المتابعة. مدير الموقع يدير الحسابات والإعدادات دون الاطلاع على السجلات.</p></div>'; return; }
    var st = x.sections.students, te = x.sections.teachers, de = x.sections.deficits, s = x.school;
    var ce = st.meta.count_explanation;
    el.innerHTML = '<div class="card"><div class="row" style="justify-content:space-between"><h3 style="margin:0">الطلاب</h3><span class="pill grey">' + esc(st.status_ar) + '</span></div>' +
      '<p>المدخل ' + x.students.length + ' · المتوقع ' + v(s.students_expected) + '</p>' + (ce ? '<p class="notice">تفسير الفرق من المدرسة: ' + esc(ce.explanation) + '</p>' : '') + (st.meta.approved_count ? '<p class="notice ok">اعتُمد العدد المصحح ' + st.meta.approved_count.count + ' — ' + esc(st.meta.approved_count.by) + '</p>' : '') +
      reviewBox('students', st, ce ? x.students.length : null) +
      '<details><summary>القائمة (' + x.students.length + ')</summary><div class="tbl-wrap"><table class="t"><thead><tr><th>الاسم</th><th>السجل المدني</th><th>الصف</th><th>الشعبة</th>' + (ME.user.can_reveal ? '<th></th>' : '') + '</tr></thead><tbody>' +
      x.students.map(function (r) { return '<tr><td>' + esc(r.full_name) + '</td><td dir="ltr" style="text-align:right" data-cv="' + r.id + '">' + esc(r.civil_masked) + '</td><td>' + esc(r.grade) + '</td><td>' + esc(r.section) + '</td>' + (ME.user.can_reveal ? '<td><button class="btn ghost sm" type="button" data-rv="' + r.id + '">كشف</button></td>' : '') + '</tr>'; }).join('') + '</tbody></table></div></details></div>' +
      '<div class="card"><div class="row" style="justify-content:space-between"><h3 style="margin:0">المعلمون</h3><span class="pill grey">' + esc(te.status_ar) + '</span></div>' + reviewBox('teachers', te) +
      '<div class="tbl-wrap"><table class="t"><thead><tr><th>المعلم</th><th>التخصص</th><th>النصاب</th><th>المواد</th><th>دوره عن بُعد</th></tr></thead><tbody>' + x.teachers.map(function (t) { return '<tr><td>' + esc(t.name) + '</td><td>' + esc(t.specialty) + '</td><td class="num">' + t.weekly_load + '</td><td>' + t.assignments.map(function (a) { return esc(a.subject + ' · ' + a.grade + '/' + a.section + ' (' + a.periods + ')'); }).join('<br>') + '</td><td>' + esc(t.remote_role) + '</td></tr>'; }).join('') + '</tbody></table></div></div>' +
      '<div class="card"><div class="row" style="justify-content:space-between"><h3 style="margin:0">مواد العجز</h3><span class="pill grey">' + esc(de.status_ar) + '</span></div>' +
      (de.meta.no_deficit ? '<p class="notice">أفادت المدرسة بعدم وجود عجز.</p>' : '') + (de.meta.conflicts && de.meta.conflicts.length ? '<p class="notice err">' + de.meta.conflicts.map(function (c) { return esc(c.message); }).join('<br>') + '</p>' : '') +
      '<ul>' + x.deficits.map(function (dd) { return '<li>' + esc(dd.subject + ' · ' + dd.grade + '/' + dd.section + ' · ' + dd.weekly_periods + ' حصص · ' + dd.beneficiaries + ' طالباً') + '</li>'; }).join('') + '</ul>' +
      '<h4>بنود شؤون المعلمين</h4>' + (x.hr.length ? '<ul>' + x.hr.map(function (h) { var sn = JSON.parse(h.snapshot_json); return '<li>' + esc(h.item_type === 'no_deficit' ? 'إفادة لا يوجد عجز' : [sn.teacher, sn.subject, sn.grade, sn.section].filter(Boolean).join(' · ')) + ' — <b>' + esc({ pending: 'بانتظار شؤون المعلمين', confirmed: 'مؤكد', returned: 'معاد', unconfirmed: 'غير مؤكد' }[h.status]) + '</b>' + (h.reason ? ' — ' + esc(h.reason) : '') + (h.source === 'external' ? ' — رد خارجي ' + esc(h.reference) : '') + (h.status !== 'confirmed' ? ' <button class="btn ghost sm" type="button" data-ext="' + h.id + '">تسجيل رد خارجي</button>' : '') + '</li>'; }).join('') + '</ul>' : '<p class="muted">لم يُحَل الحصر بعد.</p>') + '</div>';
    $$('form[data-rev]', el).forEach(function (f) {
      $$('button', f).forEach(function (b) {
        b.onclick = function (e) {
          e.preventDefault();
          var body = { decision: b.dataset.d, reason: f.r ? f.r.value : '' };
          if (f.n) body.approved_count = Number(f.n.value);
          api('POST', '/api/admin/schools/' + s.ministry_no + '/sections/' + f.dataset.rev + '/review', body).then(function () { toast('سُجّل القرار'); reload(); }).catch(fail);
        };
      });
    });
    $$('[data-rv]', el).forEach(function (b) { b.onclick = function () { var r = prompt('اكتب سبب الحاجة لكشف السجل المدني (يُسجَّل في السجل):'); if (!r) return; api('POST', '/api/admin/students/' + b.dataset.rv + '/reveal', { reason: r }).then(function (o) { $('[data-cv="' + b.dataset.rv + '"]', el).textContent = o.civil_id; setTimeout(function () { reload(); }, 30000); }).catch(fail); }; });
    $$('[data-ext]', el).forEach(function (b) { b.onclick = function () { externalReply(b.dataset.ext, s.ministry_no, reload); }; });
  }
  function reviewBox(k, sec, needCount) {
    if (sec.status !== 'submitted') return '';
    return '<form class="row" data-rev="' + k + '" style="margin:.6rem 0">' + (needCount != null ? '<label class="f">اعتماد العدد المصحح<input name="n" inputmode="numeric" value="' + needCount + '"></label>' : '') + '<input name="r" placeholder="سبب الإعادة (عند الإعادة)" style="flex:1;min-width:200px"><button class="btn primary sm" data-d="accept">قبول</button><button class="btn danger sm" data-d="return">إعادة للتصحيح</button></form>';
  }
  function externalReply(id, mno, reload) {
    var d = document.createElement('div'); d.className = 'drawer';
    d.innerHTML = '<div class="panel" style="width:min(560px,100%)"><form id="fx" class="card"><h3>تسجيل رد شؤون المعلمين الوارد من خارج الموقع</h3><p class="muted">لا يوجد ربط آلي مع نظام شؤون المعلمين. يسجّل المفوض الرد مع مستنده المرجعي ويظهر مصدره «رد خارجي».</p>' +
      '<label class="f">القرار<select name="s"><option value="confirmed">مؤكد</option><option value="returned">معاد للتصحيح</option><option value="unconfirmed">غير مؤكد</option></select></label>' +
      '<label class="f">السبب<input name="r"></label><label class="f">اسم المراجع في شؤون المعلمين<input name="n" required></label><label class="f">مرجع الرد (رقم الخطاب/المعاملة)<input name="ref" required></label>' +
      '<label class="f">المستند المرجعي (PDF أو صورة)<input type="file" name="f" accept="application/pdf,image/png,image/jpeg" required></label><div class="row end" style="margin-top:.8rem"><button type="button" class="btn ghost" id="cx">إلغاء</button><button class="btn primary">تسجيل</button></div></form></div>';
    document.body.appendChild(d);
    $('#cx', d).onclick = function () { d.remove(); };
    $('#fx', d).onsubmit = function (e) {
      e.preventDefault(); var f = e.target, file = f.f.files[0];
      file.arrayBuffer().then(function (buf) { return api('POST', '/api/files', buf, { type: file.type, headers: { 'x-filename': encodeURIComponent(file.name), 'x-school': mno, 'x-purpose': 'hr_reply' } }); })
        .then(function (up) { return api('POST', '/api/hr/items/' + id + '/decide', { status: f.s.value, reason: f.r.value, reviewer_name: f.n.value, reference: f.ref.value, source: 'external', file_id: up.id }); })
        .then(function () { toast('سُجّل الرد'); d.remove(); reload(); }).catch(fail);
    };
  }

  function dDevices(el, x, staff, reload) {
    var s = x.devices.summary, eqMap = {}; x.equipment.forEach(function (e) { eqMap[e.item] = e; });
    var STATUS = { ok: 'متوفر وسليم', missing: 'غير متوفر', faulty: 'معطل' };
    el.innerHTML = '<div class="card"><h3>الأجهزة</h3><p>المخصص ' + s.allocated + ' · السليم ' + s.ok + ' · التالف ' + s.damaged + ' · المتبقي ' + s.remaining + ' · <b>' + esc(s.status) + '</b>' + (s.fault ? ' · <span class="pill red">وجود عطل</span>' : '') + '</p>' +
      '<p class="muted">طريقة التوصيل: ' + v(x.school.delivery_method) + ' · التسليم حتى: ' + v(x.school.delivery_due) + '</p>' +
      (x.devices.batches.length ? '<ul>' + x.devices.batches.map(function (b) { return '<li>' + esc(b.received_at) + ' — ' + b.qty_received + ' (سليم ' + b.qty_ok + '، تالف ' + b.qty_damaged + ') — ' + esc(b.receiver) + ' — محضر ' + v(b.record_ref) + '</li>'; }).join('') + '</ul>' : '<p class="muted">لا دفعات.</p>') +
      '<h4>المتابعات</h4>' + (x.devices.followups.length ? '<ul>' + x.devices.followups.map(function (f) { return '<li>' + esc(f.details) + ' — ' + (f.status === 'open' ? '<span class="pill gold">مفتوحة</span>' + (staff ? ' <button class="btn ghost sm" type="button" data-close="' + f.id + '">إغلاق المتابعة</button>' : '') : '<span class="pill">مغلقة</span>') + '</li>'; }).join('') + '</ul>' : '<p class="muted">لا يوجد.</p>') + '</div>' +
      '<div class="card"><h3>التجهيزات</h3><ul>' + x.equipment_items.map(function (it) { var e = eqMap[it[0]] || {}; return '<li>' + esc(it[1]) + ': <b>' + esc(STATUS[e.status] || 'لم يُفحص') + '</b>' + (e.owner ? ' — المسؤول ' + esc(e.owner) : '') + (e.due ? ' — ' + esc(e.due) : '') + '</li>'; }).join('') + '</ul>' +
      '<h4>اختبار الاتصال</h4>' + (x.tests.length ? '<ul>' + x.tests.map(function (t) { var dd = JSON.parse(t.details); return '<li>' + fmt(t.at) + ' — ' + (t.result === 'pass' ? 'ناجح' : 'غير ناجح') + ' · ' + dd.latency_ms + 'ms · ' + dd.mbps + 'Mbps</li>'; }).join('') + '</ul>' : '<p class="muted">لم يُنفذ.</p>') + '</div>';
    $$('[data-close]', el).forEach(function (b) { b.onclick = function () { var n = prompt('ملاحظة الإغلاق (مثال: استُبدل الجهاز التالف):'); if (n == null) return; api('POST', '/api/admin/followups/' + b.dataset.close + '/close', { note: n }).then(function () { toast('أُغلقت المتابعة'); reload(); }).catch(fail); }; });
  }

  function dAccess(el, x, role, reload) {
    var a = x.account || {}, p = x.progress;
    el.innerHTML = '<div class="card"><h3>حساب المدير</h3><p>اسم المستخدم: الرقم الوزاري ' + esc(x.school.ministry_no) + '</p><p>' + (a.initial_password_active ? 'بانتظار التفعيل الأول (تنتهي صلاحية الكلمة الأولية ' + fmt(a.initial_expires) + ')' : 'مفعّل بكلمة مرور خاصة') + (a.locked_until ? ' · <span class="pill red">مقفل مؤقتاً</span>' : '') + '</p>' +
      '<p class="muted">أول دخول موثق: ' + (x.school.first_login_at ? fmt(x.school.first_login_at) : 'لم يتم') + '</p>' +
      (role === 'central_principal' || role === 'site_admin' ? '<form class="row" id="fAct"><input name="ref" placeholder="مرجع التوثيق: رقم الخطاب أو محضر المكالمة" style="flex:1;min-width:240px" required><button class="btn gold">إصدار تفعيل فردي موثق</button></form><div id="actOut"></div>' : '') +
      (x.activations.length ? '<ul class="muted" style="margin-top:.6rem">' + x.activations.map(function (m) { return '<li>' + esc(m.reference) + ' — ' + fmt(m.created_at) + ' — ' + (m.used_at ? 'استُخدم ' + fmt(m.used_at) : 'غير مستخدم') + '</li>'; }).join('') + '</ul>' : '') + '</div>' +
      '<div class="card"><h3>الإقرارات</h3>' + (x.acks.length ? '<ul>' + x.acks.map(function (k) { return '<li>' + (k.doc_kind === 'guide' ? 'الدليل' : 'المنهجية') + ' — ' + esc(k.doc_version) + ' — ' + esc(k.principal_name) + ' — ' + fmt(k.at) + '</li>'; }).join('') + '</ul>' : '<p class="muted">لا توجد.</p>') + '</div>' +
      '<div class="card"><h3>اعتماد التشغيل</h3><p>' + esc(p.readiness) + '</p>' + ((role === 'central_principal' || role === 'site_admin') && p.percent === 100 && !p.approved ? '<button class="btn primary" id="appr">اعتماد التشغيل</button>' : (role === 'central_principal' || role === 'site_admin') && !p.approved ? '<p class="muted">يُتاح الاعتماد عند اكتمال جميع المراحل.</p>' : '') +
      (x.approvals.length ? '<ul>' + x.approvals.map(function (k) { return '<li>' + ({ approved: 'اعتُمد', reopened: 'أُعيد فتحه' }[k.status] || k.status) + ' — ' + esc(k.who || 'آلياً') + ' — ' + fmt(k.at) + (k.reason ? ' — ' + esc(k.reason) : '') + '</li>'; }).join('') + '</ul>' : '') + '</div>';
    if ($('#fAct', el)) $('#fAct', el).onsubmit = function (e) { e.preventDefault(); api('POST', '/api/admin/schools/' + x.school.ministry_no + '/activation', { reference: e.target.ref.value }).then(function (r) { $('#actOut', el).innerHTML = '<div class="notice ok" style="margin-top:.6rem">رمز التفعيل: <b dir="ltr" style="font-size:1.3rem;letter-spacing:.15em">' + esc(r.code) + '</b> — صالح ' + r.minutes + ' دقيقة ولمرة واحدة، ولن يظهر مرة أخرى.' +
          (r.wa_link ? '<div class="row" style="margin-top:.6rem"><a class="btn gold" target="_blank" rel="noopener" href="' + esc(r.wa_link) + '">إرسال الرمز من واتساب المدرسة إلى <span dir="ltr">' + esc(r.phone_masked) + '</span></a>' +
          '<label class="check" style="flex:1"><input type="checkbox" id="actC"><span>أرسلتُ الرمز فعلاً من واتساب المدرسة إلى الجوال المعتمد.</span></label><button class="btn primary sm" type="button" id="actOk">تسجيل الإرسال</button></div>' : '<p>لا يوجد جوال معتمد؛ سلّم الرمز للمدير مباشرة.</p>') + '</div>';
        if ($('#actOk', el)) $('#actOk', el).onclick = function () { if (!$('#actC', el).checked) { toast('ضع علامة التأكيد أولاً', true); return; } api('POST', '/api/admin/schools/' + x.school.ministry_no + '/activation/sent', { confirm: true }).then(function () { toast('سُجّل إرسال الرمز'); }).catch(fail); }; }).catch(fail); };
    if ($('#appr', el)) $('#appr', el).onclick = function () { api('POST', '/api/admin/schools/' + x.school.ministry_no + '/approve').then(function () { toast('اعتُمد التشغيل'); reload(); }).catch(fail); };
  }

  /* ----- الاستيراد ----- */
  function aImport(el) {
    api('GET', '/api/admin/import/server-files').then(function (d) {
      el.innerHTML = '<div class="card"><h2>استيراد ملف المدارس</h2><p class="muted">ضع الملف في مجلد الاستيراد الخاص على الخادم (خارج المستودع العام) أو ارفعه هنا. تُعرض الفروقات أولاً ولا يُكتب شيء قبل موافقتك. المدارس السابقة وإقراراتها لا تُستبدل إلا بالحقول التي تختارها.</p>' +
        '<div class="row">' + (d.files.length ? '<select id="sf">' + d.files.map(function (f) { return '<option>' + esc(f) + '</option>'; }).join('') + '</select><button class="btn primary" type="button" id="pvS">معاينة ملف الخادم</button>' : '<span class="muted">مجلد الاستيراد على الخادم فارغ.</span>') +
        '<label class="btn ghost">رفع ملف Excel<input type="file" accept=".xlsx" hidden id="up"></label><a class="btn ghost sm" href="templates/schools-template.xlsx" download>قالب المدارس</a></div><div id="pv"></div></div>' +
        '<div class="card"><h2>الدفعات</h2>' + (d.batches.length ? '<div class="tbl-wrap"><table class="t"><thead><tr><th>#</th><th>الوسم</th><th>الملف</th><th>الحالة</th><th>المدارس</th><th>الطلاب</th><th>الأجهزة</th><th>التاريخ</th></tr></thead><tbody>' +
          d.batches.map(function (b) { return '<tr><td>' + b.id + '</td><td>' + v(b.tag) + '</td><td>' + esc(b.filename) + '</td><td>' + (b.status === 'applied' ? 'مطبّقة' : 'معاينة') + '</td><td class="num">' + (b.stats.unique_ministry_numbers || 0) + '</td><td class="num">' + (b.stats.students || 0) + '</td><td class="num">' + (b.stats.devices || 0) + '</td><td>' + fmt(b.applied_at || b.created_at) + '</td></tr>'; }).join('') + '</tbody></table></div>' : '<p class="muted">لا توجد دفعات.</p>') + '</div>';
      if ($('#pvS')) $('#pvS').onclick = function () { api('POST', '/api/admin/import/preview?file=' + encodeURIComponent($('#sf').value)).then(showPv).catch(pvErr); };
      $('#up').onchange = function () { var f = this.files[0]; f.arrayBuffer().then(function (b) { return api('POST', '/api/admin/import/preview', b, { type: 'application/octet-stream', headers: { 'x-filename': encodeURIComponent(f.name) } }); }).then(showPv).catch(pvErr); };
    }).catch(fail);
    function pvErr(e) { $('#pv').innerHTML = '<div class="notice err">' + esc(e.message) + (e.data && e.data.details ? '<ul>' + e.data.details.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>' : '') + '</div>'; }
    function showPv(r) {
      var s = r.stats, ex = r.expected || {}, p = r.preview;
      function cmp(a, b) { return b == null ? '' : a === b ? ' <span class="pill">يطابق المتوقع ' + b + '</span>' : ' <span class="pill red">المتوقع ' + b + '</span>'; }
      $('#pv').innerHTML = '<div style="margin-top:1rem">' + (r.duplicate_of ? '<p class="notice err">هذا الملف نفسه طُبّق سابقاً (الدفعة ' + r.duplicate_of.id + '). لن يُسمح بتكراره.</p>' : '') +
        '<div class="grid g4"><div class="kpi"><b>' + s.unique_ministry_numbers + '</b><span>رقم وزاري فريد' + cmp(s.unique_ministry_numbers, ex.schools) + '</span></div><div class="kpi"><b>' + s.students + '</b><span>طالباً' + cmp(s.students, ex.students) + '</span></div><div class="kpi"><b>' + s.devices + '</b><span>جهازاً مخصصاً' + cmp(s.devices, ex.devices) + '</span></div><div class="kpi"><b>' + s.missing_cells + '</b><span>خلية ناقصة تُعرض «غير متوفر»</span></div></div>' +
        (s.shared_phone_groups.length ? '<p class="notice" style="margin-top:.8rem">جوال مشترك بين: ' + s.shared_phone_groups.map(function (g) { return g.join(' و'); }).join('؛ ') + '. تُفصل المدارس بحسابات ورموز تحقق مستقلة.</p>' : '') +
        (p.errors.length ? '<h3 style="margin-top:1rem">أخطاء (' + p.errors.length + ') — لن تُستورد</h3><ul class="errs">' + p.errors.map(function (e) { return '<li>الصف ' + e.row + ' (' + esc(e.ministry_no || '؟') + '): ' + esc(e.errors.join('، ')) + '</li>'; }).join('') + '</ul>' : '') +
        '<h3 style="margin-top:1rem">جديدة (' + p.new.length + ')</h3>' + (p.new.length ? '<details><summary>عرض</summary><ul>' + p.new.map(function (n) { return '<li>' + esc(n.ministry_no) + ' — ' + esc(n.name) + ' — ' + v(n.students) + ' طالباً</li>'; }).join('') + '</ul></details>' : '') +
        '<h3>بفروقات (' + p.changed.length + ') — اختر ما تعتمده</h3>' + (p.changed.length ? '<div class="tbl-wrap"><table class="t"><thead><tr><th>اعتماد</th><th>المدرسة</th><th>الحقل</th><th>الحالي</th><th>في الملف</th></tr></thead><tbody>' +
          p.changed.map(function (c) { return c.diffs.map(function (df) { return '<tr><td><input type="checkbox" data-acc="' + esc(c.ministry_no) + '|' + df.field + '"></td><td>' + esc(c.name) + ' (' + esc(c.ministry_no) + ')</td><td>' + esc(df.label) + '</td><td>' + v(df.current) + '</td><td>' + v(df.incoming) + '</td></tr>'; }).join(''); }).join('') + '</tbody></table></div>' : '') +
        '<p class="muted">بلا تغيير: ' + p.unchanged.length + ' · موجودة سابقاً وغير واردة في الملف: ' + p.missing_from_file.length + ' (تبقى كما هي)</p>' +
        '<form class="row" id="apply"><input name="tag" placeholder="وسم الدفعة، مثال: الدفعة الجديدة – ديسمبر 2026" required style="flex:1;min-width:240px"><button class="btn primary"' + (r.duplicate_of ? ' disabled' : '') + '>اعتماد الاستيراد</button></form></div>';
      $('#apply').onsubmit = function (e) {
        e.preventDefault();
        var acc = $$('[data-acc]:checked').map(function (c) { var x = c.dataset.acc.split('|'); return { ministry_no: x[0], field: x[1] }; });
        api('POST', '/api/admin/import/' + r.batch_id + '/apply', { tag: e.target.tag.value, accept: acc }).then(function (o) { toast('أُنشئت ' + o.created + ' مدرسة وحُدّث ' + o.updated + ' حقلاً'); aImport(el); }).catch(fail);
      };
    }
  }

  /* ----- الوثائق ----- */
  function aDocs(el) {
    var canManage = ME.user.role !== 'ops_staff';
    api('GET', '/api/admin/documents').then(function (d) {
      var K = { guide: 'الدليل', methodology: 'منهجية العمل', hr_path: 'مسار شؤون المعلمين' }, ST = { published: 'منشورة', draft: 'غير منشورة', superseded: 'إصدار سابق' };
      var hasMeth = d.documents.some(function (x) { return x.kind === 'methodology' && x.status === 'published'; }), hasHr = d.documents.some(function (x) { return x.kind === 'hr_path' && x.status === 'published'; });
      el.innerHTML = (!hasMeth ? '<p class="notice"><b>بانتظار نشر المنهجية.</b> وُجدت في الموقع «وثيقة تنظيم العمل» بحالة «بانتظار الاعتماد» وهي موجهة للمدارس الملحقة السابقة؛ رُبطت هنا دون نشر. انشرها بعد اعتمادها أو اربط النسخة المعتمدة للدفعة الجديدة. لا يُحتسب أي إقرار قبل النشر.</p>' : '') +
        (!hasHr ? '<p class="notice">لم يُعثر في الموقع على نص «مسار شؤون المعلمين» القائم. اربطه أو ارفعه واعتمده ليظهر للمدارس ولشؤون المعلمين.</p>' : '') +
        '<div class="card"><h2>الوثائق وإصداراتها</h2><div class="tbl-wrap"><table class="t"><thead><tr><th>النوع</th><th>العنوان</th><th>الإصدار</th><th>المصدر</th><th>الحالة</th><th></th></tr></thead><tbody>' +
        d.documents.map(function (x) { return '<tr><td>' + K[x.kind] + '</td><td>' + esc(x.title) + (x.url ? ' <a href="' + esc(x.url) + '" target="_blank" rel="noopener">فتح</a>' : '') + (x.file_name ? ' <a href="#" data-auth="/api/files/' + esc(x.file_name) + '">الملف</a>' : '') + '</td><td>' + esc(x.version) + '</td><td><span class="src">' + (x.origin === 'guide_summary' ? 'الدليل' : 'نص محلي') + '</span></td><td>' + ST[x.status] + (x.published_at ? ' · ' + fmt(x.published_at) : '') + '</td><td>' + (canManage && x.status === 'draft' ? '<button class="btn primary sm" type="button" data-pub="' + x.id + '">اعتماد ونشر</button>' : '') + '</td></tr>'; }).join('') + '</tbody></table></div></div>' +
        (canManage ? '<form class="card" id="fD"><h2>ربط أو رفع وثيقة</h2><div class="grid g3"><label class="f">النوع<select name="kind"><option value="methodology">منهجية العمل</option><option value="hr_path">مسار شؤون المعلمين</option><option value="guide">الدليل</option></select></label>' +
          '<label class="f">العنوان<input name="title" required></label><label class="f">الإصدار<input name="version" required placeholder="مثال: 1.0 – 1448هـ"></label><label class="f">رابط الوثيقة<input type="url" name="url" class="ltr" placeholder="https://"></label><label class="f">أو ملف PDF<input type="file" name="file" accept="application/pdf"></label>' +
          '<label class="check" style="align-self:end"><input type="checkbox" name="re" checked><span>يتطلب إعادة إقرار عند النشر</span></label></div><label class="f" style="margin-top:.6rem">أو نص الوثيقة<textarea name="body"></textarea></label><div class="row end" style="margin-top:.6rem"><button class="btn primary">حفظ مسودة</button></div></form>' : '');
      $$('[data-pub]', el).forEach(function (b) { b.onclick = function () { var ref = prompt('مرجع اعتماد الوثيقة (رقم الخطاب أو جهة الاعتماد):'); if (!ref) return; var re = confirm('هل يتطلب هذا الإصدار إقراراً جديداً من المدارس؟ (موافق = نعم)'); api('POST', '/api/admin/documents/' + b.dataset.pub + '/publish', { approval_ref: ref, requires_reack: re }).then(function () { toast('نُشرت الوثيقة'); aDocs(el); }).catch(fail); }; });
      if ($('#fD', el)) $('#fD', el).onsubmit = function (e) {
        e.preventDefault(); var f = e.target, file = f.file.files[0];
        (file ? file.arrayBuffer().then(function (b) { return api('POST', '/api/files', b, { type: 'application/pdf', headers: { 'x-filename': encodeURIComponent(file.name), 'x-purpose': 'document' } }); }) : Promise.resolve(null))
          .then(function (up) { return api('POST', '/api/admin/documents', { kind: f.kind.value, title: f.title.value, version: f.version.value, url: f.url.value, body: f.body.value, file_id: up && up.id, requires_reack: f.re.checked }); })
          .then(function () { toast('حُفظت الوثيقة مسودة. انشرها بعد اعتمادها'); aDocs(el); }).catch(fail);
      };
    }).catch(fail);
  }

  /* ----- الإعدادات والأوزان ----- */
  function aSettings(el) {
    api('GET', '/api/admin/settings').then(function (d) {
      var s = d.settings, canManage = ME.user.role !== 'ops_staff';
      el.innerHTML = '<form class="card" id="fS"><h2>إعدادات الدعوة والتفعيل</h2><div class="grid g2">' +
        '<label class="f">رابط المنصة<span class="h">يظهر في دعوة واتساب</span><input type="url" class="ltr" name="platform_url" value="' + esc(s.platform_url || '') + '" placeholder="https://"></label>' +
        '<label class="f">وسيلة الدعم<input name="support_contact" value="' + esc(s.support_contact || '') + '" placeholder="مثال: جوال المدرسة 0536067250"></label>' +
        '<label class="f">موعد استكمال البيانات<span class="h">اتركه فارغاً لحذف عبارة الموعد من الدعوة. لا يُستخدم موعد شحن الأجهزة.</span><input name="data_deadline" value="' + esc(s.data_deadline || '') + '"></label>' +
        '<label class="f">مدة صلاحية الكلمة الأولية (أيام)<input name="activation_days" inputmode="numeric" value="' + esc(s.activation_days || 14) + '"></label>' +
        '<label class="f">مدة الاحتفاظ بالنسخ الاحتياطية (أيام)<span class="h">وفق سياسة الجهة</span><input name="retention_days" inputmode="numeric" value="' + esc(s.retention_days || '') + '"></label></div>' +
        (canManage ? '<div class="row end" style="margin-top:.8rem"><button class="btn primary">حفظ الإعدادات</button></div>' : '') + '</form>' +
        '<form class="card" id="fW"><h2>أوزان مراحل الجاهزية</h2><p class="muted">يُحسب التقدم على الخادم بجمع أوزان المراحل المكتملة فقط، ويجب أن يساوي المجموع 100.</p><div class="grid g3">' +
        Object.keys(d.labels).map(function (k) { return '<label class="f">' + esc(d.labels[k]) + '<input name="' + k + '" inputmode="numeric" value="' + d.weights[k] + '"></label>'; }).join('') +
        '</div><div class="row end" style="margin-top:.8rem"><b id="sum"></b>' + (canManage ? '<button class="btn primary">حفظ الأوزان</button>' : '') + '</div></form>';
      function sum() { var t = 0; Object.keys(d.labels).forEach(function (k) { t += Number(digits($('#fW')[k].value)) || 0; }); $('#sum').textContent = 'المجموع ' + t; $('#sum').style.color = t === 100 ? 'var(--o-done)' : 'var(--danger)'; }
      sum(); $$('#fW input').forEach(function (i) { i.oninput = sum; });
      $('#fS').onsubmit = function (e) { e.preventDefault(); var f = e.target; api('PUT', '/api/admin/settings', { platform_url: f.platform_url.value.trim(), support_contact: f.support_contact.value, data_deadline: f.data_deadline.value, activation_days: Number(digits(f.activation_days.value)) || 14, retention_days: Number(digits(f.retention_days.value)) || null }).then(function () { toast('حُفظت الإعدادات'); }).catch(fail); };
      $('#fW').onsubmit = function (e) { e.preventDefault(); var w = {}; Object.keys(d.labels).forEach(function (k) { w[k] = Number(digits(e.target[k].value)); }); api('PUT', '/api/admin/weights', { weights: w }).then(function () { toast('حُفظت الأوزان وأعيد الحساب'); }).catch(fail); };
    }).catch(fail);
  }

  /* ----- الحسابات ----- */
  function aUsers(el) {
    api('GET', '/api/admin/users').then(function (d) {
      el.innerHTML = '<form class="card" id="fU"><h2>إضافة حساب إداري</h2><div class="grid g4"><label class="f">اسم المستخدم (إنجليزي)<input name="u" class="ltr" required></label><label class="f">الاسم<input name="n" required></label>' +
        '<label class="f">الدور<select name="r"><option value="ops_staff">موظف المتابعة</option><option value="central_principal">مدير المدرسة المركزية</option><option value="hr">شؤون المعلمين</option><option value="site_admin">مدير الموقع</option></select></label><label class="f">المدرسة المركزية<input name="c" value="حائل"></label></div><div class="row end" style="margin-top:.6rem"><button class="btn primary">إنشاء</button></div><div id="uOut"></div></form>' +
        '<div class="card"><h2>الحسابات</h2><div class="tbl-wrap"><table class="t"><thead><tr><th>المستخدم</th><th>الاسم</th><th>الدور</th><th>الحالة</th><th>كشف السجلات</th><th></th></tr></thead><tbody>' +
        d.users.map(function (u) { return '<tr><td dir="ltr" style="text-align:right">' + esc(u.username) + '</td><td>' + esc(u.display_name) + '</td><td>' + esc(d.roles[u.role]) + '</td><td>' + (u.active ? (u.initial_password_active ? 'بانتظار التفعيل' : 'نشط') : 'معطل') + (u.locked_until ? ' · مقفل' : '') + '</td><td>' + (['central_principal', 'ops_staff', 'site_admin'].indexOf(u.role) > -1 ? '<input type="checkbox" data-rev="' + u.id + '"' + (u.can_reveal ? ' checked' : '') + ' aria-label="صلاحية الكشف">' : '—') + '</td><td><button class="btn ghost sm" type="button" data-act="' + u.id + '" data-on="' + u.active + '">' + (u.active ? 'تعطيل' : 'تفعيل') + '</button>' + (u.locked_until ? ' <button class="btn ghost sm" type="button" data-unl="' + u.id + '">فك القفل</button>' : '') + '</td></tr>'; }).join('') + '</tbody></table></div></div>';
      $('#fU').onsubmit = function (e) { e.preventDefault(); var f = e.target; api('POST', '/api/admin/users', { username: f.u.value, display_name: f.n.value, role: f.r.value, central_school: f.c.value }).then(function (r) { $('#uOut').innerHTML = '<p class="notice ok">كلمة المرور المؤقتة لـ ' + esc(r.username) + ': <b dir="ltr">' + esc(r.temp_password) + '</b> — تظهر مرة واحدة ويُلزم بتغييرها عند أول دخول.</p>'; }).catch(fail); };
      $$('[data-rev]', el).forEach(function (c) { c.onchange = function () { api('PUT', '/api/admin/users/' + c.dataset.rev, { can_reveal: c.checked }).then(function () { toast('حُدّثت الصلاحية'); }).catch(function (e) { c.checked = !c.checked; fail(e); }); }; });
      $$('[data-act]', el).forEach(function (b) { b.onclick = function () { api('PUT', '/api/admin/users/' + b.dataset.act, { active: b.dataset.on !== '1' }).then(function () { aUsers(el); }).catch(fail); }; });
      $$('[data-unl]', el).forEach(function (b) { b.onclick = function () { api('PUT', '/api/admin/users/' + b.dataset.unl, { unlock: true }).then(function () { aUsers(el); }).catch(fail); }; });
    }).catch(fail);
  }

  function aAudit(el) {
    api('GET', '/api/admin/audit').then(function (d) {
      el.innerHTML = '<div class="card"><h2>سجل الإجراءات (بتوقيت الرياض)</h2><div class="tbl-wrap"><table class="t"><thead><tr><th>التوقيت</th><th>الإجراء</th><th>المدرسة</th><th>الدور</th><th>تفاصيل</th></tr></thead><tbody>' +
        d.rows.map(function (r) { return '<tr><td>' + esc(r.at_riyadh) + '</td><td dir="ltr" style="text-align:right">' + esc(r.action) + '</td><td>' + v(r.school_no) + '</td><td>' + esc(r.role_ar) + '</td><td style="font-size:.78rem" dir="ltr">' + esc(r.details || '') + '</td></tr>'; }).join('') + '</tbody></table></div></div>';
    }).catch(fail);
  }

  /* =====================================================================
     شؤون المعلمين
     ===================================================================== */
  function hrView() {
    var m = (location.hash.match(/^#\/s\/(\d+)/) || [])[1];
    if (m) return hrSchool(m);
    api('GET', '/api/hr/queue').then(function (d) {
      app.innerHTML = '<section class="hello"><div><h1>مراجعة الإسناد والعجز</h1><div class="muted">شؤون المعلمين — تظهر هنا بيانات الإسناد والعجز والأعداد اللازمة فقط.</div></div></section>' +
        '<div class="tbl-wrap"><table class="t"><thead><tr><th>المدرسة</th><th>المنطقة</th><th>بانتظار</th><th>مؤكد</th><th>معاد</th><th>غير مؤكد</th></tr></thead><tbody>' +
        d.rows.map(function (r) { return '<tr class="click" data-m="' + esc(r.ministry_no) + '"><td><b>' + esc(r.name) + '</b> <span class="muted">' + esc(r.ministry_no) + '</span></td><td>' + v(r.region) + '</td><td class="num">' + (r.pending ? '<span class="pill gold">' + r.pending + '</span>' : 0) + '</td><td class="num">' + r.confirmed + '</td><td class="num">' + r.returned + '</td><td class="num">' + r.unconfirmed + '</td></tr>'; }).join('') +
        (d.rows.length ? '' : '<tr><td colspan="6" class="muted">لا توجد بنود محالة بعد. تصل البنود عند إرسال المدرسة حصر المعلمين والعجز.</td></tr>') + '</tbody></table></div>';
      $$('tr[data-m]').forEach(function (tr) { tr.onclick = function () { location.hash = '#/s/' + tr.dataset.m; }; });
    }).catch(fail);
  }
  function hrSchool(mno) {
    api('GET', '/api/hr/schools/' + encodeURIComponent(mno)).then(function (d) {
      var S = { pending: 'بانتظار المراجعة', confirmed: 'مؤكد', returned: 'معاد للتصحيح', unconfirmed: 'غير مؤكد' };
      var T = { assignment: 'إسناد', deficit: 'عجز مبلغ عنه', no_deficit: 'إفادة عدم وجود عجز' };
      app.innerHTML = '<p><a href="#/">رجوع للقائمة</a></p><section class="hello"><div><h1>' + esc(d.school.name) + '</h1><div class="muted">' + esc(d.school.ministry_no) + ' · الطلاب المدخلون ' + d.counts.students + ' (المتوقع ' + v(d.school.students_expected) + ') · المعلمون ' + d.counts.teachers + '</div></div></section>' +
        (d.conflicts.length ? '<p class="notice err">تنبيه إسناد متعارض: ' + d.conflicts.map(function (c) { return esc(c.message); }).join('؛ ') + '</p>' : '') +
        '<p class="notice">العجز المبلغ عنه لا يُسند للتدريس تلقائياً. يبقى منفصلاً عن المؤكد حتى قرارك.</p>' +
        '<div class="card"><h2>المعلمون</h2><div class="tbl-wrap"><table class="t"><thead><tr><th>المعلم</th><th>التخصص</th><th>النصاب</th><th>دوره عن بُعد</th></tr></thead><tbody>' + d.teachers.map(function (t) { return '<tr><td>' + esc(t.name) + '</td><td>' + esc(t.specialty) + '</td><td class="num">' + t.weekly_load + '</td><td>' + esc(t.remote_role) + '</td></tr>'; }).join('') + '</tbody></table></div></div>' +
        '<div class="card"><h2>البنود</h2>' + d.items.map(function (i) {
          var s = i.snapshot;
          return '<form class="card" data-i="' + i.id + '" style="box-shadow:none"><div class="row" style="justify-content:space-between"><b>' + esc(T[i.item_type]) + (i.round > 1 ? ' <span class="pill gold">إعادة مراجعة ' + i.round + '</span>' : '') + '</b><span class="pill ' + (i.status === 'confirmed' ? '' : 'grey') + '">' + esc(S[i.status]) + '</span></div>' +
            '<p>' + esc(i.item_type === 'no_deficit' ? s.statement : i.item_type === 'assignment' ? s.teacher + ' — ' + s.subject + ' — ' + s.grade + '/' + s.section : s.subject + ' — ' + s.grade + '/' + s.section + ' — ' + s.weekly_periods + ' حصص أسبوعياً — ' + s.beneficiaries + ' طالباً' + (s.notes ? ' — ' + s.notes : '')) + '</p>' +
            (i.reviewed_at ? '<p class="muted">' + esc(i.reviewer) + ' · ' + fmt(i.reviewed_at) + (i.reference ? ' · مرجع ' + esc(i.reference) : '') + (i.reason ? ' · ' + esc(i.reason) : '') + (i.source === 'external' ? ' · رد خارجي' : '') + '</p>' : '') +
            '<div class="grid g4"><label class="f">القرار<select name="s"><option value="confirmed">مؤكد</option><option value="returned">معاد للتصحيح</option><option value="unconfirmed">غير مؤكد مع السبب</option></select></label><label class="f">السبب<input name="r"></label><label class="f">مرجع الرد<input name="ref"></label><div style="align-self:end"><button class="btn primary">تسجيل القرار</button></div></div></form>';
        }).join('') + '</div>';
      $$('form[data-i]').forEach(function (f) { f.onsubmit = function (e) { e.preventDefault(); api('POST', '/api/hr/items/' + f.dataset.i + '/decide', { status: f.s.value, reason: f.r.value, reference: f.ref.value }).then(function () { toast('سُجّل القرار'); hrSchool(mno); }).catch(fail); }; });
    }).catch(fail);
  }

  boot();
})();
