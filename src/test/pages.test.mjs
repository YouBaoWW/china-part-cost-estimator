// Costs and dates, with and without a project record: sizes of the result, one page in each language with the answer first, and no broken words.
import { run, runFull, view, FUNCTIONS } from '../api.mjs';
import { page } from '../people.mjs';
import { enclosure, bracket } from './cases.mjs';
import { PROJECTS } from '../example-projects.mjs';
import { nodeEnv } from '../env-node.mjs';
const DRAWINGS = decodeURIComponent(new URL('./drawings/', import.meta.url).pathname).replace(/^\/(\w:)/, '$1'),
  files = nodeEnv(DRAWINGS),
  env = { ...files, today: () => '2026-12-24', readFile: (p) => files.readFile(p === 'enclosure.step' ? 'tray-1.5mm.step' : p) },
  show = process.argv[2];
let bad = 0;
const no = (n, x) => {
  bad++;
  console.log('WRONG', n, x);
};
export const CALLS = [
  [
    'plan_schedule',
    { project: enclosure(), needed_by: '2027-06-30', prototype_rounds: 1, already_done: 'nothing', freight_mode: 'courier' },
  ],
  ['estimate_cost', { project: enclosure(), freight: { mode: 'courier' } }],
  ['estimate_cost', { project: bracket() }],
  ['plan_schedule', { project: bracket(), prototype_rounds: 1 }],
  ...PROJECTS.flatMap((x) => x.steps.filter((s) => !s[2]?.fails).map(([n, q]) => [n, { ...q, project: x.record }])),
  ['estimate_cost', FUNCTIONS.estimate_cost.example],
  ['plan_schedule', FUNCTIONS.plan_schedule.example],
  ['plan_schedule', { count_working_days: { first_day: '2027-01-18', days: 25 } }],
];
for (const [n, q] of CALLS) {
  const R = await runFull(n, q, env);
  if (R.status !== 'ok') {
    no(n, JSON.stringify(R.errors));
    continue;
  }
  for (const [d, lim] of [
    ['concise', 4000],
    ['detailed', 20000],
  ]) {
    const s = JSON.stringify(view(n, R, d));
    if (s.length > lim) no(`${n} ${d}`, s.length);
    if (/undefined|\[object|NaN/.test(s)) no(`${n} ${d}`, 'broken word');
  }
  for (const k of [
    'schema',
    'tool_version',
    'data_date',
    'inputs_used',
    'assumptions',
    'warnings',
    'not_included',
    'questions',
    'next_step',
  ])
    if (!(k in R)) no(n, 'no ' + k);
  if (FUNCTIONS[n].result !== R.schema) no(n, R.schema);
  for (const l of ['zh', 'en']) {
    const t = page(n, R, l),
      lines = t.trim().split('\n').length;
    if (show === n || show === 'all') console.log(`\n===== ${n} ${l}\n${t}`);
    if (!t.startsWith('**')) no(`${n} ${l}`, 'answer is not first');
    if (lines > 62) no(`${n} ${l}`, lines + ' lines');
    if (/undefined|\[object|NaN|\bnull\b/.test(t))
      no(`${n} ${l}`, (t.match(/.{40}(undefined|\[object|NaN|\bnull\b).{20}/) || ['broken'])[0]);
    if (/—/.test(t)) no(`${n} ${l}`, 'long dash');
    {
      const w = t.replace(/https?\S+|`[^`]*`/g, '').match(/(?<![\w/.])[a-z]+(?:_[a-z0-9]+)+/);
      if (w) no(`${n} ${l}`, 'field name ' + w[0]);
      const a =
        l === 'zh' &&
        t
          .split('\n')
          .find((x) => x.includes('按默认算的'))
          ?.match(/(?:：|；)([A-Za-z_]+)：/);
      if (a) no(`${n} ${l}`, 'field without a Chinese name ' + a[1]);
    }
    if (l === 'en' && /\b\w+n't\b|\b(it|that|there)'s\b/i.test(t)) no(`${n} ${l}`, 'contraction');
    if (l === 'zh' && /你/.test(t)) no(`${n} ${l}`, '你');
  }
}
void run;
console.log(bad ? bad + ' WRONG' : 'ALL PASS');
process.exitCode = bad ? 1 : 0;
