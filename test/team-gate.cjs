// 시작 창 검사(가짜 Supabase): 사이트에 들어오면 'Google로 로그인 / 게스트로 이용해 보기'를 고르고,
// 게스트는 견적서 저장·관리 대신 로그인을 권하며, 로그인하고 돌아오면 작성하던 견적이 바로 저장된다.
const { chromium } = require('playwright'); const path = require('path'), fs = require('fs');
(async () => {
  const mock = fs.readFileSync(path.resolve(__dirname, 'cloud-mock.js'), 'utf8');
  const W = +(process.argv[2] || 1440), H = W > 600 ? 900 : 844;
  const b = await chromium.launch();
  let fail = 0; const ok = (c, m, x) => { console.log((c ? 'ok  ' : 'FAIL') + ` [${W}] ${m}` + (c || x === undefined ? '' : ' → ' + JSON.stringify(x).slice(0, 300))); if (!c) fail++; };
  const page = async () => {
    const ctx = await b.newContext({ viewport: { width: W, height: H } });
    await ctx.route('**/supabase-js@*/**', (r) => r.fulfill({ contentType: 'text/javascript', body: mock }));
    await ctx.route('**/functions/v1/**', (r) => r.fulfill({ status: 500, body: '{}' }));
    const p = await ctx.newPage(); p.setDefaultTimeout(4000); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
    await p.addInitScript(() => { try { localStorage.setItem('map.tut.seen', '1'); } catch (e) {} });
    await p.goto('file://' + path.resolve(__dirname, '../dist/index.cloud.test.html')); await p.waitForTimeout(1200);
    return { p, errs, ev: (f) => p.evaluate(f) };
  };

  // 1) 들어오면 시작 창이 뜨고, 게스트를 고르면 닫히며 이 탭에서는 다시 뜨지 않음
  let { p, errs, ev } = await page();
  let r = await ev(() => ({ open: document.querySelector('#md').open, opts: [...document.querySelectorAll('#md .gate-b b')].map((x) => x.innerText), txt: document.querySelector('#md').innerText }));
  ok(r.open && r.opts.join() === 'Google로 로그인,게스트로 이용해 보기' && r.txt.includes('견적서 저장·관리는 할 수 없습니다'), '사이트에 들어오면 시작 창(Google 로그인 / 게스트)이 뜸', r);
  await p.screenshot({ path: path.resolve(__dirname, `shots/gate-${W}.png`) }).catch(() => {});
  await p.click('#md [data-lg="guest"]'); await p.waitForTimeout(300);
  r = await ev(() => ({ open: document.querySelector('#md').open, guest: sessionStorage.getItem('map.guest') }));
  ok(!r.open && r.guest === '1', '게스트를 고르면 창이 닫힘', r);
  await p.reload(); await p.waitForTimeout(1200);
  ok(!(await ev(() => document.querySelector('#md').open)), '같은 탭에서 새로고침하면 다시 묻지 않음');

  // 1-1) 게스트: 커뮤니티는 볼 수 있지만, 결과물 올리기·댓글·도움됨·도구 평가는 로그인 창
  const loginAsk = () => ev(() => { const md = document.querySelector('#md'); const r = md.open && !!md.querySelector('[data-lg="google"]') ? md.querySelector('.qsub').innerText : null; if (md.open) md.close(); return r; });
  await ev(() => __t.go('dex')); await p.waitForTimeout(400);
  const dexOk = await ev(() => document.querySelectorAll('.cm-grid .wc').length > 0);
  await p.click('#main [data-act="upload"]'); await p.waitForTimeout(250); const a1 = await loginAsk();
  await p.click('.cm-grid .wc'); await p.waitForTimeout(300);
  const ph = await ev(() => (document.querySelector('#cmIn') || {}).placeholder);
  await p.fill('#cmIn', '게스트 댓글'); await p.click('#cmForm button[type=submit]'); await p.waitForTimeout(250);
  const a2 = await ev(() => document.querySelector('#md').innerText.includes('댓글을 남기려면 로그인'));
  await ev(() => document.querySelector('#md').close());
  await p.click('.cm-grid .wc'); await p.waitForTimeout(300); await p.click('#md [data-act="helpful"]'); await p.waitForTimeout(250); const a3 = await loginAsk();
  await ev(() => { __t.S.toolId = 'pixellab'; __t.go('tool'); }); await p.waitForTimeout(300);
  const rf = await p.$('#revForm'); let a4 = 'no form';
  if (rf) { await p.click('[data-rstar="4"]'); await p.fill('#revText', '게스트 평가'); await p.click('#revForm button[type=submit]'); await p.waitForTimeout(250); a4 = await loginAsk(); }
  const notSaved = await ev(() => !__t.COMM.works.some((w) => (w.comments || []).some((c) => c.text === '게스트 댓글')));
  ok(dexOk && /결과물을 올리려면 로그인/.test(a1 || '') && /로그인하면 댓글/.test(ph || '') && a2 && /평가를 누르려면 로그인/.test(a3 || '') && /도구 평가를 남기려면 로그인/.test(a4 || '') && notSaved, '게스트는 커뮤니티를 볼 수 있지만 글쓰기·댓글·도움됨·도구 평가는 로그인 창이 뜸', { dexOk, a1, ph, a2, a3, a4, notSaved });
  await ev(() => __t.go('home'));

  // 2) 게스트: 견적 작성은 되고, 저장을 누르면 로그인 창 · 내 견적은 로그인 안내
  await ev(() => { __t.ev('loadExample()'); __t.go('receipt'); document.querySelector('#skip').click(); }); await p.waitForTimeout(300);
  await p.click('[data-go="save"]'); await p.waitForTimeout(300);
  r = await ev(() => ({ open: document.querySelector('#md').open, txt: document.querySelector('#md').innerText, saved: (JSON.parse(localStorage.getItem('map.games') || '[]')).length, after: sessionStorage.getItem('map.saveAfter') }));
  ok(r.open && r.txt.includes('견적서를 저장하고 관리하려면 로그인') && r.saved === 0 && r.after === '1', '게스트가 견적 저장을 누르면 저장하지 않고 로그인 창을 띄움', r);
  // 3) 그 창에서 Google 로그인(돌아온 것처럼 흉내) → 작성하던 견적이 바로 계정에 저장되고 내 견적으로 이동
  await ev(() => { window.__oauthAuto = true; }); await p.click('#md [data-lg="google"]'); await p.waitForTimeout(1500);
  r = await ev(() => ({ step: __t.S.step, games: window.__mockdb.games.filter((g) => g.data && g.data.v === 'team1').length, after: sessionStorage.getItem('map.saveAfter') }));
  ok(r.step === 'games' && r.games === 1 && r.after === null, '로그인하고 돌아오면 작성하던 견적이 바로 저장됨', r);
  // 4) 로그아웃하면 내 견적은 로그인 안내로 바뀜
  await p.click('#acctb'); await p.waitForTimeout(500); await ev(() => __t.go('games')); await p.waitForTimeout(300);
  r = await ev(() => ({ prompt: !!document.querySelector('.gloginp [data-lg-open]'), cards: document.querySelectorAll('.gcard').length, menu: (() => { __t.go('home'); return document.querySelector('.pmenu').innerText; })() }));
  ok(r.prompt && r.cards === 0, '로그인하지 않으면 내 견적 화면 대신 로그인 안내가 보임', r);
  ok(!errs.length, '화면 오류 없음', errs);

  // 5) 새 탭: 시작 창에서 Google 로그인 → 창이 닫히고 로그인 상태
  ({ p, errs, ev } = await page());
  await ev(() => { window.__oauthAuto = true; }); await p.click('#md [data-lg="google"]'); await p.waitForTimeout(1200);
  r = await ev(() => ({ open: document.querySelector('#md').open, user: !!__t.CLOUD.user, acct: document.querySelector('#acctb').innerText }));
  ok(!r.open && r.user && /로그아웃/.test(r.acct), '시작 창에서 Google 로그인하면 창이 닫히고 로그인됨', r);
  // 6) 새 탭: Esc 로 닫으면 게스트로 시작
  ({ p, errs, ev } = await page());
  await p.keyboard.press('Escape'); await p.waitForTimeout(300);
  ok(await ev(() => !document.querySelector('#md').open && sessionStorage.getItem('map.guest') === '1'), 'Esc 로 닫으면 게스트로 시작');
  ok(!errs.length, '화면 오류 없음(새 탭)', errs);

  console.log(fail ? `실패 ${fail}건` : '모두 통과'); await b.close(); process.exit(fail ? 1 : 0);
})();
