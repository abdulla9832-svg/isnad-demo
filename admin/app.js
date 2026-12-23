/* منصة إسناد — الواجهة. تتصل بـ Supabase بالمفتاح العام فقط، وكل الصلاحيات تُفحص داخل قاعدة البيانات. */
(() => {
const C = window.APP_CONFIG || {};
const sb = window.supabase.createClient(C.SUPABASE_URL, C.SUPABASE_KEY, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } });
const $ = (s, r) => (r || document).querySelector(s), $$ = (s, r) => [...(r || document).querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const I = window.ISNAD_ICONS || {};
const ic = (n, c) => `<svg class="ic${c ? ' ' + c : ''}" viewBox="0 0 256 256" aria-hidden="true"><path d="${I[n] || I.note || ''}"/></svg>`;
const MON = ['يناير','فبراير','مارس','أبريل','مايو','يونيو','يوليو','أغسطس','سبتمبر','أكتوبر','نوفمبر','ديسمبر'];
const today = () => { const n = new Date(); return new Date(n.getFullYear(), n.getMonth(), n.getDate()); };
const pd = s => { if (!s) return null; const [y, m, d] = String(s).slice(0, 10).split('-').map(Number); return new Date(y, m - 1, d); };
const fd = (s, yr) => { const d = pd(s); if (!d) return '—'; return d.getDate() + ' ' + MON[d.getMonth()] + (yr || d.getFullYear() !== today().getFullYear() ? ' ' + d.getFullYear() : ''); };
const fdt = s => { if (!s) return '—'; const d = new Date(s); const h = d.getHours() % 12 || 12; return d.getDate() + ' ' + MON[d.getMonth()] + '، ' + h + ':' + String(d.getMinutes()).padStart(2, '0') + (d.getHours() < 12 ? ' ص' : ' م'); };
const days = n => n === 1 ? 'يوم واحد' : n === 2 ? 'يومين' : n <= 10 ? n + ' أيام' : n + ' يومًا';
const cnt = (n, one, two, few, many) => n === 1 ? one : n === 2 ? two : n <= 10 ? n + ' ' + few : n + ' ' + many;
const left = due => { const d = pd(due); if (!d) return ''; const x = Math.round((d - today()) / 864e5); return x < 0 ? 'متأخرة ' + days(-x) : x === 0 ? 'اليوم' : x === 1 ? 'غدًا' : 'بعد ' + days(x); };
const work = (a, b) => { let n = 0, d = new Date(a); while (d < b) { d.setDate(d.getDate() + 1); if (![5, 6].includes(d.getDay())) n++; } return n; };
const addWork = (a, k) => { const d = new Date(a); while (k > 0) { d.setDate(d.getDate() + 1); if (![5, 6].includes(d.getDay())) k--; } return d; };
const iso = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');

const ST = { inbox: 'بانتظار التوزيع', assigned: 'مُسندة', doing: 'قيد التنفيذ', review: 'بانتظار الاعتماد', returned: 'معادة للتعديل', approved: 'معتمدة', archived: 'مؤرشفة', cancelled: 'ملغاة' };
const TY = { gen: 'مهمة', rp: 'تقرير', mn: 'محضر', dc: 'تنفيذ قرار', cf: 'ملف مقرر' };
const DUR = { gen: 10, rp: 14, mn: 2, dc: 14, cf: 14 };
const POS = { dean: 'العميد', vice: 'وكيل', head: 'رئيس قسم', faculty: 'عضو هيئة تدريس', admin: 'مدير الشؤون الإدارية', staff: 'موظف' };
const KIND = { council: 'مجلس', committee: 'لجنة', unit: 'وحدة' };
const ROLE = { member: 'عضو', secretary: 'أمين', vice: 'نائب الرئيس' };
const LATE = { wait: 'أنتظر من غيري', unclear: 'الطلب غير واضح', time: 'ضيق الوقت', other: 'سبب آخر' };
const ACT = { created: 'أُنشئت المهمة', distributed: 'وُزّعت على عضو', started: 'بدأ التنفيذ', submitted: 'سُلّمت للاعتماد', withdrawn: 'سُحب التسليم',
  approved: 'اعتُمدت', approved_step: 'اعتُمدت وانتقلت للمعتمد التالي', returned: 'أُعيدت للتعديل', cancelled: 'أُلغيت', archived: 'أُرشفت',
  file: 'أُرفق ملف', file_deleted: 'حُذف ملف', reminded: 'ذُكّر المنفّذ', late_reason: 'ذكر سبب التأخر', comment: 'ملاحظة', due_soon: 'تذكير آلي قبل الموعد' };

let BOOT = null, FLASH = null, ERR = null, RECOVERY = false;
const main = () => $('#main');
const flash = (m, bad) => { if (bad) ERR = m; else FLASH = m; };
const errText = e => { const m = (e && (e.message || e.error_description || e.error)) || String(e || ''); if (/NOAUTH/.test(m)) return 'انتهت الجلسة. ادخل مرة أخرى.'; if (/Failed to fetch|NetworkError/i.test(m)) return 'تعذّر الاتصال. تأكد من الإنترنت ثم أعد المحاولة.'; return m.replace(/^.*?:\s*(?=[\u0600-\u06FF])/, ''); };
async function rpc(fn, args) { const { data, error } = await sb.rpc(fn, args || {}); if (error) throw error; return data; }
async function fn(action, body) {
  const { data: s } = await sb.auth.getSession();
  const r = await fetch(C.SUPABASE_URL + '/functions/v1/isnad-admin', { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: C.SUPABASE_KEY, Authorization: 'Bearer ' + (s.session ? s.session.access_token : C.SUPABASE_KEY) }, body: JSON.stringify({ action, ...body }) });
  const j = await r.json().catch(() => ({ error: 'تعذّر الاتصال' }));
  if (!r.ok || j.error) throw new Error(j.error || 'تعذّر الإجراء');
  return j;
}
const go = h => { if (location.hash === h) route(); else location.hash = h; };

/* ================= الهيكل ================= */
function shell(content) {
  const me = BOOT.me, c = BOOT.counts, h = location.hash.slice(1) || 'home', top = h.split('/')[0];
  const cur = top === 'task' || top === 'new' ? 'tasks' : top === 'unit' ? 'units' : top;
  const nav = [['home', 'الرئيسية', 'home', null], ['tasks', 'مهامي', 'tasks', c.mine + c.approve], ['units', 'لجاني ومجالسي', 'users', null], ['notif', 'التنبيهات', 'bell', c.unread], ['forms', 'النماذج والأدلة', 'files', null]];
  const a = (k, l, i, n) => `<a href="#${k}"${cur === k ? ' aria-current="page"' : ''}>${ic(i)}<span>${l}</span>${n ? `<i>${n}</i>` : ''}</a>`;
  const ini = esc(me.name.replace(/^(أ\.د\.|د\.|أ\.)\s*/, '').charAt(0));
  return `<div class="app"><aside>
    <img class="ulogo" src="img/ulogo.png" alt="جامعة الإمام عبدالرحمن بن فيصل — كلية الشريعة والقانون">
    <div class="top-row"><a class="brand" href="#home" aria-label="إسناد — الرئيسية">${LOGO}<b class="wm">إسنا<span class="wd">د</span></b></a>
      <div class="who"><b>${esc(me.name)}</b><small>${esc(me.job_title || POS[me.position] || '')}</small></div>
      <a id="bell70" href="#notif" aria-label="التنبيهات${c.unread ? ': ' + c.unread + ' غير مقروءة' : ''}">${ic('bell')}${c.unread ? `<i>${c.unread}</i>` : ''}</a>
      <a id="mav" href="#profile" aria-label="ملفي"><span>${ini}</span></a></div>
    <nav id="nav" aria-label="أقسام المنصة">${nav.map(x => a(...x)).join('')}
      ${me.can_assign ? `<a href="#new" class="navnew">${ic('plus')}<span>إسناد مهمة</span></a>` : ''}
      ${me.is_admin ? `<details class="ng"${top === 'admin' ? ' open' : ''}><summary>إدارة المنصة</summary>${a('admin/users', 'المستخدمون', 'user')}${a('admin/units', 'اللجان والمجالس', 'users')}${a('admin/deps', 'الأقسام', 'building')}${a('admin/audit', 'سجل الإجراءات', 'lock')}</details>` : ''}
      ${a('profile', 'ملفي', 'id')}<button type="button" class="navout" data-logout>${ic('out')}<span>تسجيل الخروج</span></button></nav>
  </aside><main id="main">${FLASH ? `<div class="flash ok" role="status">${esc(FLASH)}</div>` : ''}${ERR ? `<div class="flash err" role="alert">${esc(ERR)}</div>` : ''}${content}</main></div>
  <nav id="mtabs" aria-label="أقسام المنصة" style="--n:5">${a('home', 'الرئيسية', 'home')}${a('tasks', 'مهامي', 'tasks', c.mine + c.approve)}${a('units', 'لجاني', 'users')}${a('notif', 'التنبيهات', 'bell', c.unread)}
    <a href="#profile"${['profile', 'forms', 'admin', 'password'].includes(top) ? ' aria-current="page"' : ''}>${ic('id')}<span>المزيد</span></a></nav>
  ${me.can_assign && top !== 'new' ? `<a id="fab70" href="#new" aria-label="إسناد مهمة">${ic('plus')}</a>` : ''}`;
}
const LOGO = '<svg width="40" height="40" viewBox="0 0 120 120" aria-hidden="true"><path d="M92 92 L60 60 L28 28" stroke="#fff" stroke-width="9" stroke-linecap="round" fill="none"/><circle cx="92" cy="92" r="14" fill="#1F3A5F" stroke="#fff" stroke-width="9"/><circle cx="60" cy="60" r="14" fill="#1F3A5F" stroke="#fff" stroke-width="9"/><circle cx="28" cy="28" r="18" fill="#2A9D8F"/></svg>';
const GLOGO = '<svg width="56" height="56" viewBox="0 0 120 120" aria-hidden="true"><path d="M92 92 L60 60 L28 28" stroke="#1F3A5F" stroke-width="9" stroke-linecap="round" fill="none"/><circle cx="92" cy="92" r="14" fill="#fff" stroke="#1F3A5F" stroke-width="9"/><circle cx="60" cy="60" r="14" fill="#fff" stroke="#1F3A5F" stroke-width="9"/><circle cx="28" cy="28" r="18" fill="#2A9D8F"/></svg>';
function guest(content) {
  return `<main class="gbox"><div class="gbrand">${GLOGO}<div><b class="gwm">إسناد</b><small>منصة إدارة أعمال كلية الشريعة والقانون</small></div></div>
    ${FLASH ? `<div class="flash ok" role="status">${esc(FLASH)}</div>` : ''}${ERR ? `<div class="flash err" role="alert">${esc(ERR)}</div>` : ''}${content}</main>`;
}
const head = (h, p, act) => `<div class="head"><div><h1>${h}</h1>${p ? `<p>${p}</p>` : ''}</div>${act || ''}</div>`;
const state = (i, h, p) => `<div class="state">${ic(i, 'lg')}<h3>${h}</h3>${p ? `<p>${p}</p>` : ''}</div>`;
const chip = t => `<span class="chip ${t.status}">${ST[t.status]}</span>${t.late ? '<span class="chip late">متأخرة</span>' : ''}${t.secret ? '<span class="chip">سرية</span>' : ''}`;
const row = (t, show) => `<a class="row trow${t.late ? ' lt' : ''}" href="#task/${t.id}">${ic(t.status === 'review' ? 'approve' : t.status === 'inbox' ? 'inbox' : 'tasks')}<b>${esc(t.title)}</b><span class="chips">${chip(t)}</span>
  <small>${t.unit ? esc(t.unit) + ' · ' : ''}${show === 'assignee' && t.assignee ? 'المنفّذ: ' + esc(t.assignee) + ' · ' : show === 'creator' ? 'من ' + esc(t.creator) + ' · ' : ''}${t.due ? 'الموعد ' + fd(t.due) + ' — ' + left(t.due) : ''}</small></a>`;
const tabs = (L, cur) => `<div class="tabs" role="tablist">${L.map(([h, l, n]) => `<a role="tab" href="#${h}" aria-selected="${cur === h}"${cur === h ? ' class="on" aria-current="page"' : ''}>${l}${n ? ` <i>${n}</i>` : ''}</a>`).join('')}</div>`;

/* ================= الصفحات ================= */
const V = {};

V.login = () => guest(`<form class="card gform" id="fLogin"><h1>تسجيل الدخول</h1>
  <label>البريد الجامعي<input type="email" name="email" required autocomplete="username" autofocus></label>
  <label>كلمة المرور<input type="password" name="password" required autocomplete="current-password"></label>
  <button class="btn primary big" type="submit">دخول</button>
  <p class="mute"><a href="#forgot">نسيت كلمة المرور؟</a></p></form>`);

V.forgot = () => guest(`<form class="card gform" id="fForgot"><h1>نسيت كلمة المرور</h1><p class="mute">اكتب بريدك، فيصلك رابط لتعيين كلمة مرور جديدة.</p>
  <label>البريد الجامعي<input type="email" name="email" required autocomplete="username"></label>
  <button class="btn primary big">أرسل الرابط</button><p class="mute"><a href="#login">العودة إلى الدخول</a></p></form>`);

V.recover = () => guest(`<form class="card gform" id="fRecover"><h1>كلمة مرور جديدة</h1>
  <label>كلمة المرور الجديدة<input type="password" name="p1" required minlength="8" autocomplete="new-password"></label>
  <label>أعد كتابتها<input type="password" name="p2" required autocomplete="new-password"></label>
  <p class="mute">ثمانية أحرف على الأقل، فيها حروف وأرقام.</p><button class="btn primary big">حفظ</button></form>`);

V.setup = () => guest(`<form class="card gform" id="fSetup"><h1>الإعداد الأول للمنصة</h1>
  <p class="mute">هذه الصفحة تعمل مرة واحدة فقط، لإنشاء حساب مدير المنصة. تحتاج «رمز الإعداد» الذي في ملف الخطوات.</p>
  <label>رمز الإعداد<input name="code" required autocomplete="off"></label>
  <label>اسمك كما يظهر<input name="name" required></label>
  <label>بريدك<input type="email" name="email" required autocomplete="username"></label>
  <label>كلمة المرور<input type="password" name="password" required minlength="10" autocomplete="new-password"></label>
  <label>أعد كتابتها<input type="password" name="password2" required autocomplete="new-password"></label>
  <p class="mute">عشرة أحرف على الأقل، فيها حروف وأرقام.</p><button class="btn primary big">إنشاء الحساب</button></form>`);

V.home = async () => {
  const d = await rpc('isnad_home'), L = d.items, late = L.filter(t => t.late).length, me = BOOT.me;
  const kind = t => t.approve_me ? 'ap' : t.inbox_me ? 'in' : 'do';
  let h = head('المطلوب منك', L.length ? cnt(L.length, 'عمل واحد', 'عملان', 'أعمال', 'عملًا') + '، مرتبة بالأقرب موعدًا.' : 'لا شيء عليك الآن.');
  if (late) h += `<div class="verdict bad"><b>عليك ${cnt(late, 'مهمة متأخرة واحدة', 'مهمتان متأخرتان', 'مهام متأخرة', 'مهمة متأخرة')}</b><span class="small">ابدأ بها، أو اذكر سبب التأخر من داخل المهمة.</span></div>`;
  else if (L[0] && L[0].due) h += `<div class="verdict ok"><b>لا شيء متأخر عليك</b><span class="small">أقرب موعد ${left(L[0].due)}</span></div>`;
  h += `<div class="tday">${L.slice(0, 5).map(t => { const k = kind(t); return `<article class="tcard${t.late ? ' lt' : ''}"><span class="chip ${k === 'ap' ? 'review' : t.late ? 'late' : 'assigned'}">${t.late ? 'متأخرة' : { do: 'مطلوب منك', ap: 'بانتظار اعتمادك', in: 'بانتظار توزيعك' }[k]}</span>
    <h3>${esc(t.title)}</h3><p class="mute">${t.unit ? esc(t.unit) + ' · ' : ''}${k === 'ap' && t.assignee ? 'سلّمها ' + esc(t.assignee) + ' · ' : ''}${t.due ? 'الموعد ' + fd(t.due) + ' — ' + left(t.due) : ''}</p>
    <a class="btn big ${k === 'ap' ? 'primary' : 'sec2'}" href="#task/${t.id}" aria-label="افتح المهمة: ${esc(t.title)}">${k === 'ap' ? 'راجع واعتمد' : k === 'in' ? 'وزّعها' : 'افتح المهمة'}</a></article>`; }).join('')}</div>`;
  if (L.length > 5) h += `<p><a class="btn" href="#tasks">عرض الكل في «مهامي» (${L.length})</a></p>`;
  if (!L.length) h += state('check', 'لا شيء مطلوب منك الآن', 'حين تُسند إليك مهمة تظهر هنا، ويصلك تنبيه.');
  if (me.can_assign) h += `<section class="card"><h2>ما أسندتُه لغيري</h2><div class="list">
    <a class="row" href="#tasks/sent">${ic('sent')}<b>مهام مفتوحة أسندتُها</b><small>${d.sent_open ? cnt(d.sent_open, 'مهمة واحدة', 'مهمتان', 'مهام', 'مهمة') : 'لا شيء'}${d.sent_late ? ' · منها ' + d.sent_late + ' متأخرة' : ''}</small></a>
    <a class="row" href="#new">${ic('plus')}<b>إسناد مهمة جديدة</b><small>لشخص أو لعدة أشخاص أو للجنة</small></a></div></section>`;
  if (d.units.length) h += `<section class="block"><h2 class="sec">لجاني ومجالسي</h2><div class="list">${d.units.map(u => `<a class="row" href="#unit/${u.id}">${ic('users')}<b>${esc(u.name)}</b><small>${u.chair_me ? 'أنت الرئيس' : 'الرئيس: ' + esc(u.chair)}</small></a>`).join('')}</div></section>`;
  return h;
};

V.tasks = async (tab) => {
  tab = ['mine', 'approve', 'sent', 'done'].includes(tab) ? tab : 'mine';
  const q = sessionStorage.getItem('isnad.q.' + tab) || '';
  const L = await rpc('isnad_tasks', { tab, q });
  const c = BOOT.counts;
  return head('مهامي', { mine: 'ما عليك تنفيذه أو توزيعه، المتأخر أولًا ثم الأقرب موعدًا.', approve: 'ما ينتظر اعتمادك.', sent: 'ما أسندتَه لغيرك ولم ينتهِ.', done: 'آخر ما انتهى.' }[tab],
      BOOT.me.can_assign ? `<a class="btn primary" href="#new">${ic('plus')}إسناد مهمة</a>` : '')
    + tabs([['tasks/mine', 'المطلوب مني', c.mine], ['tasks/approve', 'بانتظار اعتمادي', c.approve], ['tasks/sent', 'أسندتُها لغيري'], ['tasks/done', 'منتهية']], 'tasks/' + tab)
    + `<form class="filters" id="fQ" data-tab="${tab}"><label>بحث في العنوان<input type="search" name="q" value="${esc(q)}" placeholder="مثال: ملف مقرر"></label></form>`
    + (L.length ? `<div class="list">${L.map(t => row(t, ['sent', 'approve'].includes(tab) ? 'assignee' : 'creator')).join('')}</div>`
      : state('check', 'لا شيء هنا', { mine: 'لا مهام عليك الآن.', approve: 'لا شيء ينتظر اعتمادك.', sent: 'لم تُسند مهام مفتوحة.', done: 'لم تنتهِ مهام بعد.' }[tab]));
};

let OPTS = null;
V.new = async () => {
  if (!BOOT.me.can_assign) return state('lock', 'ليست لديك صلاحية الإسناد');
  OPTS = await rpc('isnad_assign_options');
  const o = OPTS;
  return head('إسناد مهمة', 'اكتب المطلوب بوضوح، واختر من يصله وموعده. يصل المنفّذ تنبيه في المنصة وبالبريد.')
  + `<form class="card f" id="nf">
  <label class="wide">عنوان المهمة<input name="title" required maxlength="200" placeholder="مثال: تحديث توصيف مقرر أصول الفقه ٢"></label>
  <label class="wide">المطلوب بالتفصيل (يظهر للمنفّذ أول شيء)<textarea name="details" rows="4" maxlength="5000" placeholder="ما الذي يُسلَّم؟ وبأي صيغة؟"></textarea></label>
  <label>نوع المهمة<select name="type" id="nP">${Object.entries(TY).map(([k, l]) => `<option value="${k}">${l}</option>`).join('')}</select></label>
  <label>الموعد<input type="date" name="due_date" id="nD" required min="${iso(today())}"><small class="mute" id="nDh"></small></label>
  <div class="wide w65" id="nW" hidden role="note"></div>
  <fieldset class="wide g65"><legend>تُوجَّه إلى</legend>
    <label class="ck65"><input type="radio" name="target" value="people" checked><span>شخص أو أكثر</span></label>
    ${o.units.length ? `<label class="ck65"><input type="radio" name="target" value="unit"><span>لجنة أو مجلس (يوزّعها رئيسها)</span></label>` : ''}
    <div id="tPeople"><input type="search" id="pq" placeholder="ابحث بالاسم" aria-label="ابحث بالاسم">
      <p class="a65">${o.my_dep.length ? `<button type="button" class="btn alt" data-dep>أعضاء قسمي</button>` : ''}<button type="button" class="btn alt" data-none>إلغاء التحديد</button> <span class="mute" aria-live="polite">محدَّد: <b id="pc">0</b></span></p>
      <div class="l65">${o.people.map(p => `<label class="ck65" data-n="${esc(p.name)}"><input type="checkbox" name="assignees" value="${p.id}"><span>${esc(p.name)} <small class="mute">${esc(p.title)}</small></span></label>`).join('') || '<p class="mute">لا يوجد من تُسند إليه.</p>'}</div></div>
    ${o.units.length ? `<div id="tUnit" hidden><label>اللجنة أو المجلس<select name="unit_id"><option value="">اختر</option>${o.units.map(u => `<option value="${u.id}"${u.has_chair ? '' : ' disabled'}>${esc(u.name)}${u.has_chair ? '' : ' (بلا رئيس)'}</option>`).join('')}</select></label></div>` : ''}
  </fieldset>
  <label>المعتمِد الأول (اختياري)<select name="ap1"><option value="">تلقائي: رئيس قسم المنفّذ</option>${o.approvers.map(a => `<option value="${a.id}">${esc(a.name)}</option>`).join('')}</select></label>
  <label>معتمِد ثانٍ (اختياري)<select name="ap2"><option value="">لا يوجد</option>${o.approvers.map(a => `<option value="${a.id}">${esc(a.name)}</option>`).join('')}</select></label>
  <label>السرية<select name="confidentiality"><option value="normal">عادية: يراها أطرافها ومن يشرف عليهم</option><option value="secret">سرية: يراها أطرافها فقط</option></select></label>
  <label>طريقة التسليم (اختياري)<input name="delivery_method" maxlength="160" placeholder="مثال: ملف PDF مرفق هنا"></label>
  <label>رابط التسليم (اختياري)<input name="delivery_link" type="url" pattern="https://.+" placeholder="https://"></label>
  <label class="wide">مرفقات للمنفّذ (اختياري، حتى 20 م.ب للملف)<input type="file" name="files" multiple accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.jpg,.jpeg,.png,.zip"></label>
  <div class="wide"><button class="btn primary big" type="submit">${ic('sent')}إسناد</button></div></form>`;
};

V.task = async (id) => {
  const t = await rpc('isnad_task', { tid: +id }), A = t.actions, me = BOOT.me.id;
  const has = k => A.includes(k);
  let startHint = '';
  if (t.mine && ['assigned', 'doing', 'returned'].includes(t.status) && t.due) {
    const need = DUR[t.type] || 10, l = work(today(), pd(t.due));
    if (l < need) startHint = `<p class="warnbox">الوقت المتبقي (${l} يوم عمل) أقل من المعتاد لهذا النوع (${need} يوم عمل). ابدأ اليوم، واطلب تمديدًا ممن أسندها إن احتجت.</p>`;
  }
  const form = (act, inner, cls, conf) => `<form class="${cls || ''}" data-act="${act}" data-id="${t.id}"${conf ? ` data-confirm="${esc(conf)}"` : ''}>${inner}</form>`;
  let h = head(esc(t.title), `${TY[t.type] || ''}${t.unit ? ' · ' + esc(t.unit) : ''} · رقم ${t.id}`, `<a class="btn alt" href="#tasks">رجوع</a>`);
  h += `<section class="req69"><h3>${t.mine ? 'المطلوب منك' : 'المطلوب'}</h3>${t.details ? `<p class="pre">${esc(t.details)}</p>` : '<p class="mute">لم يكتب من أسندها تفاصيل. العنوان هو المطلوب.</p>'}
    ${t.delivery_method ? `<p><b>طريقة التسليم:</b> ${esc(t.delivery_method)}</p>` : ''}${t.delivery_link ? `<p><a href="${esc(t.delivery_link)}" target="_blank" rel="noopener">رابط التسليم</a></p>` : ''}</section>`;
  h += `<div class="chips" style="justify-content:flex-start">${chip(t)}</div>${t.due ? `<p class="ddue${t.late ? ' lt' : ''}">الموعد ${fd(t.due, true)} — ${left(t.due)}</p>` : ''}${startHint}`;
  if (has('late_reason')) h += `<section class="card cw65"><h3>لماذا تأخرت؟</h3><p class="mute">اختيار واحد، ويصل من أسند المهمة. لا يغيّر الموعد ولا يوقف التذكير.</p>
    <div class="a65">${Object.entries(LATE).map(([k, l]) => `<button type="button" class="btn${t.late_reason === k ? ' on' : ''}" data-reason="${k}" data-id="${t.id}" aria-pressed="${t.late_reason === k}">${l}</button>`).join('')}</div></section>`;
  else if (t.late_reason && !t.mine) h += `<p class="warnbox">سبب التأخر كما ذكره المنفّذ: <b>${LATE[t.late_reason]}</b></p>`;
  if (has('approve')) h += `<section class="apv69"><h3>ما سُلّم</h3><p>سلّمها ${esc(t.assignee || '')} في ${fdt(t.submitted_at)}.</p>${t.files.length ? '<p>الملفات أدناه في «المرفقات».</p>' : `<p class="mute">لم يُرفق ملف.${t.delivery_method ? ' طريقة التسليم المحددة: ' + esc(t.delivery_method) : ''}</p>`}</section>`;
  let acts = '';
  if (has('distribute')) acts += form('distribute', `<label>وزّعها على<select name="assignee_id" required><option value="">اختر عضوًا</option>${t.members.map(m => `<option value="${m.id}">${esc(m.name)}</option>`).join('')}</select></label><label class="wide">ملاحظة للعضو (اختياري)<input name="note" maxlength="500"></label><div><button class="btn primary">وزّع</button></div>`, 'f');
  if (has('start')) acts += form('start', '<button class="btn">بدأت العمل</button>');
  if (has('submit')) acts += form('submit', `<label class="wide">ملاحظة مع التسليم (اختياري)<input name="note" maxlength="1000"></label><div><button class="btn primary big">${ic('check')}سلّم المهمة</button></div>`, 'f', t.files.some(f => f.mine) || t.delivery_link ? '' : 'لم ترفق ملفًا. اضغط مرة أخرى إن كنت سلّمت بالطريقة المحددة.');
  if (has('withdraw')) acts += form('withdraw', '<button class="btn">اسحب التسليم لأعدّله</button>');
  if (has('approve')) acts += `<form class="f" data-id="${t.id}" data-approve><label class="wide">ملاحظة (مطلوبة للإعادة)<textarea name="note" rows="2" maxlength="2000"></textarea></label><div class="a65"><button class="btn primary" name="act" value="approve">${ic('check')}اعتمد</button><button class="btn" name="act" value="return">${ic('retry')}أعِدها للتعديل</button></div></form>`;
  if (has('remind')) acts += form('remind', `<button class="btn"${t.reminded_today ? ' disabled' : ''}>${t.reminded_today ? 'ذُكّر اليوم' : 'ذكّر المنفّذ'}</button>`);
  if (has('archive')) acts += form('archive', '<button class="btn alt">أرشفها</button>');
  if (acts) h += `<section class="card acts">${acts}</section>`;
  h += `<section class="card"><h3>المرفقات</h3>${t.files.length ? `<div class="list">${t.files.map(f => `<div class="row">${ic('files')}<b><a href="#" data-dl="${esc(f.path)}" data-name="${esc(f.name)}">${esc(f.name)}</a></b><small>${size(f.size)} · ${esc(f.by)} · ${fdt(f.at)}</small>
      ${f.mine && t.can_upload ? `<form data-delfile="${f.id}" data-confirm="سيُحذف الملف. اضغط مرة أخرى للتأكيد."><button class="btn sm alt">حذف</button></form>` : ''}</div>`).join('')}</div>` : '<p class="mute">لا مرفقات.</p>'}
    ${t.can_upload ? `<form class="upl" data-upload="${t.id}"><label class="uplbtn">${ic('files')}<span>أرفق ملفًا (حتى 20 م.ب)</span><input type="file" name="files" multiple required accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.jpg,.jpeg,.png,.zip"></label><button class="btn">رفع</button></form>` : ''}</section>`;
  h += `<section class="card"><h3>تفاصيل المهمة</h3><dl><dt>من أسندها</dt><dd>${esc(t.creator)}</dd><dt>المنفّذ</dt><dd>${esc(t.assignee || (t.unit ? 'بانتظار توزيع رئيس ' + t.unit : '—'))}</dd>
    <dt>مسار الاعتماد</dt><dd><span class="steps">${t.approvers.map(a => `<span class="${t.status === 'review' && a.step === t.step ? 'on' : (t.status === 'review' && a.step < t.step) || t.status === 'approved' ? 'done' : ''}">${esc(a.name)}</span>`).join('')}</span></dd><dt>أُنشئت</dt><dd>${fdt(t.created_at)}</dd></dl></section>`;
  h += `<section class="card"><h3>سجل المهمة</h3><div class="log">${t.logs.map(l => `<div>${esc(l.who)}: ${ACT[l.action] || esc(l.action)}${l.note ? ' — ' + esc(l.action === 'late_reason' ? LATE[l.note] || l.note : l.note) : ''} <small>· ${fdt(l.at)}</small></div>`).join('')}</div>
    ${form('comment', '<label class="wide">أضف ملاحظة يراها أطراف المهمة<input name="note" maxlength="1000" required></label><div><button class="btn alt">أضف</button></div>', 'f')}</section>`;
  if (has('cancel')) h += `<section class="more69"><h3>إجراءات أخرى</h3>${form('cancel', '<label class="wide">سبب الإلغاء<input name="note" required maxlength="500"></label><div><button class="btn danger69">إلغاء المهمة</button></div>', 'f', 'ستُلغى المهمة ويُبلَّغ المنفّذ. اضغط مرة أخرى للتأكيد.')}</section>`;
  return h;
};
const size = b => { const k = b / 1024; return k > 1024 ? (k / 1024).toFixed(1) + ' م.ب' : Math.max(1, Math.round(k)) + ' ك.ب'; };

V.units = async () => {
  const L = await rpc('isnad_units'), all = BOOT.me.is_dean || BOOT.me.is_admin;
  return head(all ? 'المجالس واللجان' : 'لجاني ومجالسي', 'ما أنت عضو فيه أو رئيسه، ومهامه المفتوحة.')
    + (L.length ? `<div class="list">${L.map(u => `<a class="row" href="#unit/${u.id}">${ic(u.kind === 'council' ? 'gavel' : 'users')}<b>${esc(u.name)}</b><span class="chips"><span class="chip">${KIND[u.kind]}</span>${u.chair_me ? '<span class="chip assigned">أنت الرئيس</span>' : u.member ? '<span class="chip">عضو</span>' : ''}</span><small>الرئيس: ${u.has_chair ? esc(u.chair) : 'لم يُحدَّد'}</small></a>`).join('')}</div>`
      : state('users', 'لست عضوًا في لجنة بعد', 'يضيفك مدير المنصة إلى لجانك.'));
};
V.unit = async (id) => {
  const u = await rpc('isnad_unit', { uid_: +id });
  return head(esc(u.name), `${KIND[u.kind]}${u.department ? ' · ' + esc(u.department) : ''}${u.supervisor ? ' · يشرف عليها ' + esc(u.supervisor) : ''}`)
    + `<section class="card"><h2>الأعضاء</h2><div class="list"><div class="row">${ic('user')}<b>${u.has_chair ? esc(u.chair) : 'لم يُحدَّد'}</b><span class="chips"><span class="chip assigned">الرئيس</span></span></div>${u.members.map(m => `<div class="row">${ic('user')}<b>${esc(m.name)}</b><span class="chips"><span class="chip">${ROLE[m.role]}</span></span></div>`).join('')}</div></section>
    <section class="card"><h2>مهام اللجنة المفتوحة</h2>${u.tasks.length ? `<div class="list">${u.tasks.map(t => row(t, 'assignee')).join('')}</div>` : '<p class="mute">لا مهام مفتوحة.</p>'}</section>`;
};

V.notif = async () => {
  const L = await rpc('isnad_notifications');
  return head('التنبيهات', 'ما وصلك من المنصة. المهم منها يصلك بالبريد أيضًا.', L.some(n => !n.read) ? '<button class="btn alt" data-readall>علّم الكل مقروءًا</button>' : '')
    + (L.length ? `<div class="list">${L.map(n => `<a class="row${n.read ? '' : ' unread'}" href="#task/${n.task_id}" data-nid="${n.id}">${ic('bell')}<b>${esc(n.text)}: ${esc(n.title || '')}</b>${n.read ? '' : '<span class="chips"><span class="chip assigned">جديد</span></span>'}<small>${n.note ? esc(n.kind === 'late_reason' ? LATE[n.note] || n.note : n.note).slice(0, 140) + ' · ' : ''}${fdt(n.at)}</small></a>`).join('')}</div>` : state('bell', 'لا تنبيهات'));
};

V.forms = async () => {
  const F = window.ISNAD_FORMS || [], G = window.ISNAD_GUIDES || [];
  return head('النماذج والأدلة', 'نماذج الكلية المعتمدة بصيغة PDF، والأدلة المرجعية.')
    + `<section class="card"><h2>النماذج</h2><div class="list">${F.map(f => `<a class="row" href="#" data-sf="forms/${f.code}.pdf">${ic('files')}<b>${esc(f.title)}</b><span class="chips"><span class="chip"><bdi>${f.code}</bdi></span></span><small>${esc(f.owner)}</small></a>`).join('')}</div></section>
    <section class="card"><h2>الأدلة</h2><div class="list">${G.map(g => `<a class="row" href="#" data-sf="docs/${g.file}">${ic('note')}<b>${esc(g.title)}</b><small>PDF</small></a>`).join('')}</div></section>`;
};

V.profile = async () => {
  const m = BOOT.me;
  return head(esc(m.name), esc((m.job_title || POS[m.position] || '') + (m.department ? ' · ' + m.department : '')))
    + `<section class="card"><dl><dt>البريد</dt><dd><bdi>${esc(m.email)}</bdi></dd><dt>صلاحياتي</dt><dd>${[m.can_assign && 'إسناد المهام', m.can_approve && 'الاعتماد', m.is_admin && 'إدارة المنصة'].filter(Boolean).join('، ') || 'تنفيذ المهام المسندة إليّ'}</dd></dl></section>
    <section class="card"><div class="list"><a class="row" href="#password">${ic('lockkey')}<b>تغيير كلمة المرور</b></a><a class="row" href="#forms">${ic('files')}<b>النماذج والأدلة</b></a>
    ${m.is_admin ? `<a class="row" href="#admin/users">${ic('lock')}<b>إدارة المنصة</b><small>المستخدمون واللجان والأقسام</small></a>` : ''}
    <button class="row rowbtn" type="button" data-logout>${ic('out')}<b>تسجيل الخروج</b></button></div></section>`;
};
V.password = async () => head('تغيير كلمة المرور', BOOT.me.must_change ? 'هذه كلمة مرور مؤقتة، فغيّرها قبل أن تبدأ.' : 'ثمانية أحرف على الأقل، فيها حروف وأرقام. لا تشاركها مع أحد.')
  + `<form class="card f narrow" id="fPw"><label>كلمة المرور الجديدة<input type="password" name="p1" required minlength="8" autocomplete="new-password"></label><label>أعد كتابتها<input type="password" name="p2" required autocomplete="new-password"></label><div><button class="btn primary">حفظ</button></div></form>`;

/* ===== لوحة المدير ===== */
const anav = cur => tabs([['admin/users', 'المستخدمون'], ['admin/units', 'اللجان والمجالس'], ['admin/deps', 'الأقسام'], ['admin/audit', 'سجل الإجراءات']], cur);
let TEMP = null;
V['admin/users'] = async () => {
  const q = sessionStorage.getItem('isnad.aq') || '', L = await rpc('isnad_admin_users', { q });
  const demo = L.some(u => u.is_demo);
  return head('إدارة المنصة', 'أضف المستخدمين وحدّد مناصبهم وصلاحياتهم.', `<a class="btn primary" href="#admin/user/new">${ic('plus')}مستخدم جديد</a>`) + anav('admin/users')
    + `<form class="filters" id="fAQ"><label>بحث بالاسم أو البريد<input type="search" name="q" value="${esc(q)}"></label></form>`
    + `<div class="list">${L.map(u => `<a class="row" href="#admin/user/${u.id}">${ic('user')}<b>${esc(u.name)}</b><span class="chips">${u.is_active ? '' : '<span class="chip late">موقوف</span>'}${u.is_admin ? '<span class="chip assigned">مدير المنصة</span>' : ''}${u.can_assign ? '<span class="chip">يُسند</span>' : ''}${u.can_approve ? '<span class="chip">يعتمد</span>' : ''}${u.is_demo ? '<span class="chip">عرض</span>' : ''}</span>
      <small>${POS[u.position] || ''}${u.department ? ' · ' + esc(u.department) : ''} · <bdi>${esc(u.email)}</bdi></small></a>`).join('')}</div>
    <section class="card"><h2>بيانات العرض</h2><p class="mute">حسابات بأسماء وهمية للتجربة فقط: 10 أشخاص، وقسمان، و5 لجان، و6 مهام. لا تستعملها مع البيانات الحقيقية.</p>
      ${demo ? `<button class="btn" data-demo="clear" data-confirm="ستُحذف حسابات العرض ومهامها. اضغط مرة أخرى للتأكيد.">احذف بيانات العرض</button>` : `<button class="btn" data-demo="seed">أنشئ بيانات العرض</button>`}<div id="demoOut"></div></section>`;
};
V['admin/user'] = async (id) => {
  const deps = (await rpc('isnad_admin_deps')).deps, isNew = id === 'new';
  const u = isNew ? { is_active: true, position: 'faculty' } : (await rpc('isnad_admin_users', { q: null })).find(x => x.id === id);
  if (!u) return state('user', 'المستخدم غير موجود');
  const sel = (n, o, v) => `<select name="${n}">${o.map(([k, l]) => `<option value="${k}"${String(v ?? '') === String(k) ? ' selected' : ''}>${l}</option>`).join('')}</select>`;
  const ck = (n, l, v) => `<label class="ck65"><input type="checkbox" name="${n}"${v ? ' checked' : ''}><span>${l}</span></label>`;
  const tmp = TEMP && TEMP.id === id ? TEMP.pw : null; if (tmp) TEMP = null;
  return head(isNew ? 'مستخدم جديد' : esc(u.name), isNew ? 'تُنشأ له كلمة مرور مؤقتة تعطيها له، ويغيّرها عند أول دخول.' : 'عدّل البيانات والصلاحيات.', `<a class="btn alt" href="#admin/users">رجوع</a>`) + anav('admin/users')
    + (tmp ? `<div class="flash ok" role="status"><p><b>كلمة المرور المؤقتة:</b> <bdi class="mono">${esc(tmp)}</bdi></p><p>أعطها له بنفسك، فلن تظهر مرة أخرى. سيُطلب منه تغييرها عند أول دخول.</p></div>` : '')
    + `<form class="card f" id="fUser" data-id="${isNew ? '' : u.id}">
    <label>الاسم كما يظهر<input name="name" value="${esc(u.name)}" required maxlength="120" placeholder="مثال: د. أحمد التجريبي"></label>
    <label>البريد<input name="email" type="email" value="${esc(u.email)}" required maxlength="160"${isNew ? '' : ' readonly'}></label>
    <label>المنصب${sel('position', Object.entries(POS), u.position)}</label>
    <label>المسمى (اختياري)<input name="job_title" value="${esc(u.job_title)}" maxlength="120" placeholder="مثال: وكيل الكلية للجودة"></label>
    <label>القسم${sel('department_id', [['', 'بلا قسم'], ...deps.map(d => [d.id, esc(d.name)])], u.department_id)}</label>
    <label>الجنس (لا يظهر في الواجهة)${sel('gender', [['', '—'], ['M', 'ذكر'], ['F', 'أنثى']], u.gender)}</label>
    <fieldset class="wide g65"><legend>الصلاحيات</legend>
      ${ck('can_assign', 'يُسند مهامًا إلى أي شخص <small class="mute">(رؤساء اللجان والأقسام يُسندون إلى أعضائهم دون هذه الصلاحية)</small>', u.can_assign)}
      ${ck('can_approve', 'يظهر في قائمة المعتمدين', u.can_approve)}
      ${ck('is_admin', 'مدير المنصة: يضيف المستخدمين واللجان ويعدّلها', u.is_admin)}
      ${isNew ? '' : ck('is_active', 'الحساب مفعّل <small class="mute">(إلغاء التحديد يوقفه دون حذف سجله)</small>', u.is_active)}</fieldset>
    <div class="wide"><button class="btn primary">حفظ</button></div></form>`
    + (isNew ? '' : `<section class="card"><h2>كلمة المرور</h2><p class="mute">إذا نسي كلمة المرور ولم يصله بريد الاستعادة، عيّن له كلمة مؤقتة.</p><button class="btn" data-reset="${u.id}" data-confirm="ستُستبدل كلمة مروره بكلمة مؤقتة. اضغط مرة أخرى للتأكيد.">عيّن كلمة مرور مؤقتة</button></section>`);
};
V['admin/units'] = async () => {
  const L = await rpc('isnad_admin_units');
  return head('إدارة المنصة', 'المجالس واللجان والوحدات، ورؤساؤها وأعضاؤها.', `<a class="btn primary" href="#admin/unit/new">${ic('plus')}لجنة أو مجلس</a>`) + anav('admin/units')
    + `<div class="list">${L.map(u => `<a class="row" href="#admin/unit/${u.id}">${ic(u.kind === 'council' ? 'gavel' : 'users')}<b>${esc(u.name)}</b><span class="chips"><span class="chip">${KIND[u.kind]}</span>${u.chair ? '' : '<span class="chip late">بلا رئيس</span>'}${u.is_active ? '' : '<span class="chip">موقوفة</span>'}</span><small>الرئيس: ${esc(u.chair || 'لم يُحدَّد')} · ${u.members} عضو${u.department ? ' · ' + esc(u.department) : ''}</small></a>`).join('') || '<p class="mute">لا لجان بعد.</p>'}</div>`;
};
V['admin/unit'] = async (id) => {
  const D = await rpc('isnad_admin_deps'), isNew = id === 'new';
  const u = isNew ? { kind: 'committee', is_active: true, members: [] } : await rpc('isnad_admin_unit', { uid_: +id });
  const users = D.users, opt = (L, v, none) => `<option value="">${none}</option>` + L.map(x => `<option value="${x.id}"${String(v ?? '') === String(x.id) ? ' selected' : ''}>${esc(x.name)}</option>`).join('');
  return head(isNew ? 'لجنة أو مجلس جديد' : esc(u.name), '', `<a class="btn alt" href="#admin/units">رجوع</a>`) + anav('admin/units')
    + `<form class="card f" id="fUnit" data-id="${isNew ? '' : u.id}">
    <label class="wide">الاسم<input name="name" value="${esc(u.name)}" required maxlength="160"></label>
    <label>النوع<select name="kind">${Object.entries(KIND).map(([k, l]) => `<option value="${k}"${u.kind === k ? ' selected' : ''}>${l}</option>`).join('')}</select></label>
    <label>القسم (للجان الأقسام)<select name="department_id">${opt(D.deps, u.department_id, 'على مستوى الكلية')}</select></label>
    <label>الرئيس<select name="chair_id">${opt(users, u.chair_id, 'لم يُحدَّد')}</select></label>
    <label>الوكيل المشرف (اختياري)<select name="supervisor_id">${opt(users, u.supervisor_id, 'لا يوجد')}</select></label>
    <label class="ck65 wide"><input type="checkbox" name="is_active"${u.is_active ? ' checked' : ''}><span>فعّالة</span></label>
    <div class="wide"><button class="btn primary">حفظ</button></div></form>`
    + (isNew ? '' : `<section class="card"><h2>الأعضاء (${u.members.length})</h2><div class="list">${u.members.map(m => `<div class="row">${ic('user')}<b>${esc(m.name)}</b><span class="chips"><span class="chip">${ROLE[m.role]}</span></span><form data-mrem="${m.user_id}" data-unit="${u.id}" data-confirm="سيُزال من اللجنة. اضغط مرة أخرى للتأكيد."><button class="btn sm alt">إزالة</button></form></div>`).join('')}</div>
      <form class="f" id="fMem" data-unit="${u.id}"><label>أضف عضوًا<select name="user_id" required><option value="">اختر</option>${users.filter(x => !u.members.some(m => m.user_id === x.id)).map(x => `<option value="${x.id}">${esc(x.name)}</option>`).join('')}</select></label>
      <label>الصفة<select name="role">${Object.entries(ROLE).map(([k, l]) => `<option value="${k}">${l}</option>`).join('')}</select></label><div><button class="btn">إضافة</button></div></form></section>`);
};
V['admin/deps'] = async () => {
  const D = await rpc('isnad_admin_deps'), opt = v => `<option value="">لم يُحدَّد</option>` + D.users.map(x => `<option value="${x.id}"${v === x.id ? ' selected' : ''}>${esc(x.name)}</option>`).join('');
  return head('إدارة المنصة', 'الأقسام العلمية ورؤساؤها. رئيس القسم يُسند إلى أعضاء قسمه، ويعتمد أعمالهم افتراضيًا.') + anav('admin/deps')
    + D.deps.map(d => `<form class="card f fDep" data-id="${d.id}"><label>اسم القسم<input name="name" value="${esc(d.name)}" required></label><label>رئيس القسم<select name="head_id">${opt(d.head_id)}</select></label><div><button class="btn">حفظ</button></div></form>`).join('')
    + `<form class="card f fDep" data-id=""><h2 class="wide">قسم جديد</h2><label>اسم القسم<input name="name" required></label><label>رئيس القسم<select name="head_id">${opt(null)}</select></label><div><button class="btn primary">إضافة</button></div></form>`;
};
V['admin/audit'] = async () => {
  const L = await rpc('isnad_admin_audit');
  return head('إدارة المنصة', 'آخر 300 إجراء إداري.') + anav('admin/audit')
    + `<div class="tw"><table class="stack"><thead><tr><th>الوقت</th><th>من</th><th>الإجراء</th><th>على</th><th>تفاصيل</th></tr></thead><tbody>${L.map(l => `<tr><td>${fdt(l.at)}</td><td>${esc(l.who)}</td><td>${esc(l.action)}</td><td><bdi>${esc(l.target)}</bdi></td><td>${esc(l.details)}</td></tr>`).join('')}</tbody></table></div>`;
};

/* ================= التوجيه ================= */
let BUSY = 0;
async function loadBoot() { BOOT = await rpc('isnad_boot'); return BOOT; }
async function route() {
  const my = ++BUSY;
  const h = location.hash.slice(1), [p, a] = h.split(/\/(.*)/s);
  const page = h.startsWith('admin/') ? (h.split('/').length > 2 ? 'admin/' + h.split('/')[1] : h) : p || 'home';
  const arg = h.startsWith('admin/') ? h.split('/')[2] : a;
  try {
    if (RECOVERY) { document.body.className = 'guest'; document.body.innerHTML = V.recover(); return done(); }
    const { data: { session } } = await sb.auth.getSession();
    if (!session) {
      const b = await rpc('isnad_boot').catch(() => ({ setup: false }));
      document.body.className = 'guest';
      document.body.innerHTML = (page === 'setup' || b.setup) && page !== 'forgot' ? (b.setup ? V.setup() : V.login()) : page === 'forgot' ? V.forgot() : V.login();
      return done();
    }
    await loadBoot();
    if (!BOOT.profile || BOOT.active === false) {
      document.body.className = 'guest';
      document.body.innerHTML = guest(`<div class="card gform"><h1>${BOOT.profile ? 'الحساب موقوف' : 'الحساب غير مضاف إلى إسناد'}</h1><p class="mute">راجع مدير المنصة.</p><button class="btn" data-logout>تسجيل الخروج</button></div>`);
      return done();
    }
    if (BOOT.me.must_change && page !== 'password') { location.replace('#password'); return; }
    if (page.startsWith('admin') && !BOOT.me.is_admin) throw new Error('هذه الصفحة لمدير المنصة.');
    const v = V[page];
    if (!v || ['login', 'forgot', 'setup', 'recover'].includes(page)) { location.replace('#home'); return; }
    const html = await v(arg);
    if (my !== BUSY) return;
    document.body.className = '';
    document.body.innerHTML = shell(html);
  } catch (e) {
    if (my !== BUSY) return;
    if (/NOAUTH|JWT/i.test(e.message || '')) { await sb.auth.signOut(); flash('انتهت الجلسة. ادخل مرة أخرى.', 1); return route(); }
    ERR = errText(e);
    if (BOOT && BOOT.me) document.body.innerHTML = shell(state('warn', 'تعذّر فتح الصفحة', ''));
    else document.body.innerHTML = guest('');
  }
  done();
  function done() { FLASH = null; ERR = null; const m = $('#main h1, .gbox h1'); if (m) { m.tabIndex = -1; } window.scrollTo(0, 0); afterRender(); }
}

function afterRender() {
  const nf = $('#nf'); if (!nf) return;
  const sync = () => { const v = ($('input[name=target]:checked') || {}).value; $('#tPeople').hidden = v === 'unit'; if ($('#tUnit')) $('#tUnit').hidden = v !== 'unit'; };
  $$('input[name=target]').forEach(r => r.addEventListener('change', sync)); sync();
  const c = () => { $('#pc').textContent = $$('#tPeople input:checked').length; };
  nf.addEventListener('change', c); c();
  $('#pq').addEventListener('input', e => { const s = e.target.value.trim(); $$('#tPeople .ck65').forEach(l => l.hidden = !!s && !l.dataset.n.includes(s)); });
  const P = $('#nP'), D = $('#nD'), H = $('#nDh'), W = $('#nW');
  const upd = () => {
    const need = DUR[P.value] || 10; H.textContent = 'المدة المقترحة لهذا النوع: ' + need + ' يوم عمل'; W.hidden = true;
    if (!D.value) return; const n = work(today(), pd(D.value)); if (n >= need) return;
    W.innerHTML = `<p><b>الموعد أقصر من المدة المقترحة.</b> الموعد بعد ${n} يوم عمل، والمقترح ${need}. هذا تنبيه فقط.</p><p><button type="button" class="btn sm" data-sug="${iso(addWork(today(), need))}">اجعل الموعد المقترح</button></p>`; W.hidden = false;
  };
  P.addEventListener('change', upd); D.addEventListener('input', upd); D.addEventListener('change', upd); upd();
}

/* ================= الأحداث ================= */
function armed(el) {
  const msg = el.dataset.confirm; if (!msg) return true;
  if (el.dataset.armed === '1') { el.dataset.armed = ''; return true; }
  el.dataset.armed = '1';
  let p = el.querySelector('.armmsg') || el.parentElement.querySelector('.armmsg');
  if (!p) { p = document.createElement('p'); p.className = 'armmsg warnbox'; p.setAttribute('role', 'alert'); el.tagName === 'FORM' ? el.prepend(p) : el.after(p); }
  p.textContent = msg; setTimeout(() => { el.dataset.armed = ''; p.remove(); }, 8000);
  return false;
}
const lock = (f, on) => $$('button', f.tagName === 'FORM' ? f : f.parentElement).forEach(b => b.disabled = on);
async function upload(tid, files) {
  const me = BOOT.me.id;
  for (const f of files) {
    if (f.size > 20 * 1024 * 1024) throw new Error('حجم الملف «' + f.name + '» أكبر من 20 م.ب');
    const ext = (f.name.match(/\.[A-Za-z0-9]{1,6}$/) || [''])[0].toLowerCase();
    const path = `${tid}/${me}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}${ext}`;
    const { error } = await sb.storage.from('isnad-files').upload(path, f, { contentType: f.type || 'application/octet-stream', upsert: false });
    if (error) throw new Error('تعذّر رفع «' + f.name + '»');
    await rpc('isnad_file_add', { tid, fname: f.name, fpath: path, fsize: f.size, fmime: f.type || null });
  }
}

document.addEventListener('submit', async e => {
  const f = e.target; e.preventDefault();
  if (!armed(f)) return;
  const fd_ = new FormData(f), v = k => (fd_.get(k) || '').toString().trim();
  lock(f, true);
  try {
    if (f.id === 'fLogin') {
      const { error } = await sb.auth.signInWithPassword({ email: v('email'), password: fd_.get('password') });
      if (error) throw new Error(/Invalid login/i.test(error.message) ? 'البريد أو كلمة المرور غير صحيحة.' : /rate/i.test(error.message) ? 'محاولات كثيرة. حاول بعد قليل.' : error.message);
      return go('#home');
    }
    if (f.id === 'fForgot') {
      await sb.auth.resetPasswordForEmail(v('email'), { redirectTo: location.origin + location.pathname });
      flash('إن كان البريد مسجلًا فسيصله رابط لتعيين كلمة المرور.'); return go('#login');
    }
    if (f.id === 'fRecover' || f.id === 'fPw') {
      const p1 = fd_.get('p1'), p2 = fd_.get('p2');
      if (p1 !== p2) throw new Error('التأكيد لا يطابق كلمة المرور الجديدة.');
      if (p1.length < 8 || !/\d/.test(p1) || !/[A-Za-z\u0600-\u06FF]/.test(p1)) throw new Error('ثمانية أحرف على الأقل، فيها حروف وأرقام.');
      const { error } = await sb.auth.updateUser({ password: p1 });
      if (error) throw new Error(/different|same/i.test(error.message) ? 'اختر كلمة مرور غير السابقة.' : error.message);
      await rpc('isnad_password_changed').catch(() => {});
      RECOVERY = false; flash('غُيّرت كلمة المرور'); return go('#home');
    }
    if (f.id === 'fSetup') {
      if (fd_.get('password') !== fd_.get('password2')) throw new Error('التأكيد لا يطابق كلمة المرور.');
      await fn('setup', { code: v('code'), name: v('name'), email: v('email'), password: fd_.get('password') });
      const { error } = await sb.auth.signInWithPassword({ email: v('email'), password: fd_.get('password') });
      if (error) throw error;
      flash('أُنشئ حساب المدير. أضف المستخدمين والأقسام واللجان من هنا.'); return go('#admin/users');
    }
    if (f.id === 'fQ') { sessionStorage.setItem('isnad.q.' + f.dataset.tab, v('q')); return route(); }
    if (f.id === 'fAQ') { sessionStorage.setItem('isnad.aq', v('q')); return route(); }
    if (f.id === 'nf') {
      const target = v('target');
      const d = { title: v('title'), details: v('details'), type: v('type'), due_date: v('due_date'), confidentiality: v('confidentiality'),
        delivery_method: v('delivery_method'), delivery_link: v('delivery_link'), approvers: [v('ap1'), v('ap2')].filter(Boolean),
        assignees: target === 'unit' ? [] : fd_.getAll('assignees'), unit_id: target === 'unit' ? v('unit_id') : '' };
      if (target !== 'unit' && !d.assignees.length) throw new Error('اختر شخصًا واحدًا على الأقل.');
      if (target === 'unit' && !d.unit_id) throw new Error('اختر اللجنة.');
      const files = fd_.getAll('files').filter(x => x && x.size);
      const r = await rpc('isnad_task_create', { d });
      if (files.length) for (const id of r.ids) await upload(id, files);
      flash(r.msg); return go('#tasks/sent');
    }
    if (f.dataset.upload) { await upload(+f.dataset.upload, fd_.getAll('files').filter(x => x && x.size)); flash('أُرفق الملف'); return route(); }
    if (f.dataset.delfile) { const r = await rpc('isnad_file_del', { fid: +f.dataset.delfile }); await sb.storage.from('isnad-files').remove([r.path]); flash(r.msg); return route(); }
    if (f.dataset.act || f.hasAttribute('data-approve')) {
      const act = f.dataset.act || (e.submitter && e.submitter.value) || 'approve';
      const r = await rpc('isnad_task_act', { tid: +f.dataset.id, act, note: v('note') || null, extra: { assignee_id: v('assignee_id') || null } });
      flash(r.msg);
      if (act === 'approve') { const n = await rpc('isnad_tasks', { tab: 'approve' }); if (n.length) return go('#task/' + n[0].id); return go('#tasks/approve'); }
      return route();
    }
    if (f.id === 'fUser') {
      const p = { name: v('name'), email: v('email'), position: v('position'), job_title: v('job_title'), department_id: v('department_id'), gender: v('gender'),
        can_assign: !!fd_.get('can_assign'), can_approve: !!fd_.get('can_approve'), is_admin: !!fd_.get('is_admin'), is_active: f.dataset.id ? !!fd_.get('is_active') : true };
      if (!f.dataset.id) { const r = await fn('create_user', { profile: p }); TEMP = { id: r.id, pw: r.temp }; flash('أُضيف المستخدم'); return go('#admin/user/' + r.id); }
      const r = await rpc('isnad_admin_user_save', { d: { ...p, id: f.dataset.id } }); flash(r.msg); return route();
    }
    if (f.id === 'fUnit') {
      const r = await rpc('isnad_admin_unit_save', { d: { id: f.dataset.id, name: v('name'), kind: v('kind'), department_id: v('department_id'), chair_id: v('chair_id'), supervisor_id: v('supervisor_id'), is_active: !!fd_.get('is_active') } });
      flash(r.msg); return go('#admin/unit/' + r.id);
    }
    if (f.id === 'fMem') { const r = await rpc('isnad_admin_member', { unit: +f.dataset.unit, usr: v('user_id'), role_: v('role') }); flash(r.msg); return route(); }
    if (f.dataset.mrem) { const r = await rpc('isnad_admin_member', { unit: +f.dataset.unit, usr: f.dataset.mrem, remove: true }); flash(r.msg); return route(); }
    if (f.classList.contains('fDep')) { const r = await rpc('isnad_admin_dep_save', { d: { id: f.dataset.id, name: v('name'), head_id: v('head_id') } }); flash(r.msg); return route(); }
  } catch (x) { flash(errText(x), 1); return route(); }
  finally { lock(f, false); }
});

document.addEventListener('click', async e => {
  const t = e.target.closest('[data-logout],[data-reason],[data-readall],[data-nid],[data-dl],[data-sug],[data-dep],[data-none],[data-demo],[data-reset],.tcard');
  if (!t) return;
  try {
    if (t.matches('[data-logout]')) { e.preventDefault(); await sb.auth.signOut(); BOOT = null; return go('#login'); }
    if (t.matches('[data-sug]')) { $('#nD').value = t.dataset.sug; $('#nD').dispatchEvent(new Event('change')); return; }
    if (t.matches('[data-dep]')) { OPTS.my_dep.forEach(id => { const c = $(`#tPeople input[value="${id}"]`); if (c) c.checked = true; }); $('#pc').textContent = $$('#tPeople input:checked').length; return; }
    if (t.matches('[data-none]')) { $$('#tPeople input').forEach(c => c.checked = false); $('#pc').textContent = 0; return; }
    if (t.matches('[data-reason]')) { const r = await rpc('isnad_task_act', { tid: +t.dataset.id, act: 'late_reason', extra: { reason: t.dataset.reason } }); flash(r.msg); return route(); }
    if (t.matches('[data-readall]')) { await rpc('isnad_notif_read', { nid: null }); return route(); }
    if (t.matches('[data-nid]')) { rpc('isnad_notif_read', { nid: +t.dataset.nid }).catch(() => {}); return; }
    if (t.matches('[data-dl]')) {
      e.preventDefault();
      const { data, error } = await sb.storage.from('isnad-files').createSignedUrl(t.dataset.dl, 60, { download: t.dataset.name });
      if (error) throw new Error('لا يحق لك تنزيل هذا الملف.');
      location.href = data.signedUrl; return;
    }
    if (t.matches('[data-reset]')) { if (!armed(t)) return; const r = await fn('reset_password', { id: t.dataset.reset }); TEMP = { id: t.dataset.reset, pw: r.temp }; flash('عُيّنت كلمة مرور مؤقتة'); return route(); }
    if (t.matches('[data-demo]')) {
      if (!armed(t)) return; t.disabled = true; t.textContent = 'يُجهَّز… انتظر قليلًا';
      if (t.dataset.demo === 'clear') { const r = await fn('clear_demo', {}); flash('حُذفت بيانات العرض (' + r.removed + ' حسابات)'); return route(); }
      const r = await fn('seed_demo', {});
      await route();
      $('#demoOut').innerHTML = `<div class="flash ok"><p><b>حسابات العرض (تظهر مرة واحدة، فاحفظها):</b></p><div class="tw"><table class="stack"><thead><tr><th>الاسم</th><th>البريد</th><th>كلمة المرور</th></tr></thead><tbody>${r.accounts.map(a => `<tr><td>${esc(a.name)}</td><td><bdi>${esc(a.email)}</bdi></td><td><bdi class="mono">${esc(a.password)}</bdi></td></tr>`).join('')}</tbody></table></div></div>`;
      return;
    }
    if (t.matches('.tcard') && !e.target.closest('a,button')) { const a = t.querySelector('a[href^="#task/"]'); if (a) go(a.getAttribute('href')); }
  } catch (x) { flash(errText(x), 1); route(); }
});

sb.auth.onAuthStateChange((ev) => { if (ev === 'PASSWORD_RECOVERY') { RECOVERY = true; route(); } });
addEventListener('hashchange', route);
route();
})();

document.addEventListener('click',async e=>{const a=e.target.closest('[data-sf]');if(!a)return;e.preventDefault();const w=window.open('','_blank');const q=await sb.storage.from('files').download(a.dataset.sf);if(q.error){w&&w.close();alert('تعذّر فتح الملف. سجّل الدخول ثم حاول مرة أخرى.');return}const u=URL.createObjectURL(q.data);if(w)w.location=u;else location.href=u;});
