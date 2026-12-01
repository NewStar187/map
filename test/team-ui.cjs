const { chromium } = require('playwright');
const path = require('path');
// 새 화면(팀 카드 화면) 흐름 검사: 서버 없이(dist/index.test.html). 사용: node test/team-ui.cjs [가로] [세로] [이름표]
const F = 'file://' + path.resolve(__dirname, '../dist/index.test.html'), W = +(process.argv[2] || 1440), H = +(process.argv[3] || 900), TAG = 'team-' + (process.argv[4] || 'd');
const OUT = path.resolve(__dirname, 'shots'); require('fs').mkdirSync(OUT, { recursive: true });
(async () => {
  const b = await chromium.launch(); const errs = [];
  const p = await (await b.newContext({ viewport: { width: W, height: H } })).newPage(); p.setDefaultTimeout(4000);
  p.on('pageerror', e => errs.push(e.message + ' @ ' + (e.stack || '').split('\n').slice(1, 3).join(' | ')));
  p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|ERR_|fonts/.test(m.text())) errs.push('console: ' + m.text()); });
  let n = 0; const shot = async (nm, full) => { n++; await p.screenshot({ path: `${OUT}/${TAG}-${String(n).padStart(2, '0')}-${nm}.png`, fullPage: !!full }); };
  const step = async (nm, f) => { const e0 = errs.length; try { const r = await f(); await p.waitForTimeout(100); console.log(errs.length > e0 ? 'ERR' : 'ok', nm, r !== undefined ? JSON.stringify(r).slice(0, 600) : '', errs.slice(e0).join(' || ').slice(0, 400)); } catch (e) { console.log('FAIL', nm, e.message.split('\n')[0]); } };
  const ev = f => p.evaluate(f);
  const receipt = async () => { await ev(() => { go('receipt'); document.querySelector('#skip').click(); }); await p.waitForTimeout(150); };
  const rows = () => ev(() => [...document.querySelectorAll('.rcp .rl')[0].querySelectorAll('li')].map(l => l.innerText.replace(/\s+/g, ' ')));
  await p.addInitScript(() => { try { localStorage.clear(); sessionStorage.clear(); localStorage.setItem('map.tut.seen', '1'); /* 첫 방문 튜토리얼 안내는 아래 전용 단계에서 검사한다 */ } catch (e) {} });
  await p.goto(F); await p.waitForTimeout(500);
  await p.evaluate(() => __t.ev('Object.assign(window, { QS, labelOf, flowSnap, refreshHome, POOL, COMM, PF, S, compute, go, loadExample, openProfile, openUpload, tool, ro, $, poolT, GAMES, VIEWS, HOOK, flowLoad, classifyPath, countFiles, parseRepo })'));
  await step('load', () => ev(() => ({ pool: POOL.length, comm: COMM.tools.length, listed: COMM.tools.filter(t => t.listed).length, ase: tool('aseprite').price })));
  await step('example receipt', async () => { await ev(() => { localStorage.clear(); PF.own = []; PF.custom = []; loadExample(); }); await receipt(); await shot('receipt', true);
    return { rows: await rows(), sum: await ev(() => $('#sumB').textContent), alts: await ev(() => Object.fromEntries(Object.entries(compute().alts).map(([k, v]) => [k, v.length]))) }; });
  await step('alts char list', () => ev(() => compute().alts.char.map(a => a.n + (a.st === 'l' ? '*' : '') + ':' + a.m)));
  await step('swap char → ludo (검증 전)', async () => { await p.click('[data-alt="char"] summary'); await p.click('[data-swap="char"][data-to="ludo"]'); await p.waitForTimeout(200); await shot('swap-ludo', true);
    return { rows: await rows(), sum: await ev(() => $('#sumB').textContent), lim: await ev(() => document.querySelector('.rcp .lim span').innerText), open: await ev(() => document.querySelector('[data-alt="char"]').open), tips: await ev(() => [...document.querySelectorAll('.rtips li')].map(l => l.innerText)) }; });
  await step('swap bg → pyxeledit (한 번 구매)', async () => { await ev(() => { S.swap.bg = 'pyxeledit'; }); await receipt();
    return { rows: await rows(), once: await ev(() => (document.querySelector('.ronce') || {}).innerText), groups: await ev(() => [...document.querySelectorAll('.rcp .rl')[1].querySelectorAll('li')].map(l => l.innerText.replace(/\s+/g, ' '))) }; });
  await step('unswap char', async () => { await p.click('[data-unswap="char"]').catch(async () => { await p.click('[data-alt="char"] summary'); await p.click('[data-unswap="char"]'); }); await p.waitForTimeout(200); return { rows: await rows(), swap: await ev(() => S.swap) }; });
  await step('style → toon3d', async () => { await ev(() => { S.ans.style = ['toon3d']; }); await receipt(); await shot('receipt-3d', true);
    return { rows: await rows(), swap: await ev(() => compute().swapped), char: await ev(() => compute().alts.char.map(a => a.n + (a.st === 'l' ? '*' : ''))) }; });
  await step('owned blender in pixel game', async () => { await ev(() => { S.ans.style = ['px32']; S.swap = {}; PF.own = ['blender', 'aseprite']; }); await receipt(); return { rows: await rows(), owned: await ev(() => compute().owned.map(o => o.n + ':' + o.cov.join(','))) }; });
  await step('swap to owned tool shows 0', async () => { await ev(() => { PF.own = ['ludo']; S.swap = { char: 'ludo' }; }); await receipt(); return await rows(); });
  await step('budget 0 + paid swap', async () => { await ev(() => { PF.own = []; S.ans.budget = ['b0']; S.swap = { bgm: 'soundraw' }; }); await receipt(); return { rows: await rows(), lim: await ev(() => document.querySelector('.rcp .lim span').innerText), sum: await ev(() => $('#sumB').textContent) }; });
  await step('dex', async () => { await ev(() => { S.swap = {}; S.ans.budget = ['b3']; go('dex'); }); await shot('dex', true); const r = await ev(() => ({ works: document.querySelectorAll('.cm-grid .wc').length, more: !!document.querySelector('[data-cmore]'), rank: document.querySelectorAll('.cm-rank li').length, map: document.querySelector('#map').childElementCount })); if (!r.works || !r.rank || r.map) throw new Error(JSON.stringify(r)); return r; });
  await step('dex vonly', async () => { await p.click('#dexV'); const r = await ev(() => [...document.querySelectorAll('.cm-grid .wc')].map(x => x.dataset.work).every(id => { const t = tool(COMM.works.find(w => w.id === id).t); return t && !t.listed; })); if (!r) throw new Error('검증 전 도구 결과물이 섞임'); return r; });
  await step('dex sound tab', async () => { await p.click('#dexV'); await p.click('[data-tab="sound"]'); const r = await ev(() => ({ cats: [...new Set([...document.querySelectorAll('.cm-grid .wc')].map(x => COMM.works.find(w => w.id === x.dataset.work).cat))], rank: [...document.querySelectorAll('.cm-rank b')].map(x => x.innerText) })); if (r.cats.some(c => !['sfx', 'bgm'].includes(c))) throw new Error(JSON.stringify(r)); return r; });
  await step('dex search + more', async () => { await p.click('[data-tab="all"]'); await p.fill('#dexQ', 'Suno'); await p.waitForTimeout(150); const a = await ev(() => [...document.querySelectorAll('.cm-grid .wc b')].map(x => x.innerText)); await p.fill('#dexQ', ''); await p.waitForTimeout(150);
    const before = await ev(() => document.querySelectorAll('.cm-grid .wc').length); await p.click('[data-cmore]'); const after = await ev(() => document.querySelectorAll('.cm-grid .wc').length);
    if (!a.length || a.length >= before || after <= before) throw new Error(JSON.stringify({ a, before, after })); return { a, before, after }; });
  await step('tool ludo', async () => { await ev(() => { S.toolId = 'ludo'; go('tool'); }); await p.waitForTimeout(200); await shot('tool-ludo', true); return ev(() => ({ info: !!document.querySelector('.tinfo'), vnote: !!document.querySelector('.vnote'), plans: document.querySelectorAll('.tinfo tbody tr').length })); });
  await step('tool pixellab', async () => { await ev(() => { S.toolId = 'pixellab'; go('tool'); }); return ev(() => ({ vnote: !!document.querySelector('.vnote'), rev: document.querySelectorAll('.revs li').length, caps: [...document.querySelectorAll('.tinfo ul li')].map(l => l.innerText) })); });
  await step('profile', async () => { await ev(() => openProfile()); await p.waitForTimeout(200); await shot('profile'); const r = await ev(() => document.querySelectorAll('#md .ptool').length); await ev(() => $('#md').close()); return r; });
  await step('upload select', async () => { await ev(() => openUpload()); const r = await ev(() => document.querySelectorAll('#upTool option').length); await ev(() => $('#md').close()); return r; });
  await step('q page fx', async () => { await ev(() => { go('q'); }); await p.waitForTimeout(300); await shot('q'); return ev(() => document.querySelectorAll('.fxtools li').length); });
  await step('score page', async () => { await ev(() => { S.swap = { char: 'ludo' }; go('score'); document.querySelector('#skip').click(); }); await p.waitForTimeout(300); await shot('score', true); });
  await step('save quote', async () => { await ev(() => { S.swap = { char: 'ludo' }; S.ans.style = ['px32']; S.ans.budget = ['b3']; }); await receipt(); await p.click('[data-go="save"]'); await p.waitForTimeout(300); await p.click('[data-gren]'); await p.fill('.gren input', '테스트 로그라이크'); await p.click('.gren button[type=submit]'); await p.waitForTimeout(200); await shot('games', true);
    return ev(() => ({ step: S.step, n: GAMES.length, cards: document.querySelectorAll('.gcard').length, saved: JSON.parse(localStorage.getItem('map.games')).length, name: GAMES[0].name, sum: GAMES[0].sum.price })); });
  await step('home menu', async () => { await ev(() => go('home')); await p.waitForTimeout(300); const r = await ev(() => ({ items: [...document.querySelectorAll('.pmenu .plab')].map(x => x.innerText), mapHidden: getComputedStyle(document.querySelector('#map')).visibility })); if (r.items.join() !== '이어서 진행,새 견적 작성,튜토리얼,커뮤니티,내 견적서 확인' || r.mapHidden !== 'hidden') throw new Error(JSON.stringify(r)); return r; });
  await step('home → 내 견적서 확인 → 처음 화면', async () => { await p.click('[data-go="games"]'); await p.waitForTimeout(300); const a = await ev(() => S.step); await p.click('#homeb'); await p.waitForTimeout(300); const b = await ev(() => S.step); if (a !== 'games' || b !== 'home') throw new Error(a + '/' + b); return [a, b]; });
  await step('no reroll button', async () => { await ev(() => { go('receipt'); document.querySelector('#skip').click(); }); if (await p.$('[data-go="reroll"]')) throw new Error('reroll exists'); });
  await step('reopen saved quote', async () => { await ev(() => { loadExample(); S.ans.style = ['toon3d']; S.swap = {}; go('games'); }); await p.click('[data-gopen]'); await p.waitForTimeout(300); return ev(() => ({ step: S.step, style: S.ans.style, swap: S.swap, rows: [...document.querySelectorAll('.rcp .rl')[0].querySelectorAll('li')].map(l => l.innerText.replace(/\s+/g, ' ')).slice(0, 2) })); });
  await step('repo parse/classify', () => ev(() => ({ a: parseRepo('https://github.com/NewStar187/map'), b: parseRepo('owner/repo/tree/dev'), bad: parseRepo('not a repo'),
    c: ['Assets/Sprites/Player/idle_0.png', 'Assets/UI/icons/sword.png', 'Assets/Audio/BGM/title.ogg', 'Assets/Audio/hit.wav', 'Assets/Tilesets/forest.png', 'Art/random.png', 'Library/x.png', 'Assets/Models/Enemy/slime.fbx', 'Data/Dialogue/ch1.json', 'package.json'].map(x => x + '=' + classifyPath(x)),
    conf: classifyPath('Game/Art/Heroes/a.png', { char: ['Game/Art/Heroes'] }) })));
  await step('repo form error', async () => { await ev(() => go('games')); await p.fill('.grepo input', 'nope nope'); await p.click('.grepo button[type=submit]'); await p.waitForTimeout(150); return ev(() => (document.querySelector('.grepo .err') || {}).innerText); });
  await step('delete quote (2 clicks)', async () => { await p.click('[data-gdel]'); await p.click('[data-gdel]'); await p.waitForTimeout(150); return ev(() => ({ n: GAMES.length, stored: JSON.parse(localStorage.getItem('map.games')).length })); });
  await step('5단계 순서와 [게임 정보]', async () => { await ev(() => { __t.ev('resetFlow()'); S.qi = 0; go('q'); }); await p.waitForTimeout(300);
    const r = await ev(() => ({ kick: document.querySelector('.kick').innerText, steps: [...document.querySelectorAll('#qsteps .qs span')].map(x => x.innerText), map: [...document.querySelectorAll('#map .t')].map(x => x.innerText), fx: document.querySelector('#fx .ptab').innerText, price: /월 예상 비용|보유 도구|커뮤니티 이용 후기/.test(document.querySelector('#fx').innerText), ai: !!document.querySelector('#aibtn,#aid,.aihint') }));
    if (r.kick !== '1단계 · 예산' || r.steps.join() !== '예산,장르,그림체,시점' || r.map.join() !== '예산,장르,그림체,시점,에셋,견적' || r.fx !== '게임 정보' || r.price || r.ai) throw new Error(JSON.stringify(r));
    await p.click('[data-go="next"]'); await p.click('[data-go="next"]'); await p.click('[data-go="next"]'); await p.click('[data-go="next"]'); await p.waitForTimeout(300);
    const k5 = await ev(() => document.querySelector('.kick').innerText); if (k5 !== '5단계 · 에셋 구성') throw new Error(k5); return r; });
  await step('캐릭터: 추가·애니메이션 양·삭제', async () => { await ev(() => { __t.ev('loadExample()'); go('assets'); }); await p.waitForTimeout(300);
    const a = await ev(() => ({ n: S.chars.length, rows: document.querySelectorAll('.clist li[data-cid]').length, make: compute().make }));
    await p.fill('#caName', '슬라임 킹'); await p.click('[data-caanim="high"]'); await p.click('.cadd button[type=submit]'); await p.waitForTimeout(200);
    const b = await ev(() => ({ n: S.chars.length, last: S.chars[S.chars.length - 1], cnt: S.cnt.char, make: compute().make, rows: document.querySelectorAll('.clist li[data-cid]').length }));
    const id = b.last.id; await p.click(`[data-canim="${id}"][data-v="low"]`); await p.waitForTimeout(150);
    const c = await ev(() => compute().make);
    await p.fill(`[data-cname="${id}"]`, '작은 슬라임'); await p.press(`[data-cname="${id}"]`, 'Tab');
    await p.click(`[data-cdel="${id}"]`); await p.waitForTimeout(150);
    const d = await ev(() => ({ n: S.chars.length, make: compute().make }));
    if (b.n !== a.n + 1 || b.cnt !== b.n || b.rows !== b.n || b.last.name !== '슬라임 킹' || b.last.anim !== 'high' || b.make - a.make !== 4 * 3 || b.make - c !== 4 * 2 || d.n !== a.n || d.make !== a.make) throw new Error(JSON.stringify({ a, b, c, d }));
    return { a, b, c, d }; });
  await step('견적서 캐릭터 이름 표시와 문구', async () => { await ev(() => { go('receipt'); document.querySelector('#skip').click(); }); await p.waitForTimeout(200);
    const r = await ev(() => ({ cap: [...document.querySelectorAll('.cfig figcaption')].slice(0, 2).map(x => x.innerText.replace(/\s+/g, ' ')), txt: document.querySelector('.ralts') ? document.querySelector('.ralts').innerText : '', calc: document.querySelector('.rcalc').innerText }));
    if (!r.cap.length || /검증 전 도구는 자동 견적에 넣지 않으며/.test(r.txt) || !/방향·애니메이션/.test(r.calc)) throw new Error(JSON.stringify(r)); return r; });
  await step('receipt particles', () => ev(() => [ro('Poly Haven', 'polyhaven'), ro('Ludo.ai', 'ludo'), ro('Beatoven.ai', 'beatoven'), ro('Kenney', 'kenney'), ro('Blender', 'blender'), ro('Tiled', 'tiled')]));
  await step('튜토리얼: 첫 방문에는 뜨지 않고 메뉴로 시작 → 연습 → 끝내면 원래 견적으로', async () => {
    const before = await ev(() => { localStorage.removeItem('map.tut.seen'); const b = { style: S.ans.style.slice(), last: S.lastFlow }; go('home'); return b; });
    await p.waitForTimeout(1300);
    const quiet = await ev(() => document.querySelector('#tut').hidden);
    await p.click('.pmenu [data-go="tutorial"]'); await p.waitForTimeout(300);
    const s1 = await ev(() => ({ shown: !document.querySelector('#tut').hidden, n: document.querySelector('#tutStep').textContent }));
    for (let i = 0; i < 3; i++) { await p.click('#tut [data-tut="next"]'); await p.waitForTimeout(120); }
    await p.click('#tut [data-tut="run"]'); await p.waitForTimeout(400); await shot('tutorial-q0');
    const prac = await ev(() => ({ step: S.step, qi: S.qi, budget: S.ans.budget.length }));
    await p.click('#tut [data-tut="next"]'); await p.waitForTimeout(300); /* 진행 지도 설명 다음이 '직접 골라 보기' 단계 */
    await p.click('#qwork [data-opt]'); await p.waitForTimeout(400);
    const s2 = await ev(() => document.querySelector('#tutSr').textContent);
    await p.keyboard.press('Escape'); await p.waitForTimeout(300);
    const after = await ev(() => ({ step: S.step, hidden: document.querySelector('#tut').hidden, style: S.ans.style.slice(), last: S.lastFlow, seen: localStorage.getItem('map.tut.seen') }));
    const r = { quiet, s1, prac, s2, after };
    if (!quiet || !s1.shown || !/^1 \//.test(s1.n) || prac.step !== 'q' || prac.qi !== 0 || prac.budget || !/게임 정보/.test(s2) || after.step !== 'home' || !after.hidden || after.style.join() !== before.style.join() || after.last !== before.last || after.seen !== '1') throw new Error(JSON.stringify(r));
    return r; });
  await step('처음 화면에 머무는 동안 메뉴가 바뀌어도 등장 연출을 다시 재생하지 않음', async () => {
    await ev(() => go('home')); await p.waitForTimeout(300);
    const r = await ev(() => { const sec = document.querySelector('.ts'); const n0 = document.querySelectorAll('.pmenu .pbtn').length; S.lastFlow = S.lastFlow ? null : 'q'; refreshHome(); return { same: sec === document.querySelector('.ts'), still: document.querySelector('.pmenu').classList.contains('still'), n0, n1: document.querySelectorAll('.pmenu .pbtn').length, arrows: document.querySelectorAll('.pmenu .pcur canvas').length }; });
    if (!r.same || !r.still || r.n0 === r.n1 || r.arrows !== r.n1) throw new Error(JSON.stringify(r)); return r; });
  await step('추천 알고리즘: 예산 안·무제한·직접 입력·에셋별 추천 순위', async () => {
    const r = await ev(() => __t.ev(`(() => {
      const out = {}; S.swap = {}; PF.own = []; PF.custom = [];
      for (const style of [['px32'], ['anime'], ['lowpoly']]) for (const bud of ['b0', 'b1', 'b3', 'b5', 'b10', 'bu', 'c:25000', 'c:7000']) {
        loadExample(); S.ans.style = style; S.ans.budget = [bud]; ensureCounts(); const R = compute();
        const B = budgetWon(bud); out[style[0] + ':' + bud] = { eff: Math.round(R.eff), B, ok: R.eff <= B + 1, rows: R.assets.map(x => R.plan.rows[x.id].n) };
      }
      loadExample(); S.ans.budget = ['b3']; const R = compute();
      const recOk = R.assets.every(x => { const a = R.alts[x.id]; return a.every((v, i) => v.rank === i + 1 && (i === 0 || a[i - 1].score >= v.score) && v.why.length) && a.filter(v => v.cur).length <= 1; });
      const retro = R.alts.char.find(a => a.id === 'retro');
      loadExample(); S.ans.budget = ['bu']; const U = compute(); loadExample(); S.ans.budget = ['b10']; const T = compute();
      return { out, recOk, retro: retro && retro.cost.o, curRank: R.alts.char.find(a => a.cur).rank, uEff: Math.round(U.eff), tEff: Math.round(T.eff), label: labelOf('budget', 'c:25000'), legacy: (() => { S.ans.budget = ['bq']; return compute().guess; })() };
    })()`));
    const bad = Object.entries(r.out).filter(([, v]) => !v.ok);
    if (bad.length || !r.recOk || r.retro !== 95882 + 29487 || r.out['px32:b0'].eff !== 0 || r.uEff < r.tEff || r.label !== '25,000원 (직접 입력)' || !r.legacy) throw new Error(JSON.stringify({ bad, recOk: r.recOk, retro: r.retro, u: r.uEff, t: r.tEff, label: r.label, legacy: r.legacy }));
    return { px32: ['b0', 'b3', 'bu', 'c:25000'].map(b => b + '=' + r.out['px32:' + b].eff), curRank: r.curRank }; });
  await step('예산 직접 입력 칸', async () => {
    await ev(() => { S.qi = 0; go('q'); }); await p.waitForTimeout(200);
    await p.fill('#bIn', '-5'); await p.click('.bcust button[type=submit]'); const e1 = await ev(() => $('#bErr').textContent);
    await p.fill('#bIn', '12,345'); await p.click('.bcust button[type=submit]'); await p.waitForTimeout(150);
    const a = await ev(() => ({ ans: S.ans.budget[0], on: document.querySelector('.bcust').classList.contains('on'), pressed: document.querySelectorAll('.wt[data-opt][aria-pressed="true"]').length }));
    await p.click('.wt[data-opt="bu"]'); await p.waitForTimeout(150);
    const b2 = await ev(() => ({ ans: S.ans.budget[0], on: document.querySelector('.bcust').classList.contains('on') }));
    if (!e1 || a.ans !== 'c:12345' || !a.on || a.pressed || b2.ans !== 'bu' || b2.on) throw new Error(JSON.stringify({ e1, a, b2 })); return { e1, a, b2 }; });
  await step('견적서 도구 이름에 마우스를 올리면 대표 결과물 미리보기', async () => {
    if (TAG !== 'team-d') return 'skip(좁은 화면)';
    await ev(() => { S.swap = {}; PF.own = []; loadExample(); S.ans.budget = ['b10']; go('receipt'); document.querySelector('#skip').click(); }); await p.waitForTimeout(1200);
    await p.hover('.rcp .rl .tbtn[data-a="char"]'); await p.waitForTimeout(600);
    const r = await ev(() => ({ on: !!document.querySelector('.tpv.on'), same: [...document.querySelectorAll('.tpv-l small')].map(x => +(x.innerText.match(/비슷한 경험 (\d+)/) || [0, -1])[1]), cats: [...document.querySelectorAll('.tpv-l small')].map(x => x.innerText.includes('캐릭터')) }));
    await p.mouse.move(2, 2); await p.waitForTimeout(300); const off = await ev(() => !document.querySelector('.tpv.on'));
    if (!r.on || !r.same.length || r.same.some((v, i) => i && r.same[i - 1] < v) || !r.cats.every(Boolean) || !off) throw new Error(JSON.stringify({ r, off })); return { r, off }; });
  await step('그림체·시점 직접 등록 → 기준으로 견적 계산 → 저장·불러오기 유지 → 삭제', async () => {
    await ev(() => { S.swap = {}; PF.own = []; loadExample(); S.ans.style = []; S.ans.view = []; S.ans.budget = ['c:25000']; S.qi = QS.findIndex(q => q.id === 'style'); go('q'); }); await p.waitForTimeout(200);
    await p.click('[data-newg="style"]'); await p.waitForTimeout(150); await p.fill('#noName', '수채화풍 로우폴리'); await p.selectOption('#noBase', 'lowpoly'); await p.click('#noF button[type=submit]'); await p.waitForTimeout(200);
    await ev(() => { S.qi = QS.findIndex(q => q.id === 'view'); go('q'); }); await p.waitForTimeout(200);
    await p.click('[data-newg="view"]'); await p.waitForTimeout(150); await p.fill('#noName', '사선 탑뷰'); await p.selectOption('#noBase', 'top'); await p.click('#noF button[type=submit]'); await p.waitForTimeout(200);
    const a = await ev(() => { const R = compute(); return { style: S.ans.style.slice(), view: S.ans.view.slice(), cls: R.cls, three: R.three, dirs: R.dirsN, tiles: document.querySelectorAll('.wt[data-opt^="cv-"]').length, fx: document.querySelector('#fx').innerText.includes('사선 탑뷰(탑다운 기준)') }; });
    const snap = await ev(() => JSON.stringify(flowSnap()));
    const b2 = await p.evaluate((sn) => { S.ans.style = []; S.ans.view = []; S.ans.budget = []; flowLoad(JSON.parse(sn)); const R = compute(); return { style: S.ans.style.map(id => labelOf('style', id)), view: S.ans.view.map(id => labelOf('view', id)), cls: R.cls, dirs: R.dirsN, budget: S.ans.budget[0] }; }, snap);
    await ev(() => { S.qi = QS.findIndex(q => q.id === 'view'); go('q'); }); await p.waitForTimeout(150);
    await p.click('.tcell .tdel[data-del^="cv-"]'); await p.waitForTimeout(150);
    const c = await ev(() => ({ view: S.ans.view.slice(), opts: QS.find(q => q.id === 'view').opts.filter(o => /^cv-/.test(o[0])).length, dirs: compute().dirsN }));
    if (!a.style.some(x => /^cs-/.test(x)) || a.cls.join() !== '3d' || !a.three || a.dirs !== 4 || !a.tiles || !a.fx || b2.style.join() !== '수채화풍 로우폴리' || b2.view.join() !== '사선 탑뷰' || b2.cls.join() !== '3d' || b2.dirs !== 4 || b2.budget !== 'c:25000' || c.view.length || c.opts) throw new Error(JSON.stringify({ a, b2, c }));
    return { a, b2, c }; });
  await step('h-overflow', () => ev(() => document.documentElement.scrollWidth - innerWidth));
  console.log('errors total', errs.length); await b.close();
})();
