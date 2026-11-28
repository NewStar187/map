// 새 화면의 서버 연결 검사. 가짜 Supabase(cloud-mock.js), 가짜 AI 함수, 가짜 GitHub API 를 넣어 화면 쪽 연결만 본다.
const { chromium } = require('playwright'); const path = require('path'), fs = require('fs');
(async () => {
  const mock = fs.readFileSync(path.resolve(__dirname, 'cloud-mock.js'), 'utf8');
  const b = await chromium.launch(), ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
  await ctx.route('**/supabase-js@*/**', (r) => r.fulfill({ contentType: 'text/javascript', body: mock }));
  let aiMode = 'ok'; const aiBodies = [];
  await ctx.route('https://example.supabase.co/functions/v1/assistant', (r) => {
    aiBodies.push(JSON.parse(r.request().postData() || '{}'));
    if (aiMode === 'down') return r.fulfill({ status: 500, body: '{}' });
    r.fulfill({ contentType: 'application/json', body: JSON.stringify({ text: '그림체를 도트 16px로 선택했습니다. PixelLab이 후보에 포함됩니다.', calls: [{ name: 'select', input: { step: 'style', ids: ['px16'], mode: 'replace' } }, { name: 'nope', input: {} }] }) });
  });
  await ctx.route('https://api.github.com/**', (r) => {
    const u = r.request().url();
    if (/\/repos\/me\/game$/.test(u)) return r.fulfill({ contentType: 'application/json', body: JSON.stringify({ default_branch: 'main' }) });
    if (/\/git\/trees\/main/.test(u)) return r.fulfill({ contentType: 'application/json', body: JSON.stringify({ truncated: false, tree: ['Assets/Sprites/Player/a.png', 'Assets/Sprites/Enemy/b.png', 'Assets/UI/icon.png', 'Assets/Audio/hit.wav', 'Assets/Audio/BGM/t.ogg', 'README.md'].map((p) => ({ path: p, type: 'blob' })) }) });
    return r.fulfill({ status: 404, body: '{}' });
  });
  const p = await ctx.newPage(); p.setDefaultTimeout(5000);
  const errs = []; p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|fonts/.test(m.text())) errs.push(m.text()); });
  let fail = 0; const ok = (c, m, extra) => { console.log((c ? 'ok  ' : 'FAIL') + ' ' + m + (c || extra === undefined ? '' : ' → ' + JSON.stringify(extra).slice(0, 300))); if (!c) fail++; };
  const db = () => p.evaluate(() => window.__mockdb);
  const ev = (f, a) => p.evaluate(f, a);
  const W1 = '33333333-3333-4333-8333-333333333333', OTHER = '22222222-2222-4222-8222-222222222222';
  await p.addInitScript(() => {
    window.__mockExtra = (db) => {
      db.profiles.forEach((x) => { x.owned_tools = []; x.owned_custom = []; });
      db.tool_stats = [{ tool_id: 'pixellab', star: 3, n: 1 }];
      db.games = [{ id: '55555555-5555-4555-8555-555555555555', user_id: '11111111-1111-4111-8111-111111111111', name: '예전 화면 견적', quote_kind: 'one', setup: {}, picks: {}, qty: {}, data: { snap: { live: 1 }, picks: {}, logs: [] }, updated_at: '2026-11-20T00:00:00Z' }];
      db.tool_reviews = [{ tool_id: 'pixellab', user_id: '22222222-2222-4222-8222-222222222222', star: 3, body: '서버 후기: 걷기는 좋아요' }];
      db.news_items = [{ id: 1, tool_id: 'pixellab', title: 'PixelLab pricing update', url: 'https://example.com/p', summary: 'New plans', kind: 'price', published_at: '2026-11-20T00:00:00Z' }, { id: 2, tool_id: 'aseprite', title: 'Aseprite v1.3.9', url: 'https://example.com/a', summary: '', kind: 'release', published_at: '2026-11-10T00:00:00Z' }];
      db.notices = [{ id: 1, tool_id: 'suno', severity: 'risk', title: '무료 플랜 상업 이용 불가', body: '무료 플랜으로 만든 곡은 상업 이용이 안 됩니다.', action: '유료 플랜에서 다시 만들기', source_url: 'https://example.com/s', created_at: '2026-11-21T00:00:00Z' }];
    };
    try { localStorage.clear(); sessionStorage.clear(); localStorage.setItem('map.profile', JSON.stringify({ name: '', own: ['meshy'], custom: [], set: true })); } catch (e) {}
  });
  await p.goto('file://' + path.resolve(__dirname, '../dist/index.cloud.test.html')); await p.waitForTimeout(900);
  await ev(() => __t.ev('Object.assign(window, { POOL, COMM, PF, S, TOKR, GAMES, NEWS, CLOUD, go, loadExample, openProfile, openUpload, openWork, tool, poolT, compute, $ })'));

  // 1) 도구 목록·결과물·토큰 규칙
  let r = await ev(() => ({ newgen: !!POOL.find((t) => t.id === 'newgen'), listed: (COMM.tools.find((t) => t.id === 'newgen') || {}).listed, tok: Object.assign({}, TOKR), ex: tool('pixellab').rev[0].who, w1: COMM.works.some((w) => w.cloud && w.title.includes('서버에서 온')), stat: tool('pixellab').stat }));
  ok(r.newgen && r.listed === true, 'DB 에만 있는 도구(검증 전)가 도구 풀과 도감에 들어감', r);
  ok(r.tok.upload === 10 && r.tok.review === 5 && r.tok.unlock === 5, '토큰 규칙이 서버 기준으로 바뀜', r.tok);
  ok(/예시$/.test(r.ex), '팀 예시 후기에 예시 표시', r.ex);
  ok(r.w1, '서버 결과물이 도감에 들어감');
  ok(r.stat && r.stat.n === 5, '도구 별점에 서버 평가 수가 합쳐짐(예시 4 + 서버 1)', r.stat);

  // 2) 로그인 전: 잠긴 평가를 누르면 로그인 창
  await ev(() => { S.toolId = 'pixellab'; go('tool'); }); await p.waitForTimeout(300);
  ok(await p.$('[data-revopen]') !== null, '다른 이용자 평가가 토큰 잠금으로 표시됨');
  ok((await p.innerText('#main')).includes('PixelLab pricing update'), '도구 페이지에 소식이 보임');
  await p.click('[data-revopen]'); await p.waitForTimeout(200);
  ok(await p.$('#lgF') !== null, '로그인 전에는 로그인 창이 열림');

  // 3) 로그인
  await p.fill('#lgEmail', 'tester@example.com'); await p.fill('#lgPw', 'wrong'); await p.click('#lgF button[type=submit]'); await p.waitForTimeout(250);
  ok((await p.innerText('#lgErr')).includes('일치하지 않습니다'), '틀린 비밀번호 안내');
  await p.fill('#lgPw', 'right-password'); await p.click('#lgF button[type=submit]'); await p.waitForTimeout(900);
  r = await ev(() => ({ tok: S.tok, signed: !!CLOUD.user, own: PF.own.slice() }));
  { const h = await ev(() => { __t.go('home'); return { step: S.step, games: GAMES.length, toast: document.querySelector('#toast').innerText }; }); ok(h.step === 'home' && h.games === 0 && !/화면 오류/.test(h.toast), '이전 화면이 저장한 견적이 있어도 처음 화면이 열리고 목록에서 빠짐', h); }
  ok(r.signed && r.tok === 30, '로그인하면 서버 토큰(30)이 보임', r);
  let d = await db(); const me = d.profiles[0];
  ok((me.owned_tools || []).includes('meshy'), '로그인 전 보유 도구가 계정으로 옮겨짐', me.owned_tools);

  // 4) 평가 열기(3) → 평가 쓰기(+5)
  await ev(() => { S.toolId = 'pixellab'; go('tool'); }); await p.waitForTimeout(300);
  await p.click('[data-revopen]'); await p.waitForTimeout(500);
  r = await ev(() => ({ tok: S.tok, revs: [...document.querySelectorAll('.revs li')].map((x) => x.innerText.replace(/\s+/g, ' ')) }));
  ok(r.tok === 27 && r.revs.some((x) => x.includes('서버 후기')), '토큰 3개로 다른 이용자 평가가 열림', r);
  await p.click('[data-rstar="4"]'); await p.fill('#revText', '서버로 가는 평가'); await p.click('#revForm button[type=submit]'); await p.waitForTimeout(700);
  d = await db(); r = await ev(() => S.tok);
  ok(d.tool_reviews.some((x) => x.body === '서버로 가는 평가' && x.star === 4) && r === 32, '도구 평가가 서버에 저장되고 토큰 5개', { tok: r });
  await p.fill('#revText', 'x'.repeat(61)); await p.click('[data-rstar="5"]'); await p.click('#revForm button[type=submit]'); await p.waitForTimeout(200);
  ok((await p.innerText('#revErr')).includes('60자'), '60자를 넘는 평가는 막음');

  // 5) 결과물 열기(5) · 평가 · 댓글
  await ev((id) => openWork(id), W1); await p.waitForTimeout(300);
  await p.click('[data-act=unlock]'); await p.waitForTimeout(700);
  r = await ev(() => ({ tok: S.tok, prompt: (document.querySelector('#md .prompt') || {}).innerText }));
  ok(r.tok === 27 && r.prompt === 'server knight prompt', '토큰 5개로 서버 결과물의 프롬프트가 열림', r);
  await p.click('[data-act=helpful]'); await p.waitForTimeout(300);
  d = await db(); ok(d.work_votes.some((v) => v.work_id === W1 && v.helpful), '도움됨이 서버에 저장됨');
  await p.fill('#cmIn', '서버 댓글 테스트'); await p.click('#cmForm button[type=submit]'); await p.waitForTimeout(600);
  d = await db(); ok(d.comments.some((c) => c.body === '서버 댓글 테스트'), '댓글이 서버에 저장됨');
  ok((await p.innerText('#md')).includes('서버 댓글 테스트'), '댓글이 화면에 다시 보임');
  await ev(() => $('#md').close());

  // 6) 결과물 올리기
  await ev(() => openUpload('pixellab')); await p.waitForTimeout(200);
  await p.fill('#upTitle', '짧음'); await p.click('[data-u="star"][data-v="4"]'); await p.click('[data-u="sat"][data-v="meet"]'); await p.click('[data-u="how"][data-v="as"]'); await p.check('#upOwn');
  await p.click('#upF button[type=submit]'); await p.waitForTimeout(200);
  ok((await p.innerText('#eTitle')).includes('5자'), '제목이 5자 미만이면 막음');
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
  await p.setInputFiles('#upFile', { name: 'knight.png', mimeType: 'image/png', buffer: png });
  await p.fill('#upTitle', '32px 기사 걷기 동작'); await p.check('#upOwn'); await p.click('#upF button[type=submit]'); await p.waitForTimeout(900);
  d = await db(); r = await ev(() => ({ tok: S.tok, top: COMM.works[0].title, pending: COMM.works[0].pending }));
  ok(d.uploads.length === 1 && d.works.some((w) => w.title === '32px 기사 걷기 동작' && w.status === 'pending') && d.work_details.length >= 2, '파일·결과물·잠긴 부분이 서버에 올라감', { uploads: d.uploads.length });
  ok(r.tok === 37 && r.pending, '올리면 토큰 10개, 내 결과물은 검토 중으로 보임', r);

  // 7) 견적 저장 → 서버 games
  await ev(() => { loadExample(); go('receipt'); document.querySelector('#skip').click(); }); await p.waitForTimeout(300);
  await p.click('[data-go="save"]'); await p.waitForTimeout(600); await p.click('[data-gren]'); await p.fill('.gren input', '서버 견적'); await p.click('.gren button[type=submit]'); await p.waitForTimeout(600);
  d = await db(); r = await ev(() => ({ step: S.step, cloud: !!GAMES[0].cloudId }));
  ok(d.games.filter((g) => g.data && g.data.v === 'team1').length === 1 && d.games.some((g) => g.name === '서버 견적' && g.data.snap && g.quote_kind === 'one') && r.cloud && r.step === 'games', '저장한 견적이 계정(games)에 올라가고 내 견적 화면으로 이동', r);

  // 8) GitHub 저장소 연결
  await p.fill('.grepo input', 'https://github.com/me/game'); await p.click('.grepo button[type=submit]'); await p.waitForTimeout(800);
  r = await ev(() => GAMES[0].repo && GAMES[0].repo.scan); d = await db();
  ok(r && r.char === 2 && r.ui === 1 && r.sfx === 1 && r.bgm === 1 && r.total === 5, '공개 저장소 파일을 에셋 종류별로 셈', r);
  ok(d.game_repos.length === 1 && d.game_repos[0].owner === 'me' && d.games.some((g) => g.data && g.data.repo), '저장소 연결이 계정에 저장됨');
  ok((await p.innerText('.grepo.on')).includes('파일 2개'), '내 견적 카드에 저장소 결과가 보임');
  // 8-1) 즉시 반영 켜기 → 비밀값 저장, 웹훅 주소 안내. 서버(웹훅)가 다시 센 결과를 내 견적을 열 때 받아 옴
  await p.click('[data-ghon]'); await p.waitForTimeout(500);
  d = await db(); r = await ev(() => ({ cid: GAMES[0].cloudId, txt: [...document.querySelectorAll('.ghook input')].map((i) => i.value).join(' ') }));
  ok(/^[0-9a-f]{48}$/.test(d.game_repos[0].hook_secret || '') && r.txt.includes('functions/v1/github-webhook?g=' + r.cid) && r.txt.includes(d.game_repos[0].hook_secret), '즉시 반영을 켜면 견적 전용 비밀값과 웹훅 주소가 보임', { secret: d.game_repos[0].hook_secret });
  await ev(() => { const g = window.__mockdb.game_repos[0]; g.scan = Object.assign({}, g.scan, { char: 9, total: 12 }); g.scanned_at = new Date().toISOString(); g.hook_at = new Date().toISOString(); g.hook_error = null; __t.ev('GH.pulled = 0'); __t.go('games'); });
  await p.waitForTimeout(500);
  r = await ev(() => ({ char: GAMES[0].repo.scan.char, txt: document.querySelector('.ghook').innerText }));
  ok(r.char === 9 && r.txt.includes('연결됨'), '웹훅이 다시 센 결과와 연결 상태를 내 견적 화면이 받아 옴', r);
  await p.click('.ghook summary').catch(() => {}); await p.click('[data-ghoff]'); await p.waitForTimeout(400);
  d = await db(); ok(d.game_repos[0].hook_secret === null && !(await p.$('[data-ghoff]')), '즉시 반영을 끄면 비밀값이 지워짐');


  // 9) 도구 소식
  await ev(() => go('news')); await p.waitForTimeout(400);
  let txt = await p.innerText('#main');
  ok(txt.includes('PixelLab pricing update') && !txt.includes('Aseprite v1.3.9'), '내 도구(보유·저장한 견적) 소식만 먼저 보임');
  await p.click('[data-nf="all"]'); await p.waitForTimeout(150); txt = await p.innerText('#main');
  ok(txt.includes('Aseprite v1.3.9') && txt.includes('무료 플랜 상업 이용 불가'), '전체로 바꾸면 모든 소식과 운영자 안내가 보임');

  // 10) AI 도우미(서버 함수)
  await ev(() => { go('q'); }); await p.click('#aibtn'); await p.waitForTimeout(300);
  await p.fill('#chatIn', '도트 16픽셀로 할래요'); await p.press('#chatIn', 'Enter'); await p.waitForTimeout(900);
  r = await ev(() => ({ style: S.ans.style.slice(), last: S.chat[S.chat.length - 1].content, acts: S.chat[S.chat.length - 1].acts }));
  ok(r.style.join() === 'px16' && r.last.includes('도트 16px') && (r.acts || []).length === 1, 'AI 함수가 돌려준 도구 호출이 반영되고 답이 보임', r);
  const sent = aiBodies[0] || {};
  ok(sent.mode === 'team' && Array.isArray(sent.messages) && !JSON.stringify(sent).includes('[지시]') && String(sent.context).startsWith('고를 수 있는 값'), '화면은 지시문 없이 대화와 자료만 보냄', { mode: sent.mode, ctx: String(sent.context).slice(0, 30) });
  aiMode = 'down';
  await p.fill('#chatIn', '로그라이크 게임이에요'); await p.press('#chatIn', 'Enter'); await p.waitForTimeout(900);
  r = await ev(() => S.chat[S.chat.length - 1].content);
  ok(r.includes('간단 모드'), 'AI 함수가 응답하지 않으면 간단 모드로 처리', r);

  // 11) Google 로그인 시작 · 로그아웃
  await ev(() => { $('#md').close(); go('home'); }); await p.waitForTimeout(200);
  await ev(() => openProfile()); await p.waitForTimeout(200);
  ok((await p.innerText('#md')).includes('로그아웃'), '내 정보 창에 로그인 상태가 보임');
  await p.click('[data-acct="out"]'); await p.waitForTimeout(500);
  r = await ev(() => ({ tok: S.tok, games: GAMES.length, user: !!CLOUD.user }));
  ok(!r.user && r.tok === 0 && r.games === 0, '로그아웃하면 계정 견적과 토큰이 화면에서 빠짐', r);
  await ev(() => { loadExample(); go('assets'); }); await p.waitForTimeout(200);
  await ev(() => openProfile()); await p.click('[data-acct="in"]'); await p.click('[data-lg="google"]'); await p.waitForTimeout(300);
  d = await db(); r = await ev(() => JSON.parse(sessionStorage.getItem('map.resume') || 'null'));
  ok(d.calls.includes('oauth:google') && /index\.cloud\.test\.html$/.test(d.oauth.options.redirectTo), 'Google 로그인을 같은 주소로 돌아오게 시작', d.oauth);
  ok(r && r.step === 'assets' && r.snap.ans.genre.length, 'Google 로그인으로 나가기 전 작성 중인 견적을 보관', r && r.step);

  r = await ev(() => { $('#md').close(); return __t.ev("(() => { const st = resumeFlow(); return { st, genre: S.ans.genre.length, left: sessionStorage.getItem('map.resume') }; })()"); });
  ok(r.st === 'assets' && r.genre > 0 && r.left === null, 'Google 로그인에서 돌아오면 보관한 견적으로 이어서 진행', r);
  ok(!errs.length, '화면 오류 없음', errs);
  console.log(fail ? `실패 ${fail}건` : '모두 통과'); await b.close(); process.exit(fail ? 1 : 0);
})();
