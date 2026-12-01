// GitHub 즉시 반영 함수 검사(네트워크 없이): 서명 확인, 이벤트 처리, 다시 세기, 화면과 같은 분류 규칙
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { classifyPath, verifySignature, handle } from '../supabase/functions/github-webhook/index.ts';

const GAME = '44444444-4444-4444-8444-444444444444', SECRET = 'a'.repeat(48);
const sign = (body, secret = SECRET) => 'sha256=' + createHmac('sha256', secret).update(body).digest('hex');
const ENV = { SUPABASE_URL: 'https://db.example', SUPABASE_SERVICE_ROLE_KEY: 'service-key-for-test' };
globalThis.Deno = { env: { get: (k) => ENV[k] } };

/* 가짜 Supabase REST + GitHub API */
let row, patches, ghCalls;
function reset() { row = { game_id: GAME, owner: 'Me', repo: 'Game', branch: 'main', hook_secret: SECRET, scanned_at: null }; patches = []; ghCalls = []; }
globalThis.fetch = async (url, init = {}) => {
  url = String(url);
  if (url.startsWith('https://db.example/rest/v1/game_repos')) {
    if ((init.method || 'GET') === 'PATCH') { patches.push(JSON.parse(init.body)); return new Response(null, { status: 204 }); }
    return new Response(JSON.stringify(row ? [row] : []), { status: 200 });
  }
  if (url.startsWith('https://api.github.com/')) {
    ghCalls.push(url);
    return new Response(JSON.stringify({ truncated: false, tree: ['Assets/Sprites/Player/a.png', 'Assets/Sprites/Enemy/b.png', 'Assets/UI/i.png', 'Assets/Audio/BGM/t.ogg', 'Assets/Audio/hit.wav', 'README.md'].map((path) => ({ path, type: 'blob' })) }), { status: 200 });
  }
  return new Response('', { status: 404 });
};
const req = (event, payload, { secret = SECRET, g = GAME } = {}) => {
  const body = JSON.stringify(payload);
  return new Request('https://fn.example/functions/v1/github-webhook?g=' + g, { method: 'POST', body, headers: { 'x-github-event': event, 'x-hub-signature-256': sign(body, secret), 'content-type': 'application/json' } });
};
const push = (over = {}) => Object.assign({ ref: 'refs/heads/main', after: 'abc123', repository: { full_name: 'me/game', default_branch: 'main' } }, over);

test('서명: 맞는 비밀값만 통과한다', async () => {
  assert.equal(await verifySignature(SECRET, 'hello', sign('hello')), true);
  assert.equal(await verifySignature(SECRET, 'hello', sign('hello', 'b'.repeat(48))), false);
  assert.equal(await verifySignature(SECRET, 'hello', 'sha1=abc'), false);
  assert.equal(await verifySignature(SECRET, 'hello', null), false);
});

test('ping 을 받으면 신호 시각만 남긴다', async () => {
  reset();
  const r = await handle(req('ping', { zen: 'hi', repository: { full_name: 'Me/Game' } }));
  assert.equal(r.status, 200); assert.equal(patches.length, 1); assert.ok(patches[0].hook_at); assert.equal(patches[0].hook_error, null); assert.equal(ghCalls.length, 0);
});

test('main 브랜치 push 면 그 커밋 기준으로 다시 세어 저장한다', async () => {
  reset();
  const r = await handle(req('push', push()));
  assert.equal(r.status, 200);
  assert.ok(ghCalls[0].includes('/repos/Me/Game/git/trees/abc123'));
  const s = patches[0].scan;
  assert.deepEqual([s.char, s.ui, s.bgm, s.sfx, s.total], [2, 1, 1, 1, 5]);
  assert.ok(patches[0].scanned_at); assert.equal(patches[0].hook_error, null);
});

test('다른 브랜치, 다른 저장소, 잘못된 서명, 없는 견적은 다시 세지 않는다', async () => {
  reset(); let r = await handle(req('push', push({ ref: 'refs/heads/dev' })));
  assert.equal(r.status, 202); assert.equal(ghCalls.length, 0);
  reset(); r = await handle(req('push', push({ repository: { full_name: 'someone/else' } })));
  assert.equal(r.status, 202); assert.match(patches[0].hook_error, /someone\/else/); assert.equal(ghCalls.length, 0);
  reset(); r = await handle(req('push', push(), { secret: 'c'.repeat(48) }));
  assert.equal(r.status, 401); assert.equal(patches.length, 0);
  reset(); row = null; r = await handle(req('push', push()));
  assert.equal(r.status, 404);
  reset(); row.hook_secret = null; r = await handle(req('push', push()));
  assert.equal(r.status, 404);
  reset(); r = await handle(req('push', push(), { g: 'not-a-uuid' }));
  assert.equal(r.status, 400);
});

test('분류 규칙이 화면(50-repo.js)과 같다', () => {
  const code = readFileSync(new URL('../src/team/js/50-repo.js', import.meta.url), 'utf8');
  const ctx = { AS: ['char', 'bg', 'ui', 'illus', 'sfx', 'bgm', 'text'].map((id) => ({ id })), HOOK: {}, VIEWS: {}, document: { addEventListener() {} } };
  vm.createContext(ctx); vm.runInContext(code + '\nthis.__c = classifyPath;', ctx);
  const paths = ['Assets/Sprites/Player/idle_0.png', 'Assets/UI/icons/sword.png', 'Assets/Audio/BGM/title.ogg', 'Assets/Audio/hit.wav', 'Assets/Tilesets/forest.png', 'Art/random.png', 'Library/x.png',
    'Assets/Models/Enemy/slime.fbx', 'Data/Dialogue/ch1.json', 'package.json', 'Art/CG/ending.psd', 'Levels/stage1.png', 'node_modules/a/b.png', 'Music/boss_theme.wav', 'Game/Art/Heroes/a.png'];
  const conf = { char: ['Game/Art/Heroes'] };
  for (const p of paths) { assert.equal(classifyPath(p), ctx.__c(p), p); assert.equal(classifyPath(p, conf), ctx.__c(p, conf), p + ' (설정 파일)'); }
});

test('캐릭터는 폴더·이름 기준 종으로 센다(화면과 서버가 같은 결과)', async () => {
  const { countFiles } = await import('../supabase/functions/github-webhook/index.ts');
  const code = readFileSync(new URL('../src/team/js/50-repo.js', import.meta.url), 'utf8');
  const ctx = { AS: ['char', 'bg', 'ui', 'illus', 'sfx', 'bgm', 'text'].map((id) => ({ id })), HOOK: {}, VIEWS: {}, document: { addEventListener() {} } };
  vm.createContext(ctx); vm.runInContext(code + '\nthis.__n = countFiles;', ctx);
  const paths = [
    'Assets/Characters/Slime/idle_0.png', 'Assets/Characters/Slime/idle_1.png', 'Assets/Characters/Slime/walk_0.png', // 하위 폴더 = 1종
    'Assets/Characters/Knight/attack.png', 'Assets/Characters/Knight/sheet.png',                                         // 1종
    'Assets/Characters/bat_fly_0.png', 'Assets/Characters/bat_fly_1.png', 'Assets/Characters/bat-hit.png',                // 이름 앞부분 bat = 1종
    'Assets/Characters/boss.png',                                                                                          // 1종
    'Art/Enemies/goblin_walk_left_0.png', 'Art/Enemies/goblin_walk_right_0.png',                                         // 1종
    'Assets/UI/icons/sword.png', 'Assets/Audio/hit.wav'];
  const a = countFiles(paths), b = ctx.__n(paths);
  assert.equal(a.char, 11); assert.equal(a.char_kinds, 5); assert.equal(a.ui, 1);
  assert.deepEqual(JSON.parse(JSON.stringify(b)), JSON.parse(JSON.stringify(a)));
  const conf = { char: ['Game/Units'] };
  const c = countFiles(['Game/Units/Archer/a.png', 'Game/Units/Archer/b.png', 'Game/Units/mage_idle.png', 'Game/Units/mage_cast.png'], conf);
  assert.equal(c.char_kinds, 2);
  assert.equal(ctx.__n(['Game/Units/Archer/a.png', 'Game/Units/Archer/b.png', 'Game/Units/mage_idle.png', 'Game/Units/mage_cast.png'], conf).char_kinds, 2);
});
