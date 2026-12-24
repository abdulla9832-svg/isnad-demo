/* منصة إسناد — شاشة الدخول العامة.
   المنصة وبياناتها مشفّرة في app.bin، ولا يصل مفتاحها من قاعدة البيانات إلا لحساب مفعّل. */
(function () {
  const APP = 'app.bin?v=d77e4ef70ef2';
  const cfg = window.APP_CONFIG || {};
  const recovery = /type=recovery/.test(location.hash);
  const sb = window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_KEY, { auth: { persistSession: true, autoRefreshToken: true } });
  const gate = document.getElementById('gate'), $g = s => gate.querySelector(s);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  function show(html) { gate.innerHTML = '<div class="gbox"><div class="glogo">إسنا<span>د</span></div><p class="gsub">منصة إدارة أعمال كلية الشريعة والقانون</p><p class="gdemo">بيانات ومعاملات افتراضية لأغراض العرض</p>' + html + '</div>'; }
  function loginForm(msg) {
    show(`<form id="gl"><label>اسم المستخدم أو البريد<input id="ge" type="text" dir="ltr" autocomplete="username" autocapitalize="off" spellcheck="false" required></label>
      <label>كلمة المرور<input id="gp" type="password" autocomplete="current-password" required></label>
      ${msg ? `<p class="gerr">${esc(msg)}</p>` : ''}
      <button class="gbtn">دخول</button>
      <button type="button" class="glink" id="gf">نسيت كلمة المرور</button></form>`);
    $g('#gl').onsubmit = async e => {
      e.preventDefault(); const b = $g('.gbtn'); b.disabled = true; b.textContent = 'جارٍ الدخول…';
      let login = $g('#ge').value.trim().toLowerCase(); if (login && login.indexOf('@') === -1) login += '@iau.edu.sa';
      const { error } = await sb.auth.signInWithPassword({ email: login, password: $g('#gp').value });
      if (error) loginForm(/fetch|network/i.test(error.message || '') ? 'تعذّر الاتصال. تأكد من الإنترنت وأعد المحاولة.' : 'اسم المستخدم أو كلمة المرور غير صحيحة.'); else open();
    };
    $g('#gf').onclick = () => {
      show(`<form id="gr"><label>بريدك<input id="ge" type="email" required></label><button class="gbtn">أرسل رابط تعيين كلمة المرور</button>
        <button type="button" class="glink" id="gb">رجوع</button></form>`);
      $g('#gb').onclick = () => loginForm();
      $g('#gr').onsubmit = async e => {
        e.preventDefault();
        await sb.auth.resetPasswordForEmail($g('#ge').value.trim(), { redirectTo: location.origin + location.pathname });
        show('<p>إن كان البريد مسجّلًا فستصلك رسالة فيها رابط. وإن لم تصل، فراجع إدارة العرض. وتغيير كلمة المرور في نسخة العرض لحساب الإدارة وحده.</p><button class="gbtn" id="gb">رجوع</button>');
        $g('#gb').onclick = () => loginForm();
      };
    };
  }
  function newPassword() {
    show(`<form id="gn"><p>اكتب كلمة المرور الجديدة.</p><label>كلمة المرور الجديدة<input id="g1" type="password" autocomplete="new-password" required></label>
      <label>أعد كتابتها<input id="g2" type="password" autocomplete="new-password" required></label><p class="gerr" id="gx"></p><button class="gbtn">حفظ</button></form>`);
    $g('#gn').onsubmit = async e => {
      e.preventDefault(); const a = $g('#g1').value, b = $g('#g2').value;
      if (a !== b) { $g('#gx').textContent = 'الكلمتان غير متطابقتين.'; return; }
      if (a.length < 10 || !/[0-9]/.test(a)) { $g('#gx').textContent = 'عشرة أحرف على الأقل، فيها حروف وأرقام.'; return; }
      const { error } = await sb.auth.updateUser({ password: a });
      if (error) { $g('#gx').textContent = 'تعذّر الحفظ: ' + error.message; return; }
      await sb.rpc('isnad_password_changed'); history.replaceState(null, '', location.pathname); open();
    };
  }
  async function decrypt(buf, hex) {
    const raw = new Uint8Array(hex.match(/../g).map(x => parseInt(x, 16)));
    const key = await crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['decrypt']);
    return crypto.subtle.decrypt({ name: 'AES-GCM', iv: buf.slice(0, 12) }, key, buf.slice(12));
  }
  async function open() {
    show('<p>جارٍ التحميل…</p>');
    const { data: s } = await sb.auth.getSession();
    if (!s.session) return loginForm();
    const { data: key, error } = await sb.rpc('isnad_app_key');
    if (error) {
      if (/NOAUTH/.test(error.message)) { await sb.auth.signOut(); return loginForm('هذا الحساب غير مفعّل في المنصة.'); }
      return fail(error.message);
    }
    try {
      if (!window.DecompressionStream) return fail('المتصفح قديم. حدّثه، أو افتح المنصة من متصفح آخر.');
      const r = await fetch(APP); if (!r.ok) throw new Error('تعذّر تنزيل المنصة');
      const plain = await decrypt(await r.arrayBuffer(), key);
      const html = await new Response(new Blob([plain]).stream().pipeThrough(new DecompressionStream('gzip'))).text();
      if (sb.auth.stopAutoRefresh) await sb.auth.stopAutoRefresh();
      document.open(); document.write(html); document.close();
    } catch (e) { fail(e.name === 'OperationError' ? 'تُحدَّث المنصة الآن. أعد المحاولة بعد دقيقة.' : e.message || 'خطأ غير معروف'); }
  }
  function fail(m) { show(`<p class="gerr">تعذّر التحميل: ${esc(m)}</p><button class="gbtn" id="gt">إعادة المحاولة</button>`); $g('#gt').onclick = () => location.reload(); }
  if (recovery) { let done = false; const go = () => { if (!done) { done = true; newPassword(); } }; sb.auth.onAuthStateChange(ev => { if (ev === 'PASSWORD_RECOVERY') go(); }); sb.auth.getSession().then(({ data }) => { if (data.session) go(); else loginForm('انتهت صلاحية الرابط. اطلب رابطًا جديدًا.'); }); }
  else open();
})();
