// Dates worked out by hand on a calendar, then compared with the planner. Run: node test/plan.test.mjs
import { DUR, LANES } from '../plan-data.mjs';
import { day, iso, calendar, ahead, behind, plan, shown } from '../plan-model.mjs';
import { planSchedule } from '../plan-api.mjs';
const get = (id, lv) => DUR[id][3 + lv];
let bad = 0;
const eq = (n, a, b) => {
  const ok = JSON.stringify(a) === JSON.stringify(b);
  if (!ok) bad++;
  console.log(ok ? 'PASS' : 'FAIL', n, JSON.stringify(a), ok ? '' : 'expected ' + JSON.stringify(b));
};
const c = calendar((id) => get(id, 1), 'EU'),
  D = (r) => r.map(iso),
  ends = (p) => p.tasks.map((t) => [t.id, iso(shown(t)[1])]);

/* the calendar */
eq('10 days of work from Jan 25, 2027, closed Jan 30 to Feb 14, 70% pace around it', D(ahead(c.cn, day('2027-01-25'), 10)), [
  '2027-01-25',
  '2027-02-26',
]);
const off = calendar((id) => (/^(cny|slow)(Before|After)$/.test(id) ? -99 : get(id, 1)), 'EU');
eq('same, official holiday only, Jan 31 is a working Sunday', D(ahead(off.cn, day('2027-01-25'), 10)), ['2027-01-25', '2027-02-04']);
eq('5 working days from Sep 24, 2027, Sep 26 is a working Sunday', D(ahead(c.cn, day('2027-09-24'), 5)), ['2027-09-24', '2027-09-29']);
eq('5 working days that end by Oct 10, 2027, across National Day', D(behind(c.cn, day('2027-10-10'), 5)), ['2027-09-28', '2027-10-09']);
eq('10 calendar days from Mar 23', D(ahead(c.day, day('2027-03-23'), 10)), ['2027-03-23', '2027-04-01']);
eq('4 days of work from Mar 1, 2027, half pace until Mar 20', D(ahead(calendar((id) => get(id, 2), 'US').cn, day('2027-03-01'), 4)), [
  '2027-03-01',
  '2027-03-10',
]);
for (const [k, end] of [
  ['US', '2027-11-29'],
  ['EU', '2027-11-26'],
  ['GB', '2027-11-26'],
  ['CA', '2027-11-26'],
])
  eq('3 working days from Nov 24, 2027, ' + k, iso(ahead(calendar((id) => get(id, 1), k).own, day('2027-11-24'), 3)[1]), end);
eq(
  'UK, 2 working days from Dec 24, 2027: Christmas on a weekend moves to Dec 27 and 28',
  D(ahead(calendar((id) => get(id, 1), 'GB').own, day('2027-12-24'), 2)),
  ['2027-12-24', '2027-12-29'],
);
eq(
  "the factory's own closing dates replace the usual ones",
  D(ahead(calendar((id) => get(id, 1), 'EU', [{ from: '2027-02-01', to: '2027-02-28' }]).cn, day('2027-01-29'), 2)),
  ['2027-01-29', '2027-03-01'],
);

/* one order, step by step */
const s = { start: '2027-03-01', need: '2027-04-14', stage: 3, rounds: 2, qty: 50, cnc: true, inspect: true, mode: 'air', dest: 'USW' };
let p = plan(s, get, false);
eq('approved CNC part, 50 pieces, air, start Mar 1. 70% pace until Mar 6. Air covers customs and delivery', ends(p), [
  ['payB', '2027-03-03'],
  ['make', '2027-03-16'],
  ['inspect', '2027-03-19'],
  ['payF', '2027-03-24'],
  ['freight', '2027-04-03'],
]);
eq('latest start for arrival by Wednesday Apr 14', iso(p.latest), '2027-03-11');
eq('days in hand', p.slack, 11);
// reserve: differences 1, 7, 3, 1, 2. Roots of the summed squares from the end: 2, 2.2, 3.7, 7.9, 8, rounded 2 2 4 8 8, so the steps get 0 4 2 0 2
p = plan({ ...s, start: '2027-06-14' }, get, true);
eq(
  'with margin, lengths',
  p.tasks.map((t) => t.len),
  [3, 12, 5, 3, 12],
);
eq('with margin, arrival', iso(p.finish), '2027-07-26');
{
  const a = {
    ...s,
    start: '2026-12-24',
    need: '2027-10-20',
    rounds: 2,
    pcb: true,
    cert: true,
    assy: true,
    pack: true,
    sheet: true,
    finish: true,
    batchEarly: true,
  };
  for (const id of ['payB', 'inspect', 'freight'])
    eq(
      'latest ' + id + ', nothing done or prototype approved',
      iso(plan({ ...a, stage: 0 }, get, true).by[id].ls),
      iso(plan({ ...a, stage: 3 }, get, true).by[id].ls),
    );
}
{
  const a = { ...s, start: '2027-06-14', pcb: true, cert: true, assy: true },
    x = plan(a, get, false),
    y = plan({ ...a, batchEarly: true }, get, false);
  eq('tests first', [iso(x.by.cert.es), iso(x.by.cert.ef), iso(x.by.payB.es)], ['2027-06-14', '2027-07-02', '2027-07-05']);
  eq('batch at once', iso(y.by.payB.es), '2027-06-14');
}
p = plan({ ...s, start: '2027-06-14', need: '2027-09-01', pcb: true, assy: true }, get, false);
const g = (id) => [iso(p.by[id].es), iso(p.by[id].ef), p.by[id].crit];
eq('parts 14 working days', g('parts'), ['2027-06-17', '2027-07-06', true]);
eq('bare boards beside them', g('boards'), ['2027-06-17', '2027-06-23', false]);
eq('board assembly after both', g('pcba'), ['2027-07-07', '2027-07-16', true]);
eq('metal parts wait', g('make'), ['2027-06-17', '2027-06-28', false]);
eq('assembly', g('assy'), ['2027-07-19', '2027-07-23', true]);

/* the four corrected errors */
const steps = (dest, mode) =>
  plan({ ...s, dest, mode }, get, false)
    .tasks.map((t) => t.id)
    .slice(4);
eq('1. air and courier cover customs and delivery', [steps('USE', 'air'), steps('DE', 'courier')], [['freight'], ['freight']]);
eq(
  '1. US and EU sea covers customs, not delivery',
  [steps('USE', 'sea'), steps('DE', 'sea')],
  [
    ['freight', 'inland'],
    ['freight', 'inland'],
  ],
);
eq('1. rail to the EU covers the train only', steps('DE', 'rail'), ['papers', 'freight', 'customs', 'inland']);
eq(
  '2. the batch time counts pieces: 50 products with 1, 2 and 4 of a part',
  [1, 2, 4].map((per) => plan({ ...s, per }, get, false).by.make.alt[0][0]),
  ['make100', 'make100', 'make500'],
);
eq('2. up to 50 sheet metal pieces', plan({ ...s, cnc: false, sheet: true }, get, false).by.make.alt[0][0], 'makeSheet');
{
  const q = plan(
      {
        start: '2027-01-04',
        need: '2027-06-30',
        stage: 0,
        rounds: 2,
        qty: 50,
        sheet: true,
        finish: true,
        pcb: true,
        longParts: false,
        assy: true,
        dest: 'USE',
        mode: 'courier',
      },
      get,
      true,
    ),
    hit = [];
  for (const t of q.tasks) if (t.dispatch) for (const d of [t.es, t.ls]) if (q.cal.shut.has(d)) hit.push([t.id, iso(d)]);
  eq('3. no prototype leaves while the factory is closed', hit, []);
  const w = plan({ ...s, stage: 2, rounds: 1, start: '2027-01-12', need: '2027-06-30' }, get, false);
  eq(
    '3. finished on the last day before the closing, sent after it',
    [iso(w.by.build1.ef), iso(w.by.sample1.es)],
    ['2027-01-29', '2027-02-15'],
  );
}
{
  const q = plan({ ...s, dest: 'DE', mode: 'rail' }, get, false),
    z = q.by.customs;
  eq(
    '4. a step of 0 days ends on the day it starts',
    [z.len, shown(z)[0] === shown(z)[1], shown(z)[0] === q.by.freight.ef],
    [0, true, true],
  );
}

/* reported dates, by hand on the 2027 calendar: Qingming Apr 3 to 5, Labor Day May 1 to 5, working Saturday May 8 */
const D1 = {
  start_date: '2027-03-01',
  needed_by: '2027-06-30',
  quantity: 50,
  pieces_per_product: 2,
  prototype_rounds: 1,
  already_done: 'supplier_chosen',
  product: { cnc_parts: true, surface_finish: true, inspection: true },
  destination: 'US_WEST',
  freight_mode: 'courier',
};
const run = (x) => planSchedule({ ...D1, ...x }),
  end = (R, side = 'typical') => R.steps.map((t) => t[side].end?.slice(5) ?? null);
eq('D1', end(run({})), ['03-03', '03-08', '03-24', '03-28', '04-09', '04-14', '04-26', '05-08', '05-12', '05-17', '05-21']);
const d2 = run({ actual_dates: { build1: '2027-04-02' } });
eq('D2 prototype finished Apr 2', end(d2).slice(2), ['04-02', '04-06', '04-20', '04-23', '05-08', '05-18', '05-21', '05-26', '05-30']);
eq(
  'D2 against the first plan',
  [d2.compared_with_first_plan.first_plan_typical, d2.compared_with_first_plan.days_moved_typical, d2.compared_with_first_plan.moved_by],
  ['2027-05-21', 9, 'build1'],
);
eq('D3 200 of each part', end(run({ pieces_per_product: 4 })).slice(6), ['05-08', '05-18', '05-21', '05-26', '05-30']);
{
  const R = run({ actual_dates: { test1: '2027-04-13' }, prototype_decision: 'pending' }),
    b = R.steps.find((x) => x.id === 'payB');
  eq(
    'D4 no decision, no deposit date',
    [b.typical.end, b.waits_for, R.questions[0].to, R.steps.find((x) => x.id === 'make').only_if],
    [null, 'prototype_decision', 'buyer', 'prototype_decision'],
  );
}
{
  const R = run({ promised_dates: { make: { date: '2027-05-03', source: 'email of 2027-04-20' } } }),
    m = R.steps.find((x) => x.id === 'make');
  eq(
    'D5 promise by the supplier',
    [m.typical.end, m.date_used, m.estimated_end, m.date_source.promised, end(R).slice(7)],
    ['2027-05-03', 'promised', '2027-04-26', 'email of 2027-04-20', ['05-13', '05-18', '05-21', '05-25']],
  );
}
// the same five cases with the durations of the first version, against the dates in the specification. Its last step, customs, is part of the courier time now.
const O = { duration_overrides: { dfm: 5, sample: 4, make100: 7, make500: 15, courier: 5 } };
eq('D1, first durations', end(run(O)), ['03-05', '03-10', '03-26', '03-30', '04-13', '04-16', '04-27', '05-10', '05-13', '05-18', '05-23']);
eq('D2, first durations', end(run({ ...O, actual_dates: { build1: '2027-04-02' } })).slice(3), [
  '04-06',
  '04-20',
  '04-23',
  '05-07',
  '05-17',
  '05-20',
  '05-25',
  '05-30',
]);
eq('D3, first durations: June 7 with 3 days of customs, June 2 without', end(run({ ...O, pieces_per_product: 4 })).at(-1), '06-02');

/* properties */
let n = 0,
  k2 = 0;
for (let k = 0; k < 900; k++)
  for (const mg of [false, true]) {
    const dest = Object.keys(LANES)[k % 9],
      modes = Object.keys(LANES[dest]),
      a = {
        ...s,
        start: iso(day('2026-12-24') + k),
        need: '2027-12-01',
        stage: k % 3 ? 0 : 2,
        pcb: true,
        assy: true,
        pack: true,
        finish: true,
        sheet: true,
        mold: k % 2,
        cosmetic: k % 11 === 0,
        cert: true,
        batchEarly: k % 5 < 2,
        radio: 'module',
        battery: 'new',
        rounds: k % 4,
        dest,
        mode: modes[k % modes.length],
      },
      q = plan(a, get, mg),
      r = plan({ ...a, need: iso(q.finish) }, get, mg);
    if (r.latest < q.start || r.slack !== 0) n++;
    const t = plan({ ...a, start: iso(r.latest) }, get, mg);
    if (t.finish > q.finish) n++;
    for (const x of [q, r])
      for (const z of x.tasks) if ((z.dispatch && (x.cal.closed(z.es) || x.cal.closed(z.ls))) || shown(z)[1] < shown(z)[0]) k2++;
  }
eq('1,800 plans: the latest start still meets the date', n, 0);
eq('no goods leave on a closed day, no step ends before it starts', k2, 0);
console.log(bad ? bad + ' FAILED' : 'ALL PASS');
process.exitCode = bad ? 1 : 0;
