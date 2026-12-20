/* رحلة الالتزام والامتثال اليومي — محرّك الوكيل (قراءة الملفات، التصنيف، التحليل، سلالم التقدير، الطباعة والتصدير)
   يعمل بالكامل داخل متصفح المدير/مدير الموقع: لا تُرسل ملفات الطلاب أو نصوصها إلى أي خدمة خارجية.
   المرجع: «الاستمارة اليومية» و«رحلة الالتزام للمدير» — الإدارة العامة للتعليم، العام 1448هـ. */
window.CMPE = (function () {
  'use strict';

  /* ================= البنود العشرة — النصوص الرسمية ================= */
  var CRIT = '* مع التركيز على أيام الغياب الحرجة، وتشمل يوم الخميس من كل أسبوع، والأيام التي تسبق الإجازات وتليها.';
  var ITEMS = [
    { n: 1, short: 'رصد حضور الطلبة وغيابهم', field: true, noPartial: true,
      text: 'رصد حضور الطلبة وغيابهم في الأنظمة التقنية المعتمدة بما يتوافق مع الواقع الفعلي.',
      how: 'قارن يوميًا غائبي الفصول بما رُصد في نور قبل نهاية الحصة الأولى، وصحّح أي اختلاف فورًا.',
      need: ['إحصائية غياب يوم الزيارة من نظام نور', 'سجلات رصد الحضور والغياب لكل حصة في الأنظمة المعتمدة'],
      sup: 'يعدّ مشرف الامتثال والالتزام الحاضرين في الفصول، ويطابق الأسماء والأعداد مع النظام.',
      r2: 'بيانات حضور الطلبة وغيابهم في الأنظمة التقنية مطابقة للواقع الفعلي.', r1: 'لا يوجد مستوى جزئي لهذا البند',
      r0: 'عدم رصد الحضور والغياب في الأنظمة، أو عدم مطابقة بيانات حضور الطلبة وغيابهم في الأنظمة التقنية مع الواقع الفعلي.',
      seek: 'تقارير الحضور والغياب ومطابقتها مع الواقع الفعلي ونظام نور' },
    { n: 2, short: 'إشعار أولياء الأمور بالغياب', noPartial: true,
      text: 'إشعار أولياء أمور الطلبة الغائبين بعد الحصة الأولى باستخدام الوسائل المتاحة والمعتمدة.',
      how: 'بعد الحصة الأولى أرسل إشعارًا لولي أمر كل طالب غائب، وطابق عدد الإشعارات بعدد الغائبين في نور.',
      need: ['سجل تواصل أو رسائل نصية خاصة بكل طالب غائب', 'اسم الطالب والمدرسة ويوم الغياب وتاريخه ووقت الإرسال', 'توثيق الإشعار في سجلات الغياب والبرنامج المعتمد'],
      sup: 'يطابق مشرف الامتثال والالتزام عدد الإشعارات المقبولة مع غائبي نور بعد الحصة الأولى في يوم الزيارة.',
      r2: 'مطابقة عدد إشعارات الغياب المرسلة لأولياء الأمور لعدد الطلبة الغائبين المرصودين في نظام نور بعد الحصة الأولى.', r1: 'لا يوجد مستوى جزئي لهذا البند',
      r0: 'عدم مطابقة عدد الإشعارات المرسلة لأولياء الأمور لعدد الطلبة الغائبين المرصودين في نظام نور بعد الحصة الأولى.',
      seek: 'تقارير الرسائل والإشعارات بعد الحصة الأولى ومطابقتها مع الغائبين' },
    { n: 3, short: 'قبول أعذار الغياب', sample: 10,
      text: 'تطبيق المعايير والضوابط المعتمدة لقبول أعذار غياب الطلبة.',
      how: 'لكل عذر تأكد من وجود المستند المقبول وتوثيقه وفق المادة (32) خلال المدة النظامية، مع التركيز على الخميس وما قبل الإجازات وبعدها.',
      need: ['الأعذار الرسمية وإثباتاتها وفق المادة 32 من قواعد السلوك والمواظبة', 'الحالات المرتبطة بها في نظام نور، مع المحافظة على سريتها'],
      sup: 'يختار مشرف الامتثال والالتزام عشوائيًا 10 حالات غياب بعذر، مسجلة قبل أسبوعين فأكثر من تاريخ الزيارة.',
      r2: 'استيفاء متطلبات المادة (32) من قواعد السلوك والمواظبة في جميع حالات الغياب بعذر ضمن العينة العشوائية 10 (حالات) المسجلة قبل أسبوعين فأكثر من تاريخ الزيارة.\n' + CRIT,
      r1: 'عدم استيفاء متطلبات المادة (32) من قواعد السلوك والمواظبة في ما بين حالة واحدة وثلاث حالات من العينة العشوائية 10 (حالات) المسجلة قبل أسبوعين فأكثر من تاريخ الزيارة.\n' + CRIT,
      r0: 'عدم استيفاء متطلبات المادة (32) من قواعد السلوك والمواظبة في أربع حالات فأكثر من العينة العشوائية 10 (حالات) المسجلة قبل أسبوعين فأكثر من تاريخ الزيارة.\n' + CRIT,
      seek: 'الأعذار الرسمية وسجلات قبولها وفق المادة 32' },
    { n: 4, short: 'تنفيذ الجدول الدراسي',
      text: 'تنفيذ الجدول الدراسي دون دمج الطلبة أو السماح لهم بالخروج قبل الوقت النظامي.',
      how: 'التزم بالجدول المعتمد: لا دمج للفصول ولا خروج قبل الوقت النظامي إلا بمسوغ نظامي موثّق.',
      need: ['جدول الحصص الأسبوعي المعتمد وجدول الاحتياط «الانتظار»', 'نسخ الجدول المنشورة في الأماكن المحددة وما يثبت متابعته'],
      sup: 'يطابق مشرف الامتثال والالتزام الصف والمادة والمعلم مع الحصة المنفذة، ويتحقق من الدمج والخروج المبكر.',
      r2: 'تنفيذ الجدول الدراسي كما هو معتمد دون دمج الطلبة أو السماح بالخروج قبل الوقت النظامي.',
      r1: 'تنفيذ الجدول مع وجود ملاحظات محدودة منها تعارض في الجدول، أو دمج جزئي، أو نقص في التوثيق.',
      r0: 'عدم تنفيذ الجدول المعتمد، أو دمج الطلبة، أو السماح بالخروج قبل الوقت النظامي دون مسوغ نظامي.',
      seek: 'الجدول المعتمد وتقارير تنفيذ الحصص وسجلات الخروج المبكر' },
    { n: 5, short: 'تنفيذ المنهج ووقت الحصص',
      text: 'تنفيذ المنهج الدراسي وفق الخطة المعتمدة، والالتزام بوقت الحصص الدراسية.',
      how: 'تابع سير المنهج مقابل الخطة المعتمدة، والتزم ببدء الحصص وانتهائها في وقتها ووثّق التنفيذ.',
      need: ['سجل إعداد الدروس والخطتان الأسبوعية والفصلية وتوزيع المنهج', 'توقيت اليوم الدراسي المعتمد وما يثبت المتابعة وتوثيق التنفيذ'],
      sup: 'يقابل مشرف الامتثال والالتزام الدرس الجاري وتوقيت الحصة بسجل الإعداد وخطة الدروس وتوزيع المنهج.',
      r2: 'تنفيذ المنهج الدراسي وفق الخطة المعتمدة، مع الالتزام بوقت الحصص الدراسية وتوثيق التنفيذ.',
      r1: 'تنفيذ جزئي للمنهج أو الخطة، أو وجود تأخر محدود في تنفيذ الحصص أو توثيقها.',
      r0: 'عدم تنفيذ المنهج وفق الخطة، أو عدم الالتزام بوقت الحصص الدراسية.',
      seek: 'التحضير والخطط الدراسية وتقارير الحصص وأوقات التنفيذ' },
    { n: 6, short: 'معالجة المشكلات السلوكية', field: true, sample: 5,
      text: 'تطبيق الإجراءات المعتمدة لمعالجة المشكلات السلوكية لدى الطلبة.',
      how: 'استكمل إجراءات كل مشكلة سلوكية مرصودة في نور حسب درجة مخالفتها خلال أسبوعين، ولا تُبقِ حالة مفتوحة.',
      need: ['رصد المشكلات والإجراءات ودرجات السلوك في نظام نور', 'نماذج الرصد وإشعار ولي الأمر والإحالة للموجه الطلابي', 'ما يثبت التدرج واكتمال الإجراء، دون تفاصيل دراسة الحالة السرية'],
      sup: 'يفحص مشرف الامتثال والالتزام 5 حالات عشوائية متنوعة الدرجات، مرصودة قبل أسبوعين فأكثر من الزيارة.',
      r2: 'تطبيق جميع الإجراءات المعتمدة وفق قواعد السلوك والمواظبة على الحالات الخمس المختارة عشوائيًا من المشكلات السلوكية المتنوعة في درجات المخالفة، والمرصودة في نظام نور قبل أسبوعين فأكثر من تاريخ الزيارة.',
      r1: 'وجود حالة واحدة على الأقل من الحالات الخمس المختارة عشوائيًا من المشكلات السلوكية المتنوعة في درجات المخالفة المرصودة في نظام نور لم تُستكمل إجراءاتها قبل أسبوعين فأكثر من تاريخ الزيارة.',
      r0: 'لم تطبق جميع الإجراءات المعتمدة وفق قواعد السلوك والمواظبة على الحالات الخمس المختارة عشوائيًا من المشكلات السلوكية المرصودة في نظام نور قبل أسبوعين فأكثر من تاريخ الزيارة.',
      seek: 'سجلات السلوك والإجراءات وإشعار ولي الأمر والإحالات' },
    { n: 7, short: 'مخالفات الزي المدرسي', field: true, sample: 3,
      text: 'تطبيق الإجراءات المعتمدة حيال مخالفات الزي المدرسي، وفق قواعد السلوك والمواظبة',
      how: 'ارصد مخالفات الزي في نور وطبّق على كل حالة إجراءات قواعد السلوك والمواظبة.',
      need: ['كشف متابعة السلوك ومخالفات الزي المرصودة في نظام نور', 'توثيق الإجراءات وإشعار أولياء الأمور والإحالات للحالات المتكررة'],
      sup: 'يراجع مشرف الامتثال والالتزام 3 حالات عشوائية، ويقارن الرصد بما يلاحظه في الاصطفاف والفصول.',
      r2: 'تطبيق جميع الإجراءات المعتمدة وفق قواعد السلوك والمواظبة على الحالات الثلاث المختارة عشوائيًا من مخالفات الزي المدرسي المرصودة في الأنظمة التقنية.',
      r1: 'تطبيق جميع الإجراءات المعتمدة وفق قواعد السلوك والمواظبة على حالتين من أصل ثلاث حالات مختارة عشوائيًا من مخالفات الزي المدرسي المرصودة في الأنظمة التقنية.',
      r0: 'لم تطبق جميع الإجراءات المعتمدة وفق قواعد السلوك والمواظبة على الحالات الثلاث المختارة عشوائيًا من مخالفات الزي المدرسي المرصودة في الأنظمة التقنية، أو عدم رصد المدرسة لمخالفات الزي المدرسي في نظام نور رغم ثبوت مخالفات أثناء الزيارة الميدانية.',
      seek: 'سجلات المخالفات والإجراءات المتخذة وفق قواعد السلوك' },
    { n: 8, short: 'تفعيل الأنشطة الطلابية',
      text: 'تفعيل الأنشطة الطلابية وفق الخطط والأدلة المنظمة لذلك.',
      how: 'اعتمد خطة الأنشطة ونفّذها، واحتفظ بالشواهد: خطة النشاط وسجل رائد النشاط وبطاقات إغلاق البرامج.',
      need: ['خطة النشاط المعتمدة والمزمنة وسجل رائد النشاط', 'بطاقات إغلاق البرامج أو تنفيذها المستوفية وما يثبت التنفيذ', 'الجدول الأسبوعي المعتمد وخطابات إسناد حصص النشاط'],
      sup: 'يقابل مشرف الامتثال والالتزام التنفيذ بالخطة الزمنية والبطاقات، ويراجع تخصيص حصص النشاط وإسنادها.',
      r2: 'تنفيذ الأنشطة الطلابية وفق الخطة المعتمدة، مع الالتزام بالأدلة والضوابط المنظمة، وتوافر الشواهد التي تثبت التنفيذ (خطة النشاط، سجل رائد النشاط، بطاقات إغلاق البرامج).',
      r1: 'تنفيذ بعض الأنشطة المدرجة في الخطة المعتمدة، أو وجود قصور في الالتزام بالأدلة والضوابط المنظمة أو توثيق التنفيذ.',
      r0: 'عدم تنفيذ الأنشطة الطلابية وفق الخطة المعتمدة، أو عدم توافر شواهد موثقة تثبت تنفيذها.',
      seek: 'خطة النشاط وتقارير التنفيذ والصور وبطاقات إغلاق البرامج' },
    { n: 9, short: 'الخطتان الأسبوعية والفصلية',
      text: 'إعداد الخطة الأسبوعية والفصلية ومشاركتها مع الأسرة.',
      how: 'أعدّ الخطتين الأسبوعية والفصلية قبل بداية الأسبوع، وشاركهما مع الأسرة عبر منصة مدرستي.',
      need: ['الخطتان المعتمدتان على نموذجيهما للأسبوع السابق للزيارة', 'ما يثبت مشاركة كلتا الخطتين مع الأسرة عبر مدرستي وتاريخ النشر'],
      sup: 'يفحص مشرف الامتثال والالتزام متطلبات الخطتين للأسبوع السابق للزيارة، ويتحقق من مشاركتهما عبر مدرستي.',
      r2: 'إعداد الخطتين الأسبوعية والفصلية (للأسبوع الذي يسبق الزيارة) وفق المتطلبات المعتمدة، ومشاركتهما مع الأسرة عبر منصة مدرستي.',
      r1: 'وجود قصور في استيفاء متطلبات إعداد إحدى الخطتين أو كليهما، أو عدم مشاركة إحدى الخطتين أو كليهما مع الأسرة عبر منصة مدرستي.',
      r0: 'عدم إعداد إحدى الخطتين الأسبوعية والفصلية أو كليهما.',
      seek: 'الخطط المعتمدة وشواهد مشاركتها مع الأسرة عبر منصة مدرستي' },
    { n: 10, short: 'المناوبة والإشراف اليومي', field: true,
      text: 'تنفيذ جدول المناوبة والإشراف اليومي وفق التنظيم المعتمد في المدرسة.',
      how: 'اعتمد جدول مناوبة وإشراف بأدوار واضحة يغطي اليوم الدراسي كاملًا، وتابع تنفيذه يوميًا.',
      need: ['جدول الإشراف والمناوبة بتوقيع المدير، محددًا المكلفين والمواقع والأوقات', 'نسخ الجدول المنشورة في غرفة المدير والوكلاء وغرف المعلمين'],
      sup: 'يلاحظ مشرف الامتثال والالتزام فترة إشراف واحدة على الأقل، ويتحقق من وجود المكلفين وتغطية اليوم الدراسي.',
      r2: 'تنفيذ جدول المناوبة والإشراف اليومي وفق التنظيم المعتمد، مع وضوح الأدوار وتغطية اليوم الدراسي.',
      r1: 'تنفيذ جزئي لجدول المناوبة والإشراف اليومي وفق التنظيم المعتمد، مع ضعف وضوح الأدوار.',
      r0: 'عدم وجود جدول مناوبة وإشراف يومي، أو عدم تنفيذه خلال اليوم الدراسي.',
      seek: 'جداول المناوبة والإشراف وسجلات التنفيذ والمتابعة' }
  ];
  var SCALE = [
    { v: 2, name: 'متحقق', desc: 'اتساق الشاهد والواقع والسجل', act: 'استدامة وتعزيز', cls: 'ok' },
    { v: 1, name: 'متحقق جزئيًا', desc: 'جزء من المتطلب متحقق أو يحتاج استكمالًا', act: 'إجراءات تحسين', cls: 'part' },
    { v: 0, name: 'غير متحقق', desc: 'لا يثبت التنفيذ أو حالة عدم التزام', act: 'إجراءات إدارية وخطط علاجية', cls: 'no' }
  ];
  function level(pct) {
    if (pct == null) return null;
    if (pct >= 90) return { k: 'high', name: 'مرتفع', range: 'من 90% إلى 100%', act: 'تعزيز واستدامة', cls: 'ok' };
    if (pct >= 70) return { k: 'mid', name: 'متوسط', range: 'من 70% إلى 89%', act: 'إجراءات تحسينية', cls: 'part' };
    return { k: 'low', name: 'منخفض', range: 'أقل من 70%', act: 'إجراءات إدارية وخطط علاجية عاجلة', cls: 'no' };
  }
  function scoreName(v) { return v === 'x' ? 'مستبعد (لا ينطبق)' : v === 2 ? 'متحقق' : v === 1 ? 'متحقق جزئيًا' : v === 0 ? 'غير متحقق' : 'بانتظار المراجعة'; }
  function scoreCls(v) { return v === 'x' ? 'ex' : v === 2 ? 'ok' : v === 1 ? 'part' : v === 0 ? 'no' : 'wait'; }

  /* ================= أدوات عامة ================= */
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function iso(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function fromIso(s) { var p = s.split('-'); return new Date(+p[0], +p[1] - 1, +p[2], 12); }
  function addDays(s, n) { var d = fromIso(s); d.setDate(d.getDate() + n); return iso(d); }
  var HF = null;
  function hijri(d, opt) {
    try { return new Intl.DateTimeFormat('ar-SA-u-ca-islamic-umalqura-nu-latn', opt || { day: 'numeric', month: 'numeric', year: 'numeric' }).format(d); } catch (e) { return ''; }
  }
  function hijriParts(d) {
    try {
      var p = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura-nu-latn', { day: 'numeric', month: 'numeric', year: 'numeric' }).formatToParts(d), o = {};
      p.forEach(function (x) { o[x.type] = x.value; }); return { y: parseInt(o.year, 10), m: +o.month, d: +o.day };
    } catch (e) { return null; }
  }
  function hijriStr(d) { var h = hijriParts(d); return h ? h.d + '/' + h.m + '/' + h.y + ' هـ' : ''; }
  var H2G = null;
  function h2g(y, m, d) { /* جدول تحويل أم القرى لنطاق ±3 سنوات */
    if (!H2G) { H2G = {}; var t = new Date(); t.setFullYear(t.getFullYear() - 3); for (var i = 0; i < 365 * 6; i++) { var h = hijriParts(t); if (h) H2G[h.y + '-' + h.m + '-' + h.d] = iso(t); t.setDate(t.getDate() + 1); } }
    return H2G[y + '-' + m + '-' + d] || null;
  }
  var AR_DIG = '٠١٢٣٤٥٦٧٨٩';
  function normDigits(s) { return String(s || '').replace(/[٠-٩]/g, function (c) { return AR_DIG.indexOf(c); }); }
  function normAr(s) { return normDigits(s).replace(/[إأآا]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/[ً-ْـ]/g, '').toLowerCase(); }
  var DAYN = ['الأحد', 'الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
  function weekStart(s) { var d = fromIso(s); d.setDate(d.getDate() - d.getDay()); return iso(d); }

  /* تواريخ من النصوص (ميلادي/هجري) */
  function findDates(text) {
    var t = normDigits(text || ''), out = {}, m;
    var re1 = /\b(20\d\d)[-\/.](\d{1,2})[-\/.](\d{1,2})\b/g; while ((m = re1.exec(t))) add(+m[1], +m[2], +m[3], 'g');
    var re2 = /\b(\d{1,2})[-\/.](\d{1,2})[-\/.](20\d\d)\b/g; while ((m = re2.exec(t))) add(+m[3], +m[2], +m[1], 'g');
    var re3 = /\b(14\d\d)[-\/.](\d{1,2})[-\/.](\d{1,2})/g; while ((m = re3.exec(t))) add(+m[1], +m[2], +m[3], 'h');
    var re4 = /\b(\d{1,2})[-\/.](\d{1,2})[-\/.](14\d\d)/g; while ((m = re4.exec(t))) add(+m[3], +m[2], +m[1], 'h');
    function add(y, mo, d, k) {
      if (mo < 1 || mo > 12 || d < 1 || d > 31) return;
      var g = k === 'g' ? y + '-' + pad(mo) + '-' + pad(d) : h2g(y, mo, d);
      if (g) out[g] = (out[g] || 0) + 1;
    }
    return Object.keys(out).sort(function (a, b) { return out[b] - out[a]; });
  }

  /* ================= تحميل المكتبات عند الحاجة ================= */
  var LIBS = {
    xlsx: ['https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js', function () { return window.XLSX; }],
    pdfjs: ['https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js', function () { if (window.pdfjsLib) pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js'; return window.pdfjsLib; }],
    jszip: ['https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js', function () { return window.JSZip; }],
    mammoth: ['https://cdnjs.cloudflare.com/ajax/libs/mammoth/1.6.0/mammoth.browser.min.js', function () { return window.mammoth; }],
    tesseract: ['https://cdn.jsdelivr.net/npm/tesseract.js@5.1.0/dist/tesseract.min.js', function () { return window.Tesseract; }],
    h2c: ['https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js', function () { return window.html2canvas; }],
    jspdf: ['https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js', function () { return window.jspdf && window.jspdf.jsPDF; }],
    pdflib: ['https://cdnjs.cloudflare.com/ajax/libs/pdf-lib/1.17.1/pdf-lib.min.js', function () { return window.PDFLib; }]
  };
  var libP = {};
  function lib(name) {
    if (libP[name]) return libP[name];
    var L = LIBS[name];
    if (L[1]()) return (libP[name] = Promise.resolve(L[1]()));
    libP[name] = new Promise(function (res, rej) {
      var s = document.createElement('script'); s.src = L[0]; s.async = true;
      s.onload = function () { var v = L[1](); v ? res(v) : rej(new Error('تعذّر تحميل ' + name)); };
      s.onerror = function () { libP[name] = null; rej(new Error('تعذّر تحميل مكتبة ' + name + ' (تحقق من الاتصال بالإنترنت)')); };
      document.head.appendChild(s);
    });
    return libP[name];
  }

  /* ================= قراءة الملفات ================= */
  function ext(name) { var m = /\.([a-z0-9]+)$/i.exec(name || ''); return m ? m[1].toLowerCase() : ''; }
  function sha256(buf) { return crypto.subtle.digest('SHA-256', buf).then(function (h) { return Array.prototype.map.call(new Uint8Array(h), function (b) { return ('0' + b.toString(16)).slice(-2); }).join(''); }); }
  var ocrWorker = null;
  function ocr(img, onp) {
    return lib('tesseract').then(function (T) {
      if (!ocrWorker) ocrWorker = T.createWorker(['ara', 'eng'], 1, { logger: function (m) { if (onp && m.status === 'recognizing text') onp(Math.round(m.progress * 100)); } });
      return ocrWorker;
    }).then(function (w) { return w.recognize(img); }).then(function (r) { return r.data.text || ''; });
  }
  /* ملفات PDF المطبوعة من المتصفح (مدرستي ومدرستي بلس): الحروف تُستخرج مفككة وبترتيبها المرئي — يعاد تركيبها سطرًا سطرًا من اليمين */
  var PFORM = /[\uFB50-\uFDFF\uFE70-\uFEFC]/g;
  function joinsNext(ch) { /* شكل حرف أولي أو وسطي: ما بعده متصل به حتمًا */
    var c = (ch || '').charCodeAt(0);
    return c === 0xFE8B || c === 0xFE8C || c === 0xFE91 || c === 0xFE92 || c === 0xFEF3 || c === 0xFEF4 || (c >= 0xFE95 && c <= 0xFEA8 && (c - 0xFE95) % 4 > 1) || (c >= 0xFEB1 && c <= 0xFEEC && (c - 0xFEB1) % 4 > 1);
  }
  function pdfText(items) {
    var raw = items.map(function (x) { return x.str; }).join(' ');
    var pf = (raw.match(PFORM) || []).length, ar = (raw.match(/[\u0621-\u064A]/g) || []).length;
    if (pf < 20 || pf < ar * 0.3) return raw;
    var lines = [];
    items.forEach(function (x) {
      if (!x.str.trim()) return;
      var o = { s: x.str, x: x.transform[4], y: x.transform[5], w: x.width, h: Math.abs(x.transform[3]) || x.height || 10 };
      var L = lines.filter(function (l) { return Math.abs(l.y - o.y) < Math.min(l.h, o.h) * 0.35; })[0];
      if (L) L.a.push(o); else lines.push({ y: o.y, h: o.h, a: [o] });
    });
    return lines.sort(function (a, b) { return b.y - a.y; }).map(function (l) {
      var out = '', prev = null;
      l.a.sort(function (a, b) { return (b.x + b.w) - (a.x + a.w); }).forEach(function (o) {
        var gap = prev ? prev.x - (o.x + o.w) : 0, s = o.s, sp = gap > o.h * 0.12;
        /* حرفان مدمجان في رسم واحد (مثل «ير» و«ين») يصلان معكوسين */
        if (/^[\u0621-\u064A]{2}$/.test(s) && ((!sp && prev && joinsNext(prev.s.slice(-1))) || /^[^\u0621-\u0627\u0629\u062F-\u0632\u0648\u0649]/.test(s) || /^\u0649/.test(s))) s = s.charAt(1) + s.charAt(0);
        if (s === '(' || s === ')') s = s === '(' ? ')' : '('; /* الأقواس معكوسة في السطر العربي */
        out += (sp ? (gap > o.h * 1.5 ? '  ' : ' ') : '') + s; prev = o;
      });
      return out.normalize('NFKC');
    }).join('\n');
  }
  /* يعيد {text, sheets:[{name, rows}], kind, pages, ocr} */
  function extract(file, onp) {
    var e = ext(file.name);
    return file.arrayBuffer().then(function (buf) {
      if (e === 'xlsx' || e === 'xls' || e === 'csv') {
        return lib('xlsx').then(function (X) {
          var wb = e === 'csv' ? X.read(new TextDecoder('utf-8').decode(buf), { type: 'string' }) : X.read(buf, { type: 'array', cellDates: true });
          var sheets = wb.SheetNames.map(function (n) { return { name: n, rows: X.utils.sheet_to_json(wb.Sheets[n], { header: 1, raw: false, defval: '' }) }; });
          var text = sheets.map(function (s) { return s.name + '\n' + s.rows.slice(0, 400).map(function (r) { return r.join(' | '); }).join('\n'); }).join('\n');
          return { kind: 'sheet', text: text, sheets: sheets };
        });
      }
      if (e === 'pdf') {
        return lib('pdfjs').then(function (pdfjs) { return pdfjs.getDocument({ data: buf }).promise; }).then(function (pdf) {
          var n = Math.min(pdf.numPages, 25), ps = [];
          for (var i = 1; i <= n; i++) ps.push(pdf.getPage(i).then(function (pg) { return pg.getTextContent().then(function (tc) { return pdfText(tc.items); }); }));
          return Promise.all(ps).then(function (pages) {
            var text = pages.join('\n');
            if (text.replace(/\s/g, '').length > 60) return { kind: 'pdf', text: text, pages: pdf.numPages };
            /* PDF مصوّر: OCR لأول ثلاث صفحات */
            var imgs = [];
            for (var j = 1; j <= Math.min(3, pdf.numPages); j++) imgs.push(pdf.getPage(j).then(function (pg) {
              var vp = pg.getViewport({ scale: 2 }), c = document.createElement('canvas'); c.width = vp.width; c.height = vp.height;
              return pg.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise.then(function () { return c; });
            }));
            return Promise.all(imgs).then(function (cs) {
              return cs.reduce(function (p, c) { return p.then(function (acc) { return ocr(c, onp).then(function (t) { return acc + '\n' + t; }); }); }, Promise.resolve(''));
            }).then(function (t) { return { kind: 'pdf', text: t, pages: pdf.numPages, ocr: true }; });
          });
        });
      }
      if (e === 'docx') return lib('mammoth').then(function (M) { return M.extractRawText({ arrayBuffer: buf }); }).then(function (r) { return { kind: 'doc', text: r.value || '' }; });
      if (/^(png|jpe?g|webp|bmp|gif)$/.test(e)) return ocr(new Blob([buf], { type: file.type || 'image/' + e }), onp).then(function (t) { return { kind: 'image', text: t, ocr: true }; });
      if (e === 'txt') return { kind: 'text', text: new TextDecoder('utf-8').decode(buf) };
      return { kind: 'other', text: '' };
    });
  }
  function unzip(file) {
    return lib('jszip').then(function (Z) { return Z.loadAsync(file); }).then(function (z) {
      var out = [];
      z.forEach(function (path, entry) { if (!entry.dir && !/(^|\/)(__MACOSX|\.)/.test(path)) out.push(entry.async('blob').then(function (b) { return new File([b], path.split('/').pop(), { lastModified: entry.date ? entry.date.getTime() : Date.now() }); })); });
      return Promise.all(out);
    });
  }

  /* ================= تحليل تقارير مدرستي / Teams ================= */
  function findHeader(rows, need) {
    for (var i = 0; i < Math.min(rows.length, 15); i++) {
      var r = rows[i].map(function (c) { return normAr(c); });
      if (need.every(function (k) { return r.some(function (c) { return c.indexOf(normAr(k)) > -1; }); })) return i;
    }
    return -1;
  }
  function col(hdr, keys) { for (var i = 0; i < hdr.length; i++) { var h = normAr(hdr[i]); if (keys.some(function (k) { return h.indexOf(normAr(k)) > -1; })) return i; } return -1; }
  function parseSheets(sheets) {
    var P = { attendance: null, messages: null, homework: null, teams: null, plans: null };
    (sheets || []).forEach(function (s) {
      var R = s.rows; if (!R || !R.length) return;
      /* 1) حضور وغياب: صف رأس فيه «اسم الطالب» وأعمدة أيام بتواريخ وقيم حاضر/غائب */
      var hi = findHeader(R, ['اسم الطالب']);
      if (hi > -1) {
        var H = R[hi], days = [];
        H.forEach(function (h, j) { var ds = findDates(h); if (ds.length) days.push({ j: j, date: ds[0] }); });
        var sc = col(H, ['المدرسه']), cl = col(H, ['الصف', 'الفصل']), nm = col(H, ['اسم الطالب']);
        if (days.length) {
          var byDate = {};
          days.forEach(function (d) { byDate[d.date] = { date: d.date, present: 0, absent: 0, late: 0, absentees: [], bySchool: {} }; });
          R.slice(hi + 1).forEach(function (r) {
            if (!r[nm]) return;
            days.forEach(function (d) {
              var v = normAr(r[d.j]), o = byDate[d.date], school = sc > -1 ? r[sc] : '';
              if (!v) return;
              if (v.indexOf('غاءب') > -1 || v.indexOf('غائب') > -1 || v.indexOf('غياب') > -1 || v === 'غ') { o.absent++; o.absentees.push({ name: r[nm], school: school, cls: cl > -1 ? r[cl] : '' }); o.bySchool[school] = (o.bySchool[school] || 0) + 1; }
              else if (v.indexOf('متاخر') > -1) { o.late++; o.present++; }
              else if (v.indexOf('حاضر') > -1 || v === 'ح') o.present++;
            });
          });
          P.attendance = { sheet: s.name, days: byDate };
        }
        /* واجبات / إحصائيات مدرستي */
        if (col(H, ['نسبه الحل', 'نسبه الواجبات']) > -1) {
          var c1 = col(H, ['نسبه الحل', 'نسبه الواجبات']), vals = R.slice(hi + 1).filter(function (r) { return r[nm]; }).map(function (r) { var v = parseFloat(String(r[c1]).replace('%', '')); return isNaN(v) ? null : (v > 1 ? v / 100 : v); }).filter(function (v) { return v != null; });
          if (vals.length) P.homework = { sheet: s.name, rows: vals.length, avg: vals.reduce(function (a, b) { return a + b; }, 0) / vals.length };
        }
      }
      /* 1-ب) تقرير غياب الحصص: رأس فيه «الاسم» وأعمدة «الحصة …»، وتاريخ اليوم في أسطر العنوان أعلاه */
      var pi = P.attendance ? -1 : findHeader(R, ['الاسم', 'الحصه']);
      if (pi > -1) {
        var PH = R[pi], pn = col(PH, ['اسم الطالب', 'الاسم']), pcl = col(PH, ['الفصل', 'الصف']), psc = col(PH, ['المدرسه']), pcols = [];
        PH.forEach(function (h, j) { if (normAr(h).indexOf('الحصه') > -1) pcols.push(j); });
        var pdate = findDates(R.slice(0, pi).map(function (r) { return r.join(' '); }).join(' ') + ' ' + s.name)[0];
        if (pdate && pn > -1 && pcols.length) {
          var pd = { date: pdate, present: 0, absent: 0, late: 0, partial: 0, periods: 0, periodAbsences: 0, unexcused: 0, absentees: [], bySchool: {} };
          var seen = {}; /* الحصص المرصودة فعلًا: «لم يتم إدخال الغياب» ليست غيابًا ولا حضورًا */
          R.slice(pi + 1).forEach(function (r) {
            if (!r[pn]) return;
            var rec = 0, ab = 0, un = 0, school = psc > -1 ? r[psc] : '';
            pcols.forEach(function (j) {
              var v = normAr(r[j]); if (!v || v.indexOf('لم يتم') > -1) return; rec++; seen[j] = 1;
              if (v.indexOf('غاءب') > -1 || v.indexOf('غائب') > -1 || v.indexOf('غياب') > -1 || v === 'غ') { ab++; if (v.indexOf('بدون') > -1) un++; }
            });
            if (!rec) return;
            pd.periodAbsences += ab; pd.unexcused += un;
            if (ab && ab === rec) { pd.absent++; pd.absentees.push({ name: r[pn], school: school, cls: pcl > -1 ? r[pcl] : '' }); pd.bySchool[school] = (pd.bySchool[school] || 0) + 1; }
            else { pd.present++; if (ab) pd.partial++; }
          });
          pd.periods = Object.keys(seen).length;
          var pdays = {}; pdays[pdate] = pd;
          if (pd.periods) P.attendance = { sheet: s.name, days: pdays, byPeriod: true };
        }
      }
      /* 2) تقرير الرسائل المرسلة */
      var mi = findHeader(R, ['التاريخ', 'نص الرساله']);
      if (mi < 0) mi = findHeader(R, ['المرسل له']);
      if (mi > -1) {
        var M = R[mi], cd = col(M, ['التاريخ']), ct = col(M, ['نص الرساله', 'الرساله']), cr = col(M, ['المرسل له', 'المستلم', 'ولي الامر']), ch = col(M, ['القناه']), ctime = col(M, ['الوقت', 'وقت الارسال']);
        var list = R.slice(mi + 1).filter(function (r) { return r.join('').trim(); }).map(function (r) {
          var txt = ct > -1 ? String(r[ct]) : r.join(' ');
          return { date: findDates(cd > -1 ? r[cd] : '')[0] || null, to: cr > -1 ? r[cr] : '', channel: ch > -1 ? r[ch] : '', time: ctime > -1 ? r[ctime] : '', absence: /غياب|غائب|تغيب|تغيّب/.test(txt) };
        });
        P.messages = { sheet: s.name, list: list };
      }
      /* 3) تقرير حضور Microsoft Teams */
      var ti = findHeader(R, ['join time']); if (ti < 0) ti = findHeader(R, ['first join']); if (ti < 0) ti = findHeader(R, ['وقت الانضمام']);
      if (ti > -1) {
        var T = R[ti], cj = col(T, ['join time', 'first join', 'وقت الانضمام']), cle = col(T, ['leave time', 'last leave', 'وقت المغادره']), cn = col(T, ['name', 'الاسم']), crole = col(T, ['role', 'الدور']);
        var ppl = R.slice(ti + 1).filter(function (r) { return r[cn]; }).map(function (r) { return { name: r[cn], join: r[cj], leave: cle > -1 ? r[cle] : '', role: crole > -1 ? r[crole] : '' }; });
        P.teams = { sheet: s.name, participants: ppl.length, organizers: ppl.filter(function (p) { return /organizer|منظم|presenter|مقدم/i.test(p.role); }).length, rows: ppl };
      }
    });
    return P;
  }
  /* تقارير مدرستي ومدرستي بلس المحفوظة PDF: تُقرأ الأرقام المعروضة في التقرير نفسه فقط */
  function parseMadrasatiText(text) {
    var t = normAr(text), P = {}, m, a, r;
    if (t.indexOf('متابعه رصد الحضور والغياب') > -1) {
      m = /ملخص (?:ال)?يوم[^\n]*?(14\d\d\/\d{1,2}\/\d{1,2})/.exec(t); a = /(\d+) *من *(\d+) *طالب/.exec(t); r = /\d+ *% *(\d+) *من *(\d+) *حصه/.exec(t);
      var date = m && findDates(m[1])[0];
      if (date && a && r) {
        P.attendance = { days: {} };
        P.attendance.days[date] = { present: +a[2] - +a[1], absent: +a[1], late: 0, absentees: [], bySchool: {}, recorded: +r[1], expected: +r[2] };
      }
    }
    if (t.indexOf('متابعه تحضير المعلمين') > -1) {
      var g = /الغير متزامنه *(\d+)/.exec(t), s = /الحصص المتزامنه *(\d+)/.exec(t), n = /الغير مح\S*ه *(\d+)/.exec(t);
      if (g && s && n) P.prep = { sync: +s[1], async: +g[1], none: +n[1] };
    }
    var plans = {}, re = /الخطه الاسبوعيه للفصل *(\S+) *للاسبوع *\( *(\d+) *\)/g;
    while ((m = re.exec(t))) { var w = plans[m[2]] = plans[m[2]] || { count: 0, classes: {} }; w.count++; w.classes[m[1]] = 1; }
    if (Object.keys(plans).length) P.plans = Object.keys(plans).map(function (k) { return { week: +k, count: plans[k].count, classes: Object.keys(plans[k].classes) }; });
    if (t.indexOf('جداول المعلمين') > -1) { var c = (t.match(/اليوم\//g) || []).length; if (c) P.timetables = c; }
    return Object.keys(P).length ? P : null;
  }
  function parseTeamsText(text) { /* ملخص اجتماع Teams المنسوخ نصيًا */
    var t = text || '', st = /(start time|وقت البدء)[^\d]*(\d{1,2}:\d{2})/i.exec(t), en = /(end time|وقت الانتهاء)[^\d]*(\d{1,2}:\d{2})/i.exec(t), du = /(duration|المدة)[^\d]*(\d+)\s*(m|min|دقيقة)/i.exec(t);
    if (!st && !en && !du) return null;
    return { start: st && st[2], end: en && en[2], dur: du && +du[2] };
  }

  /* ================= التصنيف الذكي ================= */
  var KW = {
    1: [['الحضور والغياب', 4], ['احصاءيه الغياب', 5], ['احصائيه الغياب', 5], ['رصد الحضور', 4], ['كشف الغياب', 4], ['الغياب اليومي', 4], ['حاضر', 1], ['غاءب', 1], ['غائب', 1], ['attendance', 3], ['absence', 3], ['تحضير الطلاب', 3]],
    2: [['الرساءل المرسله', 6], ['الرسائل المرسله', 6], ['اشعار', 3], ['اشعارات', 3], ['رساله', 2], ['رساءل', 2], ['رسائل', 2], ['ولي الامر', 2], ['واتساب', 2], ['sms', 3], ['تواصل', 1], ['نص الرساله', 4]],
    3: [['عذر', 4], ['اعذار', 5], ['تقرير طبي', 5], ['اجازه مرضيه', 5], ['الماده 32', 6], ['الماده (32)', 6], ['مستند الغياب', 4], ['مراجعه طبيه', 4]],
    4: [['الجدول الدراسي', 4], ['جداول المعلمين', 5], ['جدول الحصص', 5], ['الانتظار', 4], ['الاحتياط', 4], ['خروج مبكر', 5], ['استءذان', 4], ['استئذان', 4], ['دمج', 3], ['الجدول المدرسي', 4], ['timetable', 3]],
    5: [['تحضير الدروس', 5], ['متابعه تحضير المعلمين', 7], ['اعداد الدروس', 5], ['توزيع المنهج', 5], ['سير الدروس', 4], ['الحصص المنفذه', 5], ['تنفيذ الحصص', 5], ['الفصول الافتراضيه', 4], ['teams', 3], ['meeting', 2], ['مده الحصه', 4], ['الواجبات', 2], ['حل الواجبات', 3], ['الدروس', 1], ['التقويمات', 2], ['الاختبارات القصيره', 2], ['منصه مدرستي', 1]],
    6: [['سلوك', 4], ['سلوكيه', 4], ['مخالفه سلوكيه', 6], ['الموجه الطلابي', 4], ['الارشاد', 3], ['احاله', 3], ['دراسه حاله', 3], ['درجات السلوك', 5], ['قواعد السلوك', 2]],
    7: [['الزي', 5], ['الزي المدرسي', 6], ['المظهر', 3], ['مخالفات الزي', 6]],
    8: [['نشاط', 3], ['الانشطه', 4], ['رائد النشاط', 6], ['اغلاق البرامج', 6], ['بطاقه اغلاق', 6], ['خطه النشاط', 6], ['فعاليه', 3], ['احتفاء', 3], ['برنامج', 1]],
    9: [['الخطه الاسبوعيه', 7], ['الخطه الفصليه', 7], ['خطه اسبوعيه', 7], ['خطه فصليه', 7], ['مشاركه الخطه', 6], ['الخطط', 2]],
    10: [['المناوبه', 7], ['الاشراف اليومي', 7], ['جدول الاشراف', 7], ['مناوب', 5], ['الاشراف', 2]]
  };
  var VIRTUAL = /(teams|meeting|الفصول الافتراضيه|الحصه الافتراضيه|مدرستي|madrasati)/;
  function classify(name, text, parsed) {
    var hay = normAr(name) + ' ' + normAr(name) + ' ' + normAr((text || '').slice(0, 20000)), sc = {};
    Object.keys(KW).forEach(function (k) { var s = 0; KW[k].forEach(function (p) { var re = p[0], i = 0, c = 0; while ((i = hay.indexOf(normAr(re), i)) > -1 && c < 6) { c++; i += re.length; } s += c * p[1]; }); sc[k] = s; });
    if (parsed) {
      if (parsed.attendance) sc[1] += 30;
      if (parsed.messages) sc[2] += parsed.messages.list.some(function (m) { return m.absence; }) ? 40 : 12;
      if (parsed.teams) sc[5] += 25;
      if (parsed.homework) sc[5] += 15;
    }
    var keys = Object.keys(sc).sort(function (a, b) { return sc[b] - sc[a]; }), top = keys[0], tot = keys.reduce(function (a, k) { return a + sc[k]; }, 0);
    if (!sc[top]) return { item: null, conf: 0, scores: sc };
    var conf = Math.min(0.98, (sc[top] / (tot || 1)) * Math.min(1, sc[top] / 10));
    return { item: +top, conf: Math.round(conf * 100) / 100, scores: sc, second: sc[keys[1]] ? +keys[1] : null };
  }
  function detectSchool(name, text, schools) {
    var hay = normAr(name + ' ' + (text || '').slice(0, 8000)), hits = [];
    (schools || []).forEach(function (s) { var keys = [s.name].concat(s.keys || []); if (keys.some(function (k) { return k && hay.indexOf(normAr(k)) > -1; })) hits.push(s.id); });
    return hits;
  }
  function isVirtualSource(ev) { return ev.virtual || VIRTUAL.test(normAr((ev.name || '') + ' ' + (ev.excerpt || '').slice(0, 2000))); }

  /* ================= اقتراح الدرجة وفق سلم التقدير ================= */
  /* القاعدة: لا درجة كاملة لمجرد وجود ملف — تُشترط فحوص محددة؛ غياب الشاهد = بانتظار المراجعة وليس «غير متحقق». */
  /* سجل حضور اليوم من كل الشواهد: الأحدث رفعًا هو الأساس، ويُكمَّل من غيره ما لا يذكره
     (تقرير مدرستي يذكر الحصص المرصودة، وتقرير غياب الحصص يذكر الغياب الجزئي) */
  function attendanceOf(evs, dayId) {
    var L = evs.filter(function (e) { return !e.removed && e.parsed && e.parsed.attendance && e.parsed.attendance.days[dayId]; })
      .sort(function (a, b) { return (a.at || 0) - (b.at || 0); }).map(function (e) { return e.parsed.attendance.days[dayId]; });
    if (!L.length) return null;
    var out = {}, sum = null, det = null;
    L.forEach(function (x) { if (x.expected) sum = x; if (x.periods) det = x; });
    Object.keys(L[L.length - 1]).forEach(function (k) { out[k] = L[L.length - 1][k]; });
    if (sum) ['recorded', 'expected'].forEach(function (k) { out[k] = sum[k]; });
    if (det) ['periods', 'partial', 'periodAbsences', 'unexcused'].forEach(function (k) { out[k] = det[k]; });
    if (sum && det && sum.absent !== det.absent) out.conflict = [sum.absent, det.absent];
    return out;
  }
  function suggest(n, day, evs) {
    var it = ITEMS[n - 1], I = day.items[n - 1], ck = I.checks || {}, R = { score: null, conf: 0, reasons: [], missing: [], actions: [], blocks: [] };
    var mine = evs.filter(function (e) { return e.item === n && !e.removed && e.status !== 'dup'; });
    var fresh = mine.filter(function (e) { return e.status !== 'old'; });
    if (!fresh.length) R.missing.push('لا توجد شواهد لهذا اليوم: ' + it.need.join('؛ '));
    if (mine.length && !fresh.length) R.reasons.push('الشواهد المرفقة قديمة أو لا تخص تاريخ اليوم');
    if (it.field && fresh.length && fresh.every(isVirtualSource)) R.blocks.push('شواهد هذا البند من الفصول الافتراضية فقط، وحضور الحصة الافتراضية وحده لا يثبت تحقق البند الميداني — يلزم شاهد من المدرسة الملحقة.');
    var att = attendanceOf(evs, day.id), msg = null;
    evs.forEach(function (e) { if (e.removed) return; if (e.parsed && e.parsed.messages) msg = (msg || []).concat(e.parsed.messages.list.filter(function (m) { return m.date === day.id; })); });
    if (n === 1) {
      if (!att) { R.missing.push('لم يُعثر على سجل حضور وغياب بتاريخ اليوم في التقارير المرفقة'); }
      else {
        R.reasons.push('سجل الحضور لليوم: حاضر ' + att.present + '، غائب ' + att.absent + (att.periods ? ' (رصد ' + att.periods + ' حصص: ' + att.partial + ' طالبًا غابوا عن بعض الحصص، و' + att.periodAbsences + ' حالة غياب حصة منها ' + att.unexcused + ' بدون عذر)' : ''));
        var gap = att.expected ? att.expected - att.recorded : 0;
        if (att.expected) R.reasons.push('رصد الحصص في مدرستي: ' + att.recorded + ' من ' + att.expected);
        if (gap > 0) R.missing.push('حصص لم يُرصد حضورها اليوم: ' + gap + ' — تُرصد ثم يُرفع تقرير محدّث' + (att.periods ? ' (قد تظهر «حاضر» في تقرير غياب الحصص)' : ''));
        if (att.conflict) R.missing.push('اختلاف عدد الغائبين كامل اليوم بين التقريرين: ' + att.conflict[0] + ' في تقرير الرصد و' + att.conflict[1] + ' في تقرير غياب الحصص');
        if (ck.reality === true && gap > 0) R.reasons.push('أكّد المدير مطابقة الرصد للواقع، ولم تُقترح درجة لوجود حصص غير مرصودة');
        else if (ck.reality === true) { R.score = 2; R.conf = 0.85; R.reasons.push('أكّد المدير مطابقة الرصد للواقع الفعلي'); }
        else if (ck.reality === false) { R.score = 0; R.conf = 0.85; R.reasons.push('سُجّل اختلاف بين الرصد والواقع الفعلي'); }
        else R.missing.push('تأكيد مطابقة الرصد للواقع الفعلي (عدّ الحاضرين في الفصول/المدارس الملحقة)');
      }
    } else if (n === 2) {
      if (!att) R.missing.push('عدد الغائبين لليوم (من سجل الحضور) مطلوب للمطابقة');
      if (!msg) R.missing.push('تقرير الرسائل/الإشعارات المرسلة لأولياء الأمور لليوم');
      if (att && msg) {
        var notes = msg.filter(function (m) { return m.absence; }).length, ab = att.absent;
        R.reasons.push('الغائبون: ' + ab + ' — إشعارات الغياب المرسلة: ' + notes);
        if (ab === 0 && notes === 0) { R.score = 2; R.conf = 0.8; R.reasons.push('لا يوجد غائبون اليوم، فلا يلزم إشعار'); }
        else if (notes >= ab) { R.score = 2; R.conf = 0.8; }
        else { R.score = 0; R.conf = 0.85; R.actions.push('إرسال الإشعارات الناقصة (' + (ab - notes) + ') لأولياء أمور الغائبين وتوثيقها'); }
      }
    } else if (it.sample) {
      var S = (ck.sample || []).filter(function (x) { return x && x.ref; }), bad = S.filter(function (x) { return x.ok === false; }).length, done = S.filter(function (x) { return x.ok === true || x.ok === false; }).length;
      if (done < it.sample) R.missing.push('فحص عينة ' + it.sample + ' حالات (المفحوص: ' + done + ')');
      else {
        if (n === 3) R.score = bad === 0 ? 2 : bad <= 3 ? 1 : 0;
        if (n === 6) R.score = bad === 0 ? 2 : bad < 5 ? 1 : 0;
        if (n === 7) R.score = bad === 0 ? 2 : bad === 1 ? 1 : 0;
        R.conf = 0.9; R.reasons.push('العينة: ' + done + ' حالات، غير المستوفية: ' + bad);
        if (n === 7 && ck.unrecorded) { R.score = 0; R.reasons.push('ثبتت مخالفات زي غير مرصودة في النظام'); }
      }
    } else {
      var need = it.need, have = ck.have || {}, got = need.filter(function (x, i) { return have[i]; }).length;
      if (!fresh.length && !got) { /* لا شاهد */ }
      else {
        readFacts(n, fresh).forEach(function (x) { R.reasons.push(x); });
        R.reasons.push('الشواهد التي أكّدها المدير: ' + got + ' من ' + need.length);
        need.forEach(function (x, i) { if (!have[i]) R.missing.push(x); });
        if (ck.exec === false) { R.score = 0; R.conf = 0.8; R.reasons.push('سُجّل عدم التنفيذ'); }
        else if (got === need.length && ck.exec === true && !ck.issue) { R.score = 2; R.conf = 0.8; R.reasons.push('اكتملت الشواهد وأُكّد التنفيذ'); }
        else if (got > 0 && (ck.exec === true || ck.issue)) { R.score = 1; R.conf = 0.7; R.reasons.push(ck.issue ? 'ملاحظة: ' + ck.issue : 'شواهد غير مكتملة'); }
        else R.missing.push('تأكيد التنفيذ الفعلي للبند');
      }
    }
    if (R.blocks.length && R.score === 2) { R.score = null; R.conf = 0; }
    if (it.noPartial && R.score === 1) R.score = 0;
    if (R.score != null && R.score < 2 && !R.actions.length) R.actions.push(actionFor(n, R.score));
    return R;
  }
  /* ما قُرئ من التقارير المرفقة — للعرض فقط، والتأكيد يبقى للمدير */
  function readFacts(n, evs) {
    var L = [];
    evs.forEach(function (e) {
      var p = e.parsed || {};
      if (n === 4 && p.timetables) L.push('قُرئ من المرفق: جداول ' + p.timetables + ' معلمين');
      if (n === 5 && p.prep) L.push('قُرئ من المرفق: الحصص المحضّرة ' + (p.prep.sync + p.prep.async) + ' من ' + (p.prep.sync + p.prep.async + p.prep.none) + ' (متزامنة ' + p.prep.sync + '، غير متزامنة ' + p.prep.async + ')');
      if (n === 9 && p.plans) p.plans.forEach(function (w) { L.push('قُرئ من المرفق: ' + w.count + ' إعلانات للخطة الأسبوعية، الأسبوع ' + w.week + '، للفصول: ' + w.classes.join('، ')); });
    });
    return L;
  }
  var ACTS = {
    1: 'مطابقة غائبي الفصول مع النظام قبل نهاية الحصة الأولى يوميًا وتصحيح الاختلاف فورًا، وتكليف المعلم الميسّر بالتحقق الحضوري.',
    2: 'إرسال إشعار لولي أمر كل غائب بعد الحصة الأولى وحفظ تقرير الرسائل المرسلة يوميًا.',
    3: 'مراجعة أعذار الغياب وفق المادة (32) وإكمال المستندات الناقصة خلال المدة النظامية.',
    4: 'الالتزام بالجدول المعتمد وجدول الانتظار، ومنع الدمج والخروج المبكر إلا بمسوغ موثّق.',
    5: 'متابعة سير المنهج مقابل الخطة وتوثيق بدء الحصص الافتراضية وانتهائها ومعالجة التأخر.',
    6: 'استكمال إجراءات الحالات السلوكية المفتوحة خلال أسبوعين وإشعار أولياء الأمور والإحالة عند الحاجة.',
    7: 'رصد مخالفات الزي في المدارس الملحقة وتطبيق الإجراءات المعتمدة وتوثيقها.',
    8: 'تنفيذ برامج خطة النشاط وتوثيقها ببطاقات الإغلاق وسجل رائد النشاط.',
    9: 'إعداد الخطتين الأسبوعية والفصلية قبل بداية الأسبوع ونشرهما للأسرة عبر مدرستي.',
    10: 'اعتماد جدول المناوبة والإشراف بأدوار واضحة يغطي اليوم كاملًا ومتابعة تنفيذه يوميًا.'
  };
  function actionFor(n, v) { return (v === 0 ? 'عاجل: ' : '') + ACTS[n]; }

  /* ================= الأوامر العربية ================= */
  var ORD = { 'الاول': 1, 'الأول': 1, 'الثاني': 2, 'الثالث': 3, 'الرابع': 4, 'الخامس': 5, 'السادس': 6, 'السابع': 7, 'الثامن': 8, 'التاسع': 9, 'العاشر': 10 };
  function itemFromText(t) {
    var m = /البند\s*(?:رقم\s*)?(\d{1,2})/.exec(normDigits(t)); if (m && +m[1] >= 1 && +m[1] <= 10) return +m[1];
    for (var k in ORD) if (t.indexOf('البند ' + k) > -1) return ORD[k];
    var nt = normAr(t), best = null, bs = 0;
    ITEMS.forEach(function (it) { var w = normAr(it.short).split(' ').filter(function (x) { return x.length > 3; }), s = w.filter(function (x) { return nt.indexOf(x) > -1; }).length; if (s > bs) { bs = s; best = it.n; } });
    return bs >= 2 ? best : null;
  }
  function parseCommand(t) {
    var n = normAr(t);
    var C = [
      ['fetch', /(اجلب|اجمع|جلب).*(شواهد|الشواهد)/],
      ['attendance', /(تحقق|افحص).*(حضور|غياب)/],
      ['match', /طابق.*(غياب).*(اشعار)/],
      ['missing', /(اعرض|ما|حدد).*(ناقص|النواقص|الناقصه)/],
      ['analyzeMadrasati', /(حلل).*(مدرستي|التقارير)/],
      ['add', /(اضف|ارفق|احفظ).*(شاهد|شواهد|البند|الملف|التقرير)/],
      ['week', /(استخرج|اعرض).*(الاسبوع)/],
      ['blockers', /(تمنع|يمنع|عاءق|عائق).*(100)|البنود.*(تمنع|ناقصه)/],
      ['actions', /(جهز|اقترح|اعد).*(الاجراءات|اجراءات).*(التصحيحيه)/],
      ['form', /(انشئ|اعد|جهز).*(الاستماره)/],
      ['compare', /(قارن).*(الاسبوع الماضي|الاسبوع السابق|الماضي)/],
      ['visitFile', /(جهز|اعد).*(ملف الزياره|الزياره الاشرافيه)/],
      ['analyze', /(حلل).*(الشواهد)/],
      ['help', /(مساعده|ماذا تستطيع|الاوامر)/]
    ];
    for (var i = 0; i < C.length; i++) if (C[i][1].test(n)) return { cmd: C[i][0], item: itemFromText(t), school: schoolFromText(t), date: dateFromText(t) };
    return { cmd: null };
  }
  function schoolFromText(t) { var n = normAr(t); if (n.indexOf('جبله') > -1) return 'jubbah'; if (n.indexOf('الجبيلي') > -1) return 'jubaili'; if (n.indexOf('الحدق') > -1) return 'hadaq'; if (n.indexOf('المركزيه') > -1) return 'central'; return null; }
  function dateFromText(t) { var n = normAr(t), today = iso(new Date()); if (n.indexOf('امس') > -1) return addDays(today, -1); var d = findDates(t); return d[0] || null; }

  /* ================= الطباعة المطابقة للاستمارة ================= */
  /* إحداثيات خانات الاستمارة الأصلية بوحدة النقطة (A4 = 595.2 × 841.92) مأخوذة من ملف «الاستمارة اليومية». */
  var GEO = {
    visitCols: [[509.0, 558.5, 'date'], [459.1, 508.6, 'admin'], [414.0, 458.6, 'ministryNo'], [349.0, 413.5, 'school'], [301.4, 348.5, 'stage'], [254.2, 301.0, 'students'], [191.5, 253.4, 'supervisor'], [134.2, 191.0, 'principal'], [35.8, 75.4, 'day']],
    visitY: [120.7, 180.2], visitType: { follow: [104.3, 126.6], recheck: [101.0, 154.0] },
    rowY0: 258.2, rowH: 53.55, box: { 2: 354.9, 1: 314.8, 0: 275.0 }, boxDy: 21.8, notes: [35.8, 110.6],
    p2: { notes: [35.8, 558.5, 72.7, 192.7], acts: [35.8, 558.5, 247.9, 367.9], levels: { high: [384.7, 558.5], mid: [210.2, 384.2], low: [35.8, 209.8] }, levY: [443.8, 493.4],
      sum: [[459.1, 558.5], [359.0, 458.6], [259.0, 358.6]], sumY: [600, 649], lvBox: { high: [175.3, 606.1], mid: [179.1, 620.5], low: [182.9, 635.2] }, upBox: { high: [63.7, 606.1], mid: [67.5, 620.5], low: [71.3, 635.2] } },
    p4: { y0: [111.6, 182.9, 254.4, 325.9, 397.4, 468.9, 540.4, 611.9, 683.4], y10: 60.3, rowH: 70.8, cols: { act: [211.0, 325.4], owner: [136.1, 210.5] },
      lv: { 2: [366.7, 19.4], 1: [364.1, 31.9], 0: [381.3, 44.6] }, re: { 2: [97.5, 19.4], 1: [94.8, 31.9], 0: [112.1, 44.6] }, close: [48.9, 31.9] }
  };
  function mk(x, y, dy) { return '<span class="pf-mk" style="left:' + (x - 1.4) + 'pt;top:' + (y + (dy == null ? -4.2 : dy)) + 'pt">✓</span>'; }
  function tx(x0, x1, y0, y1, html, cls) { return '<div class="pf-tx ' + (cls || '') + '" style="left:' + x0 + 'pt;width:' + (x1 - x0) + 'pt;top:' + y0 + 'pt;height:' + (y1 - y0) + 'pt">' + html + '</div>'; }
  /* الاستمارة المطبوعة — تصميم HTML (بدل الصور الممسوحة)، البنود والسلالم من ITEMS نفسها */
  var CF_CSS = '<style>' +
    '.cf{position:relative;width:595.2pt;height:841.92pt;overflow:hidden;background:#fff;direction:rtl;font-family:"IBM Plex Sans Arabic",Tahoma,Arial,sans-serif;color:#10263a;box-sizing:border-box;padding:22pt 26pt 0}' +
    '.cf *{box-sizing:border-box}' +
    '.cf-hd{display:flex;align-items:center;gap:10pt;padding-bottom:8pt;border-bottom:2.2pt solid #0E5A47;position:relative}' +
    '.cf-hd:after{content:"";position:absolute;right:0;bottom:-4.6pt;width:70pt;height:2.4pt;background:#C9A24A}' +
    '.cf-logo{width:46pt;height:46pt;border-radius:9pt;object-fit:contain;border:1pt solid #dfe7e3;background:#fff;padding:2pt}' +
    '.cf-org{flex:1;line-height:1.35}.cf-org small{display:block;font-size:6.6pt;color:#5b6b78}.cf-org b{display:block;font-size:10.5pt;color:#0E5A47}' +
    '.cf-ttl{text-align:left;line-height:1.3}.cf-ttl b{display:block;font-size:12.5pt;color:#06302A}.cf-ttl small{font-size:6.8pt;color:#8a6d22;letter-spacing:.2pt}' +
    '.cf-sec{display:flex;align-items:center;gap:6pt;margin:11pt 0 5pt;font-size:9pt;font-weight:700;color:#06302A}' +
    '.cf-sec i{display:inline-flex;width:15pt;height:15pt;border-radius:4pt;background:#0E5A47;color:#fff;font-style:normal;font-size:7.5pt;align-items:center;justify-content:center}' +
    '.cf-sec:after{content:"";flex:1;height:.8pt;background:#d6e2dd}' +
    '.cf table{width:100%;border-collapse:separate;border-spacing:0;font-size:7pt;line-height:1.35}' +
    '.cf th{background:#0E5A47;color:#fff;font-weight:700;padding:4pt 3pt;text-align:center;border-left:.6pt solid #2b7a65}' +
    '.cf th:last-child{border-left:0}.cf tr:first-child th:first-child{border-top-right-radius:5pt}.cf tr:first-child th:last-child{border-top-left-radius:5pt}' +
    '.cf td{border-bottom:.6pt solid #dfe6e3;border-left:.6pt solid #eef2f0;padding:3pt 4pt;vertical-align:middle}' +
    '.cf td:last-child{border-left:0}.cf tbody tr:nth-child(even) td{background:#f7faf9}' +
    '.cf .num{width:17pt}.cf td.num{text-align:center;font-weight:700;color:#0E5A47;font-size:8.5pt}' +
    '.cf .vis td{height:26pt;text-align:center;font-size:7.4pt;font-weight:600}.cf .vis th{font-size:6.4pt;padding:3pt 2pt}' +
    '.cf .it{font-weight:600;color:#10263a}.cf .how{color:#4a5a66;font-size:6.4pt}' +
    '.cf .sc{width:30pt;text-align:center}.cf th.s2{background:#1f8a5b}.cf th.s1{background:#c98a14}.cf th.s0{background:#b8433a}' +
    '.cf .bx{display:inline-flex;width:10pt;height:10pt;border:1pt solid #8aa39a;border-radius:2.5pt;align-items:center;justify-content:center;font:700 8pt/1 Arial;color:#fff;vertical-align:middle}' +
    '.cf .bx.on{background:#0E5A47;border-color:#0E5A47}.cf .na{color:#b0bab6}' +
    '.cf .nt{width:92pt}.cf td.nt{font-size:6.3pt;color:#334}' +
    '.cf-box{border:.8pt solid #d6e2dd;border-radius:6pt;padding:6pt 8pt;font-size:7.6pt;line-height:1.55;background:#fbfdfc;overflow:hidden}' +
    '.cf-lv{display:flex;gap:6pt}.cf-lv div{flex:1;border-radius:6pt;padding:7pt 6pt;text-align:center;border:1pt solid transparent}' +
    '.cf-lv b{display:block;font-size:10pt}.cf-lv small{font-size:7pt}' +
    '.cf-lv .h{background:#e6f4ec;color:#17603f}.cf-lv .m{background:#fbf1dc;color:#8a5a06}.cf-lv .l{background:#f9e3e1;color:#8f2f27}' +
    '.cf-lv .sel{border-color:currentColor;box-shadow:0 0 0 1.6pt currentColor inset}' +
    '.cf-note{font-size:6.8pt;color:#4a5a66;background:#f3f7f5;border-radius:5pt;padding:5pt 7pt;margin-top:6pt;line-height:1.5}' +
    '.cf .big{font-size:13pt;font-weight:800;color:#0E5A47}' +
    '.cf .r2{background:#eef8f2!important}.cf .r1{background:#fdf6e6!important}.cf .r0{background:#fcefee!important}.cf .rna{background:#f1f3f2!important;color:#8a9590;text-align:center}' +
    '.cf .chk{white-space:nowrap;font-size:6.6pt;line-height:1.75}' +
    '.cf-sign{display:flex;gap:10pt;margin-top:12pt}.cf-sign div{flex:1;border-top:.8pt dashed #9fb3ab;padding-top:4pt;text-align:center;font-size:7pt;color:#4a5a66}' +
    '.cf-ft{position:absolute;left:26pt;right:26pt;bottom:14pt;display:flex;justify-content:space-between;font-size:6.4pt;color:#7b8a85;border-top:.6pt solid #e1e8e5;padding-top:4pt}' +
    '</style>';
  function cfBx(on) { return '<span class="bx' + (on ? ' on' : '') + '">' + (on ? '✓' : '') + '</span>'; }
  function pages(o) {
    /* o: {visit, items:[{v, note}], notes, actions, total, pct, level, recheckLevel, cor:[...10], which:[1..5], logo} */
    var esc = o.esc, V = o.visit || {}, logo = o.logo || 'assets/img/logo.jpg', out = {};
    var school = V.school || 'مجمع حائل التعليمي للمدارس المركزية';
    function head(t, s) {
      return '<header class="cf-hd"><img class="cf-logo" src="' + logo + '" alt=""><div class="cf-org"><small>المملكة العربية السعودية · وزارة التعليم</small><small>' + esc(V.admin || 'الإدارة العامة للتعليم بمنطقة حائل') + '</small><b>' + esc(school) + '</b></div>' +
        '<div class="cf-ttl"><b>' + t + '</b><small>' + s + '</small></div></header>';
    }
    function foot(n) { return '<footer class="cf-ft"><span>' + esc(school) + ' · استمارة المدراء في تحقيق الالتزام والامتثال</span><span>' + (V.date ? esc(String(V.date)) + ' · ' : '') + 'صفحة ' + n + ' من 5</span></footer>'; }
    function vv(k) { var v = V[k]; return v == null || v === '' ? '' : esc(String(v)); }
    /* ص1: بيانات الزيارة وبنود التحقق */
    var p1 = head('استمارة المدراء في تحقيق الالتزام والامتثال', 'Compliance & Commitment Visit Form') +
      '<div class="cf-sec"><i>١</i>بيانات الزيارة</div><table class="vis"><thead><tr><th>تاريخ الزيارة</th><th>إدارة التعليم</th><th>الرقم الوزاري</th><th>اسم المدرسة</th><th>المرحلة الدراسية</th><th>عدد الطلبة</th><th>مشرف الالتزام التعليمي</th><th>مدير المدرسة</th><th>نوع الزيارة</th><th>يوم الزيارة</th></tr></thead><tbody><tr>' +
      '<td>' + vv('date') + '</td><td>' + vv('admin') + '</td><td>' + vv('ministryNo') + '</td><td>' + vv('school') + '</td><td>' + vv('stage') + '</td><td>' + vv('students') + '</td><td>' + vv('supervisor') + '</td><td>' + vv('principal') + '</td>' +
      '<td class="chk">' + cfBx(V.type && V.type !== 'recheck') + ' متابعة امتثال<br>' + cfBx(V.type === 'recheck') + ' إعادة تحقق</td><td>' + vv('day') + '</td></tr></tbody></table>' +
      '<div class="cf-sec"><i>٢</i>بنود التحقق في استمارة الزيارة</div><table><thead><tr><th class="num">م</th><th>بند التحقق</th><th class="sc s2">متحقق<br>(2)</th><th class="sc s1">جزئيًا<br>(1)</th><th class="sc s0">غير متحقق<br>(0)</th><th>كيف يتحقق البند</th><th class="nt">ملاحظات</th></tr></thead><tbody>' +
      ITEMS.map(function (it, i) {
        var x = (o.items || [])[i] || {};
        return '<tr style="height:47pt"><td class="num">' + it.n + '</td><td class="it">' + esc(it.text) + '</td>' +
          (x.v === 'x' ? '<td class="sc" colspan="3" style="text-align:center"><b>مستبعد — لا ينطبق</b></td>' : '<td class="sc">' + cfBx(x.v === 2) + '</td><td class="sc">' + (it.noPartial ? '<span class="na">—</span>' : cfBx(x.v === 1)) + '</td><td class="sc">' + cfBx(x.v === 0) + '</td>') +
          '<td class="how">' + esc(it.how || '') + '</td><td class="nt">' + (x.note ? esc(x.note) : '') + '</td></tr>';
      }).join('') + '</tbody></table>' + foot(1);
    out[1] = p1;
    /* ص2: الملاحظات والإجراءات ومستوى الالتزام */
    var lk = o.level ? o.level.k : '', rk = o.recheckLevel ? o.recheckLevel.k : '';
    var p2 = head('الملاحظات ونتيجة الزيارة', 'Notes · Corrective Actions · Result') +
      '<div class="cf-sec"><i>٣</i>الملاحظات</div><div class="cf-box" style="height:175pt">' + (o.notes ? esc(o.notes).replace(/\n/g, '<br>') : '') + '</div>' +
      '<div class="cf-sec"><i>٤</i>الإجراءات التصحيحية المتخذة</div><div class="cf-box" style="height:150pt">' + (o.actions ? esc(o.actions).replace(/\n/g, '<br>') : '') + '</div>' +
      '<div class="cf-sec"><i>٥</i>مستويات الالتزام</div><div class="cf-lv">' +
      '<div class="h' + (lk === 'high' ? ' sel' : '') + '"><b>' + (lk === 'high' ? '✓ ' : '') + 'مرتفع</b><small>من 90% إلى 100%</small></div>' +
      '<div class="m' + (lk === 'mid' ? ' sel' : '') + '"><b>' + (lk === 'mid' ? '✓ ' : '') + 'متوسط</b><small>من 70% إلى 89%</small></div>' +
      '<div class="l' + (lk === 'low' ? ' sel' : '') + '"><b>' + (lk === 'low' ? '✓ ' : '') + 'منخفض</b><small>أقل من 70%</small></div></div>' +
      '<div class="cf-note"><b>آلية الاحتساب:</b> تُحدَّد درجة كل بند وفق مستوى التحقق: متحقق (2)، متحقق جزئيًا (1)، غير متحقق (0)، وتُحسب نسبة الالتزام بقسمة مجموع الدرجات المحققة على إجمالي الدرجات الممكنة (' + (o.max || 20) + ' درجة' + ((o.max || 20) < 20 ? '، بعد استبعاد البنود غير المنطبقة' : '') + ') × 100.</div>' +
      '<div class="cf-sec"><i>٦</i>ملخص نتيجة الزيارة</div><table><thead><tr><th>مجموع الدرجات المحققة</th><th>إجمالي الدرجات الممكنة</th><th>نسبة الالتزام</th><th>مستوى الالتزام</th><th>المستوى بعد إعادة التحقق</th></tr></thead><tbody><tr style="height:46pt">' +
      '<td style="text-align:center" class="big">' + (o.total != null ? o.total : '') + '</td><td style="text-align:center" class="big">' + (o.max || 20) + '</td><td style="text-align:center" class="big">' + (o.total != null ? o.pct + '%' : '') + '</td>' +
      '<td class="chk">' + cfBx(lk === 'high') + ' مرتفع<br>' + cfBx(lk === 'mid') + ' متوسط<br>' + cfBx(lk === 'low') + ' منخفض</td>' +
      '<td class="chk">' + cfBx(rk === 'high') + ' مرتفع<br>' + cfBx(rk === 'mid') + ' متوسط<br>' + cfBx(rk === 'low') + ' منخفض</td></tr></tbody></table>' +
      '<div class="cf-sign"><div>مدير المدرسة: ' + vv('principal') + '<br><br>التوقيع: ..................</div><div>مشرف الالتزام التعليمي: ' + vv('supervisor') + '<br><br>التوقيع: ..................</div></div>' + foot(2);
    out[2] = p2;
    /* ص3: سلالم التقدير */
    out[3] = head('سلالم التقدير', 'معيار الحكم على كل بند من بنود التحقق') +
      '<table style="margin-top:12pt"><thead><tr><th class="num">م</th><th style="width:105pt">بند التحقق</th><th class="s2">متحقق (2)</th><th class="s1">متحقق جزئيًا (1)</th><th class="s0">غير متحقق (0)</th></tr></thead><tbody>' +
      ITEMS.map(function (it) {
        return '<tr><td class="num">' + it.n + '</td><td class="it">' + esc(it.text) + '</td><td class="r2" style="font-size:6.3pt">' + esc(it.r2 || '') + '</td>' +
          (it.noPartial ? '<td class="rna" style="font-size:6.3pt">لا يوجد مستوى جزئي لهذا البند</td>' : '<td class="r1" style="font-size:6.3pt">' + esc(it.r1 || '') + '</td>') +
          '<td class="r0" style="font-size:6.3pt">' + esc(it.r0 || '') + '</td></tr>';
      }).join('') + '</tbody></table>' + foot(3);
    /* ص4–5: متابعة معالجة الملحوظات وإعادة التحقق (5 بنود في كل صفحة) */
    function corPage(from, to, n) {
      return head('متابعة معالجة الملحوظات وإعادة التحقق', 'للبنود التي انخفض فيها مستوى الالتزام' + (n === 5 ? ' — تابع' : '')) +
        '<table style="margin-top:12pt"><thead><tr><th class="num">م</th><th style="width:118pt">بند التحقق</th><th style="width:66pt">مستوى التحقق في الزيارة</th><th>الإجراء التصحيحي المطلوب</th><th style="width:82pt">الجهة المسؤولة وموعد المعالجة</th><th style="width:62pt">نتيجة إعادة التحقق</th><th style="width:28pt">إغلاق</th></tr></thead><tbody>' +
        ITEMS.slice(from, to).map(function (it, k) {
          var i = from + k, c = (o.cor || [])[i] || {};
          return '<tr style="height:118pt"><td class="num">' + it.n + '</td><td class="it">' + esc(it.text) + '</td>' +
            '<td class="chk">' + cfBx(c.lv === 2) + ' متحقق (2)<br>' + cfBx(c.lv === 1) + ' جزئيًا (1)<br>' + cfBx(c.lv === 0) + ' غير متحقق (0)</td>' +
            '<td style="font-size:6.8pt">' + (c.action ? esc(c.action) : '') + '</td><td style="font-size:6.8pt;text-align:center">' + esc(c.owner || '') + (c.due ? '<br><b>' + esc(c.due) + '</b>' : '') + '</td>' +
            '<td class="chk">' + cfBx(c.re === 2) + ' متحقق<br>' + cfBx(c.re === 1) + ' جزئيًا<br>' + cfBx(c.re === 0) + ' غير متحقق</td><td style="text-align:center">' + cfBx(!!c.closed) + '</td></tr>';
        }).join('') + '</tbody></table>' + foot(n);
    }
    out[4] = corPage(0, 5, 4); out[5] = corPage(5, 10, 5);
    return CF_CSS + (o.which || [1, 2, 3, 4, 5]).map(function (n) { return '<section class="pf-page cf">' + out[n] + '</section>'; }).join('');
  }

  return {
    ITEMS: ITEMS, SCALE: SCALE, level: level, scoreName: scoreName, scoreCls: scoreCls,
    iso: iso, fromIso: fromIso, addDays: addDays, hijri: hijri, hijriStr: hijriStr, hijriParts: hijriParts, h2g: h2g, weekStart: weekStart, DAYN: DAYN,
    normAr: normAr, normDigits: normDigits, findDates: findDates, lib: lib, ext: ext, sha256: sha256, extract: extract, unzip: unzip, ocr: ocr,
    parseSheets: parseSheets, pdfText: pdfText, parseMadrasatiText: parseMadrasatiText, attendanceOf: attendanceOf, parseTeamsText: parseTeamsText, classify: classify, detectSchool: detectSchool, isVirtualSource: isVirtualSource,
    suggest: suggest, actionFor: actionFor, parseCommand: parseCommand, itemFromText: itemFromText, pages: pages, GEO: GEO
  };
})();
