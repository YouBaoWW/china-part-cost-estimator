// Fits the marked rates to the published prices whose part is marked "used". Prints the values, never writes them. Run: node test/fit.mjs [sheet.factory | sheet.online_platform | ...]
import { PUBLISHED, ready, typical, middle } from '../cost-calibration.mjs';
import { valueOf } from '../cost-consts.mjs';
import { RATES } from '../cost-rates.mjs';
import { partCost } from '../cost-model.mjs';
// id: [lowest, highest] value that the published pages allow. The start is the stored value.
const TASKS = {
  'sheet.factory': {
    sheetSetup: [20, 150],
    bend: [0.8, 4.5],
    bendMin: [25, 150],
    sheetMin: [30, 180],
    deburr: [0.5, 5],
    over: [8, 25],
    finMin: [50, 400],
    sink: [0.2, 3],
    expOnce: [0, 200],
    expX: [1, 1.8],
    lotSheet: [1.05, 2],
  },
  'sheet.online_platform': {
    oShOnce: [0.5, 5],
    oShBendOnce: [0.1, 1.2],
    oShEach: [0.2, 2.5],
    oShBend: [0.05, 0.6],
    oFinOnce: [0.5, 4],
    oAnodC: [80, 240],
    oMark: [4, 9],
  },
  'mill.factory': { prog: [0.5, 3], setupH: [0.25, 1], mill: [80, 300], bench: [3, 15], load: [1, 10], mrr: [40, 130], sfr: [30, 140] },
  'mill.online_platform': { oMOnce: [0.5, 8], oMEach: [3, 16], oMArea: [0.005, 0.05], oMVol: [0.03, 0.5] },
  'turn.factory': { lathe: [50, 300] },
  'turn.online_platform': { oTOnce: [3, 30] },
  'print.factory': { pX: [1, 14], pOnce: [50, 300], pHand: [3, 120] },
  'vcast.factory': { vcMaster: [400, 2400], vcMold: [700, 2700], vcPart: [30, 230] },
  'mold.any': { imTool: [1500, 8000], imPart: [0.6, 4] },
};
export function fit(key, rows, T = TASKS[key]) {
  const ids = Object.keys(T),
    v = Object.fromEntries(ids.map((k) => [k, Math.min(T[k][1], Math.max(T[k][0], valueOf(k)))])),
    start = { ...v },
    parts = rows.map((o) => {
      return { p: ready(o), o };
    });
  const host = (r) => (r.source ? new URL(r.source).host : 'none'),
    w = {};
  for (const r of rows) {
    w[host(r)] ??= {};
    w[host(r)][r.group] = (w[host(r)][r.group] || 0) + 1;
  } // every website weighs the same, and every part of a website
  const loss = (q) => {
    const r = (id) => (id in q ? q[id] : /^x[A-Z]/.test(id) ? 1 : valueOf(id));
    let s = 0;
    for (const { p, o } of parts) {
      const e = Math.abs(Math.log(partCost(p, o.pieces, r).total / o.pieces / o.mid));
      s += (e < 0.2 ? (e * e) / 0.4 : e - 0.1) / w[host(o)][o.group] / Object.keys(w[host(o)]).length;
    }
    return s / Object.keys(w).length + 0.01 * ids.reduce((a, k) => a + Math.log(q[k] / start[k]) ** 2, 0);
  };
  let best = loss(v),
    step = 0.4;
  while (step > 0.005) {
    let moved = false;
    for (const k of ids)
      for (const d of [1 + step, 1 / (1 + step)]) {
        const t = { ...v, [k]: Math.min(T[k][1], Math.max(T[k][0], v[k] * d)) },
          l = loss(t);
        if (l < best - 1e-7) {
          best = l;
          v[k] = t[k];
          moved = true;
        }
      }
    if (!moved) step /= 2;
  }
  return v;
}
const ratio = (rows, q) =>
  rows.map((o) => {
    return partCost(ready(o), o.pieces, (id) => (id in q ? q[id] : /^x[A-Z]/.test(id) ? 1 : valueOf(id))).total / o.pieces / o.mid;
  });
if (process.argv[1]?.endsWith('fit.mjs'))
  for (const key of Object.keys(TASKS)) {
    if (process.argv[2] && process.argv[2] !== key) continue;
    const [process_, seller] = key.split('.'),
      all = PUBLISHED.filter((o) => o.process === process_ && o.seller === seller),
      used = all.filter((o) => o.used),
      rest = all.filter((o) => !o.used),
      v = fit(key, used),
      say = (q) =>
        q.length
          ? `typical ${typical(q)}  middle ${middle(q).toFixed(2)}  ${Math.min(...q).toFixed(2)} to ${Math.max(...q).toFixed(2)}  n ${q.length}`
          : 'none';
    console.log(
      `\n${key}\n  fitted  `,
      Object.fromEntries(Object.entries(v).map(([k, x]) => [k, +x.toPrecision(3)])),
      '\n  now  used',
      say(ratio(used, {})),
      '\n  now  rest',
      say(ratio(rest, {})),
      '\n  fit  used',
      say(ratio(used, v)),
      '\n  fit  rest',
      say(ratio(rest, v)),
    );
    // one part left out at a time, fitted on all others
    const groups = [...new Set(all.map((o) => o.group))];
    if (groups.length > 2) {
      const l = groups.flatMap((g) => {
        const q = fit(
          key,
          all.filter((o) => o.group !== g),
        );
        return all.filter((o) => o.group === g).map((o, i) => [o, ratio([o], q)[0]]);
      });
      console.log('  each part left out once:', say(l.map((x) => x[1])));
      if (process.argv[2]) for (const [o, x] of l) console.log('   ', o.id.padEnd(22), x.toFixed(2), o.part, o.used ? '' : '(not used)');
    }
  }
