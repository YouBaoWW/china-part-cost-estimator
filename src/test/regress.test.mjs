// Fixed cases with the numbers of the first and the second version beside the present ones, for both sellers. A change of a rate or a duration shows here first. Run: node test/regress.test.mjs [show]
import assert from 'node:assert';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { runFull } from '../api.mjs';
import { nodeEnv } from '../env-node.mjs';
for (const g of ['document', 'window']) assert.equal(g in globalThis, false);
const env = nodeEnv(path.join(path.dirname(fileURLToPath(import.meta.url)), 'drawings')),
  mill = (n) => ({
    name: n,
    process: 'cnc_milling',
    length_mm: 80,
    width_mm: 50,
    height_mm: 20,
    volume_percent: 45,
    holes: 4,
    sides_machined: 2,
    threads: 2,
    quantity_per_product: 2,
    material: 'AL_6061',
    finish: 'anodize_clear',
  });
const tray = (q, mode, country = 'DE') => ({
  parts: [{ file: 'tray-1.5mm.step', material: 'AL_5052', finish: 'powder_coat' }],
  quantities: [q],
  destination: { country },
  freight: { mode },
});
const plate = {
  parts: [
    {
      process: 'cnc_milling',
      length_mm: 100,
      width_mm: 60,
      height_mm: 20,
      volume_percent: 48,
      holes: 8,
      sides_machined: 2,
      material: 'AL_6061',
      finish: 'anodize_clear',
    },
  ],
  quantities: [50],
  destination: { country: 'US' },
  freight: { mode: 'courier' },
};
const sheet = (q, mode) => ({
  parts: [
    {
      process: 'sheet_metal',
      flat_length_mm: 257,
      flat_width_mm: 160,
      thickness_mm: 2,
      holes: 4,
      bends: 4,
      material: 'AL_5052',
      finish: 'powder_coat',
    },
  ],
  quantities: [q],
  destination: { country: 'US' },
  freight: { mode },
});
const lamp = {
  start_date: '2027-01-04',
  needed_by: '2027-06-30',
  quantity: 50,
  prototype_rounds: 2,
  product: { sheet_metal: true, surface_finish: true, circuit_board: true, assembly: true },
  destination: 'US_EAST',
  freight_mode: 'air_freight',
};
const C = [
  // case, function, request, first version, second version, now at a factory, now on an online platform
  [
    'tray, 50, Germany, air',
    'estimate_cost',
    tray(50, 'air_freight'),
    [18.87, 15.18, 27.09],
    [18.94, 14.56, 25.38],
    [20.1, 15.29, 28.6],
    [17.83, 13.4, 25.26],
  ],
  ['tray, 10', 'estimate_cost', tray(10, 'air_freight'), [81.74], [82.28], [84.92, 63.14, 115.24], [77.72, 56.45, 105.37]],
  ['tray, 100', 'estimate_cost', tray(100, 'air_freight'), [11.2], [11.05], [12.2, 9.19, 18.79], [10.34, 7.88, 15.93]],
  [
    'two milled brackets, 2 of each, 50, US, courier',
    'estimate_cost',
    { parts: [mill('L'), mill('R')], quantities: [50], destination: { country: 'US' }, freight: { mode: 'courier' } },
    [104.86, 66.06, 150.9],
    [131.91, 79.96, 257.71],
    [121.22, 59.61, 369.38],
    [139.43, 66.65, 338.35],
  ],
  ['milled plate, 50, US, courier', 'estimate_cost', plate, [39.04], [45.9], [43.42, 23.77, 111.73], [50.95, 26.83, 118.39]],
  [
    'bent sheet bracket, 50, US, air',
    'estimate_cost',
    sheet(50, 'air_freight'),
    [27.44],
    [22.56],
    [25.09, 18.56, 38.68],
    [20.59, 15.63, 32.15],
  ],
  [
    'bent sheet bracket, 100, US, air',
    'estimate_cost',
    sheet(100, 'air_freight'),
    [17.68],
    [15.17],
    [18.27, 12.81, 30.44],
    [14.15, 10.52, 24.41],
  ],
  [
    'lamp, 2 rounds, 50, US East, air',
    'plan_schedule',
    lamp,
    ['2027-08-03', '2027-10-04', '2026-11-24', '2026-09-29'],
    ['2027-07-26', '2027-10-30', '2026-12-07', '2026-08-13'],
    ['2027-07-26', '2027-10-30', '2026-12-07', '2026-08-13'],
  ],
  [
    'lamp, courier',
    'plan_schedule',
    { ...lamp, freight_mode: 'courier' },
    ['2027-07-26', '2027-09-23'],
    ['2027-07-20', '2027-10-22'],
    ['2027-07-20', '2027-10-22', '2026-12-11', '2026-08-26'],
  ],
  [
    'lamp, supplier chosen, one round',
    'plan_schedule',
    { ...lamp, already_done: 'supplier_chosen', prototype_rounds: 1 },
    ['2027-05-03', '2027-06-21'],
    ['2027-04-19', '2027-07-05'],
    ['2027-04-19', '2027-07-05', '2027-04-02', '2026-12-29'],
  ],
];
let bad = 0;
for (const [name, f, input, v1, v2, ...now] of C)
  for (const [i, want] of now.entries()) {
    const seller = f === 'estimate_cost' ? ['factory', 'online_platform'][i] : null,
      R = await runFull(f, { ...input, ...(seller ? { seller } : {}), detail: 'detailed' }, env);
    assert.equal(R.status, 'ok', name + JSON.stringify(R.errors));
    const a = R.answer,
      got = seller
        ? [a.delivered_per_product.value, a.delivered_per_product.low, a.delivered_per_product.high].map((x) => +x.toFixed(2))
        : [a.typical.arrival, a.with_margin.arrival, a.typical.latest_start, a.with_margin.latest_start],
      ok = JSON.stringify(got) === JSON.stringify(want);
    if (!ok) bad++;
    console.log(
      ok ? 'PASS' : 'FAIL',
      name,
      seller || '',
      '| first',
      v1.join(' '),
      '| second',
      v2.join(' '),
      '| now',
      got.join(' '),
      ok ? '' : '| expected ' + want.join(' '),
    );
  }
console.log(bad ? bad + ' FAILED' : 'regression ok');
process.exitCode = bad ? 1 : 0;
