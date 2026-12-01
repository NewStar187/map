# MAP 저장소 작업 규칙 (AI 코딩 도구용)

이 문서는 ChatGPT·Codex·Cursor·Copilot·Claude·Gemini 등 AI 코딩 도구가 이 저장소에서 작업하기 전에 따라야 하는 규칙이다. 사람 팀원도 같은 규칙을 따른다.

## 1. 핵심 구조는 잠겨 있다

- `src/team/index.html` 안에서 `🔒 LOCK:이름` 표시와 `🔒 END:이름` 표시 사이의 내용은 고치지 않는다. 표시 줄 자체도 지우거나 옮기거나 이름을 바꾸지 않는다.
- `src/team/js/*.js`(서버·저장 연결 코드)는 파일 전체가 잠금 대상이다.
- 빌드(`node build.mjs`)는 잠금 영역의 지문을 `locks.json`과 대조하고, 다르면 배포를 멈춘다. 따라서 잠금 영역을 고친 변경은 배포되지 않는다.
- `locks.json`을 직접 고치거나 `npm run lock:update`를 임의로 실행하지 않는다. 지문 갱신은 담당자(허준성)가 핵심 구조 수정을 승인한 경우에만 한다.

잠긴 영역은 다음과 같다(`node tools/lock.mjs list`로 줄 번호를 확인할 수 있다).

| 이름 | 내용 |
|---|---|
| `head-slot` | 빌드가 서버 설정을 넣는 자리 |
| `skeleton` | 화면 뼈대 요소(`#main`, `#nav`, `#toast`, `#md` 등) |
| `core` | 공통 도구, 연결 지점 `HOOK`·`VIEWS`·`TOKR` |
| `questions` | 1~4단계 질문과 순서(예산 → 장르 → 그림체 → 시점) |
| `assets-state` | 에셋 종류, 장르별 기본 수량, 상태 `S`, 캐릭터 목록과 애니메이션 양 |
| `compute` | 견적 계산 |
| `ensure-counts` | 에셋 수량 초기화 |
| `comm-pool` | 커뮤니티 예시 데이터, 도구 풀과 대체 도구 계산 |
| `profile-data` | 내 정보(보유 도구) 데이터 |
| `router` | 화면 이동과 버튼 처리(`go`, `data-*` 속성 해석) |
| `modules-slot` | 빌드가 연결 코드를 넣는 자리 |
| `boot` | 시작 코드 |

## 2. 고쳐도 되는 곳

- `✏️ ZONE:tutorial`, `ZONE:tutorial-css`, `ZONE:tutorial-html`: 튜토리얼 기능.
- `✏️ ZONE:community-js`, `ZONE:community-css`: 커뮤니티 화면에 새로 더하는 코드.
- 잠금 표시가 없는 나머지: 스타일, 화면 그리기 함수(`render*`, `slotHTML`, `castHTML` 등), 아이콘·도트 그림, 커뮤니티 화면 코드(`renderDex`, `renderTool`, `openWork`, `openUpload`, `toolCard`, `workCard`).

## 3. 고칠 때 지킬 것

1. 함수 이름(`go`, `render*`, `hud`, `nav`, `toast`, `compute`, `ensureCounts`, `slotUpdate`), 요소 id(`main`, `nav`, `toast`, `md`, `mdIn`, `skip`, `peek`, `bgCv`, `map`), 버튼의 `data-*` 속성 이름은 바꾸지 않는다. 잠긴 이동 코드가 이 이름으로 동작을 찾는다.
2. 기존 동작에 더할 때는 덮어쓰지 말고 감싼다. 예: `const _old = HOOK.homeItems; HOOK.homeItems = () => [...(_old ? _old() : []), ['tutorial', '튜토리얼', '설명']];`
3. 새 화면은 `VIEWS.이름 = () => { … }`로 등록한다. `go('이름')`과 `data-go="이름"` 버튼이 이 화면을 연다.
4. 새 버튼에는 새 `data-*` 이름을 쓰고, 처리는 ZONE 안에 `document.addEventListener('click', …)`를 따로 달아서 한다.
5. 파일 전체를 다시 쓰거나 서식(들여쓰기·줄바꿈·따옴표)을 일괄 정리하지 않는다. 바뀐 줄만 바뀌어야 여러 팀의 수정을 합칠 수 있다.
6. `__POOL__`, `__MODULES__`, `__HEAD__` 자리 표시는 빌드가 채우는 자리이므로 그대로 둔다.
7. 비밀 키(Supabase `service_role`·`sb_secret_`, Anthropic API 키, Google 클라이언트 비밀번호, `CRON_SECRET`, GitHub 토큰)는 코드·설정·대화 어디에도 넣지 않는다. 공개 가능한 값은 Supabase 프로젝트 주소와 publishable(anon) 키뿐이다.
8. 잠금 영역을 바꿔야 할 이유가 있으면 고치지 말고, 무엇을 왜 바꿔야 하는지 사용자에게 설명하여 담당자 승인을 받도록 한다.

## 4. 작업 후 확인

```
node build.mjs        # 잠금 대조와 문법 검사를 함께 한다
npm test              # 견적 엔진, 데이터베이스 규칙, 잠금·팀 파일 합치기 검사
npm run test:team     # 화면 흐름 검사(Playwright 필요)
```

팀원 작업 파일을 내보내고 합치는 방법은 `docs/팀-작업-방법.md`에 있다.
