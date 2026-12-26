// Every field of every result is described in result-schema.mjs, with the right type. Runs on the page cases and on files.
import { FUNCTIONS, runFull, view, resultSchemaOf, readProject, Checker } from '../api.mjs';
import { mapResult, mapView } from '../decision-view.mjs';
import { nodeEnv } from '../env-node.mjs';
import { CALLS } from './pages.test.mjs';
import { EXAMPLE } from '../map-model.mjs';
let bad = 0;
const base = nodeEnv(new URL('./drawings/', import.meta.url).pathname.replace(/^\/(\w:)/, '$1').replace(/%([0-9A-F]{2})/gi, '%$1')),
  env = {
    ...nodeEnv(decodeURIComponent(new URL('./drawings/', import.meta.url).pathname).replace(/^\/(\w:)/, '$1')),
    today: () => '2026-12-24',
  },
  ty = (v) => (v === null ? 'null' : Array.isArray(v) ? 'array' : typeof v);
void base;
const seen = {},
  test = (name, R, how) => {
    const S = resultSchemaOf(name);
    const go = (o, s, at) => {
      for (const [k, v] of Object.entries(o)) {
        if (v === undefined) continue;
        const d = s.properties?.[k];
        (seen[name] ||= new Set()).add(at + k);
        if (!d) {
          bad++;
          console.log('NOT DESCRIBED', name, at + k, how);
          continue;
        }
        const t = [].concat(d.type);
        if (!t.includes(ty(v))) {
          bad++;
          console.log('WRONG TYPE', name, at + k, ty(v), 'described as', t.join('|'), how);
        }
      }
    };
    go(R, S, '');
    if (R.answer) go(R.answer, S.properties.answer, 'answer.');
  };
const more = [
  ...CALLS,
  ...['tray-1.5mm.step', 'panel-mm.dxf', 'cnc-block.step', 'open-contour.dxf'].map((f) => ['read_part_file', { file: f }]),
  ['list_assumptions', { tool: 'cost' }],
  ['list_assumptions', { tool: 'schedule' }],
  [
    'estimate_cost',
    { parts: [{ file: 'tray-1.5mm.step', material: '5052' }], quantities: [50, 100], destination: 'US', freight: { mode: 'sea_lcl' } },
  ],
];
for (const [n, q] of more) {
  const R = await runFull(n, q, env);
  for (const d of ['concise', 'detailed']) test(n, view(n, R, d), JSON.stringify(q).slice(0, 80));
  if (R.errors?.some((e) => e.code === 'INTERNAL')) {
    bad++;
    console.log('INTERNAL', n, R.errors[0].detail.en);
  }
}
for (const n of Object.keys(FUNCTIONS))
  if (!seen[n]) {
    bad++;
    console.log('NOT RUN', n);
  }
// The decision map has no function: its page makes the result from the record.
const M = mapResult(await readProject(EXAMPLE.en, new Checker(), env), '2026-12-24'),
  D = M.decisions;
for (const d of ['concise', 'detailed'])
  if (JSON.stringify(mapView(M, d)).length > { concise: 4000, detailed: 20000 }[d]) {
    bad++;
    console.log('MAP TOO LONG', d);
  }
if (!(D.settled.length === 1 && D.not_settled.length === 3 && D.conflicts.length === 1 && D.conflicts[0].missing_numbers[0] === 12)) {
  bad++;
  console.log('DECISIONS', JSON.stringify(D));
}
console.log(bad ? bad + ' WRONG' : 'ALL PASS');
process.exitCode = bad ? 1 : 0;
