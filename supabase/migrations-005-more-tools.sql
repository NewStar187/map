-- 추가 도구 22개. migrations-003-more-tools.sql 을 실행한 뒤 SQL Editor에서 실행한다(여러 번 실행해도 안전하다).
-- 자동으로 만든 파일. 원본은 data/tools-more.json. 고치려면 원본을 고치고 node tools-extra-sql.mjs data/tools-more.json supabase/migrations-005-more-tools.sql 를 다시 실행한다.
-- 모두 '목록만' 상태로 들어가며, 운영 화면에서 확인한 뒤 '검증됨'으로 바꾼다. 이미 '검증됨'으로 바꾼 도구의 상태는 건드리지 않는다.
insert into public.tools(id, name, ai, self_made, billing, color, cats, site_url, pricing_url, terms_url, terms_note, checked_on, status, alias, gpu_min_gb) values ('ludo', 'Ludo.ai', true, false, '구독', '#f0abfc', '{illus,obj,scene,ui}', 'https://ludo.ai', 'https://ludo.ai/pricing', 'https://ludo.ai/docs/account', '도움말 문서가 만든 결과물은 사용자의 독점 소유이고 자유롭게 팔거나 쓸 수 있다고 적는다. 무료 체험으로 받은 스프라이트 시트에는 워터마크가 붙는다는 외부 자료가 있다.', '2026-11-27', 'listed', '루도|루도AI', null)
  on conflict (id) do update set name = excluded.name, billing = excluded.billing, color = excluded.color, cats = excluded.cats, site_url = excluded.site_url, pricing_url = excluded.pricing_url, terms_url = excluded.terms_url, terms_note = excluded.terms_note, checked_on = excluded.checked_on, alias = excluded.alias, gpu_min_gb = excluded.gpu_min_gb;
delete from public.tool_plans where tool_id = 'ludo';
delete from public.tool_caps where tool_id = 'ludo';
insert into public.tool_plans(tool_id, plan_key, name, usd_month, usd_once, rights, price_estimated, note, is_default) values ('ludo', 'free', '무료 체험', 0, 0, 'check', false, '30크레딧, 시트에 워터마크', false);
insert into public.tool_plans(tool_id, plan_key, name, usd_month, usd_once, rights, price_estimated, note, is_default) values ('ludo', 'indie', 'Indie', 20, 0, 'ok', false, '연간 결제 시 월 $15, 연 4,800크레딧', true);
insert into public.tool_plans(tool_id, plan_key, name, usd_month, usd_once, rights, price_estimated, note, is_default) values ('ludo', 'pro', 'Pro', 50, 0, 'ok', false, '연간 결제 시 월 $35, 연 12,000크레딧', false);
insert into public.tool_caps(tool_id, cat, cls, method, note) values ('ludo', 'obj', '{pixel,2d,3d}', 'ai', '스프라이트를 만들고 동작까지 붙여요');
insert into public.tool_caps(tool_id, cat, cls, method, note) values ('ludo', 'scene', '{2d}', 'ai', null);
insert into public.tool_caps(tool_id, cat, cls, method, note) values ('ludo', 'ui', '{2d}', 'ai', null);
insert into public.tool_caps(tool_id, cat, cls, method, note) values ('ludo', 'illus', '{2d}', 'ai', null);
insert into public.tools(id, name, ai, self_made, billing, color, cats, site_url, pricing_url, terms_url, terms_note, checked_on, status, alias, gpu_min_gb) values ('sloyd', 'Sloyd', true, false, '구독', '#99f6e4', '{obj,scene}', 'https://sloyd.ai', 'https://sloyd.ai/pricing', 'https://sloyd.ai/pricing', '무료(Guest)는 개인 용도만 허락한다. Plus부터 상업적 이용이 되고, 모델 자체를 에셋 마켓에 되파는 것은 Pro에서만 허락한다.', '2026-11-27', 'listed', '슬로이드', null)
  on conflict (id) do update set name = excluded.name, billing = excluded.billing, color = excluded.color, cats = excluded.cats, site_url = excluded.site_url, pricing_url = excluded.pricing_url, terms_url = excluded.terms_url, terms_note = excluded.terms_note, checked_on = excluded.checked_on, alias = excluded.alias, gpu_min_gb = excluded.gpu_min_gb;
delete from public.tool_plans where tool_id = 'sloyd';
delete from public.tool_caps where tool_id = 'sloyd';
insert into public.tool_plans(tool_id, plan_key, name, usd_month, usd_once, rights, price_estimated, note, is_default) values ('sloyd', 'guest', 'Guest', 0, 0, 'none', false, '하루 1회 생성, 개인 용도만', false);
insert into public.tool_plans(tool_id, plan_key, name, usd_month, usd_once, rights, price_estimated, note, is_default) values ('sloyd', 'plus', 'Plus', 15, 0, 'ok', false, '월 50 AI 크레딧, 생성 무제한', true);
insert into public.tool_plans(tool_id, plan_key, name, usd_month, usd_once, rights, price_estimated, note, is_default) values ('sloyd', 'pro', 'Pro', 50, 0, 'ok', false, '월 350 AI 크레딧, 재판매 허용', false);
insert into public.tool_caps(tool_id, cat, cls, method, note) values ('sloyd', 'obj', '{3d}', 'ai', '틀(템플릿)을 골라 모양을 조절해요');
insert into public.tool_caps(tool_id, cat, cls, method, note) values ('sloyd', 'scene', '{3d}', 'ai', null);
insert into public.tools(id, name, ai, self_made, billing, color, cats, site_url, pricing_url, terms_url, terms_note, checked_on, status, alias, gpu_min_gb) values ('trellis', 'TRELLIS.2 (내 PC 실행)', true, false, '무료 · 내 PC에서 실행', '#bfdbfe', '{obj}', 'https://microsoft.github.io/TRELLIS.2', 'https://github.com/microsoft/TRELLIS.2', 'https://huggingface.co/microsoft/TRELLIS.2-4B', 'Microsoft가 MIT 라이선스로 공개한 이미지→3D 모델이라 결과물을 상업적으로 쓸 수 있다. 그림 한 장을 넣으면 텍스처가 입혀진 3D 모델이 나온다.', '2026-11-27', 'listed', '트렐리스|TRELLIS', 24)
  on conflict (id) do update set name = excluded.name, billing = excluded.billing, color = excluded.color, cats = excluded.cats, site_url = excluded.site_url, pricing_url = excluded.pricing_url, terms_url = excluded.terms_url, terms_note = excluded.terms_note, checked_on = excluded.checked_on, alias = excluded.alias, gpu_min_gb = excluded.gpu_min_gb;
delete from public.tool_plans where tool_id = 'trellis';
delete from public.tool_caps where tool_id = 'trellis';
insert into public.tool_plans(tool_id, plan_key, name, usd_month, usd_once, rights, price_estimated, note, is_default) values ('trellis', 'local', '내 PC에서 실행', 0, 0, 'ok', false, 'NVIDIA 그래픽카드 필요', true);
insert into public.tool_caps(tool_id, cat, cls, method, note) values ('trellis', 'obj', '{3d}', 'ai', '그림 한 장으로 3D 모델을 만들어요');
insert into public.tools(id, name, ai, self_made, billing, color, cats, site_url, pricing_url, terms_url, terms_note, checked_on, status, alias, gpu_min_gb) values ('soundraw', 'SOUNDRAW', true, false, '구독', '#fbcfe8', '{bgm}', 'https://soundraw.io', 'https://soundraw.io/pricing', 'https://soundraw.io/license', '유료 요금제로 받은 곡은 게임을 포함한 상업적 용도에 쓸 수 있고, 구독을 끊어도 받은 곡의 사용권은 남는다. 곡 자체를 음원 마켓에 되파는 것은 금지.', '2026-11-27', 'listed', '사운드로우', null)
  on conflict (id) do update set name = excluded.name, billing = excluded.billing, color = excluded.color, cats = excluded.cats, site_url = excluded.site_url, pricing_url = excluded.pricing_url, terms_url = excluded.terms_url, terms_note = excluded.terms_note, checked_on = excluded.checked_on, alias = excluded.alias, gpu_min_gb = excluded.gpu_min_gb;
delete from public.tool_plans where tool_id = 'soundraw';
delete from public.tool_caps where tool_id = 'soundraw';
insert into public.tool_plans(tool_id, plan_key, name, usd_month, usd_once, rights, price_estimated, note, is_default) values ('soundraw', 'creator', 'Creator', 16.99, 0, 'ok', false, '내려받기 무제한(MP3)', true);
insert into public.tool_caps(tool_id, cat, cls, method, note) values ('soundraw', 'bgm', null, 'ai', '분위기와 길이를 골라 곡을 만들어요');
insert into public.tools(id, name, ai, self_made, billing, color, cats, site_url, pricing_url, terms_url, terms_note, checked_on, status, alias, gpu_min_gb) values ('beatoven', 'Beatoven.ai', true, false, '구독', '#fde68a', '{bgm,sfx}', 'https://www.beatoven.ai', 'https://www.beatoven.ai/pricing', 'https://www.beatoven.ai/pricing', '유료 요금제로 받은 곡은 영상·앱·인디 게임에 써도 된다는 외부 자료가 있다. 공식 페이지는 재판매, 음원 사이트 배포, Content ID 등록을 금지한다고 적는다. 무료 플랜은 내려받기가 안 된다.', '2026-11-27', 'listed', '비토벤 에이아이|비토벤', null)
  on conflict (id) do update set name = excluded.name, billing = excluded.billing, color = excluded.color, cats = excluded.cats, site_url = excluded.site_url, pricing_url = excluded.pricing_url, terms_url = excluded.terms_url, terms_note = excluded.terms_note, checked_on = excluded.checked_on, alias = excluded.alias, gpu_min_gb = excluded.gpu_min_gb;
delete from public.tool_plans where tool_id = 'beatoven';
delete from public.tool_caps where tool_id = 'beatoven';
insert into public.tool_plans(tool_id, plan_key, name, usd_month, usd_once, rights, price_estimated, note, is_default) values ('beatoven', 'free', '무료', 0, 0, 'none', false, '생성만, 내려받기 없음', false);
insert into public.tool_plans(tool_id, plan_key, name, usd_month, usd_once, rights, price_estimated, note, is_default) values ('beatoven', 'creator', 'Creator', 10, 0, 'ok', true, '월 30분 내려받기', true);
insert into public.tool_plans(tool_id, plan_key, name, usd_month, usd_once, rights, price_estimated, note, is_default) values ('beatoven', 'visionary', 'Visionary', 20, 0, 'ok', true, '월 60분 내려받기', false);
insert into public.tool_caps(tool_id, cat, cls, method, note) values ('beatoven', 'bgm', null, 'ai', null);
insert into public.tool_caps(tool_id, cat, cls, method, note) values ('beatoven', 'sfx', null, 'ai', '효과음도 글로 설명해 만들어요');
insert into public.tools(id, name, ai, self_made, billing, color, cats, site_url, pricing_url, terms_url, terms_note, checked_on, status, alias, gpu_min_gb) values ('photopea', 'Photopea', false, false, '무료 · 광고 있음', '#a5f3fc', '{illus,obj,scene,ui}', 'https://www.photopea.com', 'https://www.photopea.com/api/accounts', 'https://www.photopea.com/api/accounts', '웹 브라우저에서 쓰는 무료 그림 편집기다. 직접 그리거나 고친 그림은 만든 사람 것이다. 광고를 없애는 Premium이 있다.', '2026-11-27', 'listed', '포토피|포토피아', null)
  on conflict (id) do update set name = excluded.name, billing = excluded.billing, color = excluded.color, cats = excluded.cats, site_url = excluded.site_url, pricing_url = excluded.pricing_url, terms_url = excluded.terms_url, terms_note = excluded.terms_note, checked_on = excluded.checked_on, alias = excluded.alias, gpu_min_gb = excluded.gpu_min_gb;
delete from public.tool_plans where tool_id = 'photopea';
delete from public.tool_caps where tool_id = 'photopea';
insert into public.tool_plans(tool_id, plan_key, name, usd_month, usd_once, rights, price_estimated, note, is_default) values ('photopea', 'free', '무료', 0, 0, 'ok', false, '광고 있음', true);
insert into public.tool_plans(tool_id, plan_key, name, usd_month, usd_once, rights, price_estimated, note, is_default) values ('photopea', 'premium', 'Premium', 5, 0, 'ok', true, '광고 없음', false);
insert into public.tool_caps(tool_id, cat, cls, method, note) values ('photopea', 'obj', '{2d}', 'direct', null);
insert into public.tool_caps(tool_id, cat, cls, method, note) values ('photopea', 'scene', '{2d}', 'direct', null);
insert into public.tool_caps(tool_id, cat, cls, method, note) values ('photopea', 'ui', '{2d}', 'direct', null);
insert into public.tool_caps(tool_id, cat, cls, method, note) values ('photopea', 'illus', '{2d}', 'direct', '사진 편집기처럼 레이어로 그리고 고쳐요');
insert into public.tools(id, name, ai, self_made, billing, color, cats, site_url, pricing_url, terms_url, terms_note, checked_on, status, alias, gpu_min_gb) values ('figma', 'Figma', false, false, '무료 또는 구독', '#c7d2fe', '{ui}', 'https://www.figma.com', 'https://www.figma.com/pricing/', 'https://www.figma.com/legal/tos/', 'UI 화면과 버튼을 배치하는 디자인 도구다. 직접 그린 디자인은 만든 사람 것이다. 혼자 쓰면 무료 플랜(프로젝트 3개)으로도 충분하다.', '2026-11-27', 'listed', '피그마', null)
  on conflict (id) do update set name = excluded.name, billing = excluded.billing, color = excluded.color, cats = excluded.cats, site_url = excluded.site_url, pricing_url = excluded.pricing_url, terms_url = excluded.terms_url, terms_note = excluded.terms_note, checked_on = excluded.checked_on, alias = excluded.alias, gpu_min_gb = excluded.gpu_min_gb;
delete from public.tool_plans where tool_id = 'figma';
delete from public.tool_caps where tool_id = 'figma';
insert into public.tool_plans(tool_id, plan_key, name, usd_month, usd_once, rights, price_estimated, note, is_default) values ('figma', 'free', '무료', 0, 0, 'ok', false, '프로젝트 3개, 2명까지', true);
insert into public.tool_plans(tool_id, plan_key, name, usd_month, usd_once, rights, price_estimated, note, is_default) values ('figma', 'pro', 'Professional', 15, 0, 'ok', false, '편집자 1명 기준, 연간 결제 시 월 $12', false);
insert into public.tool_caps(tool_id, cat, cls, method, note) values ('figma', 'ui', '{2d}', 'direct', '버튼과 창 배치를 먼저 그려 봐요');
insert into public.tools(id, name, ai, self_made, billing, color, cats, site_url, pricing_url, terms_url, terms_note, checked_on, status, alias, gpu_min_gb) values ('pyxeledit', 'Pyxel Edit', false, false, '한 번 구매', '#d9f99d', '{obj,scene}', 'https://pyxeledit.com', 'https://pyxeledit.com', 'https://pyxeledit.com', '타일 단위로 도트를 그리는 데 특화된 프로그램이다. 직접 그린 그림은 만든 사람 것이다.', '2026-11-27', 'listed', '픽셀에딧|픽셀 에딧', null)
  on conflict (id) do update set name = excluded.name, billing = excluded.billing, color = excluded.color, cats = excluded.cats, site_url = excluded.site_url, pricing_url = excluded.pricing_url, terms_url = excluded.terms_url, terms_note = excluded.terms_note, checked_on = excluded.checked_on, alias = excluded.alias, gpu_min_gb = excluded.gpu_min_gb;
delete from public.tool_plans where tool_id = 'pyxeledit';
delete from public.tool_caps where tool_id = 'pyxeledit';
insert into public.tool_plans(tool_id, plan_key, name, usd_month, usd_once, rights, price_estimated, note, is_default) values ('pyxeledit', 'own', '구매', 0, 9, 'ok', true, null, true);
insert into public.tool_caps(tool_id, cat, cls, method, note) values ('pyxeledit', 'scene', '{pixel}', 'direct', '타일을 그리면서 맵에 바로 깔아 봐요');
insert into public.tool_caps(tool_id, cat, cls, method, note) values ('pyxeledit', 'obj', '{pixel}', 'direct', null);
insert into public.tools(id, name, ai, self_made, billing, color, cats, site_url, pricing_url, terms_url, terms_note, checked_on, status, alias, gpu_min_gb) values ('pixelorama', 'Pixelorama', false, false, '무료', '#e9d5ff', '{obj,scene,ui}', 'https://orama-interactive.itch.io/pixelorama', 'https://orama-interactive.itch.io/pixelorama', 'https://github.com/Orama-Interactive/Pixelorama', 'MIT 라이선스의 무료 도트 그림 프로그램이다. 직접 그린 그림은 만든 사람 것이다.', '2026-11-27', 'listed', '픽셀로라마', null)
  on conflict (id) do update set name = excluded.name, billing = excluded.billing, color = excluded.color, cats = excluded.cats, site_url = excluded.site_url, pricing_url = excluded.pricing_url, terms_url = excluded.terms_url, terms_note = excluded.terms_note, checked_on = excluded.checked_on, alias = excluded.alias, gpu_min_gb = excluded.gpu_min_gb;
delete from public.tool_plans where tool_id = 'pixelorama';
delete from public.tool_caps where tool_id = 'pixelorama';
insert into public.tool_plans(tool_id, plan_key, name, usd_month, usd_once, rights, price_estimated, note, is_default) values ('pixelorama', 'free', '무료', 0, 0, 'ok', false, null, true);
insert into public.tool_caps(tool_id, cat, cls, method, note) values ('pixelorama', 'obj', '{pixel}', 'direct', null);
insert into public.tool_caps(tool_id, cat, cls, method, note) values ('pixelorama', 'scene', '{pixel}', 'direct', null);
insert into public.tool_caps(tool_id, cat, cls, method, note) values ('pixelorama', 'ui', '{pixel}', 'direct', null);
insert into public.tools(id, name, ai, self_made, billing, color, cats, site_url, pricing_url, terms_url, terms_note, checked_on, status, alias, gpu_min_gb) values ('libresprite', 'LibreSprite', false, false, '무료', '#ddd6fe', '{obj,scene,ui}', 'https://libresprite.github.io', 'https://libresprite.github.io', 'https://github.com/LibreSprite/LibreSprite', 'Aseprite의 예전 공개 버전에서 갈라져 나온 무료 도트 프로그램이다(GPL). 직접 그린 그림은 만든 사람 것이다.', '2026-11-27', 'listed', '리브레스프라이트', null)
  on conflict (id) do update set name = excluded.name, billing = excluded.billing, color = excluded.color, cats = excluded.cats, site_url = excluded.site_url, pricing_url = excluded.pricing_url, terms_url = excluded.terms_url, terms_note = excluded.terms_note, checked_on = excluded.checked_on, alias = excluded.alias, gpu_min_gb = excluded.gpu_min_gb;
delete from public.tool_plans where tool_id = 'libresprite';
delete from public.tool_caps where tool_id = 'libresprite';
insert into public.tool_plans(tool_id, plan_key, name, usd_month, usd_once, rights, price_estimated, note, is_default) values ('libresprite', 'free', '무료', 0, 0, 'ok', false, null, true);
insert into public.tool_caps(tool_id, cat, cls, method, note) values ('libresprite', 'obj', '{pixel}', 'direct', 'Aseprite와 쓰는 법이 거의 같아요');
insert into public.tool_caps(tool_id, cat, cls, method, note) values ('libresprite', 'scene', '{pixel}', 'direct', null);
insert into public.tool_caps(tool_id, cat, cls, method, note) values ('libresprite', 'ui', '{pixel}', 'direct', null);
insert into public.tools(id, name, ai, self_made, billing, color, cats, site_url, pricing_url, terms_url, terms_note, checked_on, status, alias, gpu_min_gb) values ('tiled', 'Tiled', false, false, '무료', '#bbf7d0', '{scene}', 'https://www.mapeditor.org', 'https://thorbjorn.itch.io/tiled', 'https://github.com/mapeditor/tiled', '타일을 배치해 맵을 짜는 무료 편집기다. 만든 맵 파일은 만든 사람 것이다. 타일 그림은 따로 있어야 한다.', '2026-11-27', 'listed', '타일드|타일드 맵 에디터', null)
  on conflict (id) do update set name = excluded.name, billing = excluded.billing, color = excluded.color, cats = excluded.cats, site_url = excluded.site_url, pricing_url = excluded.pricing_url, terms_url = excluded.terms_url, terms_note = excluded.terms_note, checked_on = excluded.checked_on, alias = excluded.alias, gpu_min_gb = excluded.gpu_min_gb;
delete from public.tool_plans where tool_id = 'tiled';
delete from public.tool_caps where tool_id = 'tiled';
insert into public.tool_plans(tool_id, plan_key, name, usd_month, usd_once, rights, price_estimated, note, is_default) values ('tiled', 'free', '무료', 0, 0, 'ok', false, '후원은 선택', true);
insert into public.tool_caps(tool_id, cat, cls, method, note) values ('tiled', 'scene', null, 'direct', '타일 그림을 배치해 맵을 짜요(타일 그림은 따로 필요)');
insert into public.tools(id, name, ai, self_made, billing, color, cats, site_url, pricing_url, terms_url, terms_note, checked_on, status, alias, gpu_min_gb) values ('ldtk', 'LDtk', false, false, '무료', '#86efac', '{scene}', 'https://ldtk.io', 'https://ldtk.io', 'https://github.com/deepnight/ldtk', '2D 게임의 레벨을 짜는 무료 편집기다(MIT). 만든 레벨 파일은 만든 사람 것이다. 타일 그림은 따로 있어야 한다.', '2026-11-27', 'listed', '엘디티케이|LDTK', null)
  on conflict (id) do update set name = excluded.name, billing = excluded.billing, color = excluded.color, cats = excluded.cats, site_url = excluded.site_url, pricing_url = excluded.pricing_url, terms_url = excluded.terms_url, terms_note = excluded.terms_note, checked_on = excluded.checked_on, alias = excluded.alias, gpu_min_gb = excluded.gpu_min_gb;
delete from public.tool_plans where tool_id = 'ldtk';
delete from public.tool_caps where tool_id = 'ldtk';
insert into public.tool_plans(tool_id, plan_key, name, usd_month, usd_once, rights, price_estimated, note, is_default) values ('ldtk', 'free', '무료', 0, 0, 'ok', false, null, true);
insert into public.tool_caps(tool_id, cat, cls, method, note) values ('ldtk', 'scene', '{pixel,2d}', 'direct', '레벨을 짜고 자동 타일 규칙을 걸어요(타일 그림은 따로 필요)');
insert into public.tools(id, name, ai, self_made, billing, color, cats, site_url, pricing_url, terms_url, terms_note, checked_on, status, alias, gpu_min_gb) values ('inkscape', 'Inkscape', false, false, '무료', '#e2e8f0', '{illus,ui}', 'https://inkscape.org', 'https://inkscape.org', 'https://inkscape.org/about/license/', '선과 도형으로 그리는 무료 벡터 그림 프로그램이다(GPL). 그린 그림은 만든 사람 것이다.', '2026-11-27', 'listed', '잉크스케이프', null)
  on conflict (id) do update set name = excluded.name, billing = excluded.billing, color = excluded.color, cats = excluded.cats, site_url = excluded.site_url, pricing_url = excluded.pricing_url, terms_url = excluded.terms_url, terms_note = excluded.terms_note, checked_on = excluded.checked_on, alias = excluded.alias, gpu_min_gb = excluded.gpu_min_gb;
delete from public.tool_plans where tool_id = 'inkscape';
delete from public.tool_caps where tool_id = 'inkscape';
insert into public.tool_plans(tool_id, plan_key, name, usd_month, usd_once, rights, price_estimated, note, is_default) values ('inkscape', 'free', '무료', 0, 0, 'ok', false, null, true);
insert into public.tool_caps(tool_id, cat, cls, method, note) values ('inkscape', 'ui', '{2d}', 'direct', '아이콘과 버튼을 깔끔한 선으로 그려요');
insert into public.tool_caps(tool_id, cat, cls, method, note) values ('inkscape', 'illus', '{2d}', 'direct', null);
insert into public.tools(id, name, ai, self_made, billing, color, cats, site_url, pricing_url, terms_url, terms_note, checked_on, status, alias, gpu_min_gb) values ('audacity', 'Audacity', false, false, '무료', '#bae6fd', '{sfx}', 'https://www.audacityteam.org', 'https://www.audacityteam.org', 'https://www.audacityteam.org/license/', '소리를 녹음하고 자르는 무료 편집기다(GPL). 직접 녹음한 소리는 만든 사람 것이다.', '2026-11-27', 'listed', '오대서티|오다시티', null)
  on conflict (id) do update set name = excluded.name, billing = excluded.billing, color = excluded.color, cats = excluded.cats, site_url = excluded.site_url, pricing_url = excluded.pricing_url, terms_url = excluded.terms_url, terms_note = excluded.terms_note, checked_on = excluded.checked_on, alias = excluded.alias, gpu_min_gb = excluded.gpu_min_gb;
delete from public.tool_plans where tool_id = 'audacity';
delete from public.tool_caps where tool_id = 'audacity';
insert into public.tool_plans(tool_id, plan_key, name, usd_month, usd_once, rights, price_estimated, note, is_default) values ('audacity', 'free', '무료', 0, 0, 'ok', false, null, true);
insert into public.tool_caps(tool_id, cat, cls, method, note) values ('audacity', 'sfx', null, 'direct', '직접 녹음하거나 받은 소리를 자르고 다듬어요');
insert into public.tools(id, name, ai, self_made, billing, color, cats, site_url, pricing_url, terms_url, terms_note, checked_on, status, alias, gpu_min_gb) values ('bfxr', 'Bfxr', false, false, '무료', '#93c5fd', '{sfx}', 'https://www.bfxr.net', 'https://www.bfxr.net', 'https://github.com/increpare/bfxr', '버튼 몇 번으로 8비트 효과음을 만드는 무료 프로그램이다. 만든 소리는 자유롭게 쓸 수 있다.', '2026-11-27', 'listed', '비에프엑스알|bfxr', null)
  on conflict (id) do update set name = excluded.name, billing = excluded.billing, color = excluded.color, cats = excluded.cats, site_url = excluded.site_url, pricing_url = excluded.pricing_url, terms_url = excluded.terms_url, terms_note = excluded.terms_note, checked_on = excluded.checked_on, alias = excluded.alias, gpu_min_gb = excluded.gpu_min_gb;
delete from public.tool_plans where tool_id = 'bfxr';
delete from public.tool_caps where tool_id = 'bfxr';
insert into public.tool_plans(tool_id, plan_key, name, usd_month, usd_once, rights, price_estimated, note, is_default) values ('bfxr', 'free', '무료', 0, 0, 'ok', false, null, true);
insert into public.tool_caps(tool_id, cat, cls, method, note) values ('bfxr', 'sfx', null, 'direct', 'jsfxr보다 고를 수 있는 소리 종류가 많아요');
insert into public.tools(id, name, ai, self_made, billing, color, cats, site_url, pricing_url, terms_url, terms_note, checked_on, status, alias, gpu_min_gb) values ('beepbox', 'BeepBox', false, false, '무료', '#a7f3d0', '{bgm}', 'https://www.beepbox.co', 'https://www.beepbox.co', 'https://github.com/johnnesky/beepbox', '웹 브라우저에서 칩튠(8비트풍) 곡을 만드는 무료 작곡기다(MIT). 만든 곡은 만든 사람 것이다.', '2026-11-27', 'listed', '빕박스|비프박스', null)
  on conflict (id) do update set name = excluded.name, billing = excluded.billing, color = excluded.color, cats = excluded.cats, site_url = excluded.site_url, pricing_url = excluded.pricing_url, terms_url = excluded.terms_url, terms_note = excluded.terms_note, checked_on = excluded.checked_on, alias = excluded.alias, gpu_min_gb = excluded.gpu_min_gb;
delete from public.tool_plans where tool_id = 'beepbox';
delete from public.tool_caps where tool_id = 'beepbox';
insert into public.tool_plans(tool_id, plan_key, name, usd_month, usd_once, rights, price_estimated, note, is_default) values ('beepbox', 'free', '무료', 0, 0, 'ok', false, null, true);
insert into public.tool_caps(tool_id, cat, cls, method, note) values ('beepbox', 'bgm', null, 'direct', '설치 없이 브라우저에서 칩튠 곡을 만들어요');
insert into public.tools(id, name, ai, self_made, billing, color, cats, site_url, pricing_url, terms_url, terms_note, checked_on, status, alias, gpu_min_gb) values ('famistudio', 'FamiStudio', false, false, '무료', '#fecaca', '{bgm}', 'https://famistudio.org', 'https://famistudio.org', 'https://github.com/BleuBleu/FamiStudio', '옛 패미컴 소리로 곡을 만드는 무료 작곡 프로그램이다(MIT). 만든 곡은 만든 사람 것이다.', '2026-11-27', 'listed', '파미스튜디오', null)
  on conflict (id) do update set name = excluded.name, billing = excluded.billing, color = excluded.color, cats = excluded.cats, site_url = excluded.site_url, pricing_url = excluded.pricing_url, terms_url = excluded.terms_url, terms_note = excluded.terms_note, checked_on = excluded.checked_on, alias = excluded.alias, gpu_min_gb = excluded.gpu_min_gb;
delete from public.tool_plans where tool_id = 'famistudio';
delete from public.tool_caps where tool_id = 'famistudio';
insert into public.tool_plans(tool_id, plan_key, name, usd_month, usd_once, rights, price_estimated, note, is_default) values ('famistudio', 'free', '무료', 0, 0, 'ok', false, null, true);
insert into public.tool_caps(tool_id, cat, cls, method, note) values ('famistudio', 'bgm', null, 'direct', '레트로 게임 소리로 곡을 만들어요');
insert into public.tools(id, name, ai, self_made, billing, color, cats, site_url, pricing_url, terms_url, terms_note, checked_on, status, alias, gpu_min_gb) values ('polyhaven', 'Poly Haven', false, false, '무료 에셋', '#a3e635', '{obj,scene}', 'https://polyhaven.com', 'https://polyhaven.com', 'https://polyhaven.com/license', '3D 모델·재질(텍스처)·배경 하늘(HDRI)을 CC0로 나눠 준다. CC0는 저작권을 포기한 공개 라이선스라 출처를 밝히지 않아도 상업적으로 쓸 수 있다.', '2026-11-27', 'listed', '폴리헤이븐|폴리 헤이븐', null)
  on conflict (id) do update set name = excluded.name, billing = excluded.billing, color = excluded.color, cats = excluded.cats, site_url = excluded.site_url, pricing_url = excluded.pricing_url, terms_url = excluded.terms_url, terms_note = excluded.terms_note, checked_on = excluded.checked_on, alias = excluded.alias, gpu_min_gb = excluded.gpu_min_gb;
delete from public.tool_plans where tool_id = 'polyhaven';
delete from public.tool_caps where tool_id = 'polyhaven';
insert into public.tool_plans(tool_id, plan_key, name, usd_month, usd_once, rights, price_estimated, note, is_default) values ('polyhaven', 'free', '무료', 0, 0, 'ok', false, null, true);
insert into public.tool_caps(tool_id, cat, cls, method, note) values ('polyhaven', 'scene', '{3d}', 'free', '실사풍 재질과 소품이 많아요');
insert into public.tool_caps(tool_id, cat, cls, method, note) values ('polyhaven', 'obj', '{3d}', 'free', '그림체가 게임과 다를 수 있어요');
insert into public.tools(id, name, ai, self_made, billing, color, cats, site_url, pricing_url, terms_url, terms_note, checked_on, status, alias, gpu_min_gb) values ('ambientcg', 'ambientCG', false, false, '무료 에셋', '#bef264', '{scene}', 'https://ambientcg.com', 'https://ambientcg.com', 'https://docs.ambientcg.com/license/', '바닥·벽·돌 같은 3D 재질(텍스처)을 CC0로 나눠 준다. 출처를 밝히지 않아도 상업적으로 쓸 수 있다.', '2026-11-27', 'listed', '앰비언트CG|앰비언트 씨지', null)
  on conflict (id) do update set name = excluded.name, billing = excluded.billing, color = excluded.color, cats = excluded.cats, site_url = excluded.site_url, pricing_url = excluded.pricing_url, terms_url = excluded.terms_url, terms_note = excluded.terms_note, checked_on = excluded.checked_on, alias = excluded.alias, gpu_min_gb = excluded.gpu_min_gb;
delete from public.tool_plans where tool_id = 'ambientcg';
delete from public.tool_caps where tool_id = 'ambientcg';
insert into public.tool_plans(tool_id, plan_key, name, usd_month, usd_once, rights, price_estimated, note, is_default) values ('ambientcg', 'free', '무료', 0, 0, 'ok', false, null, true);
insert into public.tool_caps(tool_id, cat, cls, method, note) values ('ambientcg', 'scene', '{3d}', 'free', '바닥·벽 재질을 받아 써요');
insert into public.tools(id, name, ai, self_made, billing, color, cats, site_url, pricing_url, terms_url, terms_note, checked_on, status, alias, gpu_min_gb) values ('gameicons', 'game-icons.net', false, false, '무료 에셋', '#fcd34d', '{ui}', 'https://game-icons.net', 'https://game-icons.net', 'https://game-icons.net/about.html', '게임용 아이콘 4,000여 개를 CC BY 3.0으로 나눠 준다. 상업적으로 쓸 수 있지만 게임 안이나 크레딧에 원작자를 적어야 한다.', '2026-11-27', 'listed', '게임아이콘|게임 아이콘', null)
  on conflict (id) do update set name = excluded.name, billing = excluded.billing, color = excluded.color, cats = excluded.cats, site_url = excluded.site_url, pricing_url = excluded.pricing_url, terms_url = excluded.terms_url, terms_note = excluded.terms_note, checked_on = excluded.checked_on, alias = excluded.alias, gpu_min_gb = excluded.gpu_min_gb;
delete from public.tool_plans where tool_id = 'gameicons';
delete from public.tool_caps where tool_id = 'gameicons';
insert into public.tool_plans(tool_id, plan_key, name, usd_month, usd_once, rights, price_estimated, note, is_default) values ('gameicons', 'free', '무료', 0, 0, 'ok', false, '출처 표기 필요', true);
insert into public.tool_caps(tool_id, cat, cls, method, note) values ('gameicons', 'ui', '{2d}', 'free', '출처 표기가 필요해요');
insert into public.tools(id, name, ai, self_made, billing, color, cats, site_url, pricing_url, terms_url, terms_note, checked_on, status, alias, gpu_min_gb) values ('sonniss', 'Sonniss GDC 번들', false, false, '무료 에셋', '#7dd3fc', '{sfx}', 'https://gdc.sonniss.com', 'https://gdc.sonniss.com', 'https://sonniss.com/gdc-bundle-license', '해마다 GDC에 맞춰 푸는 고품질 효과음 묶음이다. 출처 표기 없이 상업적으로 쓸 수 있다. 받은 파일을 그대로 다시 배포하거나 AI 학습에 쓰는 것은 금지.', '2026-11-27', 'listed', '소니스|Sonniss', null)
  on conflict (id) do update set name = excluded.name, billing = excluded.billing, color = excluded.color, cats = excluded.cats, site_url = excluded.site_url, pricing_url = excluded.pricing_url, terms_url = excluded.terms_url, terms_note = excluded.terms_note, checked_on = excluded.checked_on, alias = excluded.alias, gpu_min_gb = excluded.gpu_min_gb;
delete from public.tool_plans where tool_id = 'sonniss';
delete from public.tool_caps where tool_id = 'sonniss';
insert into public.tool_plans(tool_id, plan_key, name, usd_month, usd_once, rights, price_estimated, note, is_default) values ('sonniss', 'free', '무료', 0, 0, 'ok', false, '용량이 커요(수~수십 GB)', true);
insert into public.tool_caps(tool_id, cat, cls, method, note) values ('sonniss', 'sfx', null, 'free', '실사풍 효과음이 많아요');
insert into public.tools(id, name, ai, self_made, billing, color, cats, site_url, pricing_url, terms_url, terms_note, checked_on, status, alias, gpu_min_gb) values ('mixamo', 'Mixamo', false, false, '무료', '#fdba74', '{obj}', 'https://www.mixamo.com', 'https://www.mixamo.com', 'https://helpx.adobe.com/creative-cloud/faq/mixamo-faq.html', 'Adobe 계정만 있으면 무료로 사람형 3D 캐릭터에 뼈대를 넣고 동작을 붙일 수 있다. 게임에 넣는 것은 허락하지만, 캐릭터·동작 파일 자체를 에셋으로 되파는 것은 안 된다.', '2026-11-27', 'listed', '믹사모', null)
  on conflict (id) do update set name = excluded.name, billing = excluded.billing, color = excluded.color, cats = excluded.cats, site_url = excluded.site_url, pricing_url = excluded.pricing_url, terms_url = excluded.terms_url, terms_note = excluded.terms_note, checked_on = excluded.checked_on, alias = excluded.alias, gpu_min_gb = excluded.gpu_min_gb;
delete from public.tool_plans where tool_id = 'mixamo';
delete from public.tool_caps where tool_id = 'mixamo';
insert into public.tool_plans(tool_id, plan_key, name, usd_month, usd_once, rights, price_estimated, note, is_default) values ('mixamo', 'free', '무료', 0, 0, 'ok', false, 'Adobe 계정 필요', true);
insert into public.tool_caps(tool_id, cat, cls, method, note) values ('mixamo', 'obj', '{3d}', 'free', '사람형 캐릭터에 뼈대와 동작을 붙여요');
