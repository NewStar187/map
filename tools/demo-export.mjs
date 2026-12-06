// 외부 공유용 체험판 한 파일 만들기
//  - 서버 없이 예시 데이터로 동작한다(로그인·저장소 연결·결과물 올리기 등 서버 기능은 꺼진 상태). 견적 저장은 이 브라우저에만 남는다.
//  - 팀 내부용 안내(AI 작업 규칙 상자, 🔒 잠금·✏️ ZONE 표시 줄)는 빼고, 처음 화면 왼쪽 아래에 '체험판' 안내와 실제 서비스 주소를 둔다.
// 사용: node tools/demo-export.mjs [출력 경로]   (기본: dist/MAP-체험판.html)
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { root, TEAM_HTML, norm, checkLocks, lockHelp } from './lock.mjs';
import { buildTeam } from '../build.mjs';

export const SITE = 'https://map-snowy-three.vercel.app';

export function makeDemo() {
  const problems = checkLocks();
  if (problems.length) throw new Error(lockHelp(problems));
  let src = norm(readFileSync(path.join(root, TEAM_HTML), 'utf8'));
  src = src.replace(/<!--\n={10,}[\s\S]*?={10,}\n-->\n/, '');                                    // AI 작업 규칙 상자
  src = src.split('\n').filter((l) => !/^\s*(\/\*|<!--)\s*(🔒|✏️)\s*(LOCK|END|ZONE):[\w-]+\s*(\*\/|-->)\s*$/.test(l)).join('\n'); // 잠금·ZONE 표시 줄
  const note = `
<style>
body:not(.home) #demoNote{display:none}
#demoNote{position:fixed;left:14px;bottom:14px;z-index:41;max-width:min(320px,calc(100vw - 28px));padding:10px 34px 10px 12px;border-radius:12px;background:#100e19;border:2px solid #a99bff;color:#efecf7;font:13px/1.55 'IBM Plex Sans KR',system-ui,sans-serif;box-shadow:0 10px 28px rgba(0,0,0,.45)}
@media (max-width:640px){#demoNote{left:10px;right:10px;bottom:auto;top:10px;max-width:none;font-size:12px;transition:opacity .4s}#demoNote .dl{display:none}}
#demoNote.gone{opacity:0;pointer-events:none}
#demoNote b{color:#ffc857}#demoNote a{color:#a99bff}#demoNote button{position:absolute;top:4px;right:6px;border:0;background:none;color:#b3acc8;font-size:18px;cursor:pointer}
</style>
<aside id="demoNote" aria-label="체험판 안내"><b>MAP 체험판</b> · 서버 없이 예시 데이터로 동작합니다.<span class="dl"> 로그인, 커뮤니티 글쓰기, GitHub 연동은</span> 실제 서비스: <a href="${SITE}" target="_blank" rel="noopener">${SITE.replace('https://', '')}</a><button type="button" aria-label="안내 닫기" onclick="this.parentNode.remove()">×</button></aside>
<script>if (matchMedia('(max-width:640px)').matches) setTimeout(function () { var n = document.getElementById('demoNote'); if (n) n.classList.add('gone'); }, 10000);</script>
`;
  return buildTeam({}, { lib: false, src })
    .split('\n').filter((l) => !/^\/\* 🔒 이 파일 전체가 잠금 대상이다/.test(l)).join('\n') // 연결 코드 파일의 잠금 머리말
    .replace("a.href = 'privacy'", () => `a.href = '${SITE}/privacy'; a.target = '_blank'`) // 파일로 열면 상대 주소가 없으므로 실제 사이트의 개인정보처리방침으로
    .replace(/<\/body>\s*<\/html>\s*$/, () => note + '</body>\n</html>\n');
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const out = path.resolve(process.argv[2] || path.join(root, 'dist/MAP-체험판.html'));
  mkdirSync(path.dirname(out), { recursive: true });
  const html = makeDemo();
  writeFileSync(out, html);
  console.log(`${path.relative(root, out)} (${Buffer.byteLength(html)} bytes)`);
}
