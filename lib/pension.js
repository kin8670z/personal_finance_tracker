// 연금복권720+ 당첨번호 — GET /api/lotto?svc=720 (Vercel Hobby 함수 12개 제한 때문에 api/lotto.js가 넘겨줌)
//   → { draws: [[회차, 'YYYY-MM-DD', 1등 조(1~5), '1등 6자리', '보너스 6자리']] }  (회차 오름차순)
// 동행복권 결과 화면(/pt720/result)이 쓰는 전 회차 목록(selectPstPt720WnList.do)을 먼저 쓰고,
// 안 되면 공개 모음(GitHub papaya5rhw1984/lotto-data)으로. 당첨금은 등수별로 고정이라 화면에서 계산.
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36';
const six = v => { const s = String(v ?? '').replace(/\D/g, ''); return s.length && s.length <= 6 ? s.padStart(6, '0') : null; };
function row(no, date, g, first, bonus) {
  no = Number(no); g = Number(g); first = six(first); bonus = six(bonus);
  if (!Number.isInteger(no) || no < 1 || !(g >= 1 && g <= 5) || !first || !bonus || !/^\d{4}-\d\d-\d\d$/.test(date)) return null;
  return [no, date, g, first, bonus];
}
async function official() {
  const r = await fetch('https://www.dhlottery.co.kr/pt720/selectPstPt720WnList.do', { headers: { 'User-Agent': UA, 'X-Requested-With': 'XMLHttpRequest', Referer: 'https://www.dhlottery.co.kr/pt720/result' }, redirect: 'manual', signal: AbortSignal.timeout(7000) });
  if (!r.ok) throw new Error('official ' + r.status);
  const list = (((await r.json()) || {}).data || {}).result;
  if (!Array.isArray(list) || !list.length) throw new Error('official empty');
  return list.map(o => { const y = String(o.psltRflYmd || ''); return row(o.psltEpsd, `${y.slice(0, 4)}-${y.slice(4, 6)}-${y.slice(6, 8)}`, o.wnBndNo, o.wnRnkVl, o.bnsRnkVl); });
}
async function mirror() {
  const r = await fetch('https://papaya5rhw1984.github.io/lotto-data/pension.json', { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(7000) });
  if (!r.ok) throw new Error('mirror ' + r.status);
  return (await r.json()).map(o => row(o.round, String(o.date || '').slice(0, 10), o.group, o.first, o.bonus));
}
module.exports = async (req, res) => {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  let draws = null, src = 'official';
  try { draws = await official(); } catch (e) { console.error(e.message); }
  if (!draws || draws.filter(Boolean).length < 10) { src = 'mirror'; try { draws = await mirror(); } catch (e) { console.error(e.message); draws = null; } }
  draws = draws ? [...new Map(draws.filter(Boolean).map(d => [d[0], d])).values()].sort((a, b) => a[0] - b[0]) : [];
  if (!draws.length) { res.statusCode = 502; res.setHeader('Cache-Control', 'no-store'); return res.end(JSON.stringify({ error: '연금복권 당첨번호를 불러오지 못했어요' })); }
  res.setHeader('Cache-Control', 'public, s-maxage=1800, stale-while-revalidate=86400');
  res.end(JSON.stringify({ src, draws }));
};
