// 데이터베이스 구조와 토큰 규칙 검사. Supabase 없이 내장 Postgres(PGlite)로 schema.sql 을 그대로 실행한다.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';

const db = new PGlite();
// Supabase가 미리 만들어 두는 것들의 최소 흉내: auth.users, auth.uid(), 역할 anon/authenticated
await db.exec(`
  create schema auth;
  create table auth.users (id uuid primary key default gen_random_uuid(), email text, raw_user_meta_data jsonb default '{}');
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  create role anon nologin; create role authenticated nologin;
  grant usage on schema public, auth to anon, authenticated;
  alter default privileges in schema public grant select, insert, update, delete on tables to anon, authenticated;
`);
await db.exec(readFileSync(new URL('../supabase/schema.sql', import.meta.url), 'utf8'));
await db.exec(readFileSync(new URL('../supabase/seed.sql', import.meta.url), 'utf8'));

async function user(nick) { const r = await db.query(`insert into auth.users(raw_user_meta_data) values ($1) returning id`, [{ nickname: nick }]); return r.rows[0].id; }
// 그 사용자로 로그인한 것처럼 실행
async function as(uid, sql, params) {
  await db.exec(`reset role; select set_config('request.jwt.claim.sub', '${uid || ''}', false); set role ${uid ? 'authenticated' : 'anon'};`);
  try { return await db.query(sql, params); } finally { await db.exec(`reset role; select set_config('request.jwt.claim.sub', '', false);`); }
}
const tokens = async (uid) => (await db.query(`select tokens from profiles where id = $1`, [uid])).rows[0].tokens;

const alice = await user('앨리스'), bob = await user('밥');
let workId;

test('가입하면 프로필과 토큰 30개가 생긴다', async () => {
  assert.equal(await tokens(alice), 30);
  assert.equal((await db.query(`select nickname from profiles where id = $1`, [alice])).rows[0].nickname, '앨리스');
});

test('사용자는 자기 토큰을 직접 고칠 수 없다', async () => {
  await assert.rejects(as(alice, `update profiles set tokens = 9999 where id = $1`, [alice]));
  await assert.rejects(as(alice, `insert into token_ledger(user_id, delta, reason) values ($1, 100, 'admin')`, [alice]));
  await assert.rejects(as(alice, `select add_tokens($1, 100, 'admin', null)`, [alice]));
  assert.equal(await tokens(alice), 30);
});

test('결과물을 올리면 토큰 10개를 받고, 하루 3번까지만 받는다', async () => {
  for (let i = 0; i < 4; i++) {
    const r = await as(alice, `insert into works(user_id, tool_id, cat, cls, title, file_path, star, sat, how) values ($1, 'pixellab', 'obj', 'pixel', $2, 'a.png', 4.5, 'over', 'human') returning id`, [alice, '기사 대기 걷기 ' + i]);
    if (i === 0) workId = r.rows[0].id;
  }
  assert.equal(await tokens(alice), 60);
  await as(alice, `insert into work_details(work_id, prompt, cost_krw, note) values ($1, '32x32 knight', 2400, '팔레트를 고정하면 좋아요')`, [workId]);
});

test('검토 중인 결과물은 남에게 안 보이고, 공개되면 보인다', async () => {
  assert.equal((await as(bob, `select id from works where id = $1`, [workId])).rows.length, 0);
  await db.query(`update works set status = 'visible' where id = $1`, [workId]);
  assert.equal((await as(bob, `select id from works where id = $1`, [workId])).rows.length, 1);
  assert.equal((await as(null, `select star from tool_cat_stats where tool_id = 'pixellab' and cat = 'obj'`)).rows[0].star, '4.50');
});

test('남이 올린 결과물은 상태를 바꿀 수 없다', async () => {
  const r = await as(bob, `update works set status = 'hidden' where id = $1 returning id`, [workId]);
  assert.equal(r.rows.length, 0);
});

test('프롬프트·들어간 돈·댓글은 토큰으로 열기 전에는 안 보인다', async () => {
  assert.equal((await as(bob, `select prompt from work_details where work_id = $1`, [workId])).rows.length, 0);
  await assert.rejects(as(bob, `insert into comments(work_id, user_id, body) values ($1, $2, '몰래 댓글')`, [workId, bob]));
});

test('열면 토큰 5개가 줄고, 두 번 열어도 한 번만 줄어든다', async () => {
  assert.equal((await as(bob, `select unlock('work', $1) as t`, [workId])).rows[0].t, 25);
  assert.equal((await as(bob, `select unlock('work', $1) as t`, [workId])).rows[0].t, 25);
  assert.equal((await as(bob, `select prompt from work_details where work_id = $1`, [workId])).rows[0].prompt, '32x32 knight');
  await as(bob, `insert into comments(work_id, user_id, body) values ($1, $2, '좋은 팁 고마워요')`, [workId, bob]);
  assert.equal(Number((await as(null, `select comments from work_counts where work_id = $1`, [workId])).rows[0].comments), 1);
});

test('내 결과물은 토큰 없이 열린다', async () => {
  const before = await tokens(alice);
  await as(alice, `select unlock('work', $1)`, [workId]);
  assert.equal(await tokens(alice), before);
});

test('토큰이 모자라면 열 수 없다', async () => {
  await db.query(`update profiles set tokens = 2 where id = $1`, [bob]);
  await assert.rejects(as(bob, `select unlock('reviews', 'pixellab')`), /NOT_ENOUGH_TOKENS/);
  assert.equal(await tokens(bob), 2);
});

test('도구를 평가하면 토큰 5개, 같은 도구는 한 번만', async () => {
  await as(bob, `insert into tool_reviews(tool_id, user_id, star, body) values ('pixellab', $1, 4, '도트 캐릭터에 좋아요')`, [bob]);
  assert.equal(await tokens(bob), 7);
  await assert.rejects(as(bob, `insert into tool_reviews(tool_id, user_id, star) values ('pixellab', $1, 5)`, [bob]));
  assert.equal(Number((await as(null, `select star, n from tool_stats where tool_id = 'pixellab'`)).rows[0].n), 1);
  assert.equal((await as(alice, `select body from tool_reviews where tool_id = 'pixellab'`)).rows.length, 0, '후기 글은 열기 전에는 안 보여야 함');
  await as(alice, `select unlock('reviews', 'pixellab')`);
  assert.equal((await as(alice, `select body from tool_reviews where tool_id = 'pixellab'`)).rows.length, 1);
});

test('자기 결과물에는 도움돼요를 누를 수 없다', async () => {
  await assert.rejects(as(alice, `insert into work_votes(work_id, user_id, helpful) values ($1, $2, true)`, [workId, alice]));
  await as(bob, `insert into work_votes(work_id, user_id, helpful, verdict) values ($1, $2, true, 'same')`, [workId, bob]);
});

test('내 게임은 나만 본다', async () => {
  await as(alice, `insert into games(user_id, name, quote_kind, setup, picks, qty) values ($1, '별빛 플랫포머', 'one', '{}', '{}', '{}')`, [alice]);
  assert.equal((await as(alice, `select name from games`)).rows.length, 1);
  assert.equal((await as(bob, `select name from games`)).rows.length, 0);
  await assert.rejects(as(bob, `insert into games(user_id, name, quote_kind, setup, picks, qty) values ($1, '남의 이름으로', 'one', '{}', '{}', '{}')`, [alice]));
});

test('기준 데이터는 운영자만 고친다', async () => {
  await assert.rejects(as(bob, `insert into notices(tool_id, title, body) values ('suno', '가짜 소식', '...')`));
  await db.query(`update profiles set is_admin = true where id = $1`, [alice]);
  await as(alice, `insert into notices(tool_id, severity, title, body) values ('suno', 'risk', '약관이 바뀌었어요', '내려받은 곡만 상업적으로 쓸 수 있어요')`);
  assert.equal((await as(null, `select title from notices`)).rows.length, 1);
});

test('도구가 맡는 에셋(tool_caps)은 누구나 읽고 운영자만 고친다', async () => {
  await assert.rejects(as(bob, `insert into tool_caps(tool_id, cat, method) values ('suno', 'bgm', 'ai')`));
  await as(alice, `insert into tools(id, name, ai, status) values ('newtool', 'NewTool', true, 'listed')`);
  await as(alice, `insert into tool_caps(tool_id, cat, cls, method) values ('newtool', 'illus', '{2d}', 'ai')`);
  const r = await as(null, `select t.status, c.cls from tools t join tool_caps c on c.tool_id = t.id where t.id = 'newtool'`);
  assert.equal(r.rows[0].status, 'listed'); assert.deepEqual(r.rows[0].cls, ['2d']);
  await assert.rejects(as(alice, `insert into tools(id, name, status) values ('bad', 'Bad', 'whatever')`));
});

test('추가 도구 SQL은 오류 없이 들어가고, 두 번 실행해도 같다', async () => {
  const sql = readFileSync(new URL('../supabase/migrations-004-extra-tools.sql', import.meta.url), 'utf8');
  await db.exec('reset role;'); await db.exec(sql); await db.exec(sql);
  const r = await db.query(`select (select count(*) from tools where status = 'listed' and id <> 'newtool') as tools, (select count(*) from tool_caps where tool_id <> 'newtool') as caps, (select count(*) from tool_plans p join tools t on t.id = p.tool_id where t.status = 'listed' and p.is_default) as defaults`);
  assert.equal(Number(r.rows[0].tools), 21); assert.equal(Number(r.rows[0].defaults), 21);
  assert.ok(Number(r.rows[0].caps) >= 40);
});

test('3차 추가 도구 SQL은 오류 없이 들어가고, 두 번 실행해도 같으며, 검증됨으로 바꾼 상태를 되돌리지 않는다', async () => {
  const sql = readFileSync(new URL('../supabase/migrations-005-more-tools.sql', import.meta.url), 'utf8');
  const ids = JSON.parse(readFileSync(new URL('../data/tools-more.json', import.meta.url), 'utf8')).tools.map((t) => t.id);
  await db.exec('reset role;'); await db.exec(sql);
  await db.exec(`update tools set status = 'verified' where id = 'mixamo'`);
  await db.exec(sql);
  const r = await db.query(`select count(*) as n, count(*) filter (where status = 'verified') as v from tools where id = any($1)`, [ids]);
  assert.equal(Number(r.rows[0].n), 22); assert.equal(Number(r.rows[0].v), 1);
  const d = await db.query(`select count(*) as n from tool_plans where tool_id = any($1) and is_default`, [ids]);
  assert.equal(Number(d.rows[0].n), 22);
  const c = await db.query(`select count(*) as n from tool_caps where tool_id = any($1)`, [ids]);
  assert.ok(Number(c.rows[0].n) >= 30);
  // 손님(로그인 안 한 사용자)도 도구와 담당 에셋을 읽을 수 있다
  await db.exec('set role anon;');
  assert.ok((await db.query(`select id from tools where id = 'trellis'`)).rows.length === 1);
  assert.ok((await db.query(`select cat from tool_caps where tool_id = 'ludo'`)).rows.length >= 4);
  await db.exec('reset role;');
});

test('새 화면 연결 SQL(006): Google 닉네임, 보유 도구, 소식, 저장소 연결', async () => {
  const sql = readFileSync(new URL('../supabase/migrations-006-team-ui.sql', import.meta.url), 'utf8');
  await db.exec('reset role;'); await db.exec(sql); await db.exec(sql); // 두 번 실행해도 된다
  // Google 가입: full_name 이 닉네임이 되고 토큰 30개
  const g = (await db.query(`insert into auth.users(email, raw_user_meta_data) values ('gamer@gmail.com', '{"full_name":"김구글 개발자","avatar_url":"x"}') returning id`)).rows[0].id;
  const p = (await db.query(`select nickname, tokens, owned_tools from profiles where id = $1`, [g])).rows[0];
  assert.equal(p.nickname, '김구글 개발자'); assert.equal(p.tokens, 30); assert.deepEqual(p.owned_tools, []);
  // 이름이 없으면 메일 앞부분
  const m = (await db.query(`insert into auth.users(email) values ('nameless@example.com') returning id`)).rows[0].id;
  assert.equal((await db.query(`select nickname from profiles where id = $1`, [m])).rows[0].nickname, 'nameless');
  // 보유 도구는 본인이 고칠 수 있지만 토큰은 여전히 못 고친다
  await as(g, `update profiles set owned_tools = '{pixellab,meshy}', owned_custom = '[{"name":"Leonardo","cov":["char"]}]' where id = $1`, [g]);
  assert.deepEqual((await db.query(`select owned_tools from profiles where id = $1`, [g])).rows[0].owned_tools, ['pixellab', 'meshy']);
  await assert.rejects(as(g, `update profiles set tokens = 999 where id = $1`, [g]));
  await assert.rejects(as(g, `update profiles set owned_custom = '{"not":"array"}' where id = $1`, [g]));
  // 남의 보유 도구는 못 고친다(행이 안 바뀜)
  await as(bob, `update profiles set owned_tools = '{hack}' where id = $1`, [g]);
  assert.deepEqual((await db.query(`select owned_tools from profiles where id = $1`, [g])).rows[0].owned_tools, ['pixellab', 'meshy']);
  // 소식: 누구나 읽고, 쓰기는 운영자만(수집 함수는 서버 키로 넣는다)
  const n0 = Number((await db.query(`select count(*) as n from news_sources`)).rows[0].n);
  assert.ok(n0 >= 8, '처음 수집할 곳이 들어 있다');
  await db.query(`insert into news_items(tool_id, title, url, kind) values ('aseprite', 'Aseprite v1.3.10', 'https://github.com/aseprite/aseprite/releases/tag/v1.3.10', 'release')`);
  await assert.rejects(db.query(`insert into news_items(tool_id, title, url) values ('aseprite', '같은 주소', 'https://github.com/aseprite/aseprite/releases/tag/v1.3.10')`));
  assert.equal((await as(null, `select title from news_items`)).rows.length, 1);
  await assert.rejects(as(bob, `insert into news_items(tool_id, title, url) values ('suno', '가짜 소식', 'https://evil.example')`));
  await assert.rejects(as(bob, `insert into news_sources(tool_id, url) values ('suno', 'https://evil.example/feed')`));
  await db.query(`update news_items set hidden = true`);
  assert.equal((await as(null, `select title from news_items`)).rows.length, 0, '숨긴 소식은 보이지 않는다');
  // 저장소 연결: 내 견적에만, 나만 본다
  const game = (await as(g, `insert into games(user_id, name, quote_kind, setup, picks, qty) values ($1, '구글 견적', 'one', '{}', '{}', '{}') returning id`, [g])).rows[0].id;
  await as(g, `insert into game_repos(game_id, user_id, owner, repo, branch, scan) values ($1, $2, 'me', 'game', 'main', '{"char":2}')`, [game, g]);
  assert.equal((await as(g, `select repo from game_repos`)).rows.length, 1);
  assert.equal((await as(bob, `select repo from game_repos`)).rows.length, 0);
  await assert.rejects(as(bob, `insert into game_repos(game_id, user_id, owner, repo) values ($1, $2, 'x', 'y')`, [game, bob]));
  await assert.rejects(as(g, `update game_repos set owner = 'bad owner!' where game_id = $1`, [game]));
});

test('도구 재확인 SQL(007)은 오류 없이 들어가고, 두 번 실행해도 같으며, 상태는 바꾸지 않는다', async () => {
  const sql = readFileSync(new URL('../supabase/migrations-007-tool-check.sql', import.meta.url), 'utf8');
  await db.exec('reset role;');
  const before = (await db.query(`select count(*) filter (where status = 'verified') as v from tools`)).rows[0].v;
  await db.exec(sql); await db.exec(sql);
  const t = (await db.query(`select usd_month, rights, price_estimated from tool_plans where tool_id = 'tripo' and plan_key = 'pro'`)).rows[0];
  assert.equal(Number(t.usd_month), 19.9); assert.equal(t.rights, 'ok'); assert.equal(t.price_estimated, false);
  assert.equal((await db.query(`select rights from tool_plans where tool_id = 'gameicons'`)).rows[0].rights, 'attr');
  assert.equal((await db.query(`select count(*) filter (where status = 'verified') as v from tools`)).rows[0].v, before);
});

test('GitHub 즉시 반영 SQL(008): 비밀값 칸, 형식 검사, 본인만 읽기', async () => {
  const sql = readFileSync(new URL('../supabase/migrations-008-github-webhook.sql', import.meta.url), 'utf8');
  await db.exec('reset role;'); await db.exec(sql); await db.exec(sql);
  const r = (await db.query(`select game_id, user_id from game_repos limit 1`)).rows[0];
  await as(r.user_id, `update game_repos set hook_secret = $1 where game_id = $2`, ['ab'.repeat(24), r.game_id]);
  assert.equal((await db.query(`select hook_secret from game_repos where game_id = $1`, [r.game_id])).rows[0].hook_secret, 'ab'.repeat(24));
  await assert.rejects(as(r.user_id, `update game_repos set hook_secret = 'short' where game_id = $1`, [r.game_id]));
  assert.equal((await as(bob, `select hook_secret from game_repos`)).rows.length, 0);
});

test('결과물 수정 SQL(009): 본인만 수정, 그림 교체 시 재검토, 재생성 0회, 빈 프롬프트 열람 거절', async () => {
  const sql = readFileSync(new URL('../supabase/migrations-009-work-edit.sql', import.meta.url), 'utf8');
  await db.exec('reset role;'); await db.exec(sql); await db.exec(sql);
  const carol = await user('캐럴'); /* 앞선 검사에서 앨리스가 운영자가 되었으므로 일반 사용자로 검사한다 */
  assert.equal((await db.query(`select has_prompt from works where id = $1`, [workId])).rows[0].has_prompt, true, '기존 프롬프트가 있으면 있음으로 채워진다');
  // 재생성 0회로 올릴 수 있다. 프롬프트 없이 올리면 has_prompt 는 false
  const r0 = await as(carol, `insert into works(user_id, tool_id, cat, cls, title, file_path, star, sat, how, tries) values ($1, 'pixellab', 'obj', 'pixel', '처음 결과 그대로 쓴 슬라임', $2, 4, 'meet', 'as', 0) returning id`, [carol, carol + '/s.png']);
  const w2 = r0.rows[0].id;
  await as(carol, `insert into work_details(work_id, prompt, note) values ($1, '   ', null)`, [w2]);
  await db.query(`update works set status = 'visible' where id = $1`, [w2]);
  assert.equal((await db.query(`select has_prompt, tries from works where id = $1`, [w2])).rows[0].has_prompt, false);
  // 빈 프롬프트는 토큰을 빼지 않고 거절
  const before = await tokens(bob);
  await assert.rejects(as(bob, `select unlock('work', $1)`, [w2]), /NO_PROMPT/);
  assert.equal(await tokens(bob), before);
  // 남의 결과물은 수정할 수 없다
  await assert.rejects(as(bob, `select edit_work($1, 'pixellab', 'obj', '남이 고친 제목입니다', 1, 'under', 'as', 1, 'x', null, null)`, [w2]), /NOT_OWNER/);
  await assert.rejects(as(null, `select edit_work($1, 'pixellab', 'obj', '로그인 없이 고친 제목', 1, 'under', 'as', 1, 'x', null, null)`, [w2]));
  // 본인은 글을 고칠 수 있고, 프롬프트를 채우면 has_prompt 가 켜진다. 그림을 안 바꾸면 공개 상태 유지
  let e = (await as(carol, `select edit_work($1, 'pixellab', 'obj', '고친 슬라임 제목', 5, 'over', 'aiedit', 2, '32x32 slime bounce', '메모', null) as r`, [w2])).rows[0].r;
  assert.equal(e.status, 'visible'); assert.equal(e.old_path, null);
  let row = (await db.query(`select title, star, tries, has_prompt, edited_at from works where id = $1`, [w2])).rows[0];
  assert.equal(row.title, '고친 슬라임 제목'); assert.equal(row.tries, 2); assert.equal(row.has_prompt, true); assert.ok(row.edited_at);
  assert.equal((await db.query(`select prompt, note from work_details where work_id = $1`, [w2])).rows[0].prompt, '32x32 slime bounce');
  // 그림을 바꾸면 검토 중으로 돌아가고 이전 경로를 돌려준다. 남의 폴더 경로는 거절
  await assert.rejects(as(carol, `select edit_work($1, 'pixellab', 'obj', '고친 슬라임 제목', 5, 'over', 'aiedit', 2, 'p', null, $2)`, [w2, bob + '/x.png']), /BAD_FILE/);
  e = (await as(carol, `select edit_work($1, 'pixellab', 'obj', '고친 슬라임 제목', 5, 'over', 'aiedit', 2, 'p', null, $2) as r`, [w2, carol + '/s2.png'])).rows[0].r;
  assert.equal(e.status, 'pending'); assert.equal(e.old_path, carol + '/s.png');
  // 표 직접 수정은 여전히 막혀 있다(운영자만)
  const u = await as(carol, `update works set status = 'visible' where id = $1 returning id`, [w2]);
  assert.equal(u.rows.length, 0);
  await assert.rejects(as(carol, `insert into works(user_id, tool_id, cat, title, file_path, star, sat, tries) values ($1, 'pixellab', 'obj', '재생성 횟수 범위 밖', 'z.png', 3, 'meet', 100)`, [carol]));
});

test('장르 보정 SQL(010): 완료 프로젝트만, 계정·장르당 하나, 캐릭터는 종 수, 중앙값', async () => {
  const sql = readFileSync(new URL('../supabase/migrations-010-genre-stats.sql', import.meta.url), 'utf8');
  await db.exec('reset role;'); await db.exec(sql); await db.exec(sql);
  const mk = async (uid, genre, scan, done, ago = 0) => {
    const g = (await as(uid, `insert into games(user_id, name, quote_kind, setup, picks, qty, data) values ($1, '완료 검사', 'one', '{}', '{}', '{}', $2) returning id`, [uid, { v: 'team1', snap: { ans: { genre } } }])).rows[0].id;
    await as(uid, `insert into game_repos(game_id, user_id, owner, repo, branch, scan, completed_at) values ($1, $2, 'me', 'game', 'main', $3, $4)`, [g, uid, scan, done ? new Date(Date.now() - ago * 1000).toISOString() : null]);
    return g;
  };
  const u1 = await user('완료1'), u2 = await user('완료2'), u3 = await user('완료3'), u4 = await user('미완료');
  await mk(u1, ['roguelike', 'action'], { total: 100, char: 40, char_kinds: 10, ui: 30, sfx: 20, text: 3 }, true, 100); // 예전 완료(같은 계정의 최신 것에 밀림)
  await mk(u1, ['roguelike'], { total: 100, char: 60, char_kinds: 12, ui: 50, sfx: 40, text: 0 }, true, 1);
  await mk(u2, ['roguelike', 'c-1'], { total: 80, char: 30, char_kinds: 20, ui: 10, sfx: 30 }, true);
  await mk(u3, ['roguelike'], { total: 50, char: 25, ui: 9000, sfx: 10 }, true);                      // 예전 형식(char_kinds 없음), 비정상 UI 값
  await mk(u4, ['roguelike'], { total: 70, char: 30, char_kinds: 99, ui: 99, sfx: 99 }, false);           // 완료 안 함
  const rows = (await as(null, `select genre, asset, n, median from genre_asset_stats() order by genre, asset`)).rows;
  const get = (g, a) => rows.find((r) => r.genre === g && r.asset === a);
  assert.deepEqual([get('roguelike', 'char').n, +get('roguelike', 'char').median], [2, 16], '캐릭터 종 수 12·20 의 중앙값, char_kinds 없는 예전 기록은 뺀다');
  assert.deepEqual([get('roguelike', 'ui').n, +get('roguelike', 'ui').median], [2, 30], 'UI 50·10, 5000 초과는 뺀다');
  assert.deepEqual([get('roguelike', 'sfx').n, +get('roguelike', 'sfx').median], [3, 30], '효과음 40·30·10');
  assert.equal(+get('roguelike', 'text').median, 0);
  assert.equal(get('action', 'char').n, 1, '여러 장르 프로젝트는 모든 장르에 반영');
  assert.ok(!rows.some((r) => r.genre.startsWith('c-')), '직접 만든 장르는 빼고 센다');
  assert.ok(!JSON.stringify(rows).includes(u1), '누가 올렸는지는 내보내지 않는다');
});
