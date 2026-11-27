-- 검증 전 도구 재확인(2026-11-27) 결과 반영. 006 다음에 SQL Editor 로 실행한다. 여러 번 실행해도 안전하다.
-- 근거와 도구별 결과는 docs/검증-전-도구-확인.md 에 있다.
--
-- 1부: 공식 자료로 확인한 가격·권리 바로잡기(바로 실행해도 된다)
-- 2부: 검증됨(자동 추천 대상)으로 바꿀 후보. 팀이 정할 일이므로 주석으로 막아 두었다. 고른 줄만 주석을 풀어 실행한다.

-- ============================== 1부: 바로잡기 ==============================
-- Tripo: 공식 가격표 기준 Pro 월 $19.90. 무료 플랜 결과물은 공개 모델(CC BY 4.0, 출처 표시), Pro 이상은 출처 표시 없이 상업 이용.
update public.tool_plans set usd_month = 19.90, rights = 'ok', price_estimated = false, note = '월 3,000크레딧, 연간 결제 시 월 $13.93' where tool_id = 'tripo' and plan_key = 'pro';
update public.tool_plans set rights = 'attr', price_estimated = false, note = '월 200크레딧, 모델 공개(CC BY 4.0, 출처 표시)' where tool_id = 'tripo' and plan_key = 'free';
update public.tool_plans set rights = 'ok' where tool_id = 'tripo' and plan_key = 'max';
update public.tools set terms_note = '공식 가격표는 무료 플랜 결과물을 공개 모델(CC BY 4.0)로 적는다. 공식 안내 글은 Pro 이상에서 출처 표시 없이 상업적으로 쓸 수 있다고 적는다.', checked_on = '2026-11-27' where id = 'tripo';
-- game-icons.net: CC BY 3.0 이므로 '가능'이 아니라 '출처 표시하면 가능'
update public.tool_plans set rights = 'attr' where tool_id = 'gameicons';
update public.tools set checked_on = '2026-11-27' where id = 'gameicons';
-- Stable Audio: 공식 도움말로 가격 확인(Creator $12, Pro $30). 게임 사용 범위는 여전히 확인 필요(rights 는 그대로 check)
update public.tool_plans set price_estimated = false where tool_id = 'stableaudio' and plan_key in ('free', 'creator', 'pro');
update public.tools set checked_on = '2026-11-27' where id = 'stableaudio';

-- ============================== 2부: 검증됨으로 바꿀 후보(팀 결정) ==============================
-- 무엇을 어디까지 확인했는지는 도구마다 다르다(docs/검증-전-도구-확인.md 의 표). 표를 보고 고른다.
-- 검증됨이 되면 이전 화면(classic)의 견적 엔진이 자동 추천에 넣고, 새 화면에서는 '검증 전' 표시가 빠지고 다른 선택지 목록 위쪽에 온다.
-- update public.tools set status = 'verified', checked_on = '2026-11-27' where id in (
--   -- 유료 AI: 가격과 기본 요금제의 상업 이용 조건을 공식 자료로 이번에 확인
--   'scenario', 'ideogram', 'recraft', 'firefly', 'rodin', 'sloyd', 'tripo',
--   -- 유료 AI: 가격은 이번에 확인, 상업 이용은 이전 확인 기준
--   'cursor', 'chatgpt',
--   -- 무료 에셋(라이선스 원문 확인: CC0 또는 로열티 프리, 출처 표시 불필요)
--   'polyhaven', 'ambientcg', 'sonniss', 'mixamo',
--   -- 내 PC에서 직접 만드는 무료 오픈소스 프로그램: 프로그램 라이선스가 만든 결과물에 조건을 붙이지 않는다(이번에 원문을 다시 열어 보지는 않음)
--   'krita', 'inkscape', 'audacity', 'tiled', 'ldtk', 'pixelorama', 'libresprite'
-- );
