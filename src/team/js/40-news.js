/* 🔒 이 파일 전체가 잠금 대상이다(서버·저장 연결 코드). 담당자(허준성)만 고치며, 고친 뒤에는 npm run lock:update 로 지문(locks.json)을 갱신한다. */
/* ============================== 도구 소식 ==============================
   서버의 news_items(공식 채널에서 자동 수집)와 notices(운영자가 쓴 가격·약관 변경 안내)를 보여 준다.
   - '내 도구' = 내 정보의 보유 도구 + 저장한 견적에 들어간 도구.
   - 서버 설정이 없으면 아무것도 보이지 않는다. */
const NEWS = { loaded: false, loading: null, items: [], filter: 'mine', kind: 'all' };
const NKIND = { price: '가격', terms: '약관', release: '새 버전', other: '소식', risk: '주의', todo: '할 일', info: '안내' };
function loadNews() {
  if (!CLOUD.on) return Promise.resolve();
  if (NEWS.loading) return NEWS.loading;
  const sb = CLOUD.sb;
  NEWS.loading = Promise.all([
    sb.from('news_items').select('id,tool_id,title,url,summary,kind,published_at,created_at').order('published_at', { ascending: false, nullsFirst: false }).limit(200),
    sb.from('notices').select('id,tool_id,severity,title,body,action,source_url,effective_on,created_at').order('created_at', { ascending: false }).limit(50),
  ]).then(([nr, cr]) => {
    const a = (nr.data || []).map(n => ({ key: 'n' + n.id, t: n.tool_id, title: n.title, url: n.url, body: n.summary || '', kind: n.kind || 'other', at: n.published_at || n.created_at, src: 'feed' }));
    const b = (cr.data || []).map(n => ({ key: 'c' + n.id, t: n.tool_id, title: n.title, url: n.source_url || '', body: n.body + (n.action ? ' · 할 일: ' + n.action : ''), kind: n.severity || 'info', at: n.effective_on || n.created_at, src: 'notice' }));
    NEWS.items = a.concat(b).filter(x => tool(x.t)).sort((x, y) => new Date(y.at || 0) - new Date(x.at || 0));
    NEWS.loaded = true;
  }).catch(e => { NEWS.loading = null; if (window.console) console.warn('[MAP] 소식을 불러오지 못함', e && e.message); });
  return NEWS.loading;
}
function myToolIds() {
  const ids = new Set(PF.own);
  GAMES.forEach(g => ((g.sum && g.sum.tools) || []).forEach(n => { const t = COMM.tools.find(x => x.name === n); if (t) ids.add(t.id); }));
  return ids;
}
const newsSeen = () => { try { return localStorage.getItem('map.newsSeen') || ''; } catch (e) { return ''; } };
function newsLine(x, withTool) {
  const t = tool(x.t), d = x.at ? dateTxt(x.at) : '';
  const title = x.url && /^https?:\/\//.test(x.url) ? `<a href="${esc(x.url)}" target="_blank" rel="noopener noreferrer">${esc(x.title)} ↗</a>` : esc(x.title);
  return `<li class="nw ${x.src === 'notice' ? 'notice' : ''}"><div class="nh">${withTool && t ? `<button type="button" class="tbtn" data-tool="${t.id}">${esc(t.name)}</button>` : ''}<span class="nk k-${esc(x.kind)}">${NKIND[x.kind] || '소식'}</span>${x.src === 'notice' ? '<span class="nk">운영자 안내</span>' : ''}<time>${d}</time></div>
    <p class="nt">${title}</p>${x.body ? `<p class="nb">${esc(x.body)}</p>` : ''}</li>`;
}
/* 도구 페이지: 그 도구의 최근 소식 5개 */
HOOK.toolExtra = t => {
  if (!CLOUD.on) return '';
  if (!NEWS.loaded) { loadNews().then(() => { if (S.step === 'tool' && S.toolId === t.id && !$('#md').open) renderTool(); }); return ''; }
  const list = NEWS.items.filter(x => x.t === t.id).slice(0, 5);
  return `<section class="sect" aria-labelledby="nwT"><h2 id="nwT">소식</h2>${list.length ? `<ul class="nws">${list.map(x => newsLine(x, false)).join('')}</ul>` : '<p class="qsub">아직 모은 소식이 없습니다. 공식 채널의 새 글은 하루 한 번 모읍니다.</p>'}</section>`;
};
VIEWS.news = () => {
  hidePeek();
  if (!CLOUD.on) { go('home'); return; }
  if (!NEWS.loaded) { $('#main').innerHTML = '<div class="qhead"><div><p class="kick">도구 소식</p><h1 class="qtitle">도구 소식</h1><p class="qsub">소식을 불러오는 중입니다…</p></div></div>'; nav(''); hud(); loadNews().then(() => { if (S.step === 'news') VIEWS.news(); }); return; }
  const mine = myToolIds(), seen = newsSeen();
  let list = NEWS.items.filter(x => NEWS.filter === 'all' || mine.has(x.t));
  if (NEWS.kind !== 'all') list = list.filter(x => NEWS.kind === 'change' ? ['price', 'terms', 'risk', 'todo'].includes(x.kind) : x.kind === NEWS.kind);
  const fresh = x => seen && x.at && x.at > seen;
  $('#main').innerHTML = `<div class="qhead"><div><p class="kick">도구 소식</p><h1 class="qtitle">도구 소식</h1><p class="qsub">도구 공식 채널(블로그, 변경 기록, 릴리스)에서 모은 소식과 운영자의 가격·약관 안내입니다. 분류는 제목의 낱말로 정한 것이라 틀릴 수 있으므로 원문을 확인하십시오.</p></div></div>
    <div class="dexbar"><div class="tabs" role="group" aria-label="범위"><button type="button" class="tab" data-nf="mine" aria-pressed="${NEWS.filter === 'mine'}">내 도구 ${mine.size ? mine.size + '개' : ''}</button><button type="button" class="tab" data-nf="all" aria-pressed="${NEWS.filter === 'all'}">전체</button></div>
      <div class="tabs" role="group" aria-label="분류">${[['all', '모든 분류'], ['change', '가격·약관'], ['release', '새 버전']].map(([k, l]) => `<button type="button" class="tab" data-nk="${k}" aria-pressed="${NEWS.kind === k}">${l}</button>`).join('')}</div></div>
    ${NEWS.filter === 'mine' && !mine.size ? '<p class="qsub">‘내 정보’에 보유 도구를 등록하거나 견적을 저장하면 그 도구의 소식만 모아 볼 수 있습니다.</p>' : ''}
    ${list.length ? `<ul class="nws">${list.slice(0, 80).map(x => newsLine(x, true).replace('<li class="nw', fresh(x) ? '<li class="nw fresh' : '<li class="nw')).join('')}</ul>` : '<p class="qsub" style="margin-top:12px">표시할 소식이 없습니다.</p>'}`;
  nav(''); hud();
  try { localStorage.setItem('map.newsSeen', new Date().toISOString()); } catch (e) {}
};
document.addEventListener('click', e => {
  const f = e.target.closest('[data-nf]'), k = e.target.closest('[data-nk]');
  if (f) { NEWS.filter = f.dataset.nf; VIEWS.news(); } else if (k) { NEWS.kind = k.dataset.nk; VIEWS.news(); }
});
/* 처음 화면 메뉴: '내 도구'에 새 소식이 있을 때만 메뉴를 더한다(메뉴가 화면 밖으로 길어지지 않게) */
function freshMine() { if (!CLOUD.on || !NEWS.loaded) return 0; const seen = newsSeen(), mine = myToolIds(); return seen ? NEWS.items.filter(x => mine.has(x.t) && x.at && x.at > seen).length : NEWS.items.filter(x => mine.has(x.t)).length; }
const _homeItems = HOOK.homeItems;
HOOK.homeItems = () => {
  let items = [], n = 0;
  try { items = _homeItems ? _homeItems() : []; n = freshMine(); } catch (e) { reportErr(e); }
  if (n) items.push(['news', `도구 소식 · 새 글 ${n}`, `보유하거나 견적에 넣은 도구의 새 소식이 ${n}건 있습니다(새 버전, 가격, 약관)`]);
  return items;
};
/* 도감 위쪽에 소식 보기 버튼 */
const _renderDex = renderDex;
renderDex = function () { _renderDex(); if (!CLOUD.on) return; const h = document.querySelector('#main .qhead'); if (h && !h.querySelector('[data-go="news"]')) { const b = document.createElement('button'); b.type = 'button'; b.className = 'btn2'; b.dataset.go = 'news'; b.textContent = '도구 소식'; h.appendChild(b); } };
if (CLOUD.on) loadNews().then(() => { if (S.step === 'home' && freshMine()) refreshHome(); });
