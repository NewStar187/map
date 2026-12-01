// @ts-nocheck
// GitHub 저장소 즉시 반영: 사용자의 저장소에 push 가 생기면 GitHub 가 이 함수를 부르고,
// 함수는 서명을 확인한 뒤 공개 저장소의 파일 목록을 다시 세어 game_repos.scan 을 고친다.
// Supabase Edge Function(Deno). 대시보드 편집기에 이 파일 하나를 붙여 넣고, JWT 확인(Verify JWT)은 끈다.
// 부르는 주소: https://<프로젝트>.supabase.co/functions/v1/github-webhook?g=<견적 id>
// 비밀 값(대시보드 → Edge Functions → Secrets)
//   GITHUB_TOKEN  선택. 넣지 않으면 GitHub 공개 API 를 로그인 없이 부른다(서버 주소당 시간당 60회).
//                 사용자가 많아지면 공개 저장소 읽기 권한만 있는 토큰을 넣는다.
// SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY 는 Supabase 가 자동으로 넣어 준다.
// 분류 규칙은 화면(src/team/js/50-repo.js)과 같다. 한쪽을 고치면 다른 쪽도 고친다(test/webhook.test.mjs 가 둘을 비교한다).

const ASSETS = ['char', 'bg', 'ui', 'illus', 'sfx', 'bgm', 'text'];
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
export function classifyPath(p, conf) {
  if (GH_SKIP.test(p)) return null;
  if (conf) for (const k of Object.keys(conf)) if ((conf[k] || []).some((pre) => p.toLowerCase().startsWith(String(pre).toLowerCase().replace(/^\/+/, '')))) return ASSETS.includes(k) ? k : null;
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
export function charUnit(p, conf) {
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
export function countFiles(paths, conf) {
  const out = { unsorted: 0, total: 0 }, kinds = new Set(); ASSETS.forEach((a) => { out[a] = 0; });
  paths.forEach((p) => { const k = classifyPath(p, conf); if (!k) return; out[k] = (out[k] || 0) + 1; out.total++; if (k === 'char') kinds.add(charUnit(p, conf)); });
  out.char_kinds = kinds.size;
  return out;
}

const env = (k) => (typeof Deno !== 'undefined' ? Deno.env.get(k) : undefined) ?? '';
const json = (b, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { 'content-type': 'application/json; charset=utf-8' } });
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/* 서명 확인: X-Hub-Signature-256 = 'sha256=' + HMAC-SHA256(비밀값, 본문). 길이가 같을 때 한 글자씩 모두 비교한다 */
export async function verifySignature(secret, body, header) {
  if (!secret || !header || !header.startsWith('sha256=')) return false;
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const mac = new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(body)));
  const hex = [...mac].map((b) => b.toString(16).padStart(2, '0')).join(''), got = header.slice(7).toLowerCase();
  if (got.length !== hex.length) return false;
  let diff = 0; for (let i = 0; i < hex.length; i++) diff |= hex.charCodeAt(i) ^ got.charCodeAt(i);
  return diff === 0;
}

async function gh(url) {
  const h = { accept: 'application/vnd.github+json', 'user-agent': 'MAP-github-webhook' }, tok = env('GITHUB_TOKEN');
  if (tok) h.authorization = 'Bearer ' + tok;
  const r = await fetch(url, { headers: h });
  if (r.status === 404) throw new Error('저장소나 커밋을 찾지 못함(비공개 저장소이거나 주소가 바뀜)');
  if (r.status === 403 || r.status === 429) throw new Error('GitHub 요청 한도에 도달함');
  if (!r.ok) throw new Error('GitHub 응답 ' + r.status);
  return r.json();
}
export async function scanAt(owner, repo, ref) {
  const tree = await gh(`https://api.github.com/repos/${owner}/${repo}/git/trees/${encodeURIComponent(ref)}?recursive=1`);
  const paths = (tree.tree || []).filter((x) => x.type === 'blob').map((x) => x.path);
  let conf = null;
  if (paths.includes('map-assets.json')) {
    try { const r = await fetch(`https://raw.githubusercontent.com/${owner}/${repo}/${encodeURIComponent(ref)}/map-assets.json`); if (r.ok) { const j = await r.json(); if (j && typeof j === 'object') conf = j; } } catch (_) { /* 설정 파일이 깨져 있으면 이름 규칙으로 센다 */ }
  }
  return Object.assign(countFiles(paths, conf), { truncated: !!tree.truncated, conf: !!conf });
}

export async function handle(req) {
  if (req.method !== 'POST') return json({ error: 'POST only' }, 405);
  const URL_ = env('SUPABASE_URL'), KEY = env('SUPABASE_SERVICE_ROLE_KEY');
  if (!URL_ || !KEY) return json({ error: 'missing supabase env' }, 500);
  const rest = (path, init = {}) => fetch(URL_ + '/rest/v1/' + path, { ...init, headers: { apikey: KEY, authorization: 'Bearer ' + KEY, 'content-type': 'application/json', ...(init.headers || {}) } });
  const g = new URL(req.url).searchParams.get('g') || '';
  if (!UUID.test(g)) return json({ error: 'bad game id' }, 400);
  const body = await req.text();
  if (body.length > 5_000_000) return json({ error: 'too large' }, 413);
  const rr = await rest(`game_repos?game_id=eq.${g}&select=game_id,owner,repo,branch,hook_secret,scanned_at`);
  const row = rr.ok ? (await rr.json())[0] : null;
  if (!row || !row.hook_secret) return json({ error: 'not found' }, 404);
  if (!(await verifySignature(row.hook_secret, body, req.headers.get('x-hub-signature-256')))) return json({ error: 'bad signature' }, 401);
  const mark = (fields) => rest(`game_repos?game_id=eq.${g}`, { method: 'PATCH', body: JSON.stringify({ hook_at: new Date().toISOString(), ...fields }) });

  const event = req.headers.get('x-github-event') || '';
  let p = {}; try { p = JSON.parse(body); } catch (_) { return json({ error: 'bad json' }, 400); }
  const full = String((p.repository && p.repository.full_name) || '').toLowerCase();
  if (full && full !== `${row.owner}/${row.repo}`.toLowerCase()) { await mark({ hook_error: `연결한 저장소(${row.owner}/${row.repo})가 아닌 ${full} 에서 온 신호` }); return json({ ok: false, ignored: 'other repository' }, 202); }
  if (event === 'ping') { await mark({ hook_error: null }); return json({ ok: true, pong: true }); }
  if (event !== 'push') return json({ ok: true, ignored: event || 'unknown event' }, 202);
  const branch = row.branch || (p.repository && p.repository.default_branch) || 'main';
  if (p.ref !== 'refs/heads/' + branch) return json({ ok: true, ignored: 'other branch' }, 202);
  if (p.deleted || !p.after || /^0+$/.test(p.after)) return json({ ok: true, ignored: 'branch deleted' }, 202);
  try {
    const scan = await scanAt(row.owner, row.repo, p.after);
    await mark({ scan, scanned_at: new Date().toISOString(), hook_error: null, branch });
    return json({ ok: true, total: scan.total });
  } catch (e) {
    await mark({ hook_error: String((e && e.message) || e).slice(0, 300) });
    return json({ ok: false, error: String((e && e.message) || e) }, 502);
  }
}

if (typeof Deno !== 'undefined' && Deno.serve) Deno.serve(handle);
