-- 새 화면(팀 카드 화면) 연결용 변경. schema.sql 과 002~005 를 실행한 프로젝트에서 SQL Editor 로 한 번 실행한다.
-- 여러 번 실행해도 안전하다.
--   1) Google 로그인으로 가입한 사람의 닉네임을 Google 이름에서 가져온다.
--   2) '내 정보'의 보유 도구를 계정에 저장한다.
--   3) 도구 공식 채널의 소식을 모아 두는 표(수집은 Edge Function collect-news 가 한다).
--   4) 저장한 견적에 연결한 GitHub 저장소와 마지막으로 센 결과.

-- ============================== 1) 가입 시 닉네임 ==============================
-- 이메일 가입은 nickname, Google 가입은 full_name 또는 name 이 들어온다. 둘 다 없으면 메일 주소 앞부분을 쓴다.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_nick text;
begin
  v_nick := coalesce(
    nullif(btrim(new.raw_user_meta_data->>'nickname'), ''),
    nullif(btrim(new.raw_user_meta_data->>'full_name'), ''),
    nullif(btrim(new.raw_user_meta_data->>'name'), ''),
    nullif(split_part(coalesce(new.email, ''), '@', 1), ''),
    '이름 없는 개발자');
  insert into public.profiles(id, nickname) values (new.id, left(v_nick, 20));
  perform public.add_tokens(new.id, 30, 'signup', null);
  return new;
end $$;

-- ============================== 2) 보유 도구 ==============================
alter table public.profiles add column if not exists owned_tools text[] not null default '{}';
alter table public.profiles add column if not exists owned_custom jsonb not null default '[]';
do $$ begin
  alter table public.profiles add constraint profiles_owned_size check (cardinality(owned_tools) <= 80 and jsonb_typeof(owned_custom) = 'array' and jsonb_array_length(owned_custom) <= 20);
exception when duplicate_object then null; end $$;
-- 사용자가 고칠 수 있는 칸은 닉네임과 보유 도구뿐이다(토큰·운영자 여부는 그대로 막힌다).
grant update (nickname, owned_tools, owned_custom) on public.profiles to authenticated;

-- ============================== 3) 도구 소식 ==============================
-- 수집할 곳: 도구마다 공식 채널의 RSS·Atom 주소. 운영자만 고친다.
create table if not exists public.news_sources (
  id              bigint generated always as identity primary key,
  tool_id         text not null references public.tools(id) on delete cascade,
  kind            text not null default 'feed' check (kind in ('feed', 'github')),   -- feed: RSS·Atom / github: 저장소 릴리스(owner/repo)
  url             text not null,
  label           text,                                                               -- 예: 공식 블로그, 릴리스
  active          boolean not null default true,
  last_fetched_at timestamptz,
  last_error      text,
  unique (tool_id, url)
);
-- 모은 소식. 같은 주소는 한 번만 들어간다. kind 는 제목·요약의 낱말로 고른다(가격·약관·새 버전·그 밖).
create table if not exists public.news_items (
  id            bigint generated always as identity primary key,
  source_id     bigint references public.news_sources(id) on delete set null,
  tool_id       text not null references public.tools(id) on delete cascade,
  title         text not null check (char_length(title) between 1 and 300),
  url           text not null unique,
  summary       text check (char_length(summary) <= 600),
  kind          text not null default 'other' check (kind in ('price', 'terms', 'release', 'other')),
  published_at  timestamptz,
  created_at    timestamptz not null default now(),
  hidden        boolean not null default false
);
create index if not exists news_items_tool on public.news_items(tool_id, published_at desc);
create index if not exists news_items_recent on public.news_items(published_at desc);

alter table public.news_sources enable row level security;
alter table public.news_items enable row level security;
drop policy if exists news_sources_read on public.news_sources;
drop policy if exists news_sources_admin on public.news_sources;
drop policy if exists news_items_read on public.news_items;
drop policy if exists news_items_admin on public.news_items;
create policy news_sources_read on public.news_sources for select using (true);
create policy news_sources_admin on public.news_sources for all using (public.is_admin()) with check (public.is_admin());
create policy news_items_read on public.news_items for select using (not hidden or public.is_admin());
create policy news_items_admin on public.news_items for all using (public.is_admin()) with check (public.is_admin());
grant select on public.news_sources, public.news_items to anon, authenticated;
grant insert, update, delete on public.news_sources, public.news_items to authenticated;  -- 실제로는 위 규칙 때문에 운영자만 된다

-- 처음 수집할 곳: 공개 저장소의 릴리스(형식이 일정해 깨지지 않는다)와 확인한 공식 피드.
-- 운영 화면이나 이 표에서 더하고 뺄 수 있다. 도구가 tools 표에 없으면 건너뛴다.
insert into public.news_sources (tool_id, kind, url, label)
select v.tool_id, v.kind, v.url, v.label from (values
  ('aseprite',   'github', 'aseprite/aseprite',               '릴리스'),
  ('pixelorama', 'github', 'Orama-Interactive/Pixelorama',     '릴리스'),
  ('libresprite','github', 'LibreSprite/LibreSprite',          '릴리스'),
  ('ldtk',       'github', 'deepnight/ldtk',                   '릴리스'),
  ('tiled',      'github', 'mapeditor/tiled',                  '릴리스'),
  ('audacity',   'github', 'audacity/audacity',                '릴리스'),
  ('famistudio', 'github', 'BleuBleu/FamiStudio',              '릴리스'),
  ('lmms',       'github', 'LMMS/lmms',                        '릴리스'),
  ('blender',    'feed',   'https://www.blender.org/feed/',    '공식 소식'),
  ('copilot',    'feed',   'https://github.blog/changelog/label/copilot/feed/', '변경 기록')
) as v(tool_id, kind, url, label)
where exists (select 1 from public.tools t where t.id = v.tool_id)
on conflict (tool_id, url) do nothing;

-- ============================== 4) 견적에 연결한 GitHub 저장소 ==============================
-- 화면이 공개 저장소의 파일 목록을 읽어 에셋 종류별로 센 결과를 저장한다.
-- 자동으로 다시 세는 방식(즉시 반영 / 정한 시각에 반영)은 아직 정하지 않았으므로, 그 일을 맡을 서버 작업이 같은 표를 쓰도록 둔다.
create table if not exists public.game_repos (
  game_id     uuid primary key references public.games(id) on delete cascade,
  user_id     uuid not null references public.profiles(id) on delete cascade,
  owner       text not null check (owner ~ '^[A-Za-z0-9-]{1,39}$'),
  repo        text not null check (repo ~ '^[A-Za-z0-9._-]{1,100}$'),
  branch      text check (char_length(branch) <= 100),
  scan        jsonb not null default '{}',     -- 에셋 종류별 파일 수와 분류하지 못한 파일 수
  scanned_at  timestamptz,
  created_at  timestamptz not null default now()
);
alter table public.game_repos enable row level security;
drop policy if exists game_repos_own on public.game_repos;
create policy game_repos_own on public.game_repos for all using (user_id = auth.uid())
  with check (user_id = auth.uid() and exists (select 1 from public.games g where g.id = game_id and g.user_id = auth.uid()));
grant select, insert, update, delete on public.game_repos to authenticated;
