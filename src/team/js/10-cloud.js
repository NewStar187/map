/* 🔒 이 파일 전체가 잠금 대상이다(서버·저장 연결 코드). 담당자(허준성)만 고치며, 고친 뒤에는 npm run lock:update 로 지문(locks.json)을 갱신한다. */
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
  toast(`${what} 못했습니다. ` + (/NOT_ENOUGH_TOKENS/.test(m) ? '토큰이 부족합니다.' : /NO_PROMPT/.test(m) ? '작성자가 프롬프트를 남기지 않아 열람할 내용이 없습니다.' : /NOT_OWNER/.test(m) ? '본인이 올린 결과물만 고칠 수 있습니다.' : /LOGIN_REQUIRED|JWT|not authenticated/i.test(m) ? '다시 로그인하십시오.' : '잠시 후 다시 시도하십시오.'));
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
  acctBtn();
  Promise.all([loadCatalog(), loadWorks()]).then(cloudRefresh).catch(e => cloudErr(e, '서버에서 데이터를 받지'));
  loadGenreStats();
  CLOUD.sb.auth.getSession().then(r => { const ses = r.data && r.data.session; onAuth(ses); if (!ses) setTimeout(maybeGate, 400); });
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

/* ---------- 완료 프로젝트 보정 ----------
   서버의 genre_asset_stats()(010 SQL)가 장르·에셋 종류별 실제 에셋 수 중앙값을 준다. 화면의 defaultCounts 가 GSTAT 을 보고 기본 수량과 섞는다.
   010 SQL 을 아직 실행하지 않았으면 조용히 넘어가고 기본 수치를 쓴다 */
function loadGenreStats() {
  return CLOUD.sb.rpc('genre_asset_stats').then(r => {
    if (r.error || !Array.isArray(r.data)) return;
    for (const k of Object.keys(GSTAT)) delete GSTAT[k];
    r.data.forEach(x => { if (!x || !x.genre || !x.asset) return; (GSTAT[x.genre] = GSTAT[x.genre] || {})[x.asset] = { n: +x.n || 0, med: +x.median }; });
    if (S.step === 'q' && !$('#md').open) renderFx();
  }, () => {});
}

/* ---------- 결과물 ---------- */
const IMG_T = ['image/png', 'image/gif', 'image/webp'], FILE_T = IMG_T.concat(['audio/wav', 'audio/mpeg', 'text/plain']);
const pubUrl = (bucket, p) => CLOUD.sb.storage.from(bucket).getPublicUrl(p).data.publicUrl;
function workFromRow(w, c, nick) {
  c = c || {};
  return { id: w.id, cloud: true, t: w.tool_id, cat: w.cat, who: nick[w.user_id] || '이름 없는 개발자', when: agoTxt(w.created_at) + (w.status === 'pending' ? ' · 검토 중' : ''), ago: (Date.now() - new Date(w.created_at).getTime()) / 86400000,
    title: w.title, star: +w.star, sat: w.sat, how: w.how || 'human', tries: w.tries ?? 1, hasPrompt: typeof w.has_prompt === 'boolean' ? w.has_prompt : undefined, edited: !!w.edited_at, prompt: '', note: '', helpful: +(c.helpful || 0), same: +(c.same || 0), diff: +(c.diff || 0), cmN: +(c.comments || 0), comments: [],
    img: /\.(png|gif|webp)$/i.test(w.file_path) ? pubUrl('works', w.file_path) : null, file: pubUrl('works', w.file_path), mine: !!(CLOUD.user && w.user_id === CLOUD.user.id), pending: w.status === 'pending' };
}
function loadWorks() {
  const sb = CLOUD.sb;
  /* has_prompt·edited_at 은 009 SQL 이 만든다. 아직 실행하지 않은 서버에서도 목록이 열리도록 없으면 예전 칸만 읽는다 */
  const COLS = 'id,user_id,tool_id,cat,title,file_path,star,sat,how,tries,status,created_at';
  const q = cols => sb.from('works').select(cols).order('created_at', { ascending: false }).limit(300);
  return q(COLS + ',has_prompt,edited_at').then(r => r.error && /has_prompt|edited_at|column/i.test(r.error.message || '') ? q(COLS) : r).then(r => {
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
    CLOUD.profile = null; S.tok = 0; acctBtn();
    if (was) { S.unlocked = {}; S.voted = {}; CLOUD.revLoaded = {}; COMM.works.forEach(w => { if (w.cloud) { w.mine = false; w.detailLoaded = false; w.prompt = ''; w.comments = []; } }); CLOUD.after.forEach(f => f('out')); cloudRefresh(); }
    return;
  }
  if (was === now.id && CLOUD.profile) return;
  acctBtn(); if (LG && $('#md').open) $('#md').close();
  let back = false; try { back = sessionStorage.getItem('map.loginToast') === '1'; sessionStorage.removeItem('map.loginToast'); } catch (e) {}
  refreshProfile().then(() => Promise.all([loadUnlocks(), loadWorks()])).then(() => { CLOUD.revLoaded = {}; CLOUD.after.forEach(f => f('in')); cloudRefresh(); acctBtn(); if (back) toast(`${(CLOUD.profile && CLOUD.profile.nickname) || 'Google 계정'}(으)로 로그인되었습니다.`);
    /* 회원 가입 직후(방금 Google 화면에서 돌아왔고 계정이 10분 안에 만들어짐)면 튜토리얼을 시작한다 */
    const born = CLOUD.profile && Date.parse(CLOUD.profile.created_at); if (back && born && Date.now() - born < 10 * 60 * 1000 && HOOK.onSignup) HOOK.onSignup(); }).catch(e => cloudErr(e, '내 정보를 불러오지'));
}
function refreshProfile() {
  if (!CLOUD.user) return Promise.resolve();
  return CLOUD.sb.from('profiles').select('nickname,tokens,is_admin,owned_tools,owned_custom,created_at').eq('id', CLOUD.user.id).single().then(r => {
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
/* 로그인은 Google 계정으로만 한다. 처음 로그인하면 계정이 만들어지고 토큰 30개가 지급된다(서버 규칙) */
let LG = null;
function openLogin(why) { LG = { why: why || '', err: '' }; drawLogin(); const md = $('#md'); delete md.dataset.work; if (!md.open) md.showModal(); }
/* 사이트에 들어오면 고르는 창: Google 로그인 또는 게스트. 게스트는 견적 작성·커뮤니티 둘러보기만 하고 견적서 저장·관리는 하지 않는다.
   고른 결과는 이 탭을 닫을 때까지 기억한다(sessionStorage map.guest). 로그인한 상태이거나 Google 화면에서 막 돌아온 경우에는 띄우지 않는다 */
const isGuest = () => { try { return sessionStorage.getItem('map.guest') === '1'; } catch (e) { return false; } };
function beGuest() { try { sessionStorage.setItem('map.guest', '1'); } catch (e) {} }
function maybeGate() {
  if (!CLOUD.on || signedIn() || isGuest() || $('#md').open) return;
  try { if (sessionStorage.getItem('map.loginToast') === '1') { sessionStorage.removeItem('map.loginToast'); return; } } catch (e) {}
  LG = { gate: true, why: '', err: '' }; drawLogin(); const md = $('#md'); delete md.dataset.work; md.showModal();
  const g = md.querySelector('[data-lg="google"]'); if (g) g.focus();
}
function drawLogin() {
  if (LG.gate) {
    $('#mdIn').innerHTML = `<div class="md-h"><div><p class="kick">MAP · My Asset Preset</p><h2 id="mdT">어떻게 시작할까요?</h2><p class="qsub" style="margin-top:4px">실제 사용 후기를 바탕으로, 예산 안에서 내 게임에 꼭 맞는 AI 도구 조합을 견적서로 뽑아 드립니다.</p></div></div>
    <div class="gate">
      <button type="button" class="gate-b main" data-lg="google"><span class="g" aria-hidden="true">G</span><b>Google로 로그인</b><small>견적서 저장·관리, 결과물 올리기, 평가 남기기를 모두 쓸 수 있습니다. 처음 로그인하면 계정이 만들어지고 토큰 30개를 받습니다.</small></button>
      <button type="button" class="gate-b" data-lg="guest"><span class="g gg" aria-hidden="true">👤</span><b>게스트로 이용해 보기</b><small>견적 작성과 커뮤니티 둘러보기만 가능합니다. 견적서 저장·관리는 할 수 없습니다.</small></button>
    </div>
    <p class="err" id="lgErr" role="alert">${esc(LG.err)}</p>
    <p class="qsub lg-note">게스트로 시작해도 오른쪽 위 'Google 로그인' 버튼으로 언제든 로그인할 수 있으며, 작성 중인 견적은 그대로 이어집니다.</p>`;
    return;
  }
  $('#mdIn').innerHTML = `<div class="md-h"><div><p class="kick">계정</p><h2 id="mdT">MAP 로그인</h2><p class="qsub" style="margin-top:4px">${esc(LG.why || '로그인하면 보유 도구와 저장한 견적이 계정에 보관되고, 도구 평가와 결과물을 올릴 수 있습니다.')}</p></div><button type="button" class="x" data-act="close" aria-label="닫기">×</button></div>
    <button type="button" class="btn gold lg-google" data-lg="google"><span class="g" aria-hidden="true">G</span>Google 계정으로 로그인</button>
    <p class="err" id="lgErr" role="alert">${esc(LG.err)}</p>
    <p class="qsub lg-note">처음 로그인하면 계정이 만들어지고 토큰 30개가 지급됩니다. 작성 중인 견적은 Google 화면에 다녀오는 동안 그대로 보관됩니다.</p>`;
}
/* Google 로그인 화면으로 이동. 실패하면 로그인 창에 이유를 보여 준다 */
function googleLogin(btn) {
  if (typeof stashFlow === 'function') stashFlow();
  try { sessionStorage.setItem('map.loginToast', '1'); } catch (e) {}
  if (btn) btn.disabled = true;
  return CLOUD.sb.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: location.origin + location.pathname } }).then(r => {
    if (!r.error) return;
    try { sessionStorage.removeItem('map.loginToast'); } catch (e) {}
    if (btn) btn.disabled = false;
    if (!LG) openLogin();
    LG.err = 'Google 로그인을 시작하지 못했습니다. 잠시 후 다시 시도하십시오.'; drawLogin();
  });
}
document.addEventListener('click', e => {
  const b = e.target.closest('[data-lg]'); if (!b || !LG) return;
  if (b.dataset.lg === 'google') googleLogin(b);
  else if (b.dataset.lg === 'guest') { beGuest(); LG = null; $('#md').close(); toast('게스트로 시작합니다. 견적서를 저장하려면 오른쪽 위에서 Google 로그인을 하십시오.'); }
});
$('#md').addEventListener('close', () => { if (LG && LG.gate && !signedIn()) beGuest(); LG = null; });
function signOut() { CLOUD.sb.auth.signOut().then(r => toast(r && r.error ? '로그아웃하지 못했습니다. 잠시 후 다시 시도하십시오.' : '로그아웃되었습니다.')); }

/* 상단 오른쪽 계정 버튼: 로그아웃 상태에서는 'Google 로그인', 로그인 상태에서는 '로그아웃' */
function acctBtn() {
  if (!CLOUD.on) return;
  let b = $('#acctb');
  if (!b) { const pb = $('#profb'); if (!pb) return; pb.insertAdjacentHTML('afterend', '<button type="button" class="acctb" id="acctb"></button>'); b = $('#acctb'); b.addEventListener('click', () => { if (signedIn()) signOut(); else googleLogin(b); }); }
  const name = (CLOUD.profile && CLOUD.profile.nickname) || (CLOUD.user && CLOUD.user.email) || '';
  b.disabled = false;
  b.classList.toggle('in', signedIn());
  b.innerHTML = signedIn() ? '<span class="i" aria-hidden="true">⎋</span><span class="t">로그아웃</span>' : '<span class="g" aria-hidden="true">G</span><span class="t">Google 로그인</span>';
  b.setAttribute('aria-label', signedIn() ? `로그아웃${name ? ' (' + name + ')' : ''}` : 'Google 계정으로 로그인');
  b.title = signedIn() ? `${name ? name + ' · ' : ''}눌러서 로그아웃` : 'Google 계정으로 로그인';
}

/* ---------- 화면 연결 지점 ---------- */
function installCloudHooks() {
  /* 내 정보 창 위쪽: 로그인 상태 */
  HOOK.profileTop = () => signedIn()
    ? `<div class="acct"><span><b>${esc((CLOUD.profile && CLOUD.profile.nickname) || '내 계정')}</b> 님 · 토큰 ${S.tok}개${CLOUD.user.email ? ` · ${esc(CLOUD.user.email)}` : ''}</span><button type="button" class="btn2" data-acct="out">로그아웃</button></div>`
    : `<div class="acct"><span>로그인하면 보유 도구와 저장한 견적이 계정에 보관됩니다.</span><button type="button" class="btn gold" data-acct="in">Google 로그인</button></div>`;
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
    const hint = () => { if (!signedIn()) document.querySelectorAll('#cmIn, #md .cmf input').forEach(i => { i.placeholder = '로그인하면 댓글을 남길 수 있습니다'; }); };
    if (w && w.cloud && !w.detailLoaded && (w.mine || S.unlocked[w.id])) { loadWorkDetail(w).then(() => { _openWork(id); hint(); }).catch(e => cloudErr(e, '결과물을 불러오지')); return; }
    _openWork(id); hint();
  };
  HOOK.unlock = w => {
    if (!w.cloud) { S.unlocked[w.id] = true; openWork(w.id); toast('예시 결과물은 토큰 없이 열람할 수 있습니다.'); return; }
    if (needLogin('프롬프트를 열람하려면 로그인하십시오.')) return;
    CLOUD.sb.rpc('unlock', { p_kind: 'work', p_target: w.id }).then(r => { if (r.error) return cloudErr(r.error, '프롬프트를 열지'); S.tok = r.data; S.unlocked[w.id] = true; w.detailLoaded = false; hud(); openWork(w.id); toast(`프롬프트가 공개되었습니다. 남은 토큰 ${S.tok}개.`); });
  };
  /* 커뮤니티에 글을 쓰거나 의견을 남기는 일(결과물 올리기·댓글·답글·도움됨·도구 평가)은 예시 글을 포함해 모두 로그인해야 한다 */
  HOOK.vote = (w, v) => {
    if (!signedIn()) { S.voted[w.id] = Object.assign({ h: false, s: null }, CLOUD.votes[w.id]); openLogin('평가를 누르려면 로그인하십시오.'); return false; }
    if (!w.cloud) return;
    if (w.mine) { S.voted[w.id] = { h: false, s: null }; toast('내 결과물에는 평가를 누를 수 없습니다.'); return; }
    CLOUD.votes[w.id] = { h: v.h, s: v.s };
    CLOUD.sb.from('work_votes').upsert({ work_id: w.id, user_id: CLOUD.user.id, helpful: !!v.h, verdict: v.s || null }).then(r => { if (r.error) cloudErr(r.error, '평가를 저장하지'); });
  };
  HOOK.comment = (w, text, parent) => {
    if (needLogin('댓글을 남기려면 로그인하십시오.')) return;
    if (!w.cloud) return false;
    if (!w.mine && !S.unlocked[w.id]) { toast(`댓글은 결과물을 연 뒤 남길 수 있습니다(토큰 ${TOKR.unlock}개).`); return; }
    CLOUD.sb.from('comments').insert({ work_id: w.id, user_id: CLOUD.user.id, parent_id: parent ? +parent : null, body: text.slice(0, 200) }).then(r => { if (r.error) return cloudErr(r.error, '댓글을 등록하지'); return loadWorkDetail(w).then(() => openWork(w.id)); });
  };
  /* 결과물 올리기: 파일은 저장소(works 버킷)의 내 폴더에, 공개 부분과 잠긴 부분은 따로 넣는다. 운영자가 확인하면 공개된다 */
  const _openUpload = openUpload;
  openUpload = function (forTool, editId) {
    if (needLogin(editId ? '결과물을 고치려면 로그인하십시오.' : '결과물을 올리려면 로그인하십시오. 올리면 토큰을 받습니다.')) return;
    _openUpload(forTool, editId);
  };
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
  /* 결과물 수정: 본인 글만(서버 edit_work 가 확인). 그림을 바꾸면 새 파일을 먼저 올리고, 성공하면 이전 파일을 지운다.
     그림을 바꾼 공개 결과물은 다시 운영자 확인을 받는다(검토 중) */
  HOOK.edit = (W, ch) => {
    if (needLogin('결과물을 고치려면 로그인하십시오.')) return;
    if (!W.mine) { toast('본인이 올린 결과물만 고칠 수 있습니다.'); return; }
    const er = (id, m) => { const el = document.getElementById(id); if (el) el.textContent = m; };
    if ((ch.title || '').trim().length < 5) { er('eTitle', '제목을 5자 이상 입력하십시오.'); return; }
    const f = ch.file || null;
    if (f && !IMG_T.includes(f.type)) { toast('PNG, GIF, WEBP 그림만 올릴 수 있습니다.'); return; }
    if (f && f.size > 10 * 1024 * 1024) { toast('10MB 이하 파일만 올릴 수 있습니다.'); return; }
    const sb = CLOUD.sb, btn = document.querySelector('#upF button[type=submit]');
    const busy = on => { if (btn) { btn.disabled = on; btn.textContent = on ? '저장하는 중…' : '수정 저장'; } };
    const path = f ? `${CLOUD.user.id}/${uuid4()}.${f.type.split('/')[1]}` : null;
    busy(true);
    const up = f ? sb.storage.from('works').upload(path, f, { contentType: f.type, upsert: false }) : Promise.resolve({ error: null });
    up.then(r => {
      if (r.error) { busy(false); return cloudErr(r.error, '그림을 올리지'); }
      return sb.rpc('edit_work', { p_id: W.id, p_tool: ch.t, p_cat: ch.cat, p_title: ch.title.trim().slice(0, 40), p_star: ch.star, p_sat: ch.sat, p_how: ch.how, p_tries: Math.min(99, Math.max(0, ch.tries | 0)),
        p_prompt: (ch.prompt || '').slice(0, 2000), p_note: (ch.note || '').slice(0, 300), p_file_path: path }).then(r2 => {
        if (r2.error) {
          busy(false); if (path) sb.storage.from('works').remove([path]);
          if (/edit_work|function|schema cache/i.test(r2.error.message || '')) { toast('서버에 결과물 수정 기능(009 SQL)이 아직 적용되지 않았습니다. 운영자에게 알려 주십시오.'); return; }
          return cloudErr(r2.error, '결과물을 고치지');
        }
        const res = r2.data || {};
        if (res.old_path) sb.storage.from('works').remove([res.old_path]);
        Object.assign(W, { t: ch.t, cat: ch.cat, title: ch.title.trim().slice(0, 40), star: ch.star, sat: ch.sat, how: ch.how, tries: Math.min(99, Math.max(0, ch.tries | 0)), prompt: ch.prompt || '', note: ch.note || '',
          hasPrompt: !!(ch.prompt || '').trim(), edited: true, detailLoaded: true });
        if (path) W.img = W.file = pubUrl('works', path);
        if (res.status === 'pending' && !W.pending) { W.pending = true; W.when = W.when.replace(/ · 검토 중$/, '') + ' · 검토 중'; }
        toast(res.status === 'pending' && path ? '결과물이 수정되었습니다. 그림을 바꿔서 운영자 확인 후 다시 공개됩니다.' : '결과물이 수정되었습니다.');
        if (S.step === 'tool') renderTool(); else if (S.step === 'dex') renderDex();
        openWork(W.id);
      });
    });
  };
}
cloudBoot();
