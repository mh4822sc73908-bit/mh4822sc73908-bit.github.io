'use strict';
// رمز التحقق لمرة واحدة.
//  firebase: مصادقة الجوال في Firebase عبر Identity Toolkit من الخادم؛ الجوال المعتمد لا يغادر الخادم،
//            والمتصفح يقدّم فقط رمز reCAPTCHA. لا يُطبع الرمز ولا الجوال في أي سجل.
//  test: صندوق داخلي للاختبار الآلي فقط.
const cfg = require('./config');
const sec = require('./sec');

const testOutbox = [];
const IDT = 'https://identitytoolkit.googleapis.com/v1/accounts:';

function available() {
  if (cfg.otpProvider === 'test') return cfg.env === 'test';
  if (cfg.otpProvider === 'firebase') return Boolean(cfg.firebaseApiKey);
  if (cfg.otpProvider === 'whatsapp_cloud') return Boolean(cfg.waPhoneNumberId && cfg.waToken() && cfg.waTemplate);
  return false;
}

async function send(phone, { recaptchaToken, schoolName }) {
  if (cfg.otpProvider === 'test' && cfg.env === 'test') {
    const code = sec.otpCode(); testOutbox.push({ phone, code, schoolName }); return { ok: true, code };
  }
  if (cfg.otpProvider === 'whatsapp_cloud' && available()) {
    // رقم واتساب المدرسة على WhatsApp Business Platform بقالب «مصادقة» معتمد من Meta: {{1}} = الرمز
    const code = sec.otpCode();
    const r = await fetch(`https://graph.facebook.com/${cfg.waApiVersion}/${encodeURIComponent(cfg.waPhoneNumberId)}/messages`, {
      method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + cfg.waToken() },
      body: JSON.stringify({
        messaging_product: 'whatsapp', to: phone, type: 'template',
        template: { name: cfg.waTemplate, language: { code: cfg.waTemplateLang }, components: [
          { type: 'body', parameters: [{ type: 'text', text: code }] },
          { type: 'button', sub_type: 'url', index: '0', parameters: [{ type: 'text', text: code }] },
        ] },
      }),
    });
    if (!r.ok) { const j = await r.json().catch(() => ({})); console.error('[otp] whatsapp send failed', (j.error && j.error.code) || r.status); return { ok: false }; }
    return { ok: true, code };
  }
  if (cfg.otpProvider === 'firebase' && available()) {
    if (!recaptchaToken) return { ok: false, message: 'أكمل التحقق من أنك لست برنامجاً آلياً ثم أعد الطلب' };
    const r = await fetch(IDT + 'sendVerificationCode?key=' + encodeURIComponent(cfg.firebaseApiKey), {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ phoneNumber: '+' + phone, recaptchaToken }),
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || !j.sessionInfo) {
      const m = (j.error && j.error.message) || '';
      console.error('[otp] send failed', m.slice(0, 60));
      return { ok: false, message: /QUOTA|TOO_MANY/.test(m) ? 'تجاوزت الحد المسموح من الرسائل. حاول لاحقاً' : /CAPTCHA/.test(m) ? 'فشل التحقق من reCAPTCHA. أعد تحميل الصفحة' : null };
    }
    return { ok: true, sessionInfo: j.sessionInfo };
  }
  return { ok: false };
}

// نجاح التحقق يشترط أن يكون الجوال الذي أكّده Firebase هو الجوال المعتمد للمدرسة
async function verifyFirebase(sessionInfo, code, approvedPhone) {
  const r = await fetch(IDT + 'signInWithPhoneNumber?key=' + encodeURIComponent(cfg.firebaseApiKey), {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ sessionInfo, code }),
  });
  const j = await r.json().catch(() => ({}));
  return r.ok && j.phoneNumber === '+' + approvedPhone;
}

module.exports = { available, send, verifyFirebase, testOutbox };
