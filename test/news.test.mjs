// 소식 수집 함수의 피드 읽기·분류 검사(네트워크 없이)
import test from 'node:test';
import assert from 'node:assert/strict';
import { parseFeed, classify, feedUrl, text } from '../supabase/functions/collect-news/feed.js';

test('GitHub 릴리스(Atom)를 읽는다', () => {
  const xml = `<?xml version="1.0"?><feed xmlns="http://www.w3.org/2005/Atom"><title>Release notes</title>
    <entry><id>tag:github.com,2008:1</id><updated>2026-10-01T10:00:00Z</updated><link rel="alternate" type="text/html" href="https://github.com/mapeditor/tiled/releases/tag/v1.11.2"/><title>Tiled 1.11.2</title><content type="html">&lt;p&gt;Fixed &amp;amp; improved&lt;/p&gt;</content></entry>
    <entry><updated>2026-09-01T10:00:00Z</updated><link href="https://github.com/mapeditor/tiled/releases/tag/v1.11.1"/><title>Tiled 1.11.1</title></entry></feed>`;
  const r = parseFeed(xml);
  assert.equal(r.length, 2);
  assert.deepEqual(r[0], { title: 'Tiled 1.11.2', url: 'https://github.com/mapeditor/tiled/releases/tag/v1.11.2', summary: 'Fixed & improved', published: '2026-10-01T10:00:00.000Z' });
  assert.equal(r[1].summary, null);
});
test('RSS 를 읽고, 스크립트·태그는 지우며, 주소 없는 글은 건너뛴다', () => {
  const xml = `<rss><channel><title>x</title>
    <item><title><![CDATA[Copilot code review billing will default to the organization]]></title><link>https://github.blog/changelog/2026-11-25-x</link><pubDate>Wed, 25 Nov 2026 22:18:03 +0000</pubDate><description><![CDATA[<p>Billing &amp; plans</p><script>alert(1)</script>]]></description></item>
    <item><title>No link</title></item>
    <item><title>Bad link</title><link>javascript:alert(1)</link></item></channel></rss>`;
  const r = parseFeed(xml);
  assert.equal(r.length, 1);
  assert.equal(r[0].summary, 'Billing & plans');
  assert.equal(r[0].published, '2026-11-25T22:18:03.000Z');
});
test('형식이 아니면 빈 목록, 너무 긴 요약은 자른다', () => {
  assert.deepEqual(parseFeed('<html>not a feed</html>'), []);
  assert.equal(text('a'.repeat(700), 600).length, 600);
});
test('분류: 약관 > 가격 > 새 버전 > 그 밖', () => {
  assert.equal(classify('Updated Terms of Service'), 'terms');
  assert.equal(classify('New pricing plans for teams'), 'price');
  assert.equal(classify('Tiled 1.11.2'), 'release');
  assert.equal(classify('구독 요금이 바뀝니다'), 'price');
  assert.equal(classify('Meet our community winners'), 'other');
});
test('GitHub 수집처는 릴리스 피드 주소로 바뀐다', () => {
  assert.equal(feedUrl({ kind: 'github', url: 'aseprite/aseprite' }), 'https://github.com/aseprite/aseprite/releases.atom');
  assert.equal(feedUrl({ kind: 'feed', url: 'https://www.blender.org/feed/' }), 'https://www.blender.org/feed/');
});
