-- GitHub 저장소 즉시 반영(커밋할 때마다 다시 세기). 006 다음에 SQL Editor 로 실행한다. 여러 번 실행해도 안전하다.
-- 사용자가 '즉시 반영 켜기'를 누르면 화면이 견적마다 비밀값(hook_secret)을 만들어 저장한다.
-- 사용자는 그 주소와 비밀값으로 자기 저장소에 웹훅(push 이벤트)을 등록하고,
-- Edge Function github-webhook 이 서명을 확인한 뒤 파일 목록을 다시 세어 scan 을 고친다.
alter table public.game_repos add column if not exists hook_secret text;
alter table public.game_repos add column if not exists hook_at timestamptz;      -- GitHub 에서 마지막으로 신호(ping·push)를 받은 때
alter table public.game_repos add column if not exists hook_error text;          -- 마지막 처리에서 난 문제(없으면 비어 있음)
do $$ begin
  alter table public.game_repos add constraint game_repos_hook_secret check (hook_secret is null or hook_secret ~ '^[0-9a-f]{40,64}$');
exception when duplicate_object then null; end $$;
-- 읽기·쓰기 규칙은 006 의 game_repos_own(본인 것만)을 그대로 쓴다. 비밀값은 본인과 서버 함수만 읽는다.
