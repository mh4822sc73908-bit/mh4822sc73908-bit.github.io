'use strict';
const cfg = require('./config');

const AR = '٠١٢٣٤٥٦٧٨٩', FA = '۰۱۲۳۴۵۶۷۸۹';
// توحيد الأرقام العربية والفارسية إلى إنجليزية
function digits(s) {
  return String(s == null ? '' : s).replace(/[٠-٩]/g, (d) => AR.indexOf(d)).replace(/[۰-۹]/g, (d) => FA.indexOf(d));
}
const clean = (s) => (s == null ? '' : String(s).replace(/\s+/g, ' ').trim());
const NA = 'غير متوفر';
const nowIso = () => new Date().toISOString();

// توقيت الرياض للعرض والتقارير
function riyadh(iso) {
  if (!iso) return NA;
  return new Intl.DateTimeFormat('ar-SA-u-ca-gregory-nu-latn', {
    timeZone: cfg.tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false,
  }).format(new Date(iso));
}
function maskId(last4) { return last4 ? '••••••' + last4 : NA; }
function maskPhone(p) { return p ? p.slice(0, 4) + '•••••' + p.slice(-3) : NA; }

// «التسليم حتى»: تاريخ أو نطاق نصي — نستخرج آخر تاريخ للمقارنة فقط ونحفظ النص كما هو
function dueEnd(text) {
  if (!text) return null;
  const t = digits(text);
  let m = [...t.matchAll(/(\d{1,2})\/(\d{1,2})\/(\d{4})/g)];
  if (m.length) { const x = m[m.length - 1]; return `${x[3]}-${x[2].padStart(2, '0')}-${x[1].padStart(2, '0')}`; }
  m = t.match(/(\d{4})-(\d{2})-(\d{2})/);
  return m ? m[0] : null;
}

module.exports = { digits, clean, NA, nowIso, riyadh, maskId, maskPhone, dueEnd };
