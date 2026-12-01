// 핵심 구조 잠금
//  - src/team/index.html 안의 🔒 LOCK 영역과 src/team/js/*.js 파일 전체의 지문(SHA-256)을 locks.json 에 적어 둔다.
//  - 빌드할 때 지문을 대조하여, 다르면 어디가 바뀌었는지 알려 주고 빌드를 멈춘다.
//  - 담당자가 승인하여 핵심 구조를 바꾼 뒤에만 `npm run lock:update` 로 지문을 갱신한다.
// 사용: node tools/lock.mjs check | update | list
import { readFileSync, writeFileSync, readdirSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

export const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const TEAM_HTML = 'src/team/index.html';
const MANIFEST = 'locks.json';

/* 표시: /* 🔒 LOCK:이름 *\/ … /* 🔒 END:이름 *\/  또는  <!-- 🔒 LOCK:이름 --> … <!-- 🔒 END:이름 --> (한 줄에 표시만 둔다) */
const MARK = /^[ \t]*(?:\/\*|<!--)[ \t]*🔒[ \t]*(LOCK|END):([\w-]+)[ \t]*(?:\*\/|-->)[ \t]*$/;

export const norm = (s) => String(s).replace(/^﻿/, '').replace(/\r\n?/g, '\n');
const tidy = (s) => norm(s).split('\n').map((l) => l.replace(/[ \t]+$/, '')).join('\n');
export const hash = (s) => createHash('sha256').update(tidy(s)).digest('hex');

/* 잠금 영역 찾기. 결과: { regions: [{ name, start, end, body }], errors: [] } — start/end 는 표시 줄의 줄 번호(0부터), body 는 표시 사이의 내용 */
export function parseLocks(text) {
  const lines = norm(text).split('\n');
  const regions = [], errors = [], open = new Map(), seen = new Set();
  lines.forEach((l, i) => {
    const m = l.match(MARK); if (!m) return;
    const [, kind, name] = m;
    if (kind === 'LOCK') {
      if (open.size) errors.push(`${i + 1}번째 줄: '${[...open.keys()][0]}' 잠금이 닫히기 전에 '${name}' 잠금이 시작되었습니다.`);
      if (seen.has(name)) errors.push(`${i + 1}번째 줄: '${name}' 잠금이 두 번 나옵니다.`);
      open.set(name, i); seen.add(name);
    } else {
      if (!open.has(name)) { errors.push(`${i + 1}번째 줄: 시작 표시 없이 '${name}' 잠금 끝 표시가 있습니다.`); return; }
      const s = open.get(name); open.delete(name);
      regions.push({ name, start: s, end: i, body: lines.slice(s + 1, i).join('\n') });
    }
  });
  for (const [name, i] of open) errors.push(`${i + 1}번째 줄: '${name}' 잠금의 끝 표시(🔒 END:${name})가 없습니다.`);
  return { regions, errors, lines };
}

const teamJs = () => readdirSync(path.join(root, 'src/team/js')).filter((f) => f.endsWith('.js')).sort();

/* 현재 저장소 상태의 지문 */
export function snapshot(read = (p) => readFileSync(path.join(root, p), 'utf8')) {
  const { regions, errors } = parseLocks(read(TEAM_HTML));
  if (errors.length) throw new Error('잠금 표시가 올바르지 않습니다.\n - ' + errors.join('\n - '));
  const html = {}; regions.forEach((r) => { html[r.name] = hash(r.body); });
  const files = {}; teamJs().forEach((f) => { files['src/team/js/' + f] = hash(read('src/team/js/' + f)); });
  return { [TEAM_HTML]: html, files };
}

/* 대조. 문제 목록을 돌려준다(없으면 빈 배열) */
export function checkLocks({ manifest, read } = {}) {
  const mpath = path.join(root, MANIFEST);
  const want = manifest || (existsSync(mpath) ? JSON.parse(readFileSync(mpath, 'utf8')) : null);
  if (!want) return [`${MANIFEST} 이 없습니다. 담당자가 npm run lock:update 로 만들어야 합니다.`];
  let now; try { now = snapshot(read); } catch (e) { return [e.message]; }
  const out = [];
  const wh = want[TEAM_HTML] || {}, nh = now[TEAM_HTML];
  for (const k of Object.keys(wh)) {
    if (!(k in nh)) out.push(`${TEAM_HTML}: 잠금 영역 '${k}' 이(가) 사라졌습니다(표시가 지워졌거나 이름이 바뀜).`);
    else if (nh[k] !== wh[k]) out.push(`${TEAM_HTML}: 잠금 영역 '${k}' 의 내용이 바뀌었습니다.`);
  }
  for (const k of Object.keys(nh)) if (!(k in wh)) out.push(`${TEAM_HTML}: 등록되지 않은 잠금 영역 '${k}' 이(가) 있습니다.`);
  const wf = want.files || {}, nf = now.files;
  for (const f of Object.keys(wf)) {
    if (!(f in nf)) out.push(`${f}: 잠긴 연결 코드 파일이 사라졌습니다.`);
    else if (nf[f] !== wf[f]) out.push(`${f}: 잠긴 연결 코드 파일이 바뀌었습니다.`);
  }
  for (const f of Object.keys(nf)) if (!(f in wf)) out.push(`${f}: 등록되지 않은 연결 코드 파일입니다.`);
  return out;
}

export const lockHelp = (problems) => '핵심 구조(잠금 영역)가 바뀌어 빌드를 멈췄습니다.\n - ' + problems.join('\n - ') +
  '\n\n의도하지 않은 수정이라면 해당 부분을 원래대로 되돌리십시오(팀원 파일은 node tools/team-merge.mjs 로 합치면 자동으로 되돌려집니다).' +
  '\n담당자가 승인한 수정이라면 npm run lock:update 로 locks.json 을 갱신한 뒤 함께 올리십시오.';

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const cmd = process.argv[2] || 'check';
  if (cmd === 'update') {
    const snap = snapshot();
    writeFileSync(path.join(root, MANIFEST), JSON.stringify(snap, null, 2) + '\n');
    console.log(`${MANIFEST} 갱신: 잠금 영역 ${Object.keys(snap[TEAM_HTML]).length}개, 연결 코드 파일 ${Object.keys(snap.files).length}개`);
  } else if (cmd === 'list') {
    const { regions } = parseLocks(readFileSync(path.join(root, TEAM_HTML), 'utf8'));
    regions.forEach((r) => console.log(`${r.name.padEnd(16)} ${r.start + 1}–${r.end + 1}번째 줄`));
  } else {
    const p = checkLocks();
    if (p.length) { console.error(lockHelp(p)); process.exit(1); }
    console.log('잠금 영역 이상 없음');
  }
}
