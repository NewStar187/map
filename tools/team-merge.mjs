// 팀원이 돌려준 작업 파일 합치기
//  1) 내보낸 그대로의 작업 파일과 비교하여 팀원이 고친 줄만 골라낸다. 머리말·작업 안내·🔒 LOCK 영역에 걸친 수정은 버리므로,
//     잠금 표시나 머리말이 지워져도 합칠 수 있다. 펼쳐져 들어간 서버 연결 코드·도구 데이터·설정은 빌드 전 자리 표시로 돌아간다.
//  2) 내보낼 때의 원본(team-kit/base/<지문>.html)을 기준으로, 현재 src/team/index.html 에 팀원별 변경을 차례로 3방향 병합한다(git merge-file).
//  3) 결과의 잠금 지문과 문법을 검사하고, 팀원별로 바뀐 부분을 구역 이름과 함께 보고한다.
// 사용: node tools/team-merge.mjs 튜토리얼.html 커뮤니티.html [--write]
//   --write 가 없으면 team-kit/merged.html 에만 쓴다. --write 이고 충돌이 없으면 src/team/index.html 을 바꾼다.
import { readFileSync, writeFileSync, existsSync, mkdtempSync, rmSync, mkdirSync, readdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { root, TEAM_HTML, norm, parseLocks, checkLocks } from './lock.mjs';
import { EXPORT_TAG, GUIDE_START, GUIDE_END, baseId, exportFor } from './team-export.mjs';
import { buildTeam } from '../build.mjs';

const HEADER = new RegExp('<!-- ' + EXPORT_TAG + ' · 기준 ([0-9a-f]{12})[\\s\\S]*?-->\\n?');

/* 기준 원본 후보: 현재 원본과 team-kit/base 의 모든 기준 파일 */
function baseCandidates(current, start) {
  const out = [{ id: baseId(current), base: current }];
  if (start && start !== current) out.push({ id: baseId(start), base: start });
  const dir = path.join(root, 'team-kit/base');
  if (existsSync(dir)) for (const f of readdirSync(dir).filter((x) => x.endsWith('.html'))) {
    const id = f.slice(0, -5); if (!out.some((c) => c.id === id)) out.push({ id, base: norm(readFileSync(path.join(dir, f), 'utf8')) });
  }
  return out;
}

/* 기준 원본 찾기: 머리말의 지문을 먼저 보고, 머리말이 지워졌으면 후보 가운데 바뀐 줄이 가장 적은 것을 고른다 */
export function findBase(text, current, start) {
  const cands = baseCandidates(current, start);
  const m = text.match(HEADER);
  if (m) {
    const c = cands.find((x) => x.id === m[1]);
    if (c) return { id: c.id, base: c.base, guessed: false };
    throw new Error(`기준 원본 team-kit/base/${m[1]}.html 이 없습니다. 내보낼 때 만든 기준 파일을 저장소에 함께 올려야 합니다.`);
  }
  let best = null;
  for (const c of cands) { const n = diffHunks(exportFor(c.base).html, text).reduce((s, h) => s + h.del + h.add.length, 0); if (!best || n < best.n) best = { ...c, n }; }
  return { id: best.id, base: best.base, guessed: true };
}

/* 줄 단위 차이: [{ at(1부터, 지울 첫 줄 또는 삽입 위치), del(지운 줄 수), add([더한 줄]) }] */
export function diffHunks(a, b) {
  const d = mkdtempSync(path.join(tmpdir(), 'map-diff-'));
  try {
    writeFileSync(path.join(d, 'a'), a.endsWith('\n') ? a : a + '\n'); writeFileSync(path.join(d, 'b'), b.endsWith('\n') ? b : b + '\n');
    const r = git(['diff', '--no-index', '--no-color', '--unified=0', '--diff-algorithm=histogram', 'a', 'b'], { cwd: d });
    if (r.error) throw new Error('git 을 실행하지 못했습니다. Git 을 설치한 뒤 다시 실행하십시오.');
    const hunks = []; let cur = null;
    for (const l of r.stdout.split('\n')) {
      const m = l.match(/^@@ -(\d+)(?:,(\d+))? \+\d+(?:,\d+)? @@/);
      if (m) { cur = { at: +m[1], del: m[2] === undefined ? 1 : +m[2], add: [] }; hunks.push(cur); continue; }
      if (cur && l.startsWith('+')) cur.add.push(l.slice(1));
    }
    return hunks;
  } finally { rmSync(d, { recursive: true, force: true }); }
}

/* 돌려받은 파일에서 팀원이 고친 부분만 원본에 옮긴다.
   1) 기준 원본으로 만든 작업 파일(내보낸 그대로)과 돌려받은 파일의 차이를 줄 단위로 구한다.
   2) 머리말·작업 안내·🔒 잠금 영역(표시 줄 포함)에 걸친 차이는 버린다. 잠금 표시가 지워졌거나 망가져도 내보낸 파일 기준으로 판단하므로 영향이 없다.
   3) 남은 차이만 내보낸 파일에 적용한 뒤, 머리말·안내를 떼고 잠금 영역을 빌드 전 원본 내용으로 되돌린다. */
export function restoreLocks(returned, base) {
  const R = norm(returned), E = exportFor(base).html;
  const EL = E.split('\n');
  const prot = [];
  const hs = EL.findIndex((l) => l.startsWith('<!-- ' + EXPORT_TAG)), he = EL.indexOf('-->', hs);
  prot.push({ name: null, s: hs, e: he });
  const gs = EL.indexOf(GUIDE_START), ge = EL.indexOf(GUIDE_END);
  prot.push({ name: null, s: gs, e: ge });
  const exp = parseLocks(E);
  if (exp.errors.length) throw new Error('기준 원본의 잠금 표시가 올바르지 않습니다: ' + exp.errors.join(' / '));
  exp.regions.forEach((r) => prot.push({ name: r.name, s: r.start, e: r.end }));
  const touched = new Set(); let dropped = 0;
  const keep = diffHunks(E, R).filter((h) => {
    const hit = prot.filter((p) => h.del > 0 ? h.at <= p.e + 1 && h.at + h.del - 1 >= p.s + 1 : h.at >= p.s + 1 && h.at < p.e + 1);
    if (!hit.length) return true;
    dropped++; hit.forEach((p) => { if (p.name) touched.add(p.name); }); return false;
  });
  const X = EL.slice();
  keep.slice().sort((a, b) => b.at - a.at).forEach((h) => X.splice(h.del > 0 ? h.at - 1 : h.at, h.del, ...h.add));
  let text = X.join('\n');
  text = text.replace(EL.slice(gs, ge + 1).join('\n') + '\n', '').replace(EL.slice(hs, he + 1).join('\n') + '\n', '');
  const want = parseLocks(base), got = parseLocks(text);
  if (got.errors.length) throw new Error('합치는 중 잠금 표시를 찾지 못했습니다: ' + got.errors.join(' / '));
  const wantBy = Object.fromEntries(want.regions.map((r) => [r.name, r]));
  const lines = got.lines.slice();
  got.regions.slice().sort((a, b) => b.start - a.start).forEach((r) => { lines.splice(r.start + 1, r.end - r.start - 1, ...wantBy[r.name].body.split('\n')); });
  return { text: lines.join('\n'), touched: [...touched], dropped };
}

function git(args, opts = {}) { return spawnSync('git', args, { encoding: 'utf8', maxBuffer: 64 << 20, ...opts }); }

/* 3방향 병합: ours(현재) ← base(기준) → theirs(팀원) */
export function merge3(ours, base, theirs, label) {
  const d = mkdtempSync(path.join(tmpdir(), 'map-merge-'));
  try {
    const f = (n, s) => { const p = path.join(d, n); writeFileSync(p, s); return p; };
    const r = git(['merge-file', '-p', '-L', '현재 원본', '-L', '내보낸 기준', '-L', label, f('ours', ours), f('base', base), f('theirs', theirs)]);
    if (r.error) throw new Error('git 을 실행하지 못했습니다. Git 을 설치한 뒤 다시 실행하십시오.');
    if (r.status < 0 || r.status > 127) throw new Error('git merge-file 실패: ' + r.stderr);
    return { text: r.stdout, conflicts: r.status };
  } finally { rmSync(d, { recursive: true, force: true }); }
}

/* 바뀐 부분을 가장 가까운 구역 제목으로 묶어 보고 */
export function changedSections(base, theirs) {
  const d = mkdtempSync(path.join(tmpdir(), 'map-diff-'));
  try {
    writeFileSync(path.join(d, 'a'), base); writeFileSync(path.join(d, 'b'), theirs);
    const r = git(['diff', '--no-index', '--unified=0', 'a', 'b'], { cwd: d });
    const L = base.split('\n'), out = new Map();
    const styleEnd = L.indexOf('</style>');
    const title = (i) => {
      i = Math.min(i, L.length - 1);
      for (let k = i; k >= 0; k--) { // ZONE 안이면 ZONE 이름
        if (/✏️ END:/.test(L[k]) && k < i) break;
        const z = L[k].match(/✏️ ZONE:([\w-]+)/); if (z) return 'ZONE:' + z[1];
      }
      for (let k = i; k >= 0; k--) { // 스타일은 줄 전체 주석, 스크립트는 '---------- 제목 ----------' 구역 제목
        const l = L[k]; if (/🔒|✏️/.test(l)) continue;
        let m = l.match(/^\/\* -{3,} (.+?) -{3,} \*\/$/); if (m) return m[1].split(/[:(]/)[0].trim();
        if (k < styleEnd && i < styleEnd && (m = l.match(/^\/\* (.+?) \*\/$/))) return '스타일: ' + m[1].slice(0, 40);
        if (/^<body>/.test(l)) return '화면 뼈대(HTML)';
      }
      return '파일 앞부분';
    };
    for (const m of r.stdout.matchAll(/^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/gm)) {
      const at = +m[1] - 1, del = m[2] === undefined ? 1 : +m[2], add = m[4] === undefined ? 1 : +m[4];
      const t = title(Math.max(0, at)); const v = out.get(t) || { add: 0, del: 0 }; v.add += add; v.del += del; out.set(t, v);
    }
    return [...out].map(([t, v]) => `${t} (+${v.add} −${v.del})`);
  } finally { rmSync(d, { recursive: true, force: true }); }
}

export function teamMerge(files, { current } = {}) {
  let ours = current != null ? norm(current) : norm(readFileSync(path.join(root, TEAM_HTML), 'utf8'));
  const start = ours; /* 합치기 시작 전 원본: 두 번째 파일부터는 ours 가 바뀌므로 기준 후보로 따로 둔다 */
  const report = []; let conflicts = 0;
  for (const file of files) {
    const raw = readFileSync(file, 'utf8');
    const { id, base, guessed } = findBase(norm(raw), ours, start);
    const { text: theirs, touched, dropped } = restoreLocks(raw, base);
    const sections = changedSections(base, theirs);
    const m = merge3(ours, base, theirs, path.basename(file));
    conflicts += m.conflicts; ours = m.text;
    report.push({ file: path.basename(file), base: id, guessed, restored: touched, dropped, sections, conflicts: m.conflicts });
  }
  const problems = [];
  if (!conflicts) {
    const lockP = checkLocks({ read: (p) => p === TEAM_HTML ? ours : readFileSync(path.join(root, p), 'utf8') });
    problems.push(...lockP);
    try { buildTeam({}, { lib: false, src: ours }); } catch (e) { problems.push('합친 결과의 스크립트 문법 오류: ' + e.message); }
  }
  return { text: ours, report, conflicts, problems };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2), write = args.includes('--write'), files = args.filter((a) => !a.startsWith('--'));
  if (!files.length) { console.error('사용: node tools/team-merge.mjs 튜토리얼.html 커뮤니티.html [--write]'); process.exit(2); }
  let res;
  try { res = teamMerge(files); } catch (e) { console.error('합치지 못했습니다: ' + e.message); process.exit(1); }
  for (const r of res.report) {
    console.log(`\n■ ${r.file} (기준 ${r.base}${r.guessed ? ', 머리말이 지워져 내용으로 찾음' : ''})`);
    console.log(r.restored.length ? `  잠금 영역 수정 감지 → 원본으로 되돌림: ${r.restored.join(', ')}` : r.dropped ? '  머리말·작업 안내 수정은 버림' : '  잠금 영역 수정 없음');
    console.log(r.sections.length ? '  바뀐 구역: ' + r.sections.join(', ') : '  바뀐 부분 없음');
    if (r.conflicts) console.log(`  충돌 ${r.conflicts}곳`);
  }
  mkdirSync(path.join(root, 'team-kit'), { recursive: true });
  const out = write && !res.conflicts && !res.problems.length ? path.join(root, TEAM_HTML) : path.join(root, 'team-kit/merged.html');
  writeFileSync(out, res.text);
  if (res.conflicts) console.log(`\n충돌 ${res.conflicts}곳이 있어 ${path.relative(root, out)} 에만 썼습니다. '<<<<<<< 현재 원본' 표시를 찾아 정리하십시오.`);
  else if (res.problems.length) { console.log('\n검사 실패:\n - ' + res.problems.join('\n - ')); process.exit(1); }
  else console.log(`\n합치기 완료 → ${path.relative(root, out)}${write ? '' : ' (src/team/index.html 에 반영하려면 --write)'}`);
}
