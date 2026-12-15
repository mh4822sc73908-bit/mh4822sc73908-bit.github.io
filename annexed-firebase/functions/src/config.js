'use strict';
// الإعدادات من متغيرات البيئة وأسرار Firebase (Secret Manager) فقط — لا شيء منها في ملفات الواجهة.
function req(name, fallbackForTest) {
  const v = process.env[name];
  if (v) return v;
  if (process.env.NODE_ENV === 'test' && fallbackForTest !== undefined) return fallbackForTest;
  throw new Error('الإعداد ' + name + ' غير معرّف');
}

module.exports = {
  get env() { return process.env.NODE_ENV || 'production'; },
  dataKey: () => req('DATA_KEY', '0'.repeat(63) + '1'),
  indexKey: () => req('INDEX_KEY', '0'.repeat(63) + '2'),
  // الحاوية الخاصة لقاعدة البيانات والملفات (يُنصح بإنشائها في me-central2 – الدمام)
  bucket: () => req('ANNEXED_BUCKET', ''),
  dbObject: 'private/annexed.sqlite',
  allowedOrigins: () => (process.env.ALLOWED_ORIGINS || 'https://mh4822sc73908-bit.github.io').split(',').map((x) => x.trim()).filter(Boolean),
  trustProxy: true,
  // رسائل التحقق: none (تفعيل فردي يرسله الموظف من واتساب المدرسة) | whatsapp_cloud (إرسال آلي عبر WhatsApp Business Platform) | firebase | test
  otpProvider: process.env.OTP_PROVIDER || (process.env.NODE_ENV === 'test' ? 'test' : 'none'),
  waPhoneNumberId: process.env.WA_PHONE_NUMBER_ID || '',
  waTemplate: process.env.WA_OTP_TEMPLATE || '',
  waTemplateLang: process.env.WA_TEMPLATE_LANG || 'ar',
  waApiVersion: process.env.WA_API_VERSION || 'v21.0',
  waToken: () => (process.env.WA_TOKEN && process.env.WA_TOKEN !== 'none' ? process.env.WA_TOKEN : ''),
  platformUrlFallback: 'https://mh4822sc73908-bit.github.io/github-site/annexed/',
  firebaseApiKey: process.env.FIREBASE_WEB_API_KEY || '',
  waWebhookSecret: process.env.WA_WEBHOOK_SECRET || '',
  tz: 'Asia/Riyadh',
  sessionHours: 8,
  otpMinutes: 5,
  manualActivationMinutes: 60,
  maxLoginFailures: 5,
  lockMinutes: 15,
};
