/* ============================== AI 도우미: 서버 함수 연결 ==============================
   Claude 화면 안에서 열면 window.claude 의 sample 을 그대로 쓰고, 일반 사이트에서는 Supabase 의 assistant 함수(mode: 'team')를 부른다.
   - 지시문과 도구 정의는 서버 함수에만 있다. 화면은 대화와 '고를 수 있는 값' 자료만 보낸다.
   - 서버는 도구 호출(add_genre·select·set_owned)을 돌려주고, 실제 반영은 화면의 AI_TOOLS 가 값을 다시 검사한 뒤 한다.
   - 설정이 없거나 서버가 응답하지 않으면 기존 간단 모드로 처리한다. */
const AI_SPLIT = '\n\n[사용자]\n';
let AI_DOWN = false;
async function serverSample(msgs, opts) {
  opts = opts || {};
  const last = msgs[msgs.length - 1] || { content: '' }, raw = String(last.content), cut = raw.lastIndexOf(AI_SPLIT);
  const text = cut >= 0 ? raw.slice(cut + AI_SPLIT.length) : raw, ctxAll = cut >= 0 ? raw.slice(0, cut) : '';
  const ci = ctxAll.indexOf('고를 수 있는 값'), context = ci >= 0 ? ctxAll.slice(ci) : '';
  const history = msgs.slice(0, -1).map(m => ({ role: m.role, content: String(m.content).slice(0, 600) })).concat([{ role: 'user', content: text.slice(0, 600) }]);
  const headers = { 'content-type': 'application/json' };
  if (CFG.supabaseAnonKey) { headers.apikey = CFG.supabaseAnonKey; let tok = CFG.supabaseAnonKey; try { const s = CLOUD.sb && (await CLOUD.sb.auth.getSession()).data.session; if (s) tok = s.access_token; } catch (e) {} headers.authorization = 'Bearer ' + tok; }
  const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), 20000);
  let j;
  try {
    const res = await fetch(CFG.assistUrl, { method: 'POST', headers, body: JSON.stringify({ mode: 'team', messages: history, context }), signal: ctl.signal });
    if (res.status === 429) { const e = new Error('rate'); e.code = 'rate_limited'; throw e; }
    if (!res.ok) throw new Error('HTTP ' + res.status);
    j = await res.json();
  } catch (e) {
    if (e && e.code === 'rate_limited') throw e;
    /* 함수가 아직 배포되지 않았거나 응답하지 않으면 이번 말부터 간단 모드로 처리한다 */
    AI_DOWN = true; if (window.console) console.warn('[MAP] AI 도우미 서버에 연결하지 못해 간단 모드로 전환', e && e.message);
    const m = S.chat[S.chat.length - 1]; offlineReply(text, m); return { text: m.content };
  } finally { clearTimeout(timer); }
  const calls = Array.isArray(j.calls) ? j.calls.slice(0, 6) : [];
  for (const c of calls) {
    const t = (opts.tools || []).find(x => x.name === c.name); if (!t) continue;
    try { t.execute(c.input || {}); } catch (e) { if (window.console) console.warn('[MAP] 도구 호출을 반영하지 못함', c.name, e && e.message); }
  }
  const out = typeof j.text === 'string' ? j.text.slice(0, 800) : '';
  if (out && opts.onText) opts.onText({ text: out });
  return { text: out };
}
const _getSample = getSample;
getSample = async function () { const s = await _getSample(); return s || (CFG.assistUrl && !AI_DOWN ? serverSample : null); };
