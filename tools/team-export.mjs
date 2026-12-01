// 팀원에게 넘길 작업 파일 만들기
//  - team-kit/MAP-팀작업.html : 브라우저로 바로 열리는 한 파일(서버 없이 예시 데이터로 동작). 팀원은 이 파일만 고쳐서 돌려준다.
//    파일을 열면 화면 왼쪽 아래(이동 버튼 위)에 작업 안내가 뜬다. 안내와 머리말은 합칠 때 자동으로 지워진다.
//  - team-kit/base/<지문>.html : 내보낼 때의 원본(src/team/index.html). 돌려받은 파일을 합칠 때 기준으로 쓴다.
// 사용: node tools/team-export.mjs
import { writeFileSync, mkdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { root, TEAM_HTML, norm, hash, checkLocks, lockHelp } from './lock.mjs';
import { buildTeam } from '../build.mjs';

export const EXPORT_TAG = '🧩 MAP 팀 작업 파일';
export const GUIDE_START = '<!-- 🧩 MAP 팀 작업 안내 시작: 합칠 때 자동으로 지워진다 -->';
export const GUIDE_END = '<!-- 🧩 MAP 팀 작업 안내 끝 -->';
export const baseId = (src) => hash(src).slice(0, 12);

export function exportHeader(id) {
  return `<!-- ${EXPORT_TAG} · 기준 ${id}
 이 파일은 MAP 팀 화면을 한 파일로 묶은 작업본이다. 더블클릭하여 브라우저로 열면 서버 없이 예시 데이터로 동작한다.
 AI 에게 이 파일을 고치게 할 때는 바로 아래 '사람과 AI 모두 먼저 읽을 것' 규칙 상자를 따르게 한다.
 - 튜토리얼: ZONE:tutorial · ZONE:tutorial-css · ZONE:tutorial-html 에 만든다.
 - 커뮤니티 화면: '커뮤니티 화면' 구역의 함수(renderDex, renderTool, openWork, openUpload, toolCard, workCard),
   스타일의 '도구 도감(커뮤니티)' 부분, ZONE:community-js · ZONE:community-css 를 고친다.
 - 🔒 LOCK 영역(서버 연결 코드와 도구 데이터가 펼쳐져 들어간 부분 포함)은 합칠 때 원본으로 되돌려지므로 고쳐도 반영되지 않는다.
 - 이 머리말과 화면의 '작업 안내'는 합칠 때 자동으로 지워진다.
-->`;
}

/* 파일을 열면 왼쪽 아래에 뜨는 작업 안내. 팀 화면 코드와 섞이지 않게 이름 앞에 mtg 를 붙인다 */
export function exportGuide() {
  return `${GUIDE_START}
<style>
#mtg{position:fixed;left:16px;bottom:92px;z-index:40;width:min(400px,calc(100vw - 32px));max-height:calc(100vh - 200px);overflow:auto;padding:16px 18px;border-radius:14px;background:#100e19;border:2px solid #ffc857;color:#efecf7;font:14px/1.6 'IBM Plex Sans KR',system-ui,sans-serif;box-shadow:0 10px 30px rgba(0,0,0,.5)}
#mtg h2{margin:0 0 6px;font-size:16px;color:#ffc857}#mtg ol{margin:6px 0;padding-left:20px}#mtg li{margin:3px 0}#mtg code{padding:1px 5px;border-radius:5px;background:#2a2545;font-size:13px}
#mtg .mtg-x{float:right;border:0;background:none;color:#b3acc8;font-size:20px;cursor:pointer}
#mtgOpen{position:fixed;left:16px;bottom:92px;z-index:40;display:none;min-height:36px;padding:0 14px;border-radius:999px;border:2px solid #ffc857;background:#100e19;color:#ffc857;font:600 13px 'IBM Plex Sans KR',system-ui,sans-serif;cursor:pointer}
</style>
<aside id="mtg" aria-label="팀 작업 안내"><button type="button" class="mtg-x" aria-label="안내 접기">×</button>
<h2>MAP 팀 작업 파일</h2>
<p>이 파일 하나만 고쳐서 보내면 됩니다. 서버 없이 예시 데이터로 동작합니다.</p>
<ol>
<li><b>튜토리얼 팀</b>: 메모장이나 VS Code로 열고 <code>ZONE:tutorial</code>을 검색(Ctrl+F)하여 그 안에 만듭니다. 메뉴에 넣는 예시가 주석으로 들어 있습니다.</li>
<li><b>커뮤니티 팀</b>: <code>커뮤니티 화면:</code>을 검색하면 화면 코드가 시작됩니다. 그 아래 함수와 스타일을 고칩니다.</li>
<li>🔒 표시 사이는 고쳐도 반영되지 않습니다. 필요하면 허준성에게 말해 주세요.</li>
<li>AI에게 맡길 때는 고칠 부분만 복사해서 주고, 바뀐 부분만 받아 그 자리에 붙여 넣습니다.</li>
<li>오른쪽 위 'Google 로그인' 버튼은 배치 확인용이며, 이 파일에서는 눌러도 로그인되지 않습니다.</li>
<li>다 되면 저장한 파일을 단톡방에 올립니다. 파일 이름은 바꾸지 않아도 됩니다.</li>
</ol>
<p style="color:#b3acc8;font-size:12.5px;margin:6px 0 0">이 안내는 작업 파일에만 보이며, 합칠 때 자동으로 지워집니다.</p></aside>
<button type="button" id="mtgOpen">작업 안내</button>
<script>
(function () { var a = document.getElementById('mtg'), o = document.getElementById('mtgOpen');
  function show(v) { a.style.display = v ? 'block' : 'none'; o.style.display = v ? 'none' : 'block'; try { localStorage.setItem('mtg.hide', v ? '' : '1'); } catch (e) {} }
  a.querySelector('.mtg-x').onclick = function () { show(false); }; o.onclick = function () { show(true); };
  var h = ''; try { h = localStorage.getItem('mtg.hide'); } catch (e) {} if (h) show(false); })();
/* 배치 확인용 로그인 버튼: 실제 사이트와 같은 자리·모양으로 두되, 작업 파일에서는 눌러도 로그인하지 않는다 */
(function () { var pb = document.getElementById('profb'); if (!pb || document.getElementById('acctb')) return;
  pb.insertAdjacentHTML('afterend', '<button type="button" class="acctb" id="acctb" title="작업 파일에서는 로그인이 동작하지 않습니다"><span class="g" aria-hidden="true">G</span><span class="t">Google 로그인</span></button>');
  var t, tt = document.getElementById('toast');
  document.getElementById('acctb').onclick = function () { if (!tt) return; tt.textContent = '작업 파일에서는 로그인이 동작하지 않습니다. 실제 사이트에서는 이 버튼으로 Google 로그인을 합니다.'; tt.classList.add('on'); clearTimeout(t); t = setTimeout(function () { tt.classList.remove('on'); }, 2600); }; })();
</script>
${GUIDE_END}`;
}

/* 원본(src) 하나로 작업 파일을 만든다 */
export function exportFor(src) {
  src = norm(src);
  const id = baseId(src);
  const html = buildTeam({}, { lib: false, src })
    .replace('<!DOCTYPE html>\n', () => '<!DOCTYPE html>\n' + exportHeader(id) + '\n')
    .replace(/<\/body>\s*<\/html>\s*$/, () => exportGuide() + '\n</body>\n</html>\n');
  return { id, html };
}

export function makeExport() {
  const problems = checkLocks();
  if (problems.length) throw new Error(lockHelp(problems));
  const src = norm(readFileSync(path.join(root, TEAM_HTML), 'utf8'));
  return { src, ...exportFor(src) };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { id, src, html } = makeExport();
  mkdirSync(path.join(root, 'team-kit/base'), { recursive: true });
  writeFileSync(path.join(root, 'team-kit/base', id + '.html'), src);
  writeFileSync(path.join(root, 'team-kit/MAP-팀작업.html'), html);
  console.log(`team-kit/MAP-팀작업.html (${html.length} bytes) · 기준 ${id} → team-kit/base/${id}.html`);
}
