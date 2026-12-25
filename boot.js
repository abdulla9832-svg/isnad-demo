/* منصة إسناد — طبقة الدخول والحفظ المشترك.
   تحفظ كل ما يتغيّر في المنصة في قاعدة البيانات، فيراه الجميع، ولا يضيع عند إغلاق الصفحة. */
(function () {
  const H = window.__ISNAD__;
  const SKIP = new Set(['CLOD']); // مخازن مؤقتة تُحسب من جديد
  const cfg = window.APP_CONFIG || {};
  const sb = window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_KEY, { auth: { persistSession: true, autoRefreshToken: true } });
  window.__isnadSb = sb;

  // ===== المحاضر والأدلة: محفوظة مشفّرة، وتُفك بمفتاح لا يصل إلا بعد الدخول =====
  const rawFetch = window.fetch.bind(window);
  window.fetch = async (u, o) => {
    const p = typeof u === 'string' ? u.split('?')[0] : '';
    if (!/^(records|docs)\//.test(p)) return rawFetch(u, o);
    if (((window.__demo107 || {}).held || []).includes(p.replace(/\.\w+$/, ''))) { setTimeout(() => H.toast && H.toast('هذا الملف معزول قيد التحقق، ولا يُفتح في العرض.'), 150); return new Response(null, { status: 423 }); }
    // المحاضر والقرارات والدليلان: من المخزن الخاص، والمحاضر لا يفتحها إلا أهل الجهة أو القسم
    if (/^records\/|^docs\/(quality|exam-forms)-guide\./.test(p)) { const g = await sb.storage.from('files').download(p); return g.error || !g.data ? new Response(null, { status: 404 }) : new Response(g.data, { headers: { 'Content-Type': g.data.type || 'application/octet-stream' } }); }
    const name = [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(p)))].slice(0, 10).map(x => x.toString(16).padStart(2, '0')).join('');
    const [r, k] = await Promise.all([rawFetch('files/' + name + '.bin'), sb.rpc('isnad_app_key')]);
    if (!r.ok || k.error) return new Response(null, { status: 404 });
    const buf = await r.arrayBuffer(), key = await crypto.subtle.importKey('raw', new Uint8Array(k.data.match(/../g).map(x => parseInt(x, 16))), 'AES-GCM', false, ['decrypt']);
    const out = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: buf.slice(0, 12) }, key, buf.slice(12));
    return new Response(out, { headers: { 'Content-Type': /pdf$/.test(p) ? 'application/pdf' : 'application/octet-stream' } });
  };
  const gate = document.getElementById('gate');
  const $g = s => gate.querySelector(s);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  let ME = null, VERS = {}, LAST = {}, NAMES = [], busy = false, pending = false, timer = null;

  // ===== أي بيانات تُحفظ: كل ما يمكن حفظه نصًّا (بلا دوالّ ولا عناصر صفحة) =====
  function plain(v, depth) {
    if (v === null) return true;
    const t = typeof v;
    if (t === 'function' || t === 'symbol' || t === 'bigint') return false;
    if (t !== 'object') return true;
    if (depth > 40) return false;
    if (v instanceof Node || v instanceof Map || v instanceof Set || v instanceof Date || v instanceof RegExp) return false;
    if (Array.isArray(v)) { for (const x of v) if (!plain(x, depth + 1)) return false; return true; }
    if (Object.getPrototypeOf(v) !== Object.prototype && Object.getPrototypeOf(v) !== null) return false;
    for (const k in v) if (!plain(v[k], depth + 1)) return false;
    return true;
  }
  function pickNames() {
    NAMES = [];
    for (const [n, acc] of Object.entries(H.vars)) {
      if (SKIP.has(n)) continue;
      try { const v = acc[0](); if ((typeof v === 'object' && v !== null) || typeof v === 'number') { if (plain(v, 0)) NAMES.push(n); } } catch (e) {}
    }
  }
  const ser = n => { try { return JSON.stringify(H.vars[n][0]()); } catch (e) { return null; } };
  function snapAll() { const o = {}; for (const n of NAMES) o[n] = ser(n); return o; }
  function applyState(state) {
    for (const [n, v] of Object.entries(state || {})) {
      const acc = H.vars[n]; if (!acc || !NAMES.includes(n)) continue;
      try {
        const cur = acc[0]();
        if (n === 'SP' && SPO.length && v) { const o = {}; [...SPO, ...Object.keys(v)].forEach(k => { if (v[k]) o[k] = v[k]; }); for (const k of Object.keys(cur)) delete cur[k]; Object.assign(cur, o); continue; }
        // في المكان نفسه أولًا، فتبقى الإضافات المربوطة بالمصفوفة (مثل DELEG.push)
        if (Array.isArray(cur) && Array.isArray(v)) { cur.splice(0, cur.length, ...v); continue; }
        if (acc[1]) { acc[1](v); continue; }
        if (cur && typeof cur === 'object' && v && typeof v === 'object') { for (const k of Object.keys(cur)) delete cur[k]; Object.assign(cur, v); }
      } catch (e) { console.warn('restore', n, e); }
    }
  }

  // ===== الحفظ الثاني: يُرسل كل سجل تغيّر وحده مع نسخته السابقة، فلا يُكتب فوق تعديل الزملاء =====
  let P2 = false, POL = {}, SRV = {}, SPO = [], lastClick = 0, SYS = false;
  ['pointerdown', 'keydown'].forEach(e => document.addEventListener(e, () => { lastClick = Date.now(); }, true));
  const J = x => JSON.stringify(x), CL = x => x === undefined ? undefined : JSON.parse(J(x));
  const canon = x => Array.isArray(x) ? '[' + x.map(canon).join(',') + ']' : x && typeof x === 'object' ? '{' + Object.keys(x).sort().map(k => J(k) + ':' + canon(x[k])).join(',') + '}' : J(x);
  const FINE = ['a', 'm', 'p', 'log', 'rel', 'n', 'l', 'aud', 'auto'];
  const isMap = k => k === 'SP' || k === 'TERM90';
  function delta() {
    const d = {}; let n = 0;
    for (const k of NAMES) {
      const s = ser(k); if (s === null || s === LAST[k]) continue;
      const c = (POL[k] || {}).c || 'sys', cur = JSON.parse(s), base = LAST[k] === undefined || LAST[k] === null ? undefined : JSON.parse(LAST[k]), srv = SRV[k];
      if (c === 'ui') { LAST[k] = s; continue; }
      if (c === 'sys' && (!SYS || (POL[k] || {}).off)) { lockBack(k, cur, base); continue; }
      if (c === 'v' && !SYS && !(POL[k] || {}).w) { lockBack(k, cur, base); continue; }
      if (c === 'n') { d[k] = { t: 'n', v: [base, cur] }; n++; continue; }
      if (!FINE.includes(c)) { d[k] = { t: 'v', v: [srv === undefined ? null : srv, cur] }; n++; continue; }
      if (Array.isArray(cur)) {
        const B = Array.isArray(base) ? base : [], S = Array.isArray(srv) ? srv : [];
        if (c === 'p') { const up = []; cur.forEach((x, i) => { if (J(x) !== J(B[i])) up.push([S[i] === undefined ? null : S[i], x, i]); }); if (up.length) { d[k] = { t: 'p', up }; n++; } else LAST[k] = s; continue; }
        if (c !== 'l' && c !== 'aud' && [...cur, ...B].every(x => x && typeof x === 'object' && x.id !== undefined)) {
          const bm = new Map(B.map(x => [x.id, J(x)])), sm = new Map(S.map(x => [String(x.id), x])), ids = new Set(cur.map(x => x.id)); const up = [], del = []; let first = cur.findIndex(x => bm.has(x.id)); if (first < 0) first = B.length ? 0 : -1;
          cur.forEach((x, i) => { if (bm.get(x.id) === J(x)) return; const o = sm.get(String(x.id)); up.push([o === undefined ? null : o, x, i < first ? 'h' : 't']); });
          B.forEach(x => { if (!ids.has(x.id) && sm.has(String(x.id)) && c !== 'log') del.push(sm.get(String(x.id))); });
          // ما يُضاف في الأول يُرسل من آخره إلى أوله ليبقى ترتيبه
          const hd = up.filter(u => u[2] === 'h').reverse(), tl = up.filter(u => u[2] !== 'h');
          if (up.length || del.length) { d[k] = { t: 'a', up: [...tl, ...hd], del }; n++; } else LAST[k] = s; continue;
        }
        const cnt = {}; B.forEach(x => { const j = J(x); cnt[j] = (cnt[j] || 0) + 1; }); const h = [], a = []; let seen = false;
        cur.forEach(x => { const j = J(x); if (cnt[j] > 0) { cnt[j]--; seen = true; } else (seen || !B.length ? a : h).push(x); });
        const rm = []; B.forEach(x => { const j = J(x); if (cnt[j] > 0) { cnt[j]--; rm.push(x); } });
        if (h.length || a.length || rm.length) { d[k] = { t: 'l', h, a, rm }; n++; } else LAST[k] = s; continue;
      }
      if (cur && typeof cur === 'object') {
        const B = base && typeof base === 'object' ? base : {}, S = srv && typeof srv === 'object' ? srv : {}, up = {}, del = {}; let z = 0;
        for (const i in cur) if (J(cur[i]) !== J(B[i])) { up[i] = [S[i] === undefined ? null : S[i], cur[i]]; z++; }
        for (const i in B) if (!(i in cur) && i in S) { del[i] = S[i]; z++; }
        if (z) { d[k] = { t: 'm', up, del }; n++; } else LAST[k] = s; continue;
      }
      d[k] = { t: 'v', v: [srv === undefined ? null : srv, cur] }; n++;
    }
    return n ? d : null;
  }
  // جزء لا يملك الحساب حفظه: يعود إلى أصله، ويُقال ذلك لصاحبه
  function lockBack(k, cur, base) {
    if (k === 'EXMAP') { LAST[k] = J(cur); return; } // مطابقة أسماء تلقائية وليست تعديلًا من العضو
    if (k === 'COUNCIL' && base && J({ ...cur, dep: 0 }) === J({ ...base, dep: 0 })) { LAST[k] = J(cur); return; }
    if (base === undefined) { LAST[k] = J(cur); return; }
    const l = (POL[k] || {}).l; if (l && Date.now() - lastClick < 2500) { setVar(k, base); H.render(); H.toast && H.toast('«' + l + ((POL[k] || {}).off ? '» موقوف إلى أن تكتمل حمايته، ولم يُحفظ تغييرك.' : '» للاطلاع الآن. يعدّلها العميد أو مدير المنصة، ولم يُحفظ تغييرك.')); } else LAST[k] = J(cur);
  }
  function setVar(n, v) { const acc = H.vars[n]; if (!acc) return; const c = acc[0](); v = CL(v); if (Array.isArray(c) && Array.isArray(v)) c.splice(0, c.length, ...v); else if (acc[1]) acc[1](v); else if (c && typeof c === 'object' && v && typeof v === 'object') { for (const k of Object.keys(c)) delete c[k]; Object.assign(c, v); } }
  // بعد قبول الخادم: ما أُرسل صار هو النسخة المعتمدة
  function commit(d, at) {
    for (const k in d) {
      const e = d[k]; LAST[k] = at[k];
      if (e.t === 'a') { const S = Array.isArray(SRV[k]) ? SRV[k] : (SRV[k] = []); e.up.forEach(([o, x, h]) => { x = CL(x); const i = S.findIndex(y => String(y.id) === String(x.id)); if (i >= 0) S[i] = x; else h === 'h' ? S.unshift(x) : S.push(x); }); e.del.forEach(o => { const i = S.findIndex(y => String(y.id) === String(o.id)); if (i >= 0) S.splice(i, 1); }); }
      else if (e.t === 'p') { const S = Array.isArray(SRV[k]) ? SRV[k] : (SRV[k] = []); e.up.forEach(([o, x, i]) => { S[i] = CL(x); }); }
      else if (e.t === 'm') { const S = SRV[k] && typeof SRV[k] === 'object' ? SRV[k] : (SRV[k] = {}); for (const i in e.up) S[i] = CL(e.up[i][1]); for (const i in e.del) delete S[i]; }
      else if (e.t === 'v') SRV[k] = CL(e.v[1]);
    }
  }
  // وقّع زميلان في اللحظة نفسها: يُضاف توقيع كل واحد إلى ما حُفظ قبله، ما دام نص المحضر لم يتغير
  function mine113(k, o, x, s) {
    if (!o || !s || !(k === 'MT' || k === 'CIRC')) return null; const OWN = ['sig', 'fx', 'esc', 'rsvp', 'votes'], SIDE = OWN.concat('fxr', 'escr', 'rm'), cn = y => canon(y === undefined ? null : y);
    const ks = new Set([...Object.keys(o), ...Object.keys(x)]); for (const f of ks) if (!OWN.includes(f) && cn(o[f]) !== cn(x[f])) return null;
    for (const f of new Set([...Object.keys(o), ...Object.keys(s)])) if (!SIDE.includes(f) && cn(o[f]) !== cn(s[f])) return null;
    const r = CL(s); let n = 0;
    for (const f of OWN) { const a = o[f] || {}, b = x[f] || {}; for (const u of new Set([...Object.keys(a), ...Object.keys(b)])) if (cn(a[u]) !== cn(b[u])) { r[f] = r[f] || {}; if (b[u] === undefined) delete r[f][u]; else r[f][u] = CL(b[u]); n++; } }
    return n ? r : null;
  }
  // نسخة جديدة من الخادم، ثم تُعاد فوقها تعديلات المستخدم التي لم تُحفظ بعد
  function rebase(state, d, skip) {
    // ما لا يعرفه الخادم بعد يعود إلى أصله أولًا، حتى يبقى تعديل المستخدم عليه ظاهرًا كتعديل فيُعاد حفظه
    for (const k in d || {}) if (!(k in (state || {})) && LAST[k] != null) setVar(k, JSON.parse(LAST[k]));
    SRV = CL(state) || {}; applyState(CL(state)); settle();
    const lost = [];
    for (const k in d || {}) {
      const e = d[k], acc = H.vars[k]; if (!acc) continue; const v = acc[0]();
      const same = (a, b) => canon(a === undefined ? null : a) === canon(b === undefined ? null : b);
      if (e.t === 'a') { const S = Array.isArray(SRV[k]) ? SRV[k] : []; e.up.forEach(([o, x, h]) => { const s = S.find(y => String(y.id) === String(x.id)); const mg = mine113(k, o, x, s); if (mg) { const i = v.findIndex(y => String(y.id) === String(x.id)); if (i >= 0) v[i] = mg; return; } if ((skip && skip.has(k + ':' + x.id)) || (o !== null && !same(o, s))) { if (POL[k].c !== 'log') lost.push(x.title || x.n || x.t || (POL[k] || {}).l || ''); return; } if (POL[k].c === 'log' && skip && skip.has('tasks:' + (x.task || x.t))) return; const i = v.findIndex(y => String(y.id) === String(x.id)); if (i >= 0) v[i] = CL(x); else h === 'h' ? v.unshift(CL(x)) : v.push(CL(x)); }); e.del.forEach(o => { const i = v.findIndex(y => String(y.id) === String(o.id)); if (i >= 0 && !(skip && skip.has(k + ':' + o.id)) && same(o, S.find(y => String(y.id) === String(o.id)))) v.splice(i, 1); }); }
      else if (e.t === 'm') { const S = SRV[k] || {}; for (const i in e.up) { if ((skip && skip.has(k + ':' + i)) || (!same(e.up[i][0], S[i]))) lost.push((POL[k] || {}).l || ''); else v[i] = CL(e.up[i][1]); } for (const i in e.del) if (same(e.del[i], S[i])) delete v[i]; }
      else if (e.t === 'p') { const S = SRV[k] || []; e.up.forEach(([o, x, i]) => { if (same(o, S[i])) v[i] = CL(x); else lost.push((POL[k] || {}).l || ''); }); }
      else if (e.t === 'l') { e.h.slice().reverse().forEach(x => v.unshift(CL(x))); e.a.forEach(x => v.push(CL(x))); }
      else if (e.t === 'n') { if (acc[1]) acc[1](Math.max(acc[0](), e.v[1])); }
      else if (e.t === 'v') { if (same(e.v[0], SRV[k])) setVar(k, e.v[1]); else lost.push((POL[k] || {}).l || ''); }
    }
    return lost.filter(Boolean);
  }
  let EDP = {};
  function settle() { const U = H.U(); for (const k in EDP) U[k] = Object.assign({}, U[k] && !U[k].sp ? { as: U[k].as } : {}, EDP[k]); if (window.__ppl106) try { window.__ppl106(PPL); } catch (e) { console.warn('ppl', e); } if (SYS) { LAST = snapAll(); try { window.__clean82 && window.__clean82(); window.__fill83 && window.__fill83(); } catch (e) {} } else { try { window.__clean82 && window.__clean82(); window.__fill83 && window.__fill83(); } catch (e) {} LAST = snapAll(); } }
  let PPL = null;
  function meta(x) { if (x.demo) window.__demo107 = x.demo; if (x.edp) EDP = x.edp; if (x.emp) window.__emp114 = x.emp; if (x.lnk) window.__lnk115 = x.lnk; if (x.fu) window.__fu106 = x.fu; if (x.ppl) PPL = window.__roles106 = x.ppl; if (x.pol) POL = window.__pol111 = x.pol; if (x.spo) SPO = x.spo; if (x.roles) window.__myroles106 = x.roles; }
  const typing = () => { const a = document.activeElement; return a && /INPUT|TEXTAREA|SELECT/.test(a.tagName); };
  async function pull(force) {
    if (busy && !force) return; const r = await sb.rpc('isnad_p_load'); if (r.error) return;
    const d = delta(); meta(r.data); VERS = r.data.vers || {}; const lost = rebase(r.data.state, d); H.render();
    if (lost.length) H.toast && H.toast('غيّر زميل «' + lost[0] + '» قبلك، فلم يُحفظ تعديلك عليها. راجعها ثم أعد.');
    if (d) schedule();
  }
  window.__pull106 = pull;
  // صفحة فُتحت قبل الانتقال: تُحوَّل في مكانها، ويبقى آخر تعديل لصاحبها
  async function upgrade() {
    const r = await sb.rpc('isnad_p_load'); if (r.error || r.data.proto !== 2) { location.reload(); return; }
    SRV = {}; for (const k of NAMES) if (LAST[k] != null) SRV[k] = JSON.parse(LAST[k]);
    begin2(r.data); const d = delta(); VERS = r.data.vers || {}; rebase(r.data.state, d); H.render(); dot('ok'); schedule();
  }
  function begin2(data) { P2 = true; SYS = !!data.sys || (data.roles || []).includes('post:dean'); if (window.__acct105) window.__acct105.sys = SYS; meta(data); const ex = (data.roles || []).some(r => r === 'post:ex' || r === 'chair:ex'); for (const k in POL) if (POL[k].c === 'v') POL[k].w = ex; }
  async function save2(depth) {
    if (!ME) return; if (busy) { pending = true; return; }
    const d = delta(); if (!d) return; const at = {}; for (const k in d) at[k] = ser(k);
    busy = true; dot('saving');
    const { data, error } = await sb.rpc('isnad_p_sync', { d, acting: (H.getMe && H.getMe()) || null });
    busy = false;
    if (error) { if (/OLD/.test(error.message)) { const r = await sb.rpc('isnad_p_load'); if (r.error) { location.reload(); return; } P2 = false; VERS = r.data.vers || {}; rebase(r.data.state, d); H.render(); schedule(); return; } if (isLost(error)) return relogin(); dot('err'); H.toast && H.toast('تعذّر الحفظ: ' + (error.message || '') + '. تعديلك باقٍ في الصفحة، ويُعاد حفظه بعد قليل.'); setTimeout(schedule, 8000); return; }
    if (data.sandbox) { commit(d, at); dot('ok'); return; }
    if (data.denied && (depth || 0) < 4 && data.denied.every(c => c.k === 'tasks') && d.tasks && d.tasks.t === 'a' && d.tasks.up.some(([o, x]) => !data.denied.some(c => String(c.id) === String(x.id)) && (!o || o.st !== x.st || J(o.log) !== J(x.log)))) {
      // مهمة لا يملك الحساب تعديلها لا تُسقط معها ما يملكه: تُستبعد وحدها ويُحفظ الباقي
      VERS = data.vers || VERS; meta(data); rebase(data.state, d, new Set(data.denied.map(c => c.k + ':' + c.id))); H.render(); return save2((depth || 0) + 1);
    }
    if (data.denied) {
      VERS = data.vers || VERS; meta(data); rebase(data.state, null); H.render(); dot('ok');
      const x = data.denied[0]; H.toast && H.toast('لم يُحفظ «' + (x.t || '') + '»: ' + x.why); return;
    }
    if (data.conflict) {
      VERS = data.vers || VERS; let js = J(d); const skip = new Set(), more = delta();
      data.conflict.forEach(c => {
        if (c.new && c.k === 'tasks') { // رقم أخذه زميل في اللحظة نفسها: تأخذ المهمة الجديدة رقمًا بعده
          const used = new Set(((data.state || {}).tasks || []).map(t => t.id)); let q = Math.max(+((data.state || {}).seq || 0), +String(c.id).replace(/\D/g, '') + 1) + 1 + Math.floor(Math.random() * 20); while (used.has('T' + q)) q++; js = js.split(J(c.id)).join(J('T' + q)); if (d.seq) js = js.replace(/("seq":\{"t":"n","v":\[[^,]*,)\d+/, '$1' + (q + 1));
        } else if (c.new) { js = js.split(J(c.id)).join(J(c.id + 'x' + Math.floor(Math.random() * 900 + 100))); }
        else skip.add(c.k + ':' + c.id);
      });
      meta(data); const lost = rebase(data.state, JSON.parse(js), skip); H.render(); dot('ok');
      if (lost.length) H.toast && H.toast('غيّر زميل «' + lost[0] + '» قبلك، فلم يُحفظ تعديلك عليها. راجعها ثم أعد.');
      if ((depth || 0) < 4) return save2((depth || 0) + 1); return;
    }
    VERS = data.vers || VERS; commit(d, at); meta(data); dot('ok');
    if (data.reload) await pull(true); else if (data.fu) { const h = H.getMe && document.querySelector('.fu106'); if (h && !typing() && !document.querySelector('dialog[open]')) H.render(); }
    if (pending) { pending = false; schedule(); }
  }

  // ===== انتهاء تسجيل الدخول والصفحة مفتوحة: يدخل صاحبها من مكانه، ويبقى تعديله =====
  let lostDlg = null, leaving = false, lostSeen = false, snooze = 0, snT = null;
  const isLost = e => !!e && (/permission denied for function|JWT|NOAUTH/i.test(e.message || '') || e.code === 'PGRST301' || e.code === 'PGRST303');
  function relogin() {
    if (lostDlg || leaving || !ME) return; const w = snooze - Date.now(); if (w > 0) { dot('err'); clearTimeout(snT); snT = setTimeout(relogin, w); return; } clearTimeout(timer); timer = null; dot('err');
    const dl = lostDlg = document.createElement('dialog'); dl.id = 'relog'; dl.setAttribute('aria-labelledby', 'rlt');
    dl.innerHTML = `<form><h3 id="rlt">انتهى تسجيل دخولك</h3><p>سجّل الدخول من جديد ليُحفظ تعديلك. ما كتبته باقٍ في الصفحة.</p>
      <label>اسم المستخدم أو البريد<input id="rle" type="text" dir="ltr" autocomplete="username" autocapitalize="off" spellcheck="false" required></label>
      <label>كلمة المرور<input id="rlp" type="password" autocomplete="current-password" required></label>
      <p class="gerr" id="rlx" role="alert"></p><button class="gbtn">دخول</button><button type="button" class="glink" id="rlc">إخفاء النافذة دقيقتين</button></form>`;
    document.body.appendChild(dl); dl.showModal();
    dl.onclose = () => { dl.remove(); if (lostDlg === dl) lostDlg = null; };
    dl.querySelector('#rlc').onclick = () => { snooze = Date.now() + 120000; dl.close(); relogin(); };
    dl.querySelector('form').onsubmit = async e => {
      e.preventDefault(); const b = dl.querySelector('.gbtn'), x = dl.querySelector('#rlx'), bad = m => { x.textContent = m; b.disabled = false; b.textContent = 'دخول'; };
      b.disabled = true; b.textContent = 'جارٍ الدخول…'; x.textContent = '';
      let login = dl.querySelector('#rle').value.trim().toLowerCase(); if (login.indexOf('@') === -1) login += '@iau.edu.sa';
      const { data, error } = await sb.auth.signInWithPassword({ email: login, password: dl.querySelector('#rlp').value });
      if (error) return bad(/fetch|network/i.test(error.message || '') ? 'تعذّر الاتصال. تأكد من الإنترنت وأعد المحاولة.' : 'اسم المستخدم أو كلمة المرور غير صحيحة.');
      // حساب آخر: لا يُحفظ تعديل شخص باسم غيره
      if (data.user.id !== UID) { leaving = true; location.reload(); return; }
      snooze = 0; clearTimeout(snT); lostSeen = false; dl.close(); dot('ok'); H.toast && H.toast('عدت إلى حسابك، ويُحفظ تعديلك الآن.'); schedule();
    };
  }

  // ===== الحفظ: بعد كل ضغطة أو كتابة، يُرسل ما تغيّر فقط =====
  function schedule() { clearTimeout(timer); timer = setTimeout(save, 700); }
  async function save() {
    if (P2) return save2(0);
    if (!ME) return;
    if (busy) { pending = true; return; }
    const patch = {}; let n = 0;
    for (const k of NAMES) { const s = ser(k); if (s !== null && s !== LAST[k]) { patch[k] = JSON.parse(s); n++; } }
    if (!n) return;
    busy = true; dot('saving');
    const vers = {}; for (const k in patch) vers[k] = VERS[k] ?? null;
    const { data, error } = await sb.rpc('isnad_p_save', { patch, vers, acting: (H.getMe && H.getMe()) || null });
    busy = false;
    if (error && /أعد فتح الصفحة/.test(error.message || '')) return upgrade();
    if (isLost(error)) return relogin();
    if (error) { dot('err'); H.toast && H.toast('تعذّر الحفظ: ' + (error.message || '')); return; }
    if (data.conflict) {
      // غيّر شخص آخر البيانات نفسها في اللحظة نفسها: نأخذ نسخته ونُبلغ المستخدم
      VERS = data.vers || {}; applyState(data.state); LAST = snapAll(); H.render(); dot('ok');
      H.toast && H.toast('عدّل زميل البيانات نفسها في اللحظة نفسها، فحدّثتُ الصفحة. أعد آخر خطوة إن لم تظهر.');
      return;
    }
    VERS = data.vers || VERS;
    if (data.denied && (depth || 0) < 4 && data.denied.every(c => c.k === 'tasks') && d.tasks && d.tasks.t === 'a' && d.tasks.up.some(([o, x]) => !data.denied.some(c => String(c.id) === String(x.id)) && (!o || o.st !== x.st || J(o.log) !== J(x.log)))) {
      // مهمة لا يملك الحساب تعديلها لا تُسقط معها ما يملكه: تُستبعد وحدها ويُحفظ الباقي
      VERS = data.vers || VERS; meta(data); rebase(data.state, d, new Set(data.denied.map(c => c.k + ':' + c.id))); H.render(); return save2((depth || 0) + 1);
    }
    if (data.denied) {
      // منع الخادم تغييرًا لا يملكه صاحب الحساب: تعود البيانات إلى نسختها الصحيحة
      applyState(data.state); LAST = snapAll(); H.render(); dot('ok');
      const d = data.denied[0]; H.toast && H.toast('لم يُحفظ «' + (d.t || '') + '»: ' + d.why); return;
    }
    for (const k in patch) LAST[k] = JSON.stringify(patch[k]);
    dot('ok');
    if (pending) { pending = false; schedule(); }
  }
  ['click', 'change', 'input', 'submit', 'keyup', 'drop'].forEach(ev => document.addEventListener(ev, () => schedule(), true));
  // معالجات بعض الأزرار توقف حدث الضغط قبل أن يصل إلى المستمع أعلاه، فيُجدول الحفظ من رفع المؤشر أيضًا
  ['pointerup', 'keydown'].forEach(ev => window.addEventListener(ev, () => schedule(), true));
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden' && timer) { clearTimeout(timer); save(); } });
  window.addEventListener('beforeunload', e => { if (busy || timer) { save(); } });

  let dirty = null, dirtyAt = 0;
  document.addEventListener('input', e => { const f = e.target.closest && e.target.closest('#main form'); if (f && e.target.type !== 'search') { dirty = f; dirtyAt = Date.now(); } }, true);
  window.addEventListener('hashchange', () => { dirty = null; }, true);
  window.addEventListener('submit', () => { const t = Date.now(); setTimeout(() => { if (dirtyAt <= t) dirty = null; }, 1500); }, true);
  // ===== التحديث من الآخرين: كل ٤٠ ثانية، إن لم يكن المستخدم يكتب =====
  setInterval(async () => {
    if (!ME || busy || document.hidden) return;
    const a = document.activeElement; if (a && /INPUT|TEXTAREA|SELECT/.test(a.tagName)) return;
    if (document.querySelector('dialog[open]')) return;
    if (dirty && dirty.isConnected && Date.now() - dirtyAt < 15 * 60000) return; // نموذج لم يُرسل بعد: لا يُعاد رسم الصفحة فوقه
    const { data, error: ve } = await sb.rpc('isnad_p_vers'); if (isLost(ve)) { if (!lostSeen) { lostSeen = true; relogin(); } return; } lostSeen = false; if (!data) return;
    const changed = Object.keys(data).filter(k => data[k] !== VERS[k]);
    if (!changed.length) return;
    if (P2) return pull();
    const r = await sb.rpc('isnad_p_load'); if (r.error) return;
    if (r.data.proto === 2) return upgrade();
    VERS = r.data.vers || {}; applyState(r.data.state); LAST = snapAll(); H.render();
  }, 40000);
  setInterval(() => { if (ME && !document.hidden) loadFiles(); }, 60000);

  // ===== نقطة الحفظ الصغيرة =====
  const d = document.createElement('div'); d.id = 'svdot'; d.title = 'محفوظ'; document.body.appendChild(d);
  function dot(s) { d.className = s; d.title = s === 'saving' ? 'جارٍ الحفظ…' : s === 'err' ? 'لم يُحفظ' : 'محفوظ'; }


  // ===== الملفات: تُرفع فعلًا إلى مخزن خاص، وتصير أسماؤها روابط تفتحها =====
  let FILES = [], UID = null, linking = false; window.__files113 = id => FILES.filter(f => f.ctx === id && f.del).map(f => ({ name: f.name, size: f.size }));
  const isAttach = i => i.id === 'dF' || i.hasAttribute('data-fp') || i.hasAttribute('data-mtf') || /^kef-/.test(i.id);
  async function loadFiles() { const r = await sb.rpc('isnad_pf_list'); if (!r.error) { FILES = r.data || []; linkSoon(); } }
  document.addEventListener('change', async e => {
    const inp = e.target;
    if (!ME || !(inp instanceof HTMLInputElement) || inp.type !== 'file' || !isAttach(inp) || !inp.files || !inp.files.length) return;
    const dlg = document.getElementById('dlg');
    const ctx = (dlg && dlg.open && dlg.dataset.id) ? dlg.dataset.id : (inp.dataset.mtf || location.hash.slice(1) || '');
    for (const f of [...inp.files]) {
      if (f.size > 25 * 1024 * 1024) { H.toast && H.toast('الملف أكبر من ٢٥ م.ب: ' + f.name); continue; }
      if (!f.size) { H.toast && H.toast('الملف فارغ: ' + f.name); continue; }
      const ext = (f.name.match(/\.[A-Za-z0-9]{1,8}$/) || [''])[0].toLowerCase();
      if (/^\.(exe|bat|cmd|com|msi|scr|js|vbs|ps1|jar|sh|html?|svg)$/.test(ext) || (inp.accept && !inp.accept.split(',').some(q => (q = q.trim().toLowerCase()) === ext || (q === 'image/*' && /^\.(png|jpe?g|gif|webp|heic|heif|bmp|tiff?)$/.test(ext))))) { H.toast && H.toast('نوع الملف غير مقبول: ' + f.name); continue; }
      const path = UID + '/' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8) + ext;
      dot('saving');
      const up = await sb.storage.from('isnad-proto').upload(path, f, { contentType: f.type || undefined, upsert: false });
      if (up.error) { dot('err'); H.toast && H.toast('تعذّر رفع الملف: ' + up.error.message); continue; }
      const r = await sb.rpc('isnad_pf_add', { fpath: path, fname: f.name, fsize: f.size, fmime: f.type || null, fctx: ctx });
      if (r.error) { dot('err'); H.toast && H.toast('تعذّر تسجيل الملف.'); continue; }
      FILES.push({ path, name: f.name, size: f.size, ctx, by: ME.key, at: new Date().toISOString(), del: P2 });
      dot('ok'); H.toast && H.toast('رُفع الملف: ' + f.name); window.dispatchEvent(new CustomEvent('isnad-file', { detail: { path, name: f.name, ctx } }));
      linkSoon();
    }
  }, true);
  function pick(name, ctx) {
    const all = FILES.filter(x => x.name === name); if (!all.length) return null;
    return (ctx && all.filter(x => x.ctx === ctx).pop()) || all[all.length - 1];
  }
  let lt = null; function linkSoon() { clearTimeout(lt); lt = setTimeout(linkify, 250); }
  function linkify() {
    if (!FILES.length || linking) return; linking = true;
    try {
      const names = [...new Set(FILES.map(x => x.name))].filter(n => n.length >= 3).sort((a, b) => b.length - a.length);
      const roots = [document.getElementById('main'), document.getElementById('dlg')].filter(Boolean);
      for (const root of roots) {
        const ctx = root.id === 'dlg' ? root.dataset.id : null;
        const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, { acceptNode: n => (n.parentElement && n.parentElement.closest('a,button,input,textarea,select,option,script,style,label.uplbtn')) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT });
        const nodes = []; let n; while ((n = w.nextNode())) nodes.push(n);
        for (const node of nodes) {
          const txt = node.nodeValue; const name = names.find(x => txt.includes(x)); if (!name) continue;
          const f = pick(name, ctx); if (!f) continue;
          const i = txt.indexOf(name);
          const a = document.createElement('a'); a.href = '#'; a.className = 'isf'; a.dataset.isf = f.path; a.textContent = name; a.title = 'فتح الملف';
          const after = node.splitText(i); after.nodeValue = after.nodeValue.slice(name.length);
          node.parentNode.insertBefore(a, after);
          if (f.del) { const x = document.createElement('button'); x.type = 'button'; x.className = 'isfx'; x.dataset.isfx = f.path; x.textContent = 'حذف'; x.setAttribute('aria-label', 'حذف المرفق ' + name); node.parentNode.insertBefore(x, after); }
        }
      }
    } finally { linking = false; }
  }
  new MutationObserver(() => { if (!linking) linkSoon(); }).observe(document.documentElement, { childList: true, subtree: true });
  document.addEventListener('click', async e => {
    const a = e.target.closest('a.isf'); if (!a) return;
    e.preventDefault(); e.stopImmediatePropagation();
    const w = window.open('', '_blank');
    const { data, error } = await sb.storage.from('isnad-proto').createSignedUrl(a.dataset.isf, 600, a.dataset.isfdl ? { download: a.dataset.isfdl } : undefined);
    if (error || !data) { if (w) w.close(); H.toast && H.toast('تعذّر فتح الملف.'); return; }
    if (w) w.location = data.signedUrl; else location.href = data.signedUrl;
  }, true);

  // حذف المرفق: لمن رفعه، ما دام العمل لم يُرفع للاعتماد
  document.addEventListener('click', async e => {
    const x = e.target.closest('.isfx'); if (!x) return; e.preventDefault(); e.stopImmediatePropagation();
    const f = FILES.find(y => y.path === x.dataset.isfx); if (!f || !confirm('حذف المرفق «' + f.name + '»؟')) return;
    const { data, error } = await sb.rpc('isnad_pf_del', { fpath: f.path }); if (error || !data) { H.toast && H.toast(error ? error.message : 'تعذّر الحذف.'); return; }
    await sb.storage.from('isnad-proto').remove([f.path]);
    FILES = FILES.filter(y => y.path !== f.path); const t = (H.vars.tasks[0]() || []).find(y => y.id === f.ctx);
    if (t) { if (t.file === f.name) t.file = null; if (Array.isArray(t.files)) t.files = t.files.filter(y => (y && y.n || y) !== f.name); (t.log = t.log || []).push({ w: H.getMe(), a: 'حذف المرفق: ' + f.name, at: new Date().toISOString().slice(0, 10) }); }
    window.dispatchEvent(new CustomEvent('isnad-filedel', { detail: { name: f.name, ctx: f.ctx } }));
    H.toast && H.toast('حُذف المرفق'); H.render(); schedule();
  }, true);

  // ===== شاشة الدخول =====
  function show(html) { gate.innerHTML = '<div class="gbox"><div class="glogo">إسنا<span>د</span></div><p class="gsub">منصة إدارة أعمال كلية الشريعة والقانون</p><p class="gdemo">بيانات ومعاملات افتراضية لأغراض العرض</p>' + html + '</div>'; gate.hidden = false; }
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
      if (error) loginForm('اسم المستخدم أو كلمة المرور غير صحيحة.'); else start();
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
  function newPassword(text) {
    show(`<form id="gn"><p>${text}</p><label>كلمة المرور الجديدة<input id="g1" type="password" autocomplete="new-password" required></label>
      <label>أعد كتابتها<input id="g2" type="password" autocomplete="new-password" required></label><p class="gerr" id="gx"></p><button class="gbtn">حفظ</button></form>`);
    $g('#gn').onsubmit = async e => {
      e.preventDefault(); const a = $g('#g1').value, b = $g('#g2').value;
      if (a !== b) { $g('#gx').textContent = 'الكلمتان غير متطابقتين.'; return; }
      if (a.length < 10 || !/[0-9]/.test(a)) { $g('#gx').textContent = 'عشرة أحرف على الأقل، فيها حروف وأرقام.'; return; }
      const { error } = await sb.auth.updateUser({ password: a });
      if (error) { $g('#gx').textContent = 'تعذّر الحفظ: ' + error.message; return; }
      await sb.rpc('isnad_password_changed'); start();
    };
  }

  async function start() {
    show('<p>جارٍ التحميل…</p>');
    const { data: s } = await sb.auth.getSession();
    if (!s.session) return loginForm();
    const { data, error } = await sb.rpc('isnad_p_load');
    if (error) {
      if (/NOAUTH/.test(error.message)) { await sb.auth.signOut(); return loginForm('هذا الحساب غير مفعّل في المنصة.'); }
      return show(`<p class="gerr">تعذّر التحميل: ${esc(error.message)}</p><button class="gbtn" onclick="location.reload()">إعادة المحاولة</button>`);
    }
    if (data.must_change) return newPassword('أهلًا بك. اختر كلمة مرور خاصة بك بدل الكلمة المؤقتة.');
    const people = H.U();
    if (!data.key && !data.admin) { return show(`<p>أهلًا ${esc(data.name)}. حسابك لم يُربط بعدُ باسمك في المنصة. اطلب من مدير المنصة ربطه.</p><button class="gbtn" id="go">خروج</button>`), ($g('#go').onclick = async () => { await sb.auth.signOut(); loginForm(); }); }
    VERS = data.vers || {}; P2 = data.proto === 2;
    window.__acct105 = { acct: data.acct || [], off: data.off || [], sandbox: !!data.sandbox, sys: !!data.admin || data.key === 'dean' };
    if (P2) { begin2(data); rebase(data.state, null); schedule(); }
    else { applyState(data.state); EDP = data.edp || {}; const U0 = H.U(); for (const k in EDP) U0[k] = Object.assign({}, U0[k] || {}, EDP[k]); LAST = snapAll(); }
    if (!P2) try { const a = window.__clean82 ? window.__clean82() : 0, b = window.__fill83 ? window.__fill83() : 0; if (a || b) schedule(); } catch (e) {}
    // التنبيهات اليومية: مرة واحدة في اليوم لكل المنصة
    setTimeout(() => { try { const n = window.__daily91 && (!P2 || SYS) ? window.__daily91() : 0; if (n || window.__ISNAD__) schedule(); window.__daily91done = true; } catch (e) { console.warn('daily91', e); window.__daily91done = true; } }, 1500);
    const key = data.key && people[data.key] ? data.key : Object.keys(people)[0];
    ME = data; UID = s.session.user.id;
    H.login(key);
    loadFiles();
    const who = document.getElementById('who');
    if (who) { who.value = key; const box = who.closest('.who'); if (!data.admin && box) { box.classList.add('locked'); who.disabled = true; } }
    document.querySelectorAll('aside .note').forEach(n => n.textContent = 'التعديلات تجريبية: تُحفظ ويراها الجميع، ويمكن إعادتها إلى الأصل. النقطة الخضراء أسفل الشاشة تعني أن آخر تعديل حُفظ.'.replace(/^.*$/, t => data.sandbox ? 'حساب تجريبي: تجرّب كل شيء، ولا يُحفظ ما تغيّره في بيانات المنصة.' : t));
    addBar(data);
    H.render();
    gate.hidden = true; dot('ok');
  }

  // ===== شريط الحساب: الخروج، وللمدير: ربط الحسابات =====
  function addBar(data) {
    let bar = document.getElementById('acct'); if (bar) bar.remove();
    bar = document.createElement('div'); bar.id = 'acct';
    bar.innerHTML = `<span>${esc(data.name)}</span>${data.admin ? '<button id="ademo">بيانات العرض</button><button id="amap">ربط الحسابات</button><a href="admin/">إضافة مستخدمين</a>' : ''}<button id="aout">خروج</button>`;
    const aside = document.querySelector('aside'); (aside || document.body).appendChild(bar);
    bar.querySelector('#aout').onclick = async () => { leaving = true; await save(); await sb.auth.signOut(); location.reload(); };
    const m = bar.querySelector('#amap'); if (m) m.onclick = mapDialog; const q = bar.querySelector('#ademo'); if (q) q.onclick = demoDialog;
  }
  // إعادة ضبط بيانات العرض: لمدير المنصة وحده، والخادم يتحقق
  function demoDialog() {
    const D = window.__demo107 || {}, f = x => { try { return new Date(x).toLocaleString('ar-SA-u-ca-gregory-nu-latn', { timeZone: 'Asia/Riyadh', day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit' }); } catch (e) { return ''; } };
    const dl = document.createElement('dialog'); dl.id = 'demodlg';
    dl.innerHTML = `<h3>بيانات العرض</h3><p>التعديلات في المنصة تجريبية. إعادة الضبط ترجع المهام والاجتماعات والتكليفات إلى الأصل${D.base ? ' المحفوظ في ' + esc(f(D.base)) : ''} عند كل المستخدمين. لا تمس الحسابات وكلمات المرور.</p>${(D.held || []).length ? `<p>ملفات معزولة قيد التحقق: ${D.held.length}</p>` : ''}<details><summary>تغيير كلمة مرور حسابي</summary><label>كلمة المرور الجديدة<input id="np1" type="password" autocomplete="new-password"></label><label>أعد كتابتها<input id="np2" type="password" autocomplete="new-password"></label><button id="npg">حفظ كلمة المرور</button></details><p class="gerr" id="dx"></p><div class="mact"><button id="dgo"${D.base ? '' : ' disabled'}>إعادة الضبط</button> ${D.undo ? '<button id="dun">التراجع عن آخر إعادة ضبط</button> ' : ''}<button id="dcl">إغلاق</button></div>`;
    document.body.appendChild(dl); dl.showModal(); dl.onclose = () => dl.remove(); dl.querySelector('#dcl').onclick = () => dl.close();
    const run = async undo => {
      if (!confirm(undo ? 'تعود التعديلات التي سبقت آخر إعادة ضبط. هل تتابع؟' : 'تُلغى تعديلات العرض عند كل المستخدمين، ويمكن التراجع مرة واحدة. هل تتابع؟')) return;
      dl.querySelectorAll('button').forEach(b => b.disabled = true); const r = await sb.rpc('isnad_demo_reset', { undo });
      if (r.error) { dl.querySelectorAll('button').forEach(b => b.disabled = false); dl.querySelector('#dx').textContent = 'لم تتم: ' + r.error.message; return; } location.reload();
    };
    dl.querySelector('#npg').onclick = async () => { const a = dl.querySelector('#np1').value, b = dl.querySelector('#np2').value, x = dl.querySelector('#dx');
      if (a !== b) { x.textContent = 'الكلمتان غير متطابقتين.'; return; } if (a.length < 10 || !/[0-9]/.test(a)) { x.textContent = 'عشرة أحرف على الأقل، فيها حروف وأرقام.'; return; }
      const { error } = await sb.auth.updateUser({ password: a }); x.textContent = error ? 'لم تُحفظ: ' + error.message : 'حُفظت كلمة مرورك الجديدة.'; if (!error) { dl.querySelector('#np1').value = dl.querySelector('#np2').value = ''; } };
    dl.querySelector('#dgo').onclick = () => run(false); const u = dl.querySelector('#dun'); if (u) u.onclick = () => run(true);
  }
  async function mapDialog() {
    const { data, error } = await sb.rpc('isnad_p_people'); if (error) { alert(error.message); return; }
    const U = H.U(); const opts = k => '<option value="">— غير مربوط —</option>' + Object.keys(U).map(x => `<option value="${x}"${x === k ? ' selected' : ''}>${esc(U[x].n)} — ${esc(U[x].r || '')}</option>`).join('');
    const dl = document.createElement('dialog'); dl.id = 'mapdlg';
    dl.innerHTML = `<h3>ربط كل حساب باسمه في المنصة</h3><p>اختر لكل مستخدم الشخص الذي يمثّله. يدخل بعدها فيرى المنصة باسمه وصلاحياته.</p>
      <div class="mrows">${data.map(p => `<label><span>${esc(p.name)}<small>${esc(p.email)}</small></span><select data-u="${p.id}">${opts(p.key)}</select></label>`).join('')}</div>
      <div class="mact"><button id="mclose">إغلاق</button></div>`;
    document.body.appendChild(dl); dl.showModal();
    dl.querySelectorAll('select').forEach(s => s.onchange = async () => { const r = await sb.rpc('isnad_p_map', { usr: s.dataset.u, pkey: s.value }); H.toast && H.toast(r.error ? r.error.message : 'حُفظ الربط'); });
    dl.querySelector('#mclose').onclick = () => { dl.close(); dl.remove(); };
  }

  // غير المدير لا يبدّل شخصيته: «الخروج» داخل المنصة خروج حقيقي، والجولة والتبديل مغلقان
  document.addEventListener('click', async e => {
    if (!ME) return;
    if (e.target.closest('[data-logout]') && !ME.admin) { e.preventDefault(); e.stopImmediatePropagation(); leaving = true; await save(); await sb.auth.signOut(); location.reload(); return; }
    if (!ME.admin && e.target.closest('[data-tour],[data-login]')) { e.preventDefault(); e.stopImmediatePropagation(); H.toast && H.toast('التبديل بين الحسابات لمدير المنصة فقط.'); }
  }, true);

  sb.auth.onAuthStateChange((ev) => { if (ev === 'PASSWORD_RECOVERY') newPassword('اكتب كلمة المرور الجديدة.'); if (ev === 'SIGNED_OUT') setTimeout(relogin, 0); });
  pickNames();
  if (!/type=recovery/.test(location.hash)) start();
})();
