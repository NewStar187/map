// 도구 데이터 3개(data/tools.json 기본, tools-extra.json 2차, tools-more.json 3차)를 새 화면(src/team)이 쓰는 POOL 배열로 압축한다.
// build.mjs 가 불러 쓰며, 단독 실행하면 JSON 으로 내보낸다: node tools-pool.mjs [출력 경로]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(fileURLToPath(import.meta.url));
export const KRW = (usd) => Math.round((usd || 0) * 1341 * 1.1);
export const CAT2ASSET = { obj: 'char', scene: 'bg', ui: 'ui', illus: 'illus', sfx: 'sfx', bgm: 'bgm', text: 'text', code: null };
const C = (cats, cls, method, note) => cats.split(' ').map((cat) => ({ cat, cls, method, note: note || null }));
// 기본 15개 도구는 DB의 tool_caps 에 줄이 없으므로(견적 엔진이 직접 알고 있음) 여기서 정한다
export const BASE_CAPS = {
  pixellab: C('obj scene ui', ['pixel'], 'ai'),
  retro: C('obj scene', ['pixel'], 'ai', 'Aseprite 안에서 도트를 뽑아요'),
  zimage: C('obj scene ui illus', ['2d'], 'ai', '내 PC에서 돌려요(그래픽카드 필요)'),
  unityai: [...C('obj', ['2d', '3d'], 'ai'), ...C('ui', ['2d'], 'ai'), ...C('sfx', null, 'ai')],
  midjourney: [...C('obj scene ui', ['2d'], 'ai'), ...C('illus', null, 'ai')],
  meshy: C('obj scene', ['3d'], 'ai'),
  eleven: C('sfx', null, 'ai'),
  suno: C('bgm', null, 'ai'),
  claude: C('code text', null, 'ai'),
  copilot: C('code', null, 'ai'),
  aseprite: C('obj scene ui illus', ['pixel'], 'direct', '도트를 직접 그려요'),
  jsfxr: C('sfx', null, 'direct', '8비트풍 효과음을 직접 만들어요'),
  kenney: C('obj scene ui', null, 'free', '그림체가 게임과 다를 수 있어요'),
  blender: C('obj scene', ['3d'], 'direct', '모델을 직접 만들어요'),
  quaternius: C('obj scene', ['3d'], 'free', '그림체가 게임과 다를 수 있어요'),
};

export function buildPool(dataDir = path.join(root, 'data')) {
  const rd = (n) => JSON.parse(fs.readFileSync(path.join(dataDir, n + '.json'), 'utf8')).tools;
  const pool = [];
  for (const [file, st] of [['tools', 'v'], ['tools-extra', 'l'], ['tools-more', 'l']]) {
    for (const t of rd(file)) {
      const caps = t.caps || BASE_CAPS[t.id];
      if (!caps) throw new Error('맡는 에셋(caps)이 없는 도구: ' + t.id);
      const plans = t.plans.map((p) => ({ n: p.name, m: KRW(p.usd_month), o: KRW(p.usd_once), r: p.rights, e: !!p.estimated, d: !!p.default, note: p.note || null }));
      if (plans.filter((p) => p.d).length !== 1) throw new Error('기본 요금제가 하나가 아닌 도구: ' + t.id);
      pool.push({
        id: t.id, name: t.name, alias: (t.alias || '').split('|').filter(Boolean), bill: t.billing, col: t.color,
        st: t.status === 'listed' ? 'l' : t.status === 'verified' ? 'v' : st, gpu: t.gpu_min_gb || 0, plans,
        caps: caps.map((c) => ({ c: c.cat, a: CAT2ASSET[c.cat], cls: c.cls, m: c.method, note: c.note || null })),
        site: t.site_url || null, purl: t.pricing_url || null, turl: t.terms_url || null, tnote: t.terms_note || null, tdate: t.terms_date || null, conf: t.confidence || null,
      });
    }
  }
  if (new Set(pool.map((t) => t.id)).size !== pool.length) throw new Error('도구 id 가 겹칩니다');
  return pool;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const pool = buildPool();
  const out = process.argv[2];
  if (out) fs.writeFileSync(out, JSON.stringify(pool)); else process.stdout.write(JSON.stringify(pool));
  console.error(pool.length + '개 (검증 ' + pool.filter((t) => t.st === 'v').length + ' · 검증 전 ' + pool.filter((t) => t.st === 'l').length + ')');
}
