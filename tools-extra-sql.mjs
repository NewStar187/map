// data/tools-*.json 으로 "목록만" 상태의 추가 도구 SQL을 만든다.
// 실행: node tools-extra-sql.mjs data/tools-more.json supabase/migrations-005-more-tools.sql
import { readFileSync, writeFileSync } from 'node:fs';
const [src, out] = process.argv.slice(2);
if (!src || !out) { console.error('사용법: node tools-extra-sql.mjs <도구 JSON> <만들 SQL>'); process.exit(1); }
const q = (v) => v == null ? 'null' : typeof v === 'number' || typeof v === 'boolean' ? String(v) : "'" + String(v).replace(/'/g, "''") + "'";
const arr = (a) => a == null ? 'null' : "'{" + a.join(',') + "}'";
const { tools } = JSON.parse(readFileSync(src, 'utf8'));
const CATS = ['obj', 'scene', 'ui', 'illus', 'sfx', 'bgm', 'code', 'text'], CLS = ['pixel', '2d', '3d'], METHOD = ['ai', 'free', 'direct'], RIGHTS = ['ok', 'none', 'check'];
const ids = new Set();
for (const t of tools) {   // 넣기 전에 값이 표의 규칙에 맞는지 확인한다
  const bad = (m) => { throw new Error(`${t.id}: ${m}`); };
  if (!/^[a-z0-9]+$/.test(t.id)) bad('id는 영어 소문자와 숫자만');
  if (ids.has(t.id)) bad('id가 겹침'); ids.add(t.id);
  if (!t.plans.length) bad('요금제가 없음');
  if (t.plans.filter((p) => p.default).length !== 1) bad('기본 요금제는 정확히 1개');
  for (const p of t.plans) if (!RIGHTS.includes(p.rights)) bad('rights 값: ' + p.rights);
  const cs = new Set();
  for (const c of t.caps) {
    if (!CATS.includes(c.cat)) bad('cat 값: ' + c.cat);
    if (cs.has(c.cat)) bad('같은 에셋 갈래가 두 번: ' + c.cat); cs.add(c.cat);
    if (!METHOD.includes(c.method)) bad('method 값: ' + c.method);
    if (c.cls && c.cls.some((x) => !CLS.includes(x))) bad('cls 값: ' + c.cls);
  }
}
const name = out.split('/').pop();
let s = `-- 추가 도구 ${tools.length}개. migrations-003-more-tools.sql 을 실행한 뒤 SQL Editor에서 실행한다(여러 번 실행해도 안전하다).\n`;
s += `-- 자동으로 만든 파일. 원본은 ${src}. 고치려면 원본을 고치고 node tools-extra-sql.mjs ${src} supabase/${name} 를 다시 실행한다.\n`;
s += `-- 모두 '목록만' 상태로 들어가며, 운영 화면에서 확인한 뒤 '검증됨'으로 바꾼다. 이미 '검증됨'으로 바꾼 도구의 상태는 건드리지 않는다.\n`;
for (const t of tools) {
  const cats = [...new Set(t.caps.map((c) => c.cat))].sort();
  s += `insert into public.tools(id, name, ai, self_made, billing, color, cats, site_url, pricing_url, terms_url, terms_note, checked_on, status, alias, gpu_min_gb) values (${[t.id, t.name, t.ai, false, t.billing, t.color].map(q).join(', ')}, ${arr(cats)}, ${[t.site_url, t.pricing_url, t.terms_url, t.terms_note, t.checked_on, 'listed', t.alias, t.gpu_min_gb].map(q).join(', ')})\n`;
  s += `  on conflict (id) do update set name = excluded.name, billing = excluded.billing, color = excluded.color, cats = excluded.cats, site_url = excluded.site_url, pricing_url = excluded.pricing_url, terms_url = excluded.terms_url, terms_note = excluded.terms_note, checked_on = excluded.checked_on, alias = excluded.alias, gpu_min_gb = excluded.gpu_min_gb;\n`;
  s += `delete from public.tool_plans where tool_id = ${q(t.id)};\ndelete from public.tool_caps where tool_id = ${q(t.id)};\n`;
  for (const p of t.plans) s += `insert into public.tool_plans(tool_id, plan_key, name, usd_month, usd_once, rights, price_estimated, note, is_default) values (${[t.id, p.key, p.name, p.usd_month, p.usd_once, p.rights, p.estimated, p.note, p.default].map(q).join(', ')});\n`;
  for (const c of t.caps) s += `insert into public.tool_caps(tool_id, cat, cls, method, note) values (${q(t.id)}, ${q(c.cat)}, ${arr(c.cls)}, ${q(c.method)}, ${q(c.note)});\n`;
}
writeFileSync(out, s);
console.log(out, tools.length, '개 도구');
