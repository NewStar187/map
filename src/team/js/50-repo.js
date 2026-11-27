/* ============================== GitHub 저장소 연결(공통 부분) ==============================
   저장한 견적에 공개 GitHub 저장소를 연결하면, 파일 목록을 읽어 에셋 종류별로 세고 견적 수량과 나란히 보여 준다.
   - 브라우저가 GitHub 공개 API 를 직접 부른다(로그인·토큰 없음, 접속 주소당 시간당 60회).
   - 분류 규칙: 저장소 맨 위의 map-assets.json 이 있으면 그 폴더 지정을 먼저 따르고, 없으면 폴더·파일 이름의 낱말과 확장자로 고른다.
   - '다시 확인'은 사용자가 누를 때 한다. 자동으로 다시 세는 방식(즉시 반영 / 정한 시각)은 정해지면 서버 작업이 game_repos 표를 같이 쓴다. */
const GH = { busy: {}, err: {} };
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
function countFiles(paths, conf) {
  const out = { unsorted: 0, total: 0 }; AS.forEach(a => { out[a.id] = 0; });
  paths.forEach(p => { const k = classifyPath(p, conf); if (!k) return; out[k] = (out[k] || 0) + 1; out.total++; });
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
    <ul class="grrows">${rows.map(a => { const n = r.scan[a.id] || 0, m = cnt[a.id] || 0, pct = m ? Math.min(100, Math.round(n / m * 100)) : n ? 100 : 0; return `<li><span>${a.label}</span><span class="gbar" aria-hidden="true"><i style="width:${pct}%"></i></span><b>파일 ${n}개</b><em>견적 ${m}${a.unit}</em></li>`; }).join('')}</ul>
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
  if (o) { const g = GAMES.find(x => x.id === o.dataset.groff); if (!g) return; g.repo = null; delete GH.err[g.id]; saveRepo(g); toast('저장소 연결을 해제했습니다.'); VIEWS.games(); }
});
