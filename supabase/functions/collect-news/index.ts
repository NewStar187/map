// 도구 소식 수집: news_sources 의 공식 피드를 읽어 news_items 에 넣는다.
// Supabase Edge Function(Deno). 배포: supabase functions deploy collect-news --no-verify-jwt
// 정해 둔 시각에 pg_cron 이 부른다(docs/직접-하실-일.md 의 SQL). 누구나 부르지 못하도록 비밀 값을 확인한다.
// 비밀 값(대시보드 → Edge Functions → Secrets 에 직접 넣는다. 코드에 적지 않는다)
//   CRON_SECRET  필수. 아무 긴 글자. pg_cron 이 x-cron-secret 머리글로 같은 값을 보낸다.
// SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY 는 Supabase 가 함수에 자동으로 넣어 준다(밖으로 보내지 않는다).
import { parseFeed, classify, feedUrl } from './feed.js';

const URL_ = Deno.env.get('SUPABASE_URL') ?? '';
const KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
const SECRET = Deno.env.get('CRON_SECRET') ?? '';
const H = { apikey: KEY, authorization: 'Bearer ' + KEY, 'content-type': 'application/json' };
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { 'content-type': 'application/json; charset=utf-8' } });
const rest = (path: string, init: RequestInit = {}) => fetch(URL_ + '/rest/v1/' + path, { ...init, headers: { ...H, ...(init.headers ?? {}) } });

type Source = { id: number; tool_id: string; kind: string; url: string };

async function fetchText(url: string) {
  const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 10_000);
  try {
    const r = await fetch(url, { signal: ctl.signal, headers: { 'user-agent': 'MAP-news-collector/1.0 (+https://map-snowy-three.vercel.app)', accept: 'application/atom+xml, application/rss+xml, application/xml, text/xml' } });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const body = await r.text();
    if (body.length > 3_000_000) throw new Error('피드가 너무 큼');
    return body;
  } finally { clearTimeout(t); }
}

Deno.serve(async (req) => {
  if (!SECRET) return json({ error: 'CRON_SECRET is not set' }, 500);
  if (req.headers.get('x-cron-secret') !== SECRET) return json({ error: 'forbidden' }, 403);
  if (!URL_ || !KEY) return json({ error: 'missing supabase env' }, 500);

  const sr = await rest('news_sources?select=id,tool_id,kind,url&active=eq.true');
  if (!sr.ok) return json({ error: 'sources ' + sr.status }, 500);
  const sources = (await sr.json()) as Source[];
  const report: Record<string, unknown>[] = [];
  for (const s of sources) {
    let added = 0, error: string | null = null;
    try {
      const items = parseFeed(await fetchText(feedUrl(s)));
      if (items.length) {
        const rows = items.map((it) => ({ source_id: s.id, tool_id: s.tool_id, title: it.title, url: it.url, summary: it.summary, published_at: it.published, kind: classify(it.title, it.summary) }));
        // 같은 주소는 건너뛴다(on_conflict=url)
        const ins = await rest('news_items?on_conflict=url', { method: 'POST', headers: { prefer: 'resolution=ignore-duplicates,return=representation' }, body: JSON.stringify(rows) });
        if (!ins.ok) throw new Error('insert ' + ins.status + ' ' + (await ins.text()).slice(0, 200));
        added = ((await ins.json()) as unknown[]).length;
      }
    } catch (e) { error = String((e as Error)?.message ?? e).slice(0, 300); }
    await rest('news_sources?id=eq.' + s.id, { method: 'PATCH', body: JSON.stringify({ last_fetched_at: new Date().toISOString(), last_error: error }) });
    report.push({ tool: s.tool_id, added, error });
  }
  return json({ sources: sources.length, added: report.reduce((n, r) => n + (r.added as number), 0), report });
});
