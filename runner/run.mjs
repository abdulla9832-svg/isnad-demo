// تشغيل التنبيهات اليومية لمنصة إسناد: يدخل بحساب الخادم، فتعمل التنبيهات وتُحفظ، ثم يخرج
import { chromium } from 'playwright';
const URL = 'https://abdulla9832-svg.github.io/isnad-demo/?run=' + Date.now();
const pass = process.env.ISNAD_RUNNER_PASS;
if (!pass) { console.log('لم تُضف كلمة حساب التذكيرات بعد، فلا تذكيرات اليوم.'); process.exit(0); }
const b = await chromium.launch(); const pg = await b.newPage();
pg.on('pageerror', e => console.log('pageerror:', String(e).slice(0, 200)));
await pg.goto(URL, { waitUntil: 'networkidle' });
await pg.waitForSelector('#ge', { timeout: 60000 });
await pg.fill('#ge', 'runner@isnad.local'); await pg.fill('#gp', pass); await pg.click('.gbtn');
await pg.waitForFunction(() => window.__daily91done === true, null, { timeout: 120000 });
await pg.waitForTimeout(4000);
await pg.waitForFunction(() => { const d = document.getElementById('svdot'); return d && d.className !== 'saving'; }, null, { timeout: 60000 });
const r = await pg.evaluate(() => { const a = window.__ISNAD__.vars.ALOG91[0](); return { day: a.__day, sent: a.__n, dot: (document.getElementById('svdot') || {}).className }; });
console.log('النتيجة:', JSON.stringify(r));
await b.close();
if (r.dot === 'err') process.exit(1);
