-- 010: 완료 프로젝트의 실제 에셋 수로 장르별 권장 수량 보정
-- Supabase 대시보드 → SQL Editor 에 전체를 붙여 넣고 Run 한다. 두 번 실행해도 결과가 같다. 008 다음에 실행한다.
--
-- 1) 이용자가 '내 견적서 확인'에서 저장소를 연결한 견적을 '프로젝트 완료'로 표시하면 completed_at 이 채워진다.
-- 2) genre_asset_stats() 는 완료 프로젝트의 실제 에셋 수(저장소에서 센 값)를 장르·에셋 종류별 중앙값으로 돌려준다.
--    - 캐릭터는 파일 수가 아니라 종 수(scan.char_kinds: 폴더 하나 또는 이름 앞부분이 같은 파일 묶음이 1종)를 쓴다.
--    - 대사·글은 있으면 1벌, 없으면 0벌로 본다. 나머지는 파일 수를 그대로 쓴다.
--    - 여러 장르를 고른 프로젝트는 고른 장르 모두에 반영한다. 직접 만든 장르(c-…)는 사람마다 달라서 빼고 센다.
--    - 한 계정은 장르마다 가장 최근에 완료한 프로젝트 하나만 반영한다(숫자 부풀리기 방지).
--    - 비정상적으로 큰 값(5000 초과)은 뺀다.
--    누가 어떤 프로젝트를 올렸는지는 내보내지 않고, 장르·에셋 종류·프로젝트 수·중앙값만 돌려준다.

alter table public.game_repos add column if not exists completed_at timestamptz;

create or replace function public.genre_asset_stats()
returns table (genre text, asset text, n integer, median numeric)
language sql stable security definer set search_path = public as $$
  with done as (
    select distinct on (gr.user_id, gg.genre) gr.user_id, gg.genre, gr.scan
      from public.game_repos gr
      join public.games gm on gm.id = gr.game_id and gm.user_id = gr.user_id
      cross join lateral jsonb_array_elements_text(
        case when jsonb_typeof(gm.data -> 'snap' -> 'ans' -> 'genre') = 'array' then gm.data -> 'snap' -> 'ans' -> 'genre' else '[]'::jsonb end
      ) as gg(genre)
     where gr.completed_at is not null
       and gm.data ->> 'v' = 'team1'
       and coalesce(gr.scan ->> 'total', '') ~ '^[0-9]+$' and (gr.scan ->> 'total')::int > 0
       and gg.genre ~ '^[a-z]+$'
     order by gr.user_id, gg.genre, gr.completed_at desc
  ), vals as (
    select d.genre, a.asset,
           case a.asset
             when 'char' then case when coalesce(d.scan ->> 'char_kinds', '') ~ '^[0-9]+$' then (d.scan ->> 'char_kinds')::numeric end
             when 'text' then case when coalesce(d.scan ->> 'text', '') ~ '^[0-9]+$' then least(1, (d.scan ->> 'text')::numeric) end
             else case when coalesce(d.scan ->> a.asset, '') ~ '^[0-9]+$' then (d.scan ->> a.asset)::numeric end
           end as v
      from done d
      cross join unnest(array['char', 'bg', 'ui', 'illus', 'sfx', 'bgm', 'text']) as a(asset)
  )
  select genre, asset, count(*)::int as n, round(percentile_cont(0.5) within group (order by v)::numeric, 1) as median
    from vals
   where v is not null and v <= 5000
   group by genre, asset
$$;
revoke all on function public.genre_asset_stats() from public;
grant execute on function public.genre_asset_stats() to anon, authenticated;
