/* ============================== 서버(Supabase) 연결 ==============================
   설정(window.MAP_CONFIG.supabaseUrl)이 있을 때만 켜진다. 없으면 이 파일은 아무 일도 하지 않고 시안처럼 동작한다.
   - 화면 코드에는 HOOK 자리만 있고, 서버와 주고받는 일은 모두 여기서 한다.
   - 토큰·잠금·공개 여부는 서버가 정한다(supabase/schema.sql). 화면은 결과만 보여 준다.
   - 팀이 넣어 둔 예시(후기·결과물)는 '예시'로 표시하고 서버에 올리지 않으며, 토큰 없이 열린다. */
const CFG = window.MAP_CONFIG || {};
const CLOUD = { on: false, sb: null, user: null, profile: null, stats: {}, revLoaded: {}, votes: {}, after: [] };
const signedIn = () => !!(CLOUD.on && CLOUD.user);
const KRW = u => Math.round((+u || 0) * 1341 * 1.1);
const agoTxt = iso => { const d = (Date.now() - new Date(iso).getTime()) / 86400000; return d < 1 ? '오늘' : d < 7 ? Math.floor(d) + '일 전' : d < 30 ? Math.floor(d / 7) + '주 전' : Math.floor(d / 30) + '달 전'; };
const uuid4 = () => crypto.randomUUID ? crypto.randomUUID() : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => { const r = Math.random() * 16 | 0; return (c === 'x' ? r : (r & 3 | 8)).toString(16); });
function cloudErr(e, what) {
  const m = (e && (e.message || e.error_description)) || String(e || '');
  toast(`${what} 못했습니다. ` + (/NOT_ENOUGH_TOKENS/.test(m) ? '토큰이 부족합니다.' : /LOGIN_REQUIRED|JWT|not authenticated/i.test(m) ? '다시 로그인하십시오.' : '잠시 후 다시 시도하십시오.'));
  if (window.console) console.warn('[MAP]', what, m);
}
function needLogin(why) { if (signedIn()) return false; openLogin(why); return true; }
/* 지금 보고 있는 화면을 새 데이터로 다시 그린다(연출 없이) */
function cloudRefresh() {
  hud(); profBtn();
  if ($('#md').open) return;
  if (S.step === 'dex') renderDex(); else if (S.step === 'tool') renderTool();
  else if (S.step === 'receipt') { renderReceipt(); $('#skip').click(); }
  else if (VIEWS[S.step]) VIEWS[S.step]();
}

/* ---------- 시작 ---------- */
function cloudBoot() {
  if (!CFG.supabaseUrl || !CFG.supabaseAnonKey || !window.supabase || !window.supabase.createClient) return;
  try { CLOUD.sb = window.supabase.createClient(CFG.supabaseUrl, CFG.supabaseAnonKey, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: 'pkce' } }); } catch (e) { return; }
  CLOUD.on = true;
  /* 토큰 규칙은 서버 기준(schema.sql): 결과물 +10, 도구 평가 +5, 결과물 열기 5, 도구 후기 열기 3 */
  Object.assign(TOKR, { upload: 10, review: 5, unlock: 5, reviews: 3 });
  S.tok = 0;
  COMM.tools.forEach(t => t.rev.forEach(r => { if (!r.ex) { r.ex = true; r.who += ' · 예시'; } }));
  COMM.works.forEach(w => { if (!w.cloud && !w.ex) { w.ex = true; w.when += ' · 예시'; } });
  installCloudHooks();
  Promise.all([loadCatalog(), loadWorks()]).then(cloudRefresh).catch(e => cloudErr(e, '서버에서 데이터를 받지'));
  CLOUD.sb.auth.getSession().then(r => onAuth(r.data && r.data.session));
  CLOUD.sb.auth.onAuthStateChange((ev, session) => { if (ev !== 'INITIAL_SESSION') onAuth(session); });
}

/* ---------- 도구 목록: DB 가 기준. 기본 도구처럼 DB 에 맡는 에셋(tool_caps)이 없으면 내장 값을 쓴다 ---------- */
function loadCatalog() {
  const sb = CLOUD.sb;
  return Promise.all([sb.from('tools').select('*'), sb.from('tool_plans').select('*'), sb.from('tool_caps').select('*'), sb.from('tool_stats').select('tool_id,star,n')]).then(([tr, pr, cr, st]) => {
    if (tr.error) throw tr.error;
    const plans = pr.data || [], caps = cr.data || [];
    (tr.data || []).forEach(t => {
      const i = POOL.findIndex(p => p.id === t.id), base = i >= 0 ? POOL[i] : null;
      if (t.active === false) { if (i >= 0) POOL.splice(i, 1); const j = COMM.tools.findIndex(x => x.id === t.id); if (j >= 0 && !worksOf(t.id).length) COMM.tools.splice(j, 1); return; }
      const tp = plans.filter(p => p.tool_id === t.id), tc = caps.filter(c => c.tool_id === t.id);
      if (!base && !tc.length) return; /* 맡는 에셋을 모르면 견적에 넣을 수 없다 */
      const p = {
        id: t.id, name: t.name || (base && base.name), alias: t.alias ? String(t.alias).split('|').filter(Boolean) : base ? base.alias : [],
        bill: t.billing || (base && base.bill) || '', col: t.color || (base && base.col) || '#a99bff', st: t.status === 'verified' ? 'v' : 'l', gpu: t.gpu_min_gb || 0,
        plans: tp.length && tp.every(x => x.name) ? tp.map(x => ({ n: x.name, m: KRW(x.usd_month), o: KRW(x.usd_once), r: x.rights, e: !!x.price_estimated, d: !!x.is_default, note: x.note || null })) : base ? base.plans : [],
        caps: tc.length ? tc.map(c => ({ c: c.cat, a: CAT2A[c.cat] || null, cls: c.cls && c.cls.length ? c.cls : null, m: c.method || 'ai', note: c.note || null })) : base.caps,
        site: t.site_url || (base && base.site), purl: t.pricing_url || (base && base.purl), turl: t.terms_url || (base && base.turl), tnote: t.terms_note || (base && base.tnote), tdate: t.checked_on || (base && base.tdate), conf: base ? base.conf : null,
      };
      if (!p.plans.length) return;
      if (!p.plans.some(x => x.d)) p.plans[0].d = true;
      if (i >= 0) POOL[i] = p; else POOL.push(p);
      const ct = COMM.tools.find(x => x.id === p.id), cats = CATO.filter(c => p.caps.some(x => x.c === c)).join(' ');
      if (ct) Object.assign(ct, { name: p.name, bill: p.bill, cats, price: poolPrice(p), listed: p.st === 'l' });
      else COMM.tools.push({ id: p.id, name: p.name, bill: p.bill, cats, price: poolPrice(p), av: p.col, rev: [], listed: p.st === 'l' });
    });
    CLOUD.stats = {}; (st.data || []).forEach(s => { CLOUD.stats[s.tool_id] = { star: +s.star, n: +s.n }; });
    COMM.tools.forEach(applyStat);
  });
}
/* 도구 별점 = 예시 평가 + 서버 평가(평균은 누구나 볼 수 있다) */
function applyStat(t) {
  const s = CLOUD.stats[t.id], ex = t.rev.filter(r => r.ex);
  if (!s || !s.n) { delete t.stat; return; }
  const n = ex.length + s.n; t.stat = { n, star: (ex.reduce((a, r) => a + r.star, 0) + s.star * s.n) / n };
}

/* ---------- 결과물 ---------- */
const IMG_T = ['image/png', 'image/gif', 'image/webp'], FILE_T = IMG_T.concat(['audio/wav', 'audio/mpeg', 'text/plain']);
const pubUrl = (bucket, p) => CLOUD.sb.storage.from(bucket).getPublicUrl(p).data.publicUrl;
function workFromRow(w, c, nick) {
  c = c || {};
  return { id: w.id, cloud: true, t: w.tool_id, cat: w.cat, who: nick[w.user_id] || '이름 없는 개발자', when: agoTxt(w.created_at) + (w.status === 'pending' ? ' · 검토 중' : ''), ago: (Date.now() - new Date(w.created_at).getTime()) / 86400000,
    title: w.title, star: +w.star, sat: w.sat, how: w.how || 'human', tries: w.tries || 1, prompt: '', note: '', helpful: +(c.helpful || 0), same: +(c.same || 0), diff: +(c.diff || 0), cmN: +(c.comments || 0), comments: [],
    img: /\.(png|gif|webp)$/i.test(w.file_path) ? pubUrl('works', w.file_path) : null, file: pubUrl('works', w.file_path), mine: !!(CLOUD.user && w.user_id === CLOUD.user.id), pending: w.status === 'pending' };
}
function loadWorks() {
  const sb = CLOUD.sb;
  return sb.from('works').select('id,user_id,tool_id,cat,title,file_path,star,sat,how,tries,status,created_at').order('created_at', { ascending: false }).limit(300).then(r => {
    if (r.error) throw r.error;
    const rows = r.data || [], ids = rows.map(w => w.id), uids = [...new Set(rows.map(w => w.user_id))];
    return Promise.all([ids.length ? sb.from('work_counts').select('*').in('work_id', ids) : { data: [] }, uids.length ? sb.from('profiles').select('id,nickname').in('id', uids) : { data: [] },
      CLOUD.user ? sb.from('work_votes').select('work_id,helpful,verdict').eq('user_id', CLOUD.user.id) : { data: [] }]).then(([cr, pr, vr]) => {
      const cnt = {}, nick = {}; (cr.data || []).forEach(c => { cnt[c.work_id] = c; }); (pr.data || []).forEach(p => { nick[p.id] = p.nickname; });
      const list = rows.filter(w => COMM.tools.some(t => t.id === w.tool_id)).map(w => workFromRow(w, cnt[w.id], nick));
      /* 내가 누른 평가는 화면이 따로 더하므로 서버 숫자에서 뺀다 */
      CLOUD.votes = {}; (vr.data || []).forEach(v => { const w = list.find(x => x.id === v.work_id); S.voted[v.work_id] = CLOUD.votes[v.work_id] = { h: !!v.helpful, s: v.verdict || null }; if (w) { if (v.helpful) w.helpful = Math.max(0, w.helpful - 1); if (v.verdict) w[v.verdict] = Math.max(0, w[v.verdict] - 1); } });
      COMM.works = list.concat(COMM.works.filter(w => !w.cloud));
    });
  });
}
function loadWorkDetail(w) {
  const sb = CLOUD.sb;
  return Promise.all([sb.from('work_details').select('prompt,note').eq('work_id', w.id).maybeSingle(), sb.from('comments').select('id,user_id,parent_id,body,created_at').eq('work_id', w.id).order('created_at', { ascending: true })]).then(([dr, cr]) => {
    if (dr.data) { w.prompt = dr.data.prompt || ''; w.note = dr.data.note || ''; }
    const cs = cr.data || [], uids = [...new Set(cs.map(c => c.user_id))];
    return (uids.length ? sb.from('profiles').select('id,nickname').in('id', uids) : Promise.resolve({ data: [] })).then(pr => {
      const nick = {}; (pr.data || []).forEach(p => { nick[p.id] = p.nickname; });
      const top = cs.filter(c => !c.parent_id).map(c => ({ id: String(c.id), who: nick[c.user_id] || '이름 없는 개발자', when: agoTxt(c.created_at), text: c.body, replies: [] }));
      cs.filter(c => c.parent_id).forEach(c => { const p = top.find(x => x.id === String(c.parent_id)); if (p) p.replies.push({ id: String(c.id), who: nick[c.user_id] || '이름 없는 개발자', when: agoTxt(c.created_at), text: c.body }); });
      w.comments = top; w.detailLoaded = true;
    });
  });
}
function loadToolReviews(t) {
  const sb = CLOUD.sb;
  return sb.from('tool_reviews').select('user_id,star,body').eq('tool_id', t.id).then(r => {
    const rows = r.data || [], uids = [...new Set(rows.map(x => x.user_id))];
    return (uids.length ? sb.from('profiles').select('id,nickname').in('id', uids) : Promise.resolve({ data: [] })).then(pr => {
      const nick = {}; (pr.data || []).forEach(p => { nick[p.id] = p.nickname; });
      t.rev = rows.map(x => ({ who: (nick[x.user_id] || '이름 없는 개발자') + (CLOUD.user && x.user_id === CLOUD.user.id ? ' · 내 평가' : ''), star: x.star, text: x.body || '한 줄 평가 없음', cloud: true, mine: !!(CLOUD.user && x.user_id === CLOUD.user.id) }))
        .sort((a, b) => b.mine - a.mine).concat(t.rev.filter(x => x.ex));
    });
  });
}
function refreshStats(id) {
  return CLOUD.sb.from('tool_stats').select('tool_id,star,n').eq('tool_id', id).then(r => { (r.data || []).forEach(s => { CLOUD.stats[s.tool_id] = { star: +s.star, n: +s.n }; }); const t = tool(id); if (t) applyStat(t); });
}

/* ---------- 로그인 ---------- */
function onAuth(session) {
  const was = CLOUD.user && CLOUD.user.id, now = session && session.user ? session.user : null;
  CLOUD.user = now;
  if (/[?&]code=/.test(location.search)) history.replaceState(null, '', location.pathname + location.hash); /* Google 로그인에서 돌아온 주소 정리 */
  if (!now) {
    CLOUD.profile = null; S.tok = 0;
    if (was) { S.unlocked = {}; S.voted = {}; CLOUD.revLoaded = {}; COMM.works.forEach(w => { if (w.cloud) { w.mine = false; w.detailLoaded = false; w.prompt = ''; w.comments = []; } }); CLOUD.after.forEach(f => f('out')); cloudRefresh(); }
    return;
  }
  if (was === now.id && CLOUD.profile) return;
  refreshProfile().then(() => Promise.all([loadUnlocks(), loadWorks()])).then(() => { CLOUD.revLoaded = {}; CLOUD.after.forEach(f => f('in')); cloudRefresh(); }).catch(e => cloudErr(e, '내 정보를 불러오지'));
}
function refreshProfile() {
  if (!CLOUD.user) return Promise.resolve();
  return CLOUD.sb.from('profiles').select('nickname,tokens,is_admin,owned_tools,owned_custom').eq('id', CLOUD.user.id).single().then(r => {
    if (r.error) throw r.error;
    const first = !CLOUD.profile; CLOUD.profile = r.data; S.tok = r.data.tokens; hud();
    if (first) mergeOwned(r.data);
  });
}
/* 로그인 전에 이 브라우저에 넣어 둔 보유 도구와 계정의 보유 도구를 합친다 */
function mergeOwned(p) {
  const srvOwn = Array.isArray(p.owned_tools) ? p.owned_tools : [], srvCus = Array.isArray(p.owned_custom) ? p.owned_custom : [];
  const own = [...new Set(srvOwn.concat(PF.own))].filter(id => COMM.tools.some(t => t.id === id)).slice(0, 80);
  const custom = srvCus.concat(PF.custom.filter(c => !srvCus.some(x => x.name === c.name))).filter(c => c && c.name && Array.isArray(c.cov)).slice(0, 20);
  const changed = own.length !== srvOwn.length || custom.length !== srvCus.length;
  PF.own = own; PF.custom = custom; if (!PF.name && p.nickname) PF.name = p.nickname;
  try { localStorage.setItem('map.profile', JSON.stringify(Object.assign(PF, { set: true }))); } catch (e) {}
  profBtn();
  if (changed) pushProfile();
}
function pushProfile() {
  if (!signedIn()) return;
  const row = { owned_tools: PF.own.slice(0, 80), owned_custom: PF.custom.slice(0, 20).map(c => ({ id: c.id, name: String(c.name).slice(0, 20), cov: c.cov })) };
  const nm = String(PF.name || '').trim().slice(0, 20); if (nm) row.nickname = nm;
  CLOUD.sb.from('profiles').update(row).eq('id', CLOUD.user.id).then(r => { if (r.error) cloudErr(r.error, '보유 도구를 계정에 저장하지'); else if (CLOUD.profile) Object.assign(CLOUD.profile, row); });
}
function loadUnlocks() {
  return CLOUD.sb.from('unlocks').select('kind,target').eq('user_id', CLOUD.user.id).then(r => { (r.data || []).forEach(u => { S.unlocked[u.kind === 'work' ? u.target : 'rev:' + u.target] = true; }); });
}
/* 로그인 창: Google, 또는 이메일·비밀번호 */
let LG = null;
function openLogin(why) { LG = { mode: 'in', why: why || '', err: '', email: '', nick: '', sent: false }; drawLogin(); const md = $('#md'); delete md.dataset.work; if (!md.open) md.showModal(); }
function drawLogin() {
  const up = LG.mode === 'up';
  $('#mdIn').innerHTML = LG.sent ? `<div class="md-h"><div><p class="kick">로그인</p><h2 id="mdT">메일을 확인하십시오</h2><p class="qsub" style="margin-top:4px">${esc(LG.email)} 주소로 보낸 메일의 링크를 누르면 가입이 끝납니다.</p></div><button type="button" class="x" data-act="close" aria-label="닫기">×</button></div>`
    : `<div class="md-h"><div><p class="kick">계정</p><h2 id="mdT">${up ? 'MAP 가입' : 'MAP 로그인'}</h2><p class="qsub" style="margin-top:4px">${esc(LG.why || '로그인하면 보유 도구와 저장한 견적이 계정에 보관되고, 도구 평가와 결과물을 올릴 수 있습니다.')}</p></div><button type="button" class="x" data-act="close" aria-label="닫기">×</button></div>
    <button type="button" class="btn gold lg-google" data-lg="google"><span class="g" aria-hidden="true">G</span>Google 계정으로 계속하기</button>
    <p class="lg-or" aria-hidden="true"><span>또는 이메일</span></p>
    <form id="lgF" class="md-in" style="padding:0" novalidate>
      <div class="seg" role="group" aria-label="로그인 또는 가입"><button type="button" data-lg="in" aria-pressed="${!up}">로그인</button><button type="button" data-lg="up" aria-pressed="${up}">가입</button></div>
      ${up ? `<label class="f" for="lgNick">닉네임<input type="text" id="lgNick" maxlength="20" autocomplete="nickname" value="${esc(LG.nick)}" placeholder="커뮤니티에 표시되는 이름"></label>` : ''}
      <label class="f" for="lgEmail">이메일<input type="email" id="lgEmail" autocomplete="email" value="${esc(LG.email)}"></label>
      <label class="f" for="lgPw">비밀번호${up ? ' (8자 이상)' : ''}<input type="password" id="lgPw" autocomplete="${up ? 'new-password' : 'current-password'}"></label>
      <p class="err" id="lgErr" role="alert">${esc(LG.err)}</p>
      ${up ? '<p class="qsub">가입하면 토큰 30개가 지급됩니다.</p>' : ''}
      <button type="submit" class="btn2" style="justify-self:start">${up ? '가입' : '로그인'}</button></form>`;
}
document.addEventListener('click', e => {
  const b = e.target.closest('[data-lg]'); if (!b || !LG) return;
  const k = b.dataset.lg;
  if (k === 'in' || k === 'up') { keepLogin(); LG.mode = k; LG.err = ''; drawLogin(); return; }
  if (k === 'google') {
    if (typeof stashFlow === 'function') stashFlow();
    b.disabled = true;
    CLOUD.sb.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: location.origin + location.pathname } }).then(r => { if (r.error) { b.disabled = false; LG.err = 'Google 로그인을 시작하지 못했습니다. 운영자가 Google 로그인을 켰는지 확인하십시오.'; drawLogin(); } });
  }
});
function keepLogin() { const v = id => (document.getElementById(id) || {}).value || ''; LG.email = v('lgEmail').trim() || LG.email; LG.nick = v('lgNick').trim() || LG.nick; }
document.addEventListener('submit', e => {
  if (e.target.id !== 'lgF') return; e.preventDefault(); keepLogin();
  const pw = $('#lgPw').value || '', up = LG.mode === 'up';
  if (!/^\S+@\S+\.\S+$/.test(LG.email)) { LG.err = '이메일 주소를 확인하십시오.'; return drawLogin(); }
  if (pw.length < (up ? 8 : 1)) { LG.err = up ? '비밀번호를 8자 이상 입력하십시오.' : '비밀번호를 입력하십시오.'; return drawLogin(); }
  const btn = e.target.querySelector('button[type=submit]'); btn.disabled = true; btn.textContent = '처리 중…';
  const p = up ? CLOUD.sb.auth.signUp({ email: LG.email, password: pw, options: { data: { nickname: LG.nick || LG.email.split('@')[0] }, emailRedirectTo: location.origin + location.pathname } })
    : CLOUD.sb.auth.signInWithPassword({ email: LG.email, password: pw });
  p.then(r => {
    if (r.error) { const m = r.error.message || ''; LG.err = /Invalid login/i.test(m) ? '이메일 또는 비밀번호가 일치하지 않습니다.' : /already registered/i.test(m) ? '이미 가입한 이메일입니다. 로그인하십시오.' : /confirm/i.test(m) ? '메일 인증을 먼저 완료하십시오.' : '처리하지 못했습니다. 잠시 후 다시 시도하십시오.'; return drawLogin(); }
    if (up && !r.data.session) { LG.sent = true; return drawLogin(); }
    LG = null; $('#md').close(); toast(up ? '가입되었습니다. 토큰 30개가 지급되었습니다.' : '로그인되었습니다.');
  });
});
$('#md').addEventListener('close', () => { LG = null; });
function signOut() { CLOUD.sb.auth.signOut().then(() => toast('로그아웃되었습니다.')); }

/* ---------- 화면 연결 지점 ---------- */
function installCloudHooks() {
  /* 내 정보 창 위쪽: 로그인 상태 */
  HOOK.profileTop = () => signedIn()
    ? `<div class="acct"><span><b>${esc((CLOUD.profile && CLOUD.profile.nickname) || '내 계정')}</b> 님 · 토큰 ${S.tok}개${CLOUD.user.email ? ` · ${esc(CLOUD.user.email)}` : ''}</span><button type="button" class="btn2" data-acct="out">로그아웃</button></div>`
    : `<div class="acct"><span>로그인하면 보유 도구와 저장한 견적이 계정에 보관됩니다.</span><button type="button" class="btn gold" data-acct="in">로그인 · 가입</button></div>`;
  document.addEventListener('click', e => { const b = e.target.closest('[data-acct]'); if (!b) return; if (b.dataset.acct === 'in') openLogin(); else { $('#md').close(); signOut(); } });
  HOOK.savePF = pushProfile;

  /* 도구 평가: 한 사람이 도구마다 하나(다시 쓰면 고친다). 처음 쓸 때만 토큰 */
  HOOK.review = (t, star, txt) => {
    if (needLogin('도구 평가를 남기려면 로그인하십시오.')) return;
    if (txt.length > 60) { $('#revErr').textContent = '한 줄 평가는 60자 이내로 입력하십시오.'; return; }
    CLOUD.sb.from('tool_reviews').upsert({ tool_id: t.id, user_id: CLOUD.user.id, star, body: txt }).then(r => {
      if (r.error) return cloudErr(r.error, '평가를 저장하지');
      const before = S.tok; CLOUD.revLoaded[t.id] = false;
      Promise.all([refreshProfile(), refreshStats(t.id)]).then(() => { toast(S.tok > before ? `평가가 등록되었습니다. 토큰 ${S.tok - before}개가 지급되었습니다.` : '평가가 수정되었습니다.'); bump($('#mTok'), 'bump'); renderTool(); });
    });
  };
  /* 다른 이용자의 평가 글은 토큰으로 연다(별점 평균은 누구나 본다) */
  HOOK.revLock = t => {
    const s = CLOUD.stats[t.id]; if (!s || !s.n || S.unlocked['rev:' + t.id]) return '';
    const mine = t.rev.some(r => r.mine) ? 1 : 0, n = s.n - mine; if (n <= 0) return '';
    return `<div class="lock" style="margin-bottom:12px"><b>다른 이용자의 평가 ${n}개는 토큰 ${TOKR.reviews}개로 열람할 수 있습니다</b><span style="color:var(--muted);font-size:14px">별점 평균은 위 숫자에 이미 반영되어 있습니다. 지금 토큰 ${S.tok}개.</span><button type="button" class="btn2" data-revopen="${t.id}" style="justify-self:start">토큰 ${TOKR.reviews}개로 평가 열람</button></div>`;
  };
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-revopen]'); if (!b) return; const id = b.dataset.revopen;
    if (needLogin('평가를 열람하려면 로그인하십시오.')) return;
    CLOUD.sb.rpc('unlock', { p_kind: 'reviews', p_target: id }).then(r => { if (r.error) return cloudErr(r.error, '평가를 열지'); S.tok = r.data; S.unlocked['rev:' + id] = true; CLOUD.revLoaded[id] = false; hud(); toast(`평가가 공개되었습니다. 남은 토큰 ${S.tok}개.`); renderTool(); });
  });
  const _renderTool = renderTool;
  renderTool = function () {
    _renderTool();
    const t = tool(S.toolId); if (!t || CLOUD.revLoaded[t.id]) return;
    CLOUD.revLoaded[t.id] = 'loading';
    loadToolReviews(t).then(() => { CLOUD.revLoaded[t.id] = true; if (S.step === 'tool' && S.toolId === t.id && !$('#md').open) _renderTool(); });
  };

  /* 결과물 열기: 서버 결과물은 잠긴 부분(프롬프트·메모·댓글)을 받아 온 뒤 연다 */
  const _openWork = openWork;
  openWork = function (id) {
    const w = COMM.works.find(x => x.id === id);
    if (w && w.cloud && !w.detailLoaded && (w.mine || S.unlocked[w.id])) { loadWorkDetail(w).then(() => _openWork(id)).catch(e => cloudErr(e, '결과물을 불러오지')); return; }
    _openWork(id);
  };
  HOOK.unlock = w => {
    if (!w.cloud) { S.unlocked[w.id] = true; openWork(w.id); toast('예시 결과물은 토큰 없이 열람할 수 있습니다.'); return; }
    if (needLogin('프롬프트를 열람하려면 로그인하십시오.')) return;
    CLOUD.sb.rpc('unlock', { p_kind: 'work', p_target: w.id }).then(r => { if (r.error) return cloudErr(r.error, '프롬프트를 열지'); S.tok = r.data; S.unlocked[w.id] = true; w.detailLoaded = false; hud(); openWork(w.id); toast(`프롬프트가 공개되었습니다. 남은 토큰 ${S.tok}개.`); });
  };
  HOOK.vote = (w, v) => {
    if (!w.cloud) return;
    if (!signedIn()) { S.voted[w.id] = Object.assign({ h: false, s: null }, CLOUD.votes[w.id]); openLogin('평가를 누르려면 로그인하십시오.'); return false; }
    if (w.mine) { S.voted[w.id] = { h: false, s: null }; toast('내 결과물에는 평가를 누를 수 없습니다.'); return; }
    CLOUD.votes[w.id] = { h: v.h, s: v.s };
    CLOUD.sb.from('work_votes').upsert({ work_id: w.id, user_id: CLOUD.user.id, helpful: !!v.h, verdict: v.s || null }).then(r => { if (r.error) cloudErr(r.error, '평가를 저장하지'); });
  };
  HOOK.comment = (w, text, parent) => {
    if (!w.cloud) return false;
    if (needLogin('댓글을 남기려면 로그인하십시오.')) return;
    if (!w.mine && !S.unlocked[w.id]) { toast(`댓글은 결과물을 연 뒤 남길 수 있습니다(토큰 ${TOKR.unlock}개).`); return; }
    CLOUD.sb.from('comments').insert({ work_id: w.id, user_id: CLOUD.user.id, parent_id: parent ? +parent : null, body: text.slice(0, 200) }).then(r => { if (r.error) return cloudErr(r.error, '댓글을 등록하지'); return loadWorkDetail(w).then(() => openWork(w.id)); });
  };
  /* 결과물 올리기: 파일은 저장소(works 버킷)의 내 폴더에, 공개 부분과 잠긴 부분은 따로 넣는다. 운영자가 확인하면 공개된다 */
  HOOK.upload = (w, U) => {
    if (needLogin('결과물을 올리려면 로그인하십시오.')) return;
    const f = U.file, er = (id, m) => { const el = document.getElementById(id); if (el) el.textContent = m; };
    if ((U.title || '').length < 5) { er('eTitle', '제목을 5자 이상 입력하십시오.'); return; }
    if (!f) { toast('결과물 그림 파일을 선택하십시오.'); return; }
    if (!IMG_T.includes(f.type)) { toast('PNG, GIF, WEBP 그림만 올릴 수 있습니다.'); return; }
    if (f.size > 10 * 1024 * 1024) { toast('10MB 이하 파일만 올릴 수 있습니다.'); return; }
    const id = uuid4(), path = `${CLOUD.user.id}/${id}.${f.type.split('/')[1]}`, sb = CLOUD.sb, btn = document.querySelector('#upF button[type=submit]');
    if (btn) { btn.disabled = true; btn.textContent = '올리는 중…'; }
    const fail = (e, what) => { if (btn) { btn.disabled = false; btn.textContent = `올리기 · 토큰 +${TOKR.upload}`; } cloudErr(e, what); };
    sb.storage.from('works').upload(path, f, { contentType: f.type, upsert: false }).then(r => {
      if (r.error) return fail(r.error, '파일을 올리지');
      const row = { id, user_id: CLOUD.user.id, tool_id: w.t, cat: w.cat, cls: (styleCls()[0] || null), title: w.title.slice(0, 40), file_path: path, star: w.star, sat: w.sat, how: w.how, tries: Math.min(99, w.tries) };
      return sb.from('works').insert(row).then(r2 => {
        if (r2.error) { sb.storage.from('works').remove([path]); return fail(r2.error, '결과물을 등록하지'); }
        return sb.from('work_details').insert({ work_id: id, prompt: (w.prompt || '').slice(0, 2000) || null, note: (w.note || '').slice(0, 300) || null }).then(() => {
          const before = S.tok;
          COMM.works.unshift(Object.assign(w, { id, cloud: true, mine: true, pending: true, when: '방금 · 검토 중', img: pubUrl('works', path), detailLoaded: true, comments: [] }));
          $('#md').close();
          refreshProfile().then(() => { toast(`결과물이 등록되었습니다. 운영자 확인 후 공개됩니다.${S.tok > before ? ` 토큰 ${S.tok - before}개가 지급되었습니다.` : ''}`); bump($('#mTok'), 'bump'); });
          if (S.step === 'tool') { S.toolId = w.t; DX.cat = 'all'; renderTool(); } else renderDex();
        });
      });
    });
  };
}
cloudBoot();
