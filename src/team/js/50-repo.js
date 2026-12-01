/* 🔒 이 파일 전체가 잠금 대상이다(서버·저장 연결 코드). 담당자(허준성)만 고치며, 고친 뒤에는 npm run lock:update 로 지문(locks.json)을 갱신한다. */
/* ============================== GitHub 저장소 연결(공통 부분) ==============================
   저장한 견적에 공개 GitHub 저장소를 연결하면, 파일 목록을 읽어 에셋 종류별로 세고 견적 수량과 나란히 보여 준다.
   - 브라우저가 GitHub 공개 API 를 직접 부른다(로그인·토큰 없음, 접속 주소당 시간당 60회).
   - 분류 규칙: 저장소 맨 위의 map-assets.json 이 있으면 그 폴더 지정을 먼저 따르고, 없으면 폴더·파일 이름의 낱말과 확장자로 고른다.
   - '다시 확인'을 누르면 화면이 바로 다시 센다.
   - 즉시 반영: 로그인한 상태에서 '즉시 반영 켜기'를 누르면 견적마다 비밀값을 만들고, 사용자가 저장소에 웹훅을 등록하면
     push 할 때마다 Edge Function github-webhook 이 서버에서 다시 세어 game_repos 에 저장한다. 화면은 내 견적을 열 때 그 결과를 받아 온다.
   - 분류 규칙은 supabase/functions/github-webhook/index.ts 와 같다(test/webhook.test.mjs 가 비교한다). */
const GH = { busy: {}, err: {}, pulled: 0 };
const GH_EXT = { img: /\.(png|gif|webp|jpe?g|aseprite|ase|psd|kra|svg|tga|bmp)$/i, audio: /\.(wav|ogg|mp3|flac|aiff?)$/i, model: /\.(fbx|glb|gltf|obj|blend|vox)$/i, text: /\.(json|ya?ml|csv|txt|ink|yarn|dlg|po)$/i };
const GH_KW = {
  ui: /(^|[\/_\-. ])(ui|gui|hud|icons?|buttons?|fonts?|menus?|cursors?)([\/_\-. ]|$)/i,
  illus: /(^|[\/_\-. ])(illusts?|illustrations?|cgs?|cutscenes?|splash|covers?|keyvisual|portraits?|artworks?)([\/_\-. ]|$)/i,
  bg: /(^|[\/_\-. ])(bgs?|backgrounds?|tiles?|tilesets?|maps?|levels?|stages?|env|environments?|scenes?|terrains?|props?)([\/_\-. ]|$)/i,
  char: /(^|[\/_\-. ])(chars?|characters?|players?|enemy|enemies|monsters?|boss(es)?|npcs?|heroe?s?|units?|sprites?|actors?)([\/_\-. ]|$)/i,
  bgm: /(^|[\/_\-. ])(bgm|musics?|songs?|tracks?|ost|soundtracks?)([\/_\-. ]|$)/i,
  text: /(^|[\/_\-. ])(dialogs?|dialogues?|scripts?|story|texts?|locali[sz]ations?|lang|strings)([\/_\-. ]|$)/i,
};
const GH_SKIP = /(^|\/)(\.git|node_modules|Library|Temp|Logs|obj|bin|build|builds|dist|Packages|\.godot|\.import|addons|vendor|third[_-]?party)(\/|$)/i;
function parseRepo(s) {
  const m = String(s || '').trim().replace(/\.git$/, '').match(/^(?:https?:\/\/(?:www\.)?github\.com\/)?([A-Za-z0-9-]{1,39})\/([A-Za-z0-9._-]{1,100})(?:\/tree\/([^\s?#]{1,100}))?\/?$/);
  return m ? { owner: m[1], repo: m[2], branch: m[3] || null } : null;
}
/* 파일 경로 하나를 에셋 종류로. 모르면 null */
function classifyPath(p, conf) {
  if (GH_SKIP.test(p)) return null;
  if (conf) for (const k of Object.keys(conf)) if ((conf[k] || []).some(pre => p.toLowerCase().startsWith(String(pre).toLowerCase().replace(/^\/+/, '')))) return AS.some(a => a.id === k) ? k : null;
  const dir = p.toLowerCase();
  if (GH_EXT.audio.test(p)) return GH_KW.bgm.test(dir) ? 'bgm' : 'sfx';
  if (GH_EXT.img.test(p)) { for (const k of ['ui', 'illus', 'bg', 'char']) if (GH_KW[k].test(dir)) return k; return 'unsorted'; }
  if (GH_EXT.model.test(p)) return GH_KW.char.test(dir) ? 'char' : GH_KW.bg.test(dir) ? 'bg' : 'unsorted';
  if (GH_EXT.text.test(p) && GH_KW.text.test(dir)) return 'text';
  return null;
}
/* 캐릭터는 파일이 아니라 '종'으로 센다: 캐릭터 폴더 아래 하위 폴더 하나가 1종, 캐릭터 폴더에 바로 놓인 파일은
   이름에서 동작·방향·프레임 번호를 뗀 앞부분이 같으면 1종(slime_idle_0.png, slime_walk_1.png → slime) */
const GH_ANIM = /^(\d+|f\d+|frame\d*|idle|walk|walking|run|running|attack\d*|atk|hit|hurt|jump|fall|die|death|dead|dash|cast|skill\d*|spell|shoot|block|fly|flying|move|moving|roll|crouch|climb|swim|float|spin|land|stand|sit|sleep|talk|emote|sheet|spritesheet|sprites?|anim|animation|up|down|left|right|front|back|side|[nsewlr]|ne|nw|se|sw)$/i;
function charStem(file) {
  const t = file.toLowerCase().replace(/\.[^.]+$/, '').split(/[_\-. ]+/).filter(Boolean);
  while (t.length > 1 && GH_ANIM.test(t[t.length - 1])) t.pop();
  return t.join('_') || file.toLowerCase();
}
function charUnit(p, conf) {
  const low = p.toLowerCase();
  if (conf && Array.isArray(conf.char)) for (const pre of conf.char) {
    const pf = String(pre).toLowerCase().replace(/^\/+/, '').replace(/\/?$/, '/');
    if (low.startsWith(pf)) { const segs = p.slice(pf.length).split('/').filter(Boolean); return pf + (segs.length > 1 ? segs[0].toLowerCase() : charStem(segs[0] || '')); }
  }
  const segs = p.split('/');
  for (let i = segs.length - 2; i >= 0; i--) if (GH_KW.char.test('/' + segs[i] + '/')) {
    const base = segs.slice(0, i + 1).join('/').toLowerCase() + '/';
    return base + (i + 1 < segs.length - 1 ? segs[i + 1].toLowerCase() : charStem(segs[segs.length - 1]));
  }
  return segs.slice(0, -1).join('/').toLowerCase() + '/' + charStem(segs[segs.length - 1]);
}
function countFiles(paths, conf) {
  const out = { unsorted: 0, total: 0 }, kinds = new Set(); AS.forEach(a => { out[a.id] = 0; });
  paths.forEach(p => { const k = classifyPath(p, conf); if (!k) return; out[k] = (out[k] || 0) + 1; out.total++; if (k === 'char') kinds.add(charUnit(p, conf)); });
  out.char_kinds = kinds.size;
  return out;
}
async function ghJson(url) {
  const r = await fetch(url, { headers: { accept: 'application/vnd.github+json' } });
  if (r.status === 404) throw new Error('NOT_FOUND');
  if (r.status === 403 || r.status === 429) throw new Error('RATE');
  if (!r.ok) throw new Error('HTTP ' + r.status);
  return r.json();
}
async function scanRepo(ref) {
  const api = `https://api.github.com/repos/${ref.owner}/${ref.repo}`;
  const branch = ref.branch || (await ghJson(api)).default_branch;
  const tree = await ghJson(`${api}/git/trees/${encodeURIComponent(branch)}?recursive=1`);
  const paths = (tree.tree || []).filter(x => x.type === 'blob').map(x => x.path);
  let conf = null;
  if (paths.includes('map-assets.json')) { try { const r = await fetch(`https://raw.githubusercontent.com/${ref.owner}/${ref.repo}/${encodeURIComponent(branch)}/map-assets.json`); if (r.ok) { const j = await r.json(); if (j && typeof j === 'object') conf = j; } } catch (e) {} }
  return { owner: ref.owner, repo: ref.repo, branch, scan: Object.assign(countFiles(paths, conf), { truncated: !!tree.truncated, conf: !!conf }), at: new Date().toISOString() };
}
function saveRepo(g) {
  saveLocalGames();
  if (!signedIn() || !g.cloudId) return;
  pushGame(g).then(() => {
    if (!g.repo) return CLOUD.sb.from('game_repos').delete().eq('game_id', g.cloudId);
    return CLOUD.sb.from('game_repos').upsert({ game_id: g.cloudId, user_id: CLOUD.user.id, owner: g.repo.owner, repo: g.repo.repo, branch: g.repo.branch, scan: g.repo.scan, scanned_at: g.repo.at });
  }).then(r => { if (r && r.error) cloudErr(r.error, '저장소 정보를 계정에 저장하지'); });
}
function runScan(g, ref) {
  GH.busy[g.id] = true; delete GH.err[g.id]; if (S.step === 'games') VIEWS.games();
  scanRepo(ref).then(res => { g.repo = res; saveRepo(g); toast(`저장소 파일 ${res.scan.total}개를 확인했습니다.`); })
    .catch(e => { GH.err[g.id] = e.message === 'NOT_FOUND' ? '저장소를 찾지 못했습니다. 공개 저장소인지, 주소와 브랜치 이름이 맞는지 확인하십시오.' : e.message === 'RATE' ? 'GitHub 요청 한도(접속 주소당 시간당 60회)에 도달했습니다. 잠시 후 다시 시도하십시오.' : 'GitHub에 연결하지 못했습니다. 잠시 후 다시 시도하십시오.'; })
    .finally(() => { delete GH.busy[g.id]; if (S.step === 'games') VIEWS.games(); });
}
HOOK.gameExtra = g => {
  const busy = GH.busy[g.id], err = GH.err[g.id] ? `<p class="err" role="alert">${esc(GH.err[g.id])}</p>` : '';
  if (!g.repo) return `<form class="grepo" data-grf="${esc(g.id)}"><label class="sr" for="gr-${esc(g.id)}">GitHub 저장소 주소</label><input type="text" id="gr-${esc(g.id)}" placeholder="GitHub 저장소 연결 (예: github.com/내아이디/내게임)" ${busy ? 'disabled' : ''}><button type="submit" class="btn2" ${busy ? 'disabled' : ''}>${busy ? '확인 중…' : '연결'}</button>${err}</form>`;
  const r = g.repo, cnt = g.snap.cnt || {}, rows = AS.filter(a => (cnt[a.id] || 0) > 0 || (r.scan[a.id] || 0) > 0);
  return `<div class="grepo on"><p class="grh"><a href="https://github.com/${esc(r.owner)}/${esc(r.repo)}" target="_blank" rel="noopener noreferrer">github.com/${esc(r.owner)}/${esc(r.repo)} ↗</a><span>${esc(r.branch)} · ${dateTxt(r.at)} 확인${r.scan.conf ? ' · map-assets.json 기준' : ''}</span>
      <button type="button" class="ghost" data-grscan="${esc(g.id)}" ${busy ? 'disabled' : ''}>${busy ? '확인 중…' : '다시 확인'}</button><button type="button" class="ghost" data-groff="${esc(g.id)}">연결 해제</button></p>
    <ul class="grrows">${rows.map(a => { const n = r.scan[a.id] || 0, m = cnt[a.id] || 0, have = a.id === 'char' && r.scan.char_kinds != null ? r.scan.char_kinds : n, pct = m ? Math.min(100, Math.round(have / m * 100)) : have ? 100 : 0; return `<li><span>${a.label}</span><span class="gbar" aria-hidden="true"><i style="width:${pct}%"></i></span><b>${a.id === 'char' && r.scan.char_kinds != null ? `${r.scan.char_kinds}종 · 파일 ${n}개` : `파일 ${n}개`}</b><em>견적 ${m}${a.unit}</em></li>`; }).join('')}</ul>
    ${doneHTML(g)}${hookHTML(g)}
    <p class="grnote">파일 수와 견적 수량은 단위가 다를 수 있습니다(캐릭터 1종에 그림 여러 장 등). 분류하지 못한 그림·모델 ${r.scan.unsorted}개${r.scan.truncated ? ' · 파일이 많아 일부만 셌습니다' : ''}. 폴더를 직접 지정하려면 저장소 맨 위에 map-assets.json 을 두십시오(예: {"char": ["Assets/Characters"]}).</p>${err}</div>`;
};
document.addEventListener('submit', e => {
  const f = e.target.closest('[data-grf]'); if (!f) return; e.preventDefault();
  const g = GAMES.find(x => x.id === f.dataset.grf); if (!g) return;
  const ref = parseRepo(f.querySelector('input').value);
  if (!ref) { GH.err[g.id] = '‘아이디/저장소’ 또는 github.com 주소 형식으로 입력하십시오.'; VIEWS.games(); return; }
  runScan(g, ref);
});
document.addEventListener('click', e => {
  const s = e.target.closest('[data-grscan]'), o = e.target.closest('[data-groff]');
  if (s) { const g = GAMES.find(x => x.id === s.dataset.grscan); if (g && g.repo) runScan(g, g.repo); }
  if (o) { const g = GAMES.find(x => x.id === o.dataset.groff); if (!g) return; g.repo = null; g.completedAt = null; delete GH.err[g.id]; saveRepo(g); toast('저장소 연결을 해제했습니다.'); VIEWS.games(); }
});

/* ---------- 프로젝트 완료: 실제 에셋 수를 장르별 권장 수량 보정에 보탠다(010 SQL) ---------- */
function doneHTML(g) {
  if (!CLOUD.on || !signedIn() || !g.cloudId || !g.repo || !(g.repo.scan.total > 0)) return '';
  if (g.completedAt) return `<div class="gdone on"><p><b>프로젝트 완료</b> ${dateTxt(g.completedAt)} · 이 저장소의 실제 에셋 수가 같은 장르의 권장 수량 보정에 반영됩니다.</p><button type="button" class="ghost" data-gdone="${esc(g.id)}" data-v="off">완료 취소</button></div>`;
  return `<div class="gdone"><p><b>게임을 다 만들었나요?</b> 완료로 표시하면 이 저장소에서 센 실제 에셋 수가 같은 장르를 고르는 다른 이용자의 권장 수량 보정에 쓰입니다. 숫자만 쓰이며 저장소 주소와 계정은 공개되지 않습니다.</p><button type="button" class="btn2" data-gdone="${esc(g.id)}" data-v="on">프로젝트 완료로 표시</button></div>`;
}
document.addEventListener('click', e => {
  const b = e.target.closest('[data-gdone]'); if (!b) return;
  const g = GAMES.find(x => x.id === b.dataset.gdone); if (!g || !g.repo || !signedIn() || !g.cloudId) return;
  const at = b.dataset.v === 'on' ? new Date().toISOString() : null; b.disabled = true;
  pushGame(g).then(() => CLOUD.sb.from('game_repos').upsert(repoRow(g, { completed_at: at }))).then(r => {
    b.disabled = false;
    if (r && r.error) { if (/completed_at|column/i.test(r.error.message || '')) toast('서버에 프로젝트 완료 기능(010 SQL)이 아직 적용되지 않았습니다. 운영자에게 알려 주십시오.'); else cloudErr(r.error, at ? '완료로 표시하지' : '완료를 취소하지'); return; }
    g.completedAt = at; saveLocalGames();
    toast(at ? '프로젝트를 완료로 표시했습니다. 실제 에셋 수가 장르별 권장 수량 보정에 반영됩니다.' : '프로젝트 완료를 취소했습니다.');
    if (typeof loadGenreStats === 'function') loadGenreStats();
    if (S.step === 'games') VIEWS.games();
  });
});

/* ---------- 즉시 반영(커밋할 때마다 다시 세기) ---------- */
const hookUrl = g => `${String(CFG.supabaseUrl || '').replace(/\/$/, '')}/functions/v1/github-webhook?g=${g.cloudId}`;
function hookHTML(g) {
  if (!CLOUD.on) return '';
  if (!signedIn() || !g.cloudId) return '<p class="grnote">로그인한 상태에서 저장한 견적은 커밋할 때마다 자동으로 다시 세도록 설정할 수 있습니다.</p>';
  const h = g.hook || {};
  if (!h.secret) return `<div class="ghook"><p><b>즉시 반영</b> 저장소에 커밋(push)할 때마다 자동으로 다시 셉니다.</p><button type="button" class="btn2" data-ghon="${esc(g.id)}">즉시 반영 켜기</button></div>`;
  const st = h.error ? `<span class="hk bad">문제: ${esc(h.error)}</span>` : h.at ? `<span class="hk ok">연결됨 · 마지막 신호 ${dateTxt(h.at)} ${new Date(h.at).toTimeString().slice(0, 5)}</span>` : '<span class="hk wait">GitHub에서 아직 신호가 오지 않았습니다. 아래 순서로 웹훅을 등록하십시오.</span>';
  return `<details class="ghook" ${h.at && !h.error ? '' : 'open'}><summary><b>즉시 반영 켜짐</b> ${st}</summary>
    <ol>
      <li>GitHub 저장소 → <b>Settings</b> → <b>Webhooks</b> → <b>Add webhook</b>을 엽니다. <a href="https://github.com/${esc(g.repo.owner)}/${esc(g.repo.repo)}/settings/hooks/new" target="_blank" rel="noopener noreferrer">바로 열기 ↗</a></li>
      <li><b>Payload URL</b>에 아래 주소를 넣습니다.<span class="cp"><input type="text" readonly value="${esc(hookUrl(g))}" aria-label="Payload URL"><button type="button" class="btn2" data-gcopy="${esc(hookUrl(g))}">복사</button></span></li>
      <li><b>Content type</b>은 <code>application/json</code>을 고릅니다.</li>
      <li><b>Secret</b>에 아래 값을 넣습니다. 이 값은 이 견적 전용이며 다른 곳에 공유하지 마십시오.<span class="cp"><input type="text" readonly value="${esc(h.secret)}" aria-label="Secret"><button type="button" class="btn2" data-gcopy="${esc(h.secret)}">복사</button></span></li>
      <li>이벤트는 <b>Just the push event</b>를 그대로 두고 <b>Add webhook</b>을 누릅니다. 위 상태가 '연결됨'으로 바뀌면 끝입니다(내 견적 화면을 다시 열면 바뀝니다).</li>
    </ol>
    <p class="grnote">${esc(g.repo.branch || '기본')} 브랜치에 push 할 때만 다시 셉니다. 끄려면 아래 버튼을 누르고 GitHub의 웹훅도 지우십시오.</p>
    <button type="button" class="ghost" data-ghoff="${esc(g.id)}">즉시 반영 끄기</button></details>`;
}
function newSecret() { const b = new Uint8Array(24); crypto.getRandomValues(b); return [...b].map(x => x.toString(16).padStart(2, '0')).join(''); }
function repoRow(g, extra) { return Object.assign({ game_id: g.cloudId, user_id: CLOUD.user.id, owner: g.repo.owner, repo: g.repo.repo, branch: g.repo.branch, scan: g.repo.scan, scanned_at: g.repo.at }, extra); }
document.addEventListener('click', e => {
  const on = e.target.closest('[data-ghon]'), off = e.target.closest('[data-ghoff]'), cp = e.target.closest('[data-gcopy]');
  if (cp) { const v = cp.dataset.gcopy; (navigator.clipboard ? navigator.clipboard.writeText(v) : Promise.reject()).then(() => toast('복사되었습니다.'), () => { const i = cp.previousElementSibling; if (i) { i.select(); toast('선택된 글자를 Ctrl+C로 복사하십시오.'); } }); return; }
  if (!on && !off) return;
  const g = GAMES.find(x => x.id === (on || off).dataset[on ? 'ghon' : 'ghoff']); if (!g || !g.repo || !signedIn() || !g.cloudId) return;
  const secret = on ? newSecret() : null;
  pushGame(g).then(() => CLOUD.sb.from('game_repos').upsert(repoRow(g, { hook_secret: secret, hook_at: null, hook_error: null }))).then(r => {
    if (r && r.error) return cloudErr(r.error, on ? '즉시 반영을 켜지' : '즉시 반영을 끄지');
    g.hook = secret ? { secret, at: null, error: null } : null;
    toast(on ? '즉시 반영이 켜졌습니다. 안내에 따라 GitHub에 웹훅을 등록하십시오.' : '즉시 반영이 꺼졌습니다. GitHub 저장소의 웹훅도 지우십시오.');
    if (S.step === 'games') VIEWS.games();
  });
});
/* 내 견적을 열 때 서버가 다시 센 결과(즉시 반영)와 웹훅 상태를 받아 온다 */
function pullRepos() {
  if (!signedIn() || Date.now() - GH.pulled < 4000) return;
  GH.pulled = Date.now();
  const COLS = 'game_id,owner,repo,branch,scan,scanned_at,hook_secret,hook_at,hook_error', q = cols => CLOUD.sb.from('game_repos').select(cols);
  q(COLS + ',completed_at').then(r => r.error && /completed_at|column/i.test(r.error.message || '') ? q(COLS) : r).then(r => {
    if (r.error) return;
    let changed = false;
    (r.data || []).forEach(x => {
      const g = GAMES.find(y => y.cloudId === x.game_id); if (!g) return;
      const repo = { owner: x.owner, repo: x.repo, branch: x.branch, scan: x.scan || {}, at: x.scanned_at || (g.repo && g.repo.at) || new Date().toISOString() };
      const hook = x.hook_secret ? { secret: x.hook_secret, at: x.hook_at, error: x.hook_error } : null;
      const done = x.completed_at || null;
      if (JSON.stringify([g.repo, g.hook || null, g.completedAt || null]) !== JSON.stringify([repo, hook, done])) { g.repo = repo; g.hook = hook; g.completedAt = done; changed = true; }
    });
    if (changed) { saveLocalGames(); if (S.step === 'games' && !$('#md').open) VIEWS.games(); }
  });
}
const _gamesView = VIEWS.games;
VIEWS.games = function () { _gamesView(); pullRepos(); };
