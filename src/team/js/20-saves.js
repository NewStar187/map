/* 🔒 이 파일 전체가 잠금 대상이다(서버·저장 연결 코드). 담당자(허준성)만 고치며, 고친 뒤에는 npm run lock:update 로 지문(locks.json)을 갱신한다. */
/* ============================== 견적 저장 · 내 견적 ==============================
   서버 없이도 이 브라우저(localStorage)에 저장한다. 로그인하면 계정(games 표)에 저장하고,
   로그인 전에 저장한 견적은 로그인할 때 계정으로 옮긴다. */
/* 새 화면이 저장한 견적인지 확인한다. 이전 화면(classic)이 같은 games 표에 저장한 견적은 모양이 달라 여기서 뺀다 */
const isTeamGame = g => !!(g && g.id && g.snap && g.snap.ans && g.sum && Array.isArray(g.sum.tools));
const GAMES = (() => { try { const v = JSON.parse(localStorage.getItem('map.games') || '[]'); return Array.isArray(v) ? v.filter(isTeamGame) : []; } catch (e) { return []; } })();
let GNEW = null, GREN = null;
function saveLocalGames() { try { localStorage.setItem('map.games', JSON.stringify(GAMES.filter(g => !g.cloudId))); } catch (e) {} }
/* 지금 견적 조건 전체(직접 만든 장르 포함) */
function flowSnap() {
  return { ans: JSON.parse(JSON.stringify(S.ans)), cnt: S.cnt ? Object.assign({}, S.cnt) : null, cntFor: S.cntFor, chars: S.chars ? S.chars.map(c => ({ name: c.name, anim: c.anim })) : null, focus: S.focus.slice(), swap: Object.assign({}, S.swap || {}),
    genres: QG('genre').opts.filter(o => /^c-/.test(o[0]) && S.ans.genre.includes(o[0])).map(o => ({ id: o[0], label: o[1], desc: o[2], gen: GEN[o[0]], basis: GBASIS[o[0]] })),
    opts: ['style', 'view'].flatMap(k => QG(k).opts.filter(o => OBASE[o[0]] && S.ans[k].includes(o[0])).map(o => ({ q: k, id: o[0], label: o[1], desc: o[2], base: OBASE[o[0]] }))) };
}
function flowLoad(f) {
  resetFlow();
  const remap = {};
  (f.genres || []).forEach(g => {
    const ex = QG('genre').opts.find(o => o[1] === g.label);
    if (ex) { remap[g.id] = ex[0]; return; }
    const id = 'c-' + (++CG); QG('genre').opts.push([id, g.label, g.desc || '직접 만든 장르']); GEN[id] = Object.assign({}, g.gen || {}); if (g.basis) GBASIS[id] = g.basis; remap[g.id] = id;
  });
  (f.opts || []).forEach(o => {
    if (!OPTX[o.q] || !QG(o.q).opts.some(x => x[0] === o.base)) return;
    const ex = QG(o.q).opts.find(x => x[1] === o.label);
    if (ex) { remap[o.id] = ex[0]; return; }
    const id = OPTX[o.q].pre + (++OCN); QG(o.q).opts.push([id, o.label, o.desc || '']); OBASE[id] = o.base; remap[o.id] = id;
  });
  S.ans = JSON.parse(JSON.stringify(f.ans || S.ans));
  S.ans.genre = S.ans.genre.map(id => remap[id] || id).filter(id => QG('genre').opts.some(o => o[0] === id));
  ['style', 'view'].forEach(k => { S.ans[k] = (S.ans[k] || []).map(id => remap[id] || id).filter(id => QG(k).opts.some(o => o[0] === id)); });
  S.ans.budget = (S.ans.budget || []).filter(id => budgetWon(id) != null); /* 직접 입력한 예산(c:금액)도 유지한다 */
  if (f.cnt) { S.cnt = Object.assign({}, f.cnt); S.cntFor = S.ans.genre.join(','); S.chars = Array.isArray(f.chars) ? f.chars.map(c => newChar(c.name, c.anim)) : seedChars(S.cnt.char); }
  S.focus = (f.focus || []).slice(); S.swap = Object.assign({}, f.swap || {});
  ensureCounts();
}
/* 목록 카드에 보일 요약 */
function quoteSummary() {
  const R = compute(), p = R.plan;
  return { price: p.price, once: p.once || 0, B: Number.isFinite(R.B) ? R.B : null, unlimited: R.B === Infinity, guess: R.guess, assets: R.assetTotal, make: R.make,
    tools: p.groups.filter(g => g.paid || g.own).map(g => g.n), rows: Object.fromEntries(R.assets.map(x => [x.id, p.rows[x.id].n])),
    game: ['genre', 'style', 'view'].map(id => S.ans[id].length ? S.ans[id].map(x => labelOf(id, x)).join('·') : null).filter(Boolean).join(' / ') || '조건 없음' };
}
function gameName() { const g = S.ans.genre.map(id => labelOf('genre', id)); return ((g.length ? g.join('·') : '이름 없는 게임') + ' 견적').slice(0, 30); }

/* 견적 저장: 누르면 바로 저장하고 내 견적 화면으로 간다. 이름은 내 견적 화면에서 바꾼다 */
HOOK.save = () => {
  /* 서버가 켜진 사이트에서 로그인하지 않았으면(게스트) 저장하지 않고 로그인을 권한다. 로그인하고 돌아오면 이 견적을 바로 저장한다 */
  if (CLOUD.on && !signedIn()) { try { sessionStorage.setItem('map.saveAfter', '1'); } catch (e) {} openLogin('견적서를 저장하고 관리하려면 로그인하십시오. 작성 중인 견적은 그대로 이어지고, 로그인하면 바로 저장됩니다.'); return; }
  ensureCounts();
  const g = { id: 'g' + Date.now().toString(36), name: gameName(), at: new Date().toISOString(), snap: flowSnap(), sum: quoteSummary() };
  GAMES.unshift(g); GNEW = g.id; saveLocalGames();
  if (signedIn()) pushGame(g);
  toast(signedIn() ? '견적이 내 계정에 저장되었습니다.' : CLOUD.on ? '견적이 이 브라우저에 저장되었습니다. 로그인하면 계정으로 옮겨집니다.' : '견적이 저장되었습니다.');
  go('games');
};
HOOK.gamesDesc = () => CLOUD.on && !signedIn() ? '로그인하면 저장한 견적서를 확인하고 관리할 수 있습니다' : GAMES.length ? `저장한 견적서 ${GAMES.length}개를 확인하고 GitHub 저장소의 진행 상황과 비교합니다` : '저장한 견적서를 다시 확인합니다. 견적서 화면에서 ‘견적 저장’을 누르면 여기에 모입니다';

/* 서버: 내 견적 */
function gameRow(g) {
  return { id: g.cloudId, user_id: CLOUD.user.id, name: g.name, quote_kind: 'one', setup: g.snap.ans, picks: g.sum.rows || {}, qty: g.snap.cnt || {}, data: { v: 'team1', id: g.id, name: g.name, at: g.at, snap: g.snap, sum: g.sum, repo: g.repo || null } };
}
function pushGame(g) {
  if (!signedIn()) return Promise.resolve();
  if (!g.cloudId) g.cloudId = uuid4();
  saveLocalGames();
  return CLOUD.sb.from('games').upsert(gameRow(g)).then(r => { if (r.error) { cloudErr(r.error, '견적을 계정에 저장하지'); } });
}
function loadGames() {
  return CLOUD.sb.from('games').select('id,name,data,updated_at').order('updated_at', { ascending: false }).then(r => {
    if (r.error) throw r.error;
    const mine = (r.data || []).filter(x => x.data && x.data.v === 'team1' && isTeamGame(x.data)).map(x => Object.assign({}, x.data, { cloudId: x.id, name: x.name || x.data.name }));
    const local = GAMES.filter(g => !g.cloudId);
    GAMES.length = 0; mine.forEach(g => GAMES.push(g));
    local.forEach(g => { GAMES.unshift(g); pushGame(g); });
    if (local.length) toast(`로그인 전에 저장한 견적 ${local.length}개를 계정으로 옮겼습니다.`);
    saveLocalGames();
  });
}
CLOUD.after.push(kind => {
  if (kind === 'in') loadGames().then(() => {
    let after = false; try { after = sessionStorage.getItem('map.saveAfter') === '1'; sessionStorage.removeItem('map.saveAfter'); } catch (e) {}
    if (after && S.step === 'receipt') { HOOK.save(); return; }
    if (S.step === 'games') VIEWS.games(); if (S.step === 'home') refreshHome();
  }).catch(e => cloudErr(e, '저장한 견적을 불러오지'));
  else { for (let i = GAMES.length - 1; i >= 0; i--) if (GAMES[i].cloudId) GAMES.splice(i, 1); }
});
function deleteGame(g) {
  const i = GAMES.indexOf(g); if (i < 0) return; GAMES.splice(i, 1); saveLocalGames();
  if (g.cloudId && signedIn()) CLOUD.sb.from('games').delete().eq('id', g.cloudId).then(r => { if (r.error) cloudErr(r.error, '견적을 지우지'); });
}

/* 처음 화면 메뉴와 내 견적 화면 */
HOOK.homeItems = () => {
  const out = [];
  return out;
};
const dateTxt = iso => { const d = new Date(iso); return `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')}`; };
VIEWS.games = () => {
  hidePeek();
  if (CLOUD.on && !signedIn()) {
    $('#main').innerHTML = `<div class="qhead"><div><p class="kick">내 견적</p><h1 class="qtitle">내 견적</h1><p class="qsub">견적서 저장과 관리는 로그인한 계정에서만 할 수 있습니다.</p></div></div>
      <div class="gloginp"><p>Google로 로그인하면 견적서를 저장하고, 이름을 바꾸고, GitHub 저장소와 연결해 진행 상황을 비교할 수 있습니다.${GAMES.length ? ` 이 브라우저에 남아 있는 견적서 ${GAMES.length}개는 로그인하면 계정으로 옮겨집니다.` : ''}</p>
      <button type="button" class="btn gold" data-lg-open>Google로 로그인</button></div>`;
    nav(''); hud(); return;
  }
  const card = g => `<article class="gcard ${g.id === GNEW ? 'new' : ''}" data-gid="${esc(g.id)}">
      <div class="gtop"><div>${GREN === g.id ? `<form class="gren" data-grenf="${esc(g.id)}"><label class="sr" for="gn-${esc(g.id)}">견적 이름</label><input type="text" id="gn-${esc(g.id)}" maxlength="30" value="${esc(g.name)}"><button type="submit" class="btn2">저장</button><button type="button" class="ghost" data-grenx>취소</button></form>` : `<h2>${esc(g.name)} <button type="button" class="ghost gren-b" data-gren="${esc(g.id)}" aria-label="${esc(g.name)} 이름 바꾸기">이름 바꾸기</button></h2>`}<p>${esc(g.sum.game)} · ${dateTxt(g.at)}${g.cloudId ? ' · 계정에 저장됨' : ' · 이 브라우저'}</p></div>
        <div class="gsum"><b>월 ${fmtW(g.sum.price)}</b>${g.sum.once ? `<span>한 번 구매 ${fmtW(g.sum.once)}</span>` : ''}</div></div>
      <p class="gtools">${g.sum.tools.length ? g.sum.tools.map(n => `<span>${esc(n)}</span>`).join('') : '<span>무료·직접 제작</span>'}<em>에셋 ${g.sum.assets}개 · 총 제작 ${g.sum.make}장</em></p>
      ${HOOK.gameExtra ? HOOK.gameExtra(g) : ''}
      <div class="gacts"><button type="button" class="btn2" data-gopen="${esc(g.id)}">견적서 열기</button><button type="button" class="ghost" data-gdel="${esc(g.id)}">삭제</button></div></article>`;
  $('#main').innerHTML = `<div class="qhead"><div><p class="kick">내 견적</p><h1 class="qtitle">내 견적</h1><p class="qsub">${GAMES.length ? '저장한 견적서입니다. 열면 저장할 때의 조건으로 견적을 다시 계산합니다(가격은 지금 기준).' : '저장한 견적이 없습니다. 견적서 화면에서 ‘견적 저장’을 누르면 여기에 표시됩니다.'}${CLOUD.on && !signedIn() ? ' 로그인하면 계정에 보관됩니다.' : ''}</p></div>
    <button type="button" class="btn gold" data-go="new">새 견적 작성</button></div>
    <div class="glist">${GAMES.map(card).join('')}</div>`;
  nav(''); hud();
  if (GNEW) { const el = document.querySelector('.gcard.new'); if (el) el.scrollIntoView({ block: 'nearest' }); setTimeout(() => { GNEW = null; }, 2400); }
};
document.addEventListener('click', e => {
  const o = e.target.closest('[data-gopen]'), d = e.target.closest('[data-gdel]');
  if (o) { const g = GAMES.find(x => x.id === o.dataset.gopen); if (!g) return; flowLoad(g.snap); S.lastFlow = 'receipt'; go('receipt'); return; }
  if (d) {
    const g = GAMES.find(x => x.id === d.dataset.gdel); if (!g) return;
    if (d.dataset.arm !== '1') { d.dataset.arm = '1'; d.textContent = '한 번 더 누르면 삭제'; setTimeout(() => { if (d.isConnected) { d.dataset.arm = ''; d.textContent = '삭제'; } }, 3000); return; }
    deleteGame(g); toast('견적이 삭제되었습니다.'); VIEWS.games();
  }
});

/* Google 로그인으로 다른 주소에 다녀오는 동안 작성 중이던 견적을 잃지 않게 잠시 보관한다 */
function stashFlow() { try { sessionStorage.setItem('map.resume', JSON.stringify({ step: S.step, qi: S.qi, toolId: S.toolId, snap: flowSnap() })); } catch (e) {} }
function resumeFlow() {
  let r = null; try { r = JSON.parse(sessionStorage.getItem('map.resume') || 'null'); sessionStorage.removeItem('map.resume'); } catch (e) {}
  if (!r || !r.snap) return false;
  flowLoad(r.snap); S.qi = Math.min(+r.qi || 0, QS.length - 1); S.toolId = r.toolId || null;
  const step = ['q', 'assets', 'score', 'receipt', 'dex', 'tool', 'games', 'news'].includes(r.step) ? r.step : 'home';
  if (FLOW.includes(step)) S.lastFlow = step;
  return step;
}

/* 견적 이름 바꾸기 */
document.addEventListener('click', e => {
  const b = e.target.closest('[data-gren]'), x = e.target.closest('[data-grenx]');
  if (b) { GREN = b.dataset.gren; VIEWS.games(); const i = document.querySelector('.gren input'); if (i) { i.focus(); i.select(); } }
  else if (x) { GREN = null; VIEWS.games(); }
});
document.addEventListener('submit', e => {
  const f = e.target.closest('[data-grenf]'); if (!f) return; e.preventDefault();
  const g = GAMES.find(y => y.id === f.dataset.grenf), v = f.querySelector('input').value.trim().slice(0, 30);
  if (!g || !v) return;
  g.name = v; GREN = null; saveLocalGames(); if (signedIn() && g.cloudId) pushGame(g);
  toast('견적 이름을 바꿨습니다.'); VIEWS.games();
});
document.addEventListener('click', e => { if (e.target.closest('[data-lg-open]')) openLogin('로그인하면 견적서를 저장하고 관리할 수 있습니다.'); });
