// 새 화면 전체 점검: 화면마다 '처음 화면'으로 돌아가는지, 화면 안의 버튼을 하나씩 눌러도 오류가 없는지 본다.
// 서버 없이(index.test.html)와 가짜 서버로 로그인한 상태(index.cloud.test.html) 두 번 돈다. 사용: node test/team-sweep.cjs [가로]
const { chromium } = require('playwright'); const path = require('path'), fs = require('fs');
const W = +(process.argv[2] || 1440);
(async () => {
  const mock = fs.readFileSync(path.resolve(__dirname, 'cloud-mock.js'), 'utf8');
  const b = await chromium.launch(); let fail = 0;
  for (const mode of ['offline', 'cloud']) {
    const ctx = await b.newContext({ viewport: { width: W, height: 900 } });
    await ctx.route('**/supabase-js@*/**', (r) => r.fulfill({ contentType: 'text/javascript', body: mock }));
    await ctx.route('**/functions/v1/**', (r) => r.fulfill({ status: 500, body: '{}' }));
    await ctx.route('https://api.github.com/**', (r) => r.fulfill({ status: 404, body: '{}' }));
    const p = await ctx.newPage(); p.setDefaultTimeout(3000);
    const errs = []; p.on('pageerror', (e) => errs.push(e.message + ' @ ' + (e.stack || '').split('\n').slice(1, 3).join(' | ')));
    p.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|fonts|ERR_/.test(m.text())) errs.push('console: ' + m.text()); });
    await p.addInitScript(() => { window.__mockExtra = (db) => { db.profiles.forEach((x) => { x.owned_tools = ['aseprite']; x.owned_custom = []; }); db.games = [{ id: '55555555-5555-4555-8555-555555555555', user_id: '11111111-1111-4111-8111-111111111111', name: '예전 화면 견적', quote_kind: 'one', setup: {}, picks: {}, qty: {}, data: { snap: { live: 1 }, logs: [] }, updated_at: '2026-11-20T00:00:00Z' }]; db.news_items = [{ id: 1, tool_id: 'aseprite', title: 'Aseprite v1.3.9', url: 'https://example.com/a', kind: 'release', published_at: new Date().toISOString() }]; }; });
    await p.goto('file://' + path.resolve(__dirname, '../dist/' + (mode === 'cloud' ? 'index.cloud.test.html' : 'index.test.html'))); await p.waitForTimeout(700);
    const ev = (f) => p.evaluate(f);
    if (mode === 'cloud') { await ev(() => __t.ev('openLogin()')); await p.fill('#lgEmail', 'a@b.c'); await p.fill('#lgPw', 'right-password'); await p.click('#lgF button[type=submit]'); await p.waitForTimeout(900); }
    const ok = (c, m, x) => { console.log((c ? 'ok  ' : 'FAIL') + ` [${mode}] ${m}` + (c || !x ? '' : ' → ' + x)); if (!c) fail++; };
    const closeMd = () => ev(() => { const d = document.querySelector('#md'); if (d.open) d.close(); });
    const closeAid = () => ev(() => { const x = document.querySelector('#aid'); if (x.classList.contains('open')) document.querySelector('#aibtn').click(); });
    const backHome = async (label) => {
      const e0 = errs.length; await closeMd();
      const vis = await p.isVisible('#homeb');
      await p.click('#homeb').catch((e) => errs.push('homeb click: ' + e.message.split('\n')[0]));
      await p.waitForTimeout(400);
      const s = await ev(() => ({ step: __t.S.step, menu: document.querySelectorAll('.pmenu .pbtn').length }));
      ok(vis && s.step === 'home' && s.menu >= 3, `${label} → 처음 화면`, JSON.stringify(s) + ' ' + errs.slice(e0).join(' || '));
      await p.click('.logo').catch(() => {}); await p.waitForTimeout(200);
    };
    /* 화면 안의 버튼을 하나씩 눌러 본다(밖으로 나가는 링크, 삭제, 로그아웃, 업로드 제출은 뺀다). 누를 때마다 같은 화면으로 되돌린다 */
    const poke = async (label, reopen) => {
      const e0 = errs.length;
      const n = await ev(() => document.querySelectorAll('#main button').length);
      for (let i = 0; i < Math.min(n, 40); i++) {
        await reopen(); await p.waitForTimeout(120);
        const info = await ev((i) => { const bs = [...document.querySelectorAll('#main button')]; const x = bs[i]; if (!x) return null; const r = x.getBoundingClientRect(); return { skip: !!(x.closest('[data-gdel],[data-groff],[data-ghoff]') || x.matches('[data-gdel],[data-groff],[data-ghoff],[data-acct],[disabled]')) || r.width === 0, t: x.innerText.trim().slice(0, 20) }; }, i);
        if (!info || info.skip) continue;
        await ev((i) => { const x = [...document.querySelectorAll('#main button')][i]; if (x) x.click(); }, i);
        await p.waitForTimeout(150); await closeMd();
      }
      ok(errs.length === e0, `${label}: 버튼 ${Math.min(n, 40)}개 눌러도 오류 없음`, errs.slice(e0).join(' || ').slice(0, 600));
    };
    const toQ = () => ev(() => { __t.S.qi = 0; __t.go('q'); });
    const toAssets = () => ev(() => { __t.ev('loadExample()'); __t.go('assets'); });
    const toScore = () => ev(() => { __t.ev('loadExample()'); __t.go('score'); document.querySelector('#skip').click(); });
    const toReceipt = () => ev(() => { __t.ev('loadExample()'); __t.go('receipt'); document.querySelector('#skip').click(); });
    const toGames = () => ev(() => __t.go('games'));
    const toDex = () => ev(() => __t.go('dex'));
    const toTool = () => ev(() => { __t.S.toolId = 'pixellab'; __t.go('tool'); });
    const toNews = () => ev(() => __t.go('news'));
    await ev(() => { __t.PF.set = true; });
    for (const [label, fn] of [['1단계(게임 정보)', toQ], ['2단계(에셋)', toAssets], ['정산', toScore], ['견적서', toReceipt], ['커뮤니티', toDex], ['도구 페이지', toTool]].concat(mode === 'cloud' ? [['도구 소식', toNews]] : [])) {
      await fn(); await p.waitForTimeout(300); await backHome(label);
    }
    // 견적 저장 → 내 견적 → 처음 화면 (사용자가 겪은 순서)
    await toReceipt(); await p.waitForTimeout(300); await p.click('[data-go="save"]'); await p.waitForTimeout(500);
    ok(await ev(() => __t.S.step === 'games'), '견적 저장 → 내 견적 화면으로 이동');
    await backHome('견적 저장 직후 내 견적');
    await p.click('[data-go="games"]'); await p.waitForTimeout(300); await backHome('처음 화면 메뉴 → 내 견적서 확인');
    // AI 도우미 창을 연 채로, 내 정보 창을 닫은 뒤에도 돌아가는지
    await toReceipt(); await p.click('#aibtn'); await p.waitForTimeout(300);
    if (W > 700) await backHome('AI 도우미 창이 열린 견적서');
    else { ok(await p.isVisible('#aid .x, #aid [aria-label="닫기"], #aid button'), 'AI 도우미 창(좁은 화면)에 닫기 버튼이 보임'); await closeAid(); await p.waitForTimeout(300); await backHome('AI 도우미 창을 닫은 뒤 견적서'); }
    await ev(() => __t.go('home')); ok(await ev(() => !document.querySelector('#aid').classList.contains('open')), '처음 화면으로 가면 AI 도우미 창이 닫힘');
    await ev(() => { __t.openProfile(); }); await p.waitForTimeout(200); await p.keyboard.press('Escape'); await p.waitForTimeout(200); await toDex(); await backHome('내 정보 창을 닫은 뒤 커뮤니티');
    // 버튼 하나씩 눌러 보기
    for (const [label, fn] of [['1단계(게임 정보)', toQ], ['2단계(에셋)', toAssets], ['견적서', toReceipt], ['내 견적', toGames], ['커뮤니티', toDex], ['도구 페이지', toTool]]) { await fn(); await poke(label, fn); }
    // 처음 화면 메뉴 전부
    await ev(() => __t.go('home')); await p.waitForTimeout(300);
    const items = await ev(() => [...document.querySelectorAll('.pmenu .pbtn')].map((x) => x.dataset.go));
    for (const g of items) { await ev(() => __t.go('home')); await p.waitForTimeout(250); await closeMd(); await p.click(`.pmenu [data-go="${g}"]`).catch(() => {}); await p.waitForTimeout(350); await closeMd(); await backHome('메뉴 ' + g); }
    ok(!errs.length, '전체 오류 없음', errs.join(' || ').slice(0, 800));
    await ctx.close();
  }
  console.log(fail ? `실패 ${fail}건` : '모두 통과'); await b.close(); process.exit(fail ? 1 : 0);
})();
