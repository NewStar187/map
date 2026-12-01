// MAP 빌드
//  1) 새 화면(팀 카드 화면): src/team/index.html + src/team/js/*.js → dist/index.html
//     - 도구 목록(POOL)은 data/*.json 에서 만들어 넣는다(tools-pool.mjs).
//     - src/team/js 의 연결 코드(서버·AI·저장·소식·GitHub)는 화면 스크립트 안쪽 /*__MODULES__*/ 자리에 이름 순서대로 들어간다.
//  2) 이전 화면: src/js/*.js → dist/classic.html (비교·보관용)
//  3) 운영 화면: admin/index.html → dist/admin.html
// 빌드 전에 핵심 구조 잠금(locks.json)을 대조한다. 잠금 영역이 바뀌었으면 빌드를 멈춘다(tools/lock.mjs).
// 설정은 Vercel 같은 배포 서비스의 환경 변수를 먼저 보고, 없으면 config.json 을 본다. 비밀 키는 넣지 않는다.
import { readFileSync, writeFileSync, readdirSync, mkdirSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { buildPool } from './tools-pool.mjs';
import { checkLocks, lockHelp } from './tools/lock.mjs';

const root = path.dirname(fileURLToPath(import.meta.url));
const read = (p) => readFileSync(path.join(root, p), 'utf8');
export const jsFiles = () => readdirSync(path.join(root, 'src/js')).filter((f) => f.endsWith('.js')).sort();
export const teamFiles = () => readdirSync(path.join(root, 'src/team/js')).filter((f) => f.endsWith('.js')).sort();
export function bundle(files = jsFiles(), footer = '') {
  return "(function(){\n'use strict';\n\n" + files.map((f) => read('src/js/' + f)).join('') + footer + '})();\n';
}
const safeJson = (v) => JSON.stringify(v).replace(/</g, '\\u003c');

export function config() {
  const file = existsSync(path.join(root, 'config.json')) ? JSON.parse(read('config.json')) : {};
  const env = process.env;
  const cfg = {
    supabaseUrl: env.SUPABASE_URL || file.supabaseUrl || '',
    supabaseAnonKey: env.SUPABASE_ANON_KEY || file.supabaseAnonKey || '',
    assistUrl: env.ASSIST_URL || file.assistUrl || '',
  };
  // 도우미 주소를 따로 적지 않으면 같은 Supabase 프로젝트의 assistant 함수를 쓴다. 함수가 없거나 응답하지 않으면 화면은 규칙만으로 동작한다.
  if (!cfg.assistUrl && cfg.supabaseUrl && env.ASSIST_URL !== 'off') cfg.assistUrl = cfg.supabaseUrl.replace(/\/$/, '') + '/functions/v1/assistant';
  for (const k of Object.keys(cfg)) if (!cfg[k]) delete cfg[k];
  if (/service_role|sb_secret_/.test(JSON.stringify(cfg))) throw new Error('비밀 키(service_role)가 설정에 들어 있어요. 공개용 anon 키만 넣어 주세요.');
  return cfg;
}
const SB_LIB = '<script src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.118.0/dist/umd/supabase.min.js"></script>\n';

/* 새 화면. cfg 가 비어 있으면 서버 없이 시안처럼 동작한다. expose 는 자동 검사용 사본에서 화면 안쪽 값을 밖에서 보게 한다 */
export function buildTeam(cfg, { expose = false, lib = !!cfg.supabaseUrl, src } = {}) {
  let html = src != null ? src : read('src/team/index.html');
  const pool = buildPool();
  const mods = teamFiles().map((f) => '/* ---- ' + f + ' ---- */\n' + read('src/team/js/' + f)).join('\n');
  const testHook = expose ? '\nwindow.__t = { S, PF, POOL, COMM, HOOK, VIEWS, go, compute, tool, poolT, ownedList, openProfile, openUpload, openWork, $, get CLOUD() { return typeof CLOUD !== "undefined" ? CLOUD : null; }, ev: (s) => eval(s) };\n' : '';
  for (const k of ['/*__POOL__*/[]', '/*__MODULES__*/', '<!--__HEAD__-->']) { const n = html.split(k).length - 1; if (n !== 1) throw new Error('src/team/index.html 에 ' + k + ' 자리가 ' + (n ? n + '곳 있어요(한 곳이어야 함)' : '없어요')); }
  html = html.replace('/*__POOL__*/[]', () => safeJson(pool))
    .replace('/*__MODULES__*/', () => mods + testHook)
    .replace('<!--__HEAD__-->', () => (lib ? SB_LIB : '') + '<script>window.MAP_CONFIG=' + safeJson(cfg) + ';</script>');
  const js = html.slice(html.lastIndexOf('<script>') + 8, html.lastIndexOf('</script>'));
  new Function(js); // 문법 오류가 있으면 여기서 멈춘다
  return html;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  // 0) 핵심 구조 잠금 대조: 잠금 영역(src/team/index.html 의 🔒 표시 사이, src/team/js/*.js)이 locks.json 과 다르면 멈춘다
  const locked = checkLocks();
  if (locked.length) { console.error(lockHelp(locked)); process.exit(1); }
  const cfg = config();
  mkdirSync(path.join(root, 'dist'), { recursive: true });
  const out = (name, html) => writeFileSync(path.join(root, 'dist', name), html);

  // 1) 새 화면
  const team = buildTeam(cfg);
  out('index.html', team);
  out('index.test.html', buildTeam({}, { expose: true }));
  out('index.cloud.test.html', buildTeam(cfg.supabaseUrl ? cfg : { supabaseUrl: 'https://example.supabase.co', supabaseAnonKey: 'test-anon', assistUrl: 'https://example.supabase.co/functions/v1/assistant' }, { expose: true, lib: true }));

  // 2) 이전 화면(classic)
  const js = bundle();
  new Function(js);
  const head = read('src/shell-head.html').replace('/*__STYLE__*/', read('src/style.css').trimEnd());
  const sbLib = cfg.supabaseUrl ? SB_LIB : '';
  const html = head + sbLib + '<script>window.MAP_CONFIG=' + safeJson(cfg) + ';</script>\n<script>\n' + js + '</script>\n' + read('src/shell-tail.html');
  out('classic.html', html);
  const hook = 'render();\n})();';
  if (!html.includes(hook)) throw new Error('검사용 연결 지점을 찾지 못했어요');
  const testHook = 'render();\nwindow.__t={get S(){return S;},go:go,ev:function(s){return eval(s);}};\n})();';
  const offline = head + '<script>window.MAP_CONFIG={};</script>\n<script>\n' + js + '</script>\n' + read('src/shell-tail.html');
  out('classic.test.html', offline.replace(hook, testHook));
  out('classic.cloud.test.html', html.replace(hook, testHook));

  // 정적 페이지(개인정보처리방침 등): src/pages/*.html → dist/*.html (Vercel 의 cleanUrls 로 /privacy 처럼 열린다)
  for (const f of readdirSync(path.join(root, 'src/pages')).filter((x) => x.endsWith('.html'))) out(f, read('src/pages/' + f));

  // 3) 운영 화면
  out('admin.html', read('admin/index.html').replace('/*__CONFIG__*/{}', safeJson({ supabaseUrl: cfg.supabaseUrl || '', supabaseAnonKey: cfg.supabaseAnonKey || '' })));
  console.log('built dist/index.html', team.length, 'bytes (새 화면, 연결 코드', teamFiles().length, '개) · dist/classic.html', html.length, 'bytes · 서버 설정:', cfg.supabaseUrl ? '있음' : '없음(시안처럼 동작)');
}
