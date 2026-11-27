// RSS·Atom 읽기와 소식 분류. Edge Function(Deno)과 자동 검사(Node)가 같이 쓰도록 의존성 없는 순수 함수로 둔다.
const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
export function decode(s) {
  return String(s || '')
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => safeChar(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => safeChar(+d))
    .replace(/&([a-z]+);/gi, (m, n) => ENT[n.toLowerCase()] ?? m);
}
function safeChar(n) { try { return n > 0 && n < 0x110000 ? String.fromCodePoint(n) : ''; } catch { return ''; } }
// HTML 을 글자만 남긴다(태그, 스크립트, 연속 공백 제거)
export function text(html, max = 600) {
  const s = decode(decode(html))
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return s.length > max ? s.slice(0, max - 1) + '…' : s;
}
const tag = (block, name) => { const m = block.match(new RegExp('<' + name + '(?:\\s[^>]*)?>([\\s\\S]*?)</' + name + '>', 'i')); return m ? m[1] : ''; };
function atomLink(block) {
  const links = [...block.matchAll(/<link\b([^>]*?)\/?>/gi)].map((m) => m[1]);
  const pick = links.find((a) => /rel=["']alternate["']/i.test(a)) || links.find((a) => !/rel=/i.test(a)) || links[0] || '';
  const h = pick.match(/href=["']([^"']+)["']/i); return h ? decode(h[1]) : '';
}
const okUrl = (u) => /^https?:\/\/[^\s"'<>]+$/i.test(u) ? u : '';
function date(s) { const d = new Date(decode(s).trim()); return isNaN(d.getTime()) ? null : d.toISOString(); }

// 피드 글자를 받아 [{title, url, summary, published}] 로. 형식이 아니면 빈 배열.
export function parseFeed(xml, max = 15) {
  const src = String(xml || '');
  const atom = /<feed[\s>]/i.test(src) && /<entry[\s>]/i.test(src);
  const blocks = [...src.matchAll(atom ? /<entry\b[\s\S]*?<\/entry>/gi : /<item\b[\s\S]*?<\/item>/gi)].map((m) => m[0]);
  const out = [];
  for (const b of blocks) {
    const title = text(tag(b, 'title'), 300);
    const url = okUrl((atom ? atomLink(b) : decode(tag(b, 'link')).trim()) || decode(tag(b, 'guid')).trim());
    if (!title || !url) continue;
    const summary = text(atom ? tag(b, 'summary') || tag(b, 'content') : tag(b, 'description') || tag(b, 'content:encoded'), 600);
    const published = date(atom ? tag(b, 'published') || tag(b, 'updated') : tag(b, 'pubDate') || tag(b, 'dc:date'));
    out.push({ title, url, summary: summary || null, published });
    if (out.length >= max) break;
  }
  return out;
}
// 가격·약관이 바뀌었다는 소식을 먼저 골라 낸다. 낱말 규칙이라 틀릴 수 있으므로 화면은 '분류'로만 보여 준다.
export function classify(title, summary) {
  const s = (title || '') + ' ' + (summary || '');
  if (/\b(terms|license|licen[cs]ing|policy|privacy|commercial use)\b|약관|라이선스|정책|상업적 이용/i.test(s)) return 'terms';
  if (/\b(price|pricing|plans?|billing|subscription|credits?|free tier)\b|요금|가격|구독|크레딧|결제/i.test(s)) return 'price';
  if (/\b(release|released|version|launch(ed)?|update[ds]?|new model|beta)\b|\bv?\d+\.\d+(\.\d+)?\b|출시|버전|업데이트/i.test(s)) return 'release';
  return 'other';
}
export const feedUrl = (src) => src.kind === 'github' ? 'https://github.com/' + src.url.replace(/^\/+|\/+$/g, '') + '/releases.atom' : src.url;
