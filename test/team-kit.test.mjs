// 핵심 구조 잠금과 팀 작업 파일 내보내기·합치기 검사
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { root, TEAM_HTML, parseLocks, checkLocks, snapshot } from '../tools/lock.mjs';
import { makeExport } from '../tools/team-export.mjs';
import { teamMerge } from '../tools/team-merge.mjs';
import { buildTeam } from '../build.mjs';

const src = readFileSync(path.join(root, TEAM_HTML), 'utf8');
const readWith = (html) => (p) => p === TEAM_HTML ? html : readFileSync(path.join(root, p), 'utf8');
const tmp = mkdtempSync(path.join(tmpdir(), 'map-kit-'));
const save = (name, s) => { const p = path.join(tmp, name); writeFileSync(p, s); return p; };
const rep = (s, a, b) => { assert.ok(s.includes(a), '바꿀 문자열이 없음: ' + a.slice(0, 60)); return s.replace(a, () => b); };

test('현재 원본의 잠금 지문이 locks.json 과 같다', () => {
  assert.deepEqual(checkLocks(), []);
  const names = parseLocks(src).regions.map((r) => r.name);
  for (const n of ['core', 'questions', 'assets-state', 'compute', 'ensure-counts', 'comm-pool', 'profile-data', 'router', 'modules-slot', 'boot', 'skeleton', 'head-slot']) assert.ok(names.includes(n), n);
});

test('잠금 영역을 고치거나 표시를 지우면 대조에 걸리고, 잠금 밖 수정은 통과한다', () => {
  const bad = rep(src, "const METHQ = { ai: 1, direct: 0.7, free: 0.5 }", "const METHQ = { ai: 1, direct: 0.71, free: 0.5 }");
  assert.match(checkLocks({ read: readWith(bad) }).join('\n'), /'compute' 의 내용이 바뀌었습니다/);
  const gone = rep(src, '/* 🔒 END:router */\n', '');
  assert.match(checkLocks({ read: readWith(gone) }).join('\n'), /router/);
  const ok = rep(src, '/* ✏️ END:tutorial-css */', '.tutx{color:red}\n/* ✏️ END:tutorial-css */');
  assert.deepEqual(checkLocks({ read: readWith(ok) }), []);
  const crlf = src.replace(/\n/g, '\r\n');
  assert.deepEqual(checkLocks({ read: readWith(crlf) }), [], '줄바꿈 방식(CRLF)만 다르면 같은 것으로 본다');
  const mod = (p) => p.startsWith('src/team/js/10') ? readFileSync(path.join(root, p), 'utf8') + '\n// x' : readWith(src)(p);
  assert.match(checkLocks({ read: mod }).join('\n'), /10-cloud\.js: 잠긴 연결 코드 파일이 바뀌었습니다/);
  assert.equal(Object.keys(snapshot().files).length >= 5, true);
});

test('두 팀의 작업 파일을 합치면 잠금 영역은 되돌리고 디자인·ZONE 수정만 남긴다', () => {
  const { html, id } = makeExport();
  assert.ok(html.includes('🧩 MAP 팀 작업 파일 · 기준 ' + id));
  assert.ok(!html.includes('/*__MODULES__*/') && !html.includes('/*__POOL__*/'), '작업 파일은 빌드된 한 파일이다');

  // 튜토리얼 팀: ZONE 에 메뉴와 화면을 더하고, 실수로 견적 계산과 서버 연결 코드도 건드림
  let tut = html;
  tut = rep(tut, '/* ✏️ END:tutorial-css */', '.tutbox{padding:20px}\n/* ✏️ END:tutorial-css */');
  tut = rep(tut, '/* ✏️ END:tutorial */', "VIEWS.tutorial2 = () => { $('#main').innerHTML = '<section class=\"tutbox\"><h1 class=\"qtitle\">튜토리얼 2</h1></section>'; nav(''); hud(); };\n/* ✏️ END:tutorial */");
  tut = rep(tut, "const METHQ = { ai: 1, direct: 0.7, free: 0.5 }", "const METHQ = { ai: 1, direct: 0.99, free: 0.5 }");
  tut = rep(tut, 'const isTeamGame = g', 'const isTeamGameX = g');

  // 커뮤니티 팀: 기존 커뮤니티 화면 문구와 스타일을 고치고, Windows 줄바꿈(CRLF)으로 저장
  let com = html;
  com = rep(com, '<h1 class="qtitle">커뮤니티</h1>', '<h1 class="qtitle">MAP 커뮤니티</h1>');
  com = rep(com, '/* ✏️ END:community-css */', '.dexhero{border-radius:12px}\n/* ✏️ END:community-css */');
  com = com.replace(/\n/g, '\r\n');

  const r = teamMerge([save('MAP-팀작업-튜토리얼.html', tut), save('MAP-팀작업-커뮤니티.html', com)], { current: src });
  assert.equal(r.conflicts, 0);
  assert.deepEqual(r.problems, []);
  assert.deepEqual(r.report[0].restored.sort(), ['compute', 'modules-slot']);
  assert.deepEqual(r.report[1].restored, []);
  assert.ok(r.report[0].sections.some((s) => s.startsWith('ZONE:tutorial')), r.report[0].sections.join(' / '));
  const out = r.text;
  assert.ok(out.includes('VIEWS.tutorial2 = '));
  assert.ok(out.includes('.tutbox{padding:20px}') && out.includes('.dexhero{border-radius:12px}'));
  assert.ok(out.includes('<h1 class="qtitle">MAP 커뮤니티</h1>'));
  assert.ok(out.includes('const METHQ = { ai: 1, direct: 0.7, free: 0.5 }') && !out.includes('direct: 0.99'), '견적 계산은 원본 그대로');
  assert.ok(out.includes('/*__MODULES__*/') && out.includes('/*__POOL__*/[]') && out.includes('<!--__HEAD__-->'), '빌드 자리 표시로 돌아온다');
  assert.ok(!out.includes('🧩') && !out.includes('id="mtg"') && !out.includes('\r'));
  assert.deepEqual(checkLocks({ read: readWith(out) }), []);
  const built = buildTeam({}, { lib: false, src: out });
  assert.ok(built.includes('const isTeamGame = g') && !built.includes('isTeamGameX'), '서버 연결 코드는 저장소 파일에서 다시 들어간다');
});

test('AI가 잠금 표시·머리말·안내를 지우거나 고쳐도 팀원 수정만 골라 합친다', () => {
  const { html } = makeExport();
  assert.ok(html.includes('id="mtg"'), '작업 파일을 열면 작업 안내가 보인다');
  let x = html;
  x = rep(x, '/* 🔒 LOCK:compute */\n', '');                       // 잠금 표시 삭제
  x = rep(x, '/* 🔒 END:router */', '/* END router */');           // 잠금 표시 변형
  x = rep(x, "const METHQ = { ai: 1, direct: 0.7, free: 0.5 }", "const METHQ = { ai: 1, direct: 0.77, free: 0.5 }"); // 잠금 영역 수정
  x = x.replace(/<!-- 🧩 MAP 팀 작업 파일[\s\S]*?-->\n/, '');        // 머리말 삭제
  x = x.replace(/<aside id="mtg"[\s\S]*?<\/aside>/, '');              // 안내 일부 삭제
  x = rep(x, '<h1 class="qtitle">커뮤니티</h1>', '<h1 class="qtitle">함께 만드는 커뮤니티</h1>');
  const r = teamMerge([save('MAP-팀작업.html', x)], { current: src });
  assert.equal(r.conflicts, 0); assert.deepEqual(r.problems, []);
  assert.equal(r.report[0].guessed, true, '머리말이 없으면 내용으로 기준을 찾는다');
  assert.ok(r.report[0].restored.includes('compute') && r.report[0].restored.includes('router'), r.report[0].restored.join(','));
  assert.ok(r.text.includes('함께 만드는 커뮤니티') && r.text.includes('const METHQ = { ai: 1, direct: 0.7, free: 0.5 }') && !r.text.includes('direct: 0.77'));
  assert.ok(!r.text.includes('id="mtg"') && !r.text.includes('🧩'), '안내와 머리말은 남지 않는다');
  assert.deepEqual(checkLocks({ read: readWith(r.text) }), []);
});

test('같은 줄을 두 팀이 다르게 고치면 충돌로 알린다', () => {
  const { html } = makeExport();
  const a = rep(html, '<h1 class="qtitle">커뮤니티</h1>', '<h1 class="qtitle">가 팀</h1>');
  const b = rep(html, '<h1 class="qtitle">커뮤니티</h1>', '<h1 class="qtitle">나 팀</h1>');
  const r = teamMerge([save('a.html', a), save('b.html', b)], { current: src });
  assert.equal(r.conflicts, 1);
  assert.ok(r.text.includes('<<<<<<< 현재 원본'));
});
