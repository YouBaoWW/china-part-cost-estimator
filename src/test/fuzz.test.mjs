// Valid requests with one to three random faults. No function may break, and a wrong request must never look like a result with broken words.
import { runFull, view } from '../api.mjs';
import { page } from '../people.mjs';
import { CALLS } from './pages.test.mjs';
let s = 7;
const rnd = () => (s = (s * 1103515245 + 12345) % 2147483648) / 2147483648,
  pick = (a) => a[Math.floor(rnd() * a.length)],
  env = {
    today: () => '2026-12-24',
    readFile: async () => {
      throw new Error('no file');
    },
  };
const paths = (o, p = []) => (o && typeof o === 'object' ? Object.entries(o).flatMap(([k, v]) => [[...p, k], ...paths(v, [...p, k])]) : []),
  JUNK = [null, '', 'abc', 0, -5, 1e9, 3.7, true, [], {}, [null], '2026-13-40', 'L1', 'S1', { v: 3 }, [[1]], 'ok'];
const N = +(process.argv[2] || 4000);
let inner = 0,
  okN = 0,
  errN = 0,
  broken = 0;
const seen = new Set();
for (let i = 0; i < N; i++) {
  const [n, q0] = pick(CALLS),
    q = structuredClone(q0),
    what = [];
  for (let k = 0; k <= Math.floor(rnd() * 3); k++) {
    const all = paths(q);
    if (!all.length) break;
    const p = pick(all),
      last = p.at(-1),
      o = p.slice(0, -1).reduce((x, y) => x?.[y], q);
    if (!o || typeof o !== 'object') continue;
    if (rnd() < 0.3) {
      Array.isArray(o) ? o.splice(+last, 1) : delete o[last];
      what.push('-' + p.join('/'));
    } else {
      const v = structuredClone(pick(JUNK));
      o[last] = v;
      what.push(p.join('/') + '=' + JSON.stringify(v));
    }
  }
  let R;
  try {
    R = await runFull(n, q, env);
    if (R.status === 'ok') {
      okN++;
      for (const d of ['concise', 'detailed']) {
        const t = JSON.stringify(view(n, R, d));
        if (t.length > { concise: 4000, detailed: 20000 }[d]) {
          broken++;
          console.log('TOO LONG', n, d, t.length, what);
        }
      }
    } else errN++;
    for (const l of ['zh', 'en']) {
      const t = page(n, R, l);
      if (R.status === 'ok' && /undefined|\[object|NaN/.test(t)) {
        const m = t.match(/.{0,50}(undefined|\[object|NaN).{0,30}/)[0];
        if (!seen.has(m)) {
          seen.add(m);
          broken++;
          console.log('BROKEN PAGE', n, what, m);
        }
      }
    }
  } catch (e) {
    R = { errors: [{ code: 'INTERNAL', detail: { en: 'page or view: ' + e.stack.split('\n').slice(0, 3).join(' ') } }] };
  }
  if (R.errors?.some((e) => e.code === 'INTERNAL')) {
    inner++;
    const m = n + ' ' + R.errors[0].detail.en;
    if (!seen.has(m)) {
      seen.add(m);
      console.log('INTERNAL', m, what);
    }
  }
}
console.log({ N, ok: okN, errors: errN, inner, broken });
console.log(inner || broken ? 'WRONG' : 'ALL PASS');
process.exitCode = inner || broken ? 1 : 0;
