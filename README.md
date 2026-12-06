# MAP (My Asset Preset)

인디 게임 개발자에게 실제 사용 후기를 바탕으로, 예산 안에서 게임에 꼭 맞는 AI 도구 조합을 견적서로 뽑아 주는 서비스다.

## 폴더

| 위치 | 내용 |
|---|---|
| `src/team/index.html` | 새 화면(팀 카드 화면). 1~4단계(예산·장르·그림체·시점) → 5단계 에셋 구성 → 견적서, 튜토리얼(안내원 슬라임), 커뮤니티, 내 정보 |
| `src/team/js/` | 새 화면의 연결 코드. 화면 스크립트 안쪽에 이름 순서대로 들어간다 |
| `src/js/`, `src/style.css`, `src/shell-*.html` | 이전 화면(classic)과 견적 엔진 |
| `AGENTS.md`, `CLAUDE.md`, `GEMINI.md` | AI 코딩 도구가 먼저 읽는 작업 규칙(핵심 구조 잠금) |
| `locks.json`, `tools/lock.mjs` | 핵심 구조 잠금 지문과 대조 도구. 빌드할 때 대조하여 잠금 영역이 바뀌었으면 멈춘다 |
| `tools/team-export.mjs`, `tools/team-merge.mjs`, `team-kit/` | 팀원용 작업 파일 내보내기와 돌려받은 파일 합치기 |
| `build.mjs`, `tools-pool.mjs` | `dist/index.html`(새 화면), `dist/classic.html`(이전 화면), `dist/admin.html`(운영 화면)을 만든다 |
| `data/` | 도구 기준 데이터(기본 15개, 추가 21개, 추가 22개)와 기준 프롬프트 |
| `supabase/` | 데이터베이스 구조와 변경 SQL, 저장소 설정, Edge Function(`assistant`, `collect-news`, `github-webhook`) |
| `admin/` | 운영 화면(가격·약관 확인, 변경 소식 등록, 결과물 검토) |
| `test/` | 자동 검사 |
| `docs/` | 견적 추천 알고리즘, 팀 작업 방법, 직접 하실 일, 가격·약관 확인 목록, 검증 전 도구 확인 결과, 기준 프롬프트 |

## 새 화면의 연결 코드

| 파일 | 내용 |
|---|---|
| `05-style.js` | 연결 코드가 쓰는 화면 요소의 모양 |
| `10-cloud.js` | Supabase 연결: 도구 목록, Google 로그인·로그아웃(상단 버튼), 토큰, 보유 도구 저장, 도구 평가, 결과물 열기·평가·댓글·올리기·수정 |
| `20-saves.js` | 견적 저장과 '내 견적' 화면. 서버 없이 브라우저에 저장하고, 로그인하면 계정으로 옮긴다 |
| `40-news.js` | 도구 소식 화면과 도구 페이지의 소식 칸 |
| `50-repo.js` | 저장한 견적에 공개 GitHub 저장소를 연결해 에셋 종류별 파일 수(캐릭터는 종 수)를 센다. 즉시 반영(웹훅)을 켜면 push 할 때마다 서버가 다시 센다. '프로젝트 완료'로 표시하면 실제 에셋 수가 장르별 권장 수량 보정에 쓰인다 |

화면 코드(`src/team/index.html`)에는 `HOOK`, `VIEWS`, `TOKR` 연결 지점만 있고, 서버와 주고받는 일은 모두 연결 코드가 한다. 서버 설정이 없으면 연결 지점이 비어 있어 시안처럼 동작한다. 도구 목록(`POOL`)은 빌드할 때 `data/*.json`에서 채워지므로 화면 파일에는 `/*__POOL__*/` 자리만 둔다.

화면 파일의 핵심 구조(질문 순서, 에셋·캐릭터 상태, 견적 계산, 도구 풀, 내 정보 데이터, 화면 이동, 시작 코드, 화면 뼈대)는 🔒 LOCK 표시로 감싸 잠가 두었고, 연결 코드 파일(`src/team/js/*.js`)은 파일 전체가 잠금 대상이다. 팀원과의 작업 방법은 `docs/팀-작업-방법.md`에 있다.

## 명령

```
npm install                 # 검사에 쓰는 도구 설치
node build.mjs              # 잠금 대조 후 dist 만들기(환경 변수 SUPABASE_URL·SUPABASE_ANON_KEY 또는 config.json 을 읽는다)
npm run lock:check          # 핵심 구조 잠금 대조만 하기
npm run lock:update         # 담당자가 승인한 핵심 구조 수정 뒤 지문 갱신
npm run team:export         # 팀원용 작업 파일 team-kit/MAP-팀작업.html 만들기
node tools/team-merge.mjs 튜토리얼.html 커뮤니티.html --write   # 돌려받은 파일 합치기
npm test                    # 견적 엔진, 데이터베이스 규칙(PGlite), 소식 피드, 잠금·팀 파일 합치기 검사
npm run test:team           # 새 화면 흐름 검사(서버 없이 + 가짜 서버). Playwright 필요
npm run test:ui             # 새 화면 + 이전 화면 전체 검사
node tools-pool.mjs pool.json   # 새 화면에 들어가는 도구 목록만 따로 보기
```

이전 화면의 서버 연결 검사(`test/cloud-flow.cjs`)는 `config.json`에 `supabaseUrl`이 있어야 한다. 검사용 값(`https://example.supabase.co`)을 넣고 돌린 뒤 지운다.

## 지금 상태

- 서버 설정 없이도 `dist/index.html` 하나로 시안처럼 동작한다. 견적 저장과 보유 도구는 브라우저에 저장된다.
- 서버가 켜진 사이트에 들어오면 'Google로 로그인 / 게스트로 이용해 보기' 시작 창이 뜬다. 게스트는 견적 작성과 커뮤니티 둘러보기만 하며, 견적서 저장을 누르면 로그인 창이 뜨고 로그인 후 그 견적이 바로 저장된다. 튜토리얼은 처음 화면의 '튜토리얼' 버튼 또는 회원 가입 직후에 시작한다.
- AI 도우미는 사용하지 않는다(`supabase/functions/assistant`는 배포되어 있어도 화면에서 부르지 않는다).
- 서버 연결 코드는 가짜 Supabase·가짜 GitHub API로 검사했고, 데이터베이스 규칙은 내장 Postgres로 검사했다. 실제 프로젝트에서의 확인 순서는 `docs/직접-하실-일.md`에 있다.
- 도구 58개 중 검증됨은 15개다. 나머지는 견적서의 '다른 선택지'에서 직접 고를 때만 견적에 들어간다.
