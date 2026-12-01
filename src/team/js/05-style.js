/* 🔒 이 파일 전체가 잠금 대상이다(서버·저장 연결 코드). 담당자(허준성)만 고치며, 고친 뒤에는 npm run lock:update 로 지문(locks.json)을 갱신한다. */
/* 연결 코드가 쓰는 화면 요소의 모양(로그인, 내 견적, GitHub 저장소, 도구 소식). 팀 화면의 색과 크기를 그대로 따른다 */
document.head.insertAdjacentHTML('beforeend', `<style>
input[type="email"]{width:100%;padding:10px 12px;border-radius:12px;border:2px solid var(--rim2);background:#0f0d18;color:var(--text);font-family:inherit;font-size:15px}
.acct{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px;padding:12px 14px;border-radius:12px;background:var(--table2);border:2px solid var(--rim);font-size:14.5px;color:var(--muted)}
.acct b{color:var(--text)}
.lg-google{display:inline-flex;align-items:center;justify-content:center;gap:10px;width:100%}
.lg-google .g{display:inline-grid;place-items:center;width:26px;height:26px;border-radius:50%;background:#fff;color:#1c1728;font-weight:800;font-size:15px}
.gate{display:grid;gap:12px;margin-top:6px}
.gate-b{display:grid;grid-template-columns:auto minmax(0,1fr);grid-template-rows:auto auto;column-gap:14px;row-gap:2px;align-items:center;text-align:left;padding:16px 18px;border-radius:14px;border:2px solid var(--rim2);background:var(--table2);color:var(--text)}
.gate-b:hover,.gate-b:focus-visible{border-color:var(--accent)}
.gate-b .g{grid-row:1/3;display:grid;place-items:center;width:40px;height:40px;border-radius:50%;background:#fff;color:#1c1728;font-weight:800;font-size:18px}
.gate-b .gg{background:#2a2545;color:var(--text);font-size:18px}
.gate-b b{font-size:17px}.gate-b small{font-size:13.5px;line-height:1.5;color:var(--muted)}
.gate-b.main{background:var(--gold);border-color:var(--gold);color:var(--ink)}.gate-b.main small{color:#4a3d1f}.gate-b.main:hover,.gate-b.main:focus-visible{border-color:#fff}
.gloginp{display:grid;justify-items:start;gap:12px;padding:22px;border-radius:14px;border:2px dashed var(--rim2);color:var(--muted)}
.lg-note{margin-top:4px;font-size:13.5px}
.acctb{display:inline-flex;align-items:center;gap:6px;min-height:40px;padding:0 14px;border-radius:999px;border:2px solid var(--rim2);background:var(--table2);color:var(--text);font-size:14.5px;font-weight:600}
.acctb:hover{border-color:var(--accent)}.acctb:disabled{opacity:.6;cursor:wait}
.acctb .g{display:inline-grid;place-items:center;width:20px;height:20px;border-radius:50%;background:#fff;color:#1c1728;font-weight:800;font-size:12px}
.acctb.in .i{font-size:15px;color:var(--muted)}
@media (max-width:620px){.acctb{padding:0 12px;font-size:14px}.acctb.in .i{display:none}}
.glist{display:grid;gap:16px;margin-top:8px}
.gcard{display:grid;gap:12px;padding:18px 20px;border-radius:16px;background:var(--table2);border:2px solid var(--rim2)}
.gcard.new{border-color:var(--gold);box-shadow:0 0 0 4px rgba(255,200,87,.18);animation:gglow 1.2s ease-out 2}
@keyframes gglow{50%{box-shadow:0 0 0 10px rgba(255,200,87,.08)}}
@media (prefers-reduced-motion:reduce){.gcard.new{animation:none}}
.gtop{display:flex;flex-wrap:wrap;justify-content:space-between;gap:10px 20px;align-items:flex-start}
.gtop h2{font-family:var(--f-disp);font-size:22px;font-weight:700}
.gtop p{color:var(--muted);font-size:14px;margin-top:2px}
.gren{display:flex;flex-wrap:wrap;gap:8px;align-items:center}.gren input{flex:1 1 220px;min-height:44px}
.gtop h2 .gren-b{font-size:13px;font-family:var(--f-body);font-weight:500;min-height:32px;vertical-align:middle}
.gsum{display:grid;justify-items:end;gap:2px}.gsum b{font-family:var(--f-disp);font-size:24px;color:var(--gold)}.gsum span{font-size:13px;color:var(--muted)}
.gtools{display:flex;flex-wrap:wrap;align-items:center;gap:6px}
.gtools span{font-size:13px;font-weight:600;padding:3px 9px;border-radius:7px;background:#2a2545;color:#e6e1ff}
.gtools em{font-style:normal;font-size:13px;color:var(--dim);margin-left:4px}
.gacts{display:flex;flex-wrap:wrap;gap:10px;align-items:center}
.grepo{display:flex;flex-wrap:wrap;gap:8px;align-items:center}
.grepo input{flex:1 1 260px;min-height:44px;padding:0 12px;border-radius:10px;border:2px solid var(--rim2);background:#15121f;color:var(--text)}
.grepo .err{flex-basis:100%}
.grepo.on{display:grid;gap:8px;padding:12px 14px;border-radius:12px;background:#17142a;border:1px solid var(--rim)}
.grh{display:flex;flex-wrap:wrap;align-items:center;gap:6px 12px;font-size:14px;color:var(--muted)}
.grh a{color:var(--accent);font-weight:600}
.grh .ghost{min-height:36px}
.grrows{list-style:none;margin:0;padding:0;display:grid;gap:6px}
.grrows li{display:grid;grid-template-columns:88px minmax(60px,1fr) 76px 76px;gap:10px;align-items:center;font-size:14px}
.grrows b{font-weight:700;white-space:nowrap;text-align:right}.grrows em{font-style:normal;color:var(--dim);white-space:nowrap;font-size:13px}
.gbar{height:10px;border-radius:5px;background:#2a2545;overflow:hidden}.gbar i{display:block;height:100%;background:var(--good)}
.grnote{font-size:12.5px;color:var(--dim);line-height:1.55}
.nws{list-style:none;margin:0;padding:0;display:grid;gap:10px}
.nw{padding:12px 14px;border-radius:12px;background:var(--table2);border:2px solid var(--rim)}
.nw.notice{border-color:#6b5a2a;background:#211c12}
.nw.fresh{border-color:var(--accent)}
.nh{display:flex;flex-wrap:wrap;align-items:center;gap:6px 8px;font-size:13px;color:var(--muted)}
.nh .tbtn{background:none;border:0;padding:0;min-height:0;color:var(--text);font-weight:700;font-size:14px;cursor:pointer;text-decoration:underline;text-underline-offset:3px;text-decoration-color:rgba(255,255,255,.3)}
.nk{font-size:12px;font-weight:700;padding:1px 7px;border-radius:5px;background:#2a2545;color:#cfc8ef}
.nk.k-price,.nk.k-terms,.nk.k-risk{background:#3b2a16;color:var(--gold)}.nk.k-release{background:#16302a;color:var(--good)}
.nh time{margin-left:auto;color:var(--dim)}
.nt{margin-top:6px;font-weight:600;line-height:1.45}.nt a{color:var(--text)}
.nb{margin-top:4px;font-size:13.5px;color:var(--muted);line-height:1.55}
.gdone{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px;margin-top:10px;padding:10px 12px;border-radius:10px;border:2px dashed var(--rim2);font-size:14px;color:var(--muted)}
.gdone b{color:var(--text);margin-right:4px}.gdone p{flex:1 1 260px}.gdone.on{border-style:solid;border-color:var(--good)}.gdone.on b{color:var(--good)}
.ghook{display:grid;gap:8px;padding:10px 12px;border-radius:10px;background:#1b1730;border:1px dashed var(--rim2);font-size:14px;color:var(--muted)}
.ghook summary{cursor:pointer;display:flex;flex-wrap:wrap;gap:8px;align-items:center}.ghook b{color:var(--text)}
.ghook ol{margin:4px 0 0;padding-left:20px;display:grid;gap:8px;line-height:1.55}
.ghook .cp{display:flex;gap:6px;margin-top:4px}.ghook .cp input{flex:1;min-width:0;min-height:38px;font-size:13px;font-family:ui-monospace,Consolas,monospace}
.ghook .cp .btn2{min-height:38px;padding:0 12px}
.ghook code{font-size:12.5px;background:#2a2545;padding:1px 5px;border-radius:4px}
.hk{font-size:12.5px;font-weight:700;padding:1px 7px;border-radius:5px}.hk.ok{background:#16302a;color:var(--good)}.hk.wait{background:#2a2545;color:#cfc8ef;font-weight:500}.hk.bad{background:#3a1d25;color:var(--mult)}
a.plink{position:fixed;right:14px;bottom:10px;z-index:5;font-size:12.5px;color:var(--dim);text-decoration:underline;text-underline-offset:3px}
@media (max-width:640px){.grrows li{grid-template-columns:72px minmax(40px,1fr) 70px}.grrows em{display:none}.gsum{justify-items:start}}
</style>`);

/* 처음 화면 오른쪽 아래: 개인정보처리방침 링크(Google 로그인 앱 게시에 필요) */
const _renderHomeP = renderHome;
renderHome = function () { _renderHomeP(); if (!document.querySelector('a.plink')) { const a = document.createElement('a'); a.className = 'plink'; a.href = 'privacy'; a.textContent = '개인정보처리방침'; document.body.appendChild(a); } };
const _goP = go;
go = function (step) {
  const a = document.querySelector('a.plink'); if (a && step !== 'home') a.remove();
  const md = document.getElementById('md'); if (md && md.open) md.close();
  try { return _goP(step); }
  catch (e) { reportErr(e); if (step !== 'home') { try { S.step = 'home'; document.body.classList.add('home'); renderHome(); } catch (e2) { reportErr(e2); } } }
};
/* 화면 오류를 화면에 알린다. 문구를 그대로 알려 주면 원인을 찾을 수 있다 */
let ERR_SHOWN = 0;
function reportErr(e) {
  const m = String((e && (e.message || e.reason && e.reason.message || e.reason)) || e || '').slice(0, 160);
  if (window.console) console.error('[MAP] 화면 오류', e);
  if (!m || /ResizeObserver|Script error/.test(m) || Date.now() - ERR_SHOWN < 3000) return;
  ERR_SHOWN = Date.now(); try { toast('화면 오류가 났습니다: ' + m); } catch (_) {}
}
window.addEventListener('error', e => reportErr(e.error || e.message));
window.addEventListener('unhandledrejection', e => reportErr(e.reason));
