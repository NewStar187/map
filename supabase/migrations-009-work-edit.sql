-- 009: 커뮤니티 결과물 수정 · 재생성 횟수 0 허용 · 프롬프트 유무 표시 · 빈 프롬프트 열람 거절
-- Supabase 대시보드 → SQL Editor 에 전체를 붙여 넣고 Run 한다. 두 번 실행해도 결과가 같다.

-- 1) 재생성 횟수: 처음 결과를 그대로 쓴 경우를 0으로 적을 수 있게 한다(0~99).
alter table public.works drop constraint if exists works_tries_check;
alter table public.works add constraint works_tries_check check (tries between 0 and 99);

-- 2) 프롬프트 유무와 수정 시각. 프롬프트 내용은 잠긴 표(work_details)에 두고, 있는지 없는지만 공개 표에 둔다.
alter table public.works add column if not exists has_prompt boolean not null default false;
alter table public.works add column if not exists edited_at timestamptz;

create or replace function public.sync_has_prompt() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update public.works set has_prompt = coalesce(btrim(new.prompt), '') <> '' where id = new.work_id;
  return new;
end $$;
drop trigger if exists work_details_has_prompt on public.work_details;
create trigger work_details_has_prompt after insert or update of prompt on public.work_details
  for each row execute function public.sync_has_prompt();

update public.works w set has_prompt = exists (
  select 1 from public.work_details d where d.work_id = w.id and coalesce(btrim(d.prompt), '') <> '');

-- 3) 토큰으로 열기: 프롬프트가 없는 결과물은 열 것이 없으므로 토큰을 빼지 않고 거절한다(NO_PROMPT).
create or replace function public.unlock(p_kind text, p_target text) returns integer
language plpgsql security definer set search_path = public as $$
declare v_user uuid := auth.uid(); v_cost integer; v_left integer;
begin
  if v_user is null then raise exception 'LOGIN_REQUIRED' using errcode = 'P0001'; end if;
  if p_kind = 'work' then
    v_cost := 5;
    if not exists (select 1 from public.works where id = p_target::uuid and status = 'visible') then raise exception 'NOT_FOUND' using errcode = 'P0001'; end if;
    if exists (select 1 from public.works where id = p_target::uuid and user_id = v_user) then return (select tokens from public.profiles where id = v_user); end if;
    if not exists (select 1 from public.works where id = p_target::uuid and has_prompt) then raise exception 'NO_PROMPT' using errcode = 'P0001'; end if;
  elsif p_kind = 'reviews' then
    v_cost := 3;
    if not exists (select 1 from public.tools where id = p_target) then raise exception 'NOT_FOUND' using errcode = 'P0001'; end if;
  else
    raise exception 'BAD_KIND' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.unlocks where user_id = v_user and kind = p_kind and target = p_target) then
    return (select tokens from public.profiles where id = v_user);
  end if;
  v_left := public.add_tokens(v_user, -v_cost, 'unlock_' || p_kind, p_target);
  insert into public.unlocks(user_id, kind, target) values (v_user, p_kind, p_target);
  return v_left;
end $$;

-- 4) 결과물 수정: 작성자 본인만 고칠 수 있다. 공개 부분(works)과 잠긴 부분(work_details)을 한 번에 고친다.
--    그림을 바꾸면(p_file_path 가 다르면) 다시 운영자 확인을 받도록 '검토 중'으로 돌린다.
--    돌려주는 값: { status, old_path } — old_path 는 그림을 바꿨을 때 화면이 지울 이전 파일 경로다.
create or replace function public.edit_work(
  p_id uuid, p_tool text, p_cat text, p_title text, p_star numeric, p_sat text, p_how text, p_tries integer,
  p_prompt text, p_note text, p_file_path text default null
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_user uuid := auth.uid(); w public.works%rowtype; v_new_path text; v_status text;
begin
  if v_user is null then raise exception 'LOGIN_REQUIRED' using errcode = 'P0001'; end if;
  select * into w from public.works where id = p_id for update;
  if not found then raise exception 'NOT_FOUND' using errcode = 'P0001'; end if;
  if w.user_id <> v_user then raise exception 'NOT_OWNER' using errcode = 'P0001'; end if;
  v_new_path := coalesce(nullif(p_file_path, ''), w.file_path);
  if v_new_path <> w.file_path and v_new_path not like v_user::text || '/%' then raise exception 'BAD_FILE' using errcode = 'P0001'; end if;
  v_status := case when v_new_path <> w.file_path and w.status = 'visible' then 'pending' else w.status end;
  update public.works set tool_id = p_tool, cat = p_cat, title = p_title, star = p_star, sat = p_sat, how = p_how,
         tries = p_tries, file_path = v_new_path, status = v_status, edited_at = now()
   where id = p_id;
  insert into public.work_details(work_id, prompt, note)
       values (p_id, nullif(left(coalesce(p_prompt, ''), 2000), ''), nullif(left(coalesce(p_note, ''), 300), ''))
  on conflict (work_id) do update set prompt = excluded.prompt, note = excluded.note;
  return jsonb_build_object('status', v_status, 'old_path', case when v_new_path <> w.file_path then w.file_path end);
end $$;
revoke all on function public.edit_work(uuid, text, text, text, numeric, text, text, integer, text, text, text) from public, anon;
grant execute on function public.edit_work(uuid, text, text, text, numeric, text, text, integer, text, text, text) to authenticated;
