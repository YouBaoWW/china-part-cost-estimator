// Wrong inputs must be errors, never a price or a date. Run: node test/wrong.test.mjs
import assert from 'node:assert';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { runFull, exitCode } from '../api.mjs';
import { nodeEnv } from '../env-node.mjs';
const env = nodeEnv(path.join(path.dirname(fileURLToPath(import.meta.url)), 'drawings'));
const C = (o = {}, p = {}) => ({
  parts: [{ file: 'tray-1.5mm.step', material: 'AL_5052', finish: 'powder_coat', ...p }],
  quantities: [50],
  destination: { country: 'DE' },
  freight: { mode: 'air_freight' },
  ...o,
});
const P = (o = {}, p = {}) => ({
  start_date: '2027-01-04',
  needed_by: '2027-06-30',
  quantity: 50,
  product: { sheet_metal: true, ...p },
  destination: 'US_EAST',
  freight_mode: 'air_freight',
  ...o,
});
const form = (o) => C({ parts: [{ process: 'cnc_milling', material: 'AL_6061', length_mm: 80, width_mm: 50, height_mm: 20, ...o }] });
const bad = [
  ['mode plane', 'estimate_cost', C({ freight: { mode: 'plane' } }), 'UNKNOWN_VALUE', '/freight/mode', 'air_freight'],
  ['mode air', 'estimate_cost', C({ freight: { mode: 'air' } }), 'AMBIGUOUS_VALUE', '/freight/mode'],
  ['process laser', 'estimate_cost', C({}, { process: 'laser' }), 'UNKNOWN_VALUE', '/parts/0/process', 'sheet_metal'],
  ['no parts', 'estimate_cost', C({ parts: [] }), 'NO_PARTS', '/parts'],
  ['parts left out', 'estimate_cost', (({ parts, ...o }) => o)(C()), 'NO_PARTS', '/parts'],
  ['class PARTS2', 'estimate_cost', C({ customs: { class: 'PARTSX' } }), 'UNKNOWN_VALUE', '/customs/class'],
  [
    'anodize on stainless',
    'estimate_cost',
    C({}, { material: 'SS_304', finish: 'anodize_clear' }),
    'INCOMPATIBLE_VALUES',
    '/parts/0/finish',
  ],
  ['anodize alone', 'estimate_cost', C({}, { finish: 'anodize' }), 'AMBIGUOUS_VALUE', '/parts/0/finish'],
  ['material aluminum', 'estimate_cost', C({}, { material: 'aluminum' }), 'AMBIGUOUS_VALUE', '/parts/0/material'],
  ['material wood', 'estimate_cost', C({}, { material: 'unobtainium' }), 'UNKNOWN_VALUE', '/parts/0/material'],
  ['quantity 0', 'estimate_cost', C({ quantities: [0] }), 'OUT_OF_RANGE', '/quantities/0'],
  ['quantity a million', 'estimate_cost', C({ quantities: [1000000] }), 'OUT_OF_RANGE', '/quantities/0'],
  ['quantity 2.5', 'estimate_cost', C({ quantities: [2.5] }), 'OUT_OF_RANGE', '/quantities/0'],
  ['quantity text', 'estimate_cost', C({ quantities: ['fifty'] }), 'WRONG_TYPE', '/quantities/0'],
  ['quantity negative', 'estimate_cost', C({ quantities: [-5] }), 'OUT_OF_RANGE', '/quantities/0'],
  ['Norway without duty', 'estimate_cost', C({ destination: { country: 'NO' } }), 'MISSING_FIELD', '/customs/duty_rate_percent'],
  ['country Mars', 'estimate_cost', C({ destination: { country: 'Mars' } }), 'UNKNOWN_VALUE', '/destination/country'],
  ['no destination', 'estimate_cost', (({ destination, ...o }) => o)(C()), 'MISSING_FIELD', '/destination'],
  ['no freight', 'estimate_cost', (({ freight, ...o }) => o)(C()), 'MISSING_FIELD', '/freight'],
  ['field qty_x', 'estimate_cost', C({ quantitty: [5] }), 'UNKNOWN_FIELD', '/quantitty', 'quantities'],
  ['missing file', 'estimate_cost', C({}, { file: 'nothing.step' }), 'FILE_NOT_FOUND', '/parts/0/file'],
  ['PDF', 'estimate_cost', C({}, { file: 'drawing.pdf' }), 'FILE_UNREADABLE', '/parts/0/file'],
  ['rate id', 'estimate_cost', C({ rate_overrides: { airfix: 3 } }), 'UNKNOWN_FIELD', '/rate_overrides/airfix', 'airFix'],
  ['size 0', 'estimate_cost', form({ height_mm: 0 }), 'OUT_OF_RANGE', '/parts/0/height_mm'],
  ['size left out', 'estimate_cost', form({ height_mm: undefined }), 'MISSING_FIELD', '/parts/0/height_mm'],
  ['bends on a milled part', 'estimate_cost', form({ bends: 2 }), 'INCOMPATIBLE_VALUES', '/parts/0/bends'],
  ['not a request', 'estimate_cost', [], 'WRONG_TYPE', '/'],
  ['sheetMetl', 'plan_schedule', P({ product: { sheetMetl: true } }), 'UNKNOWN_FIELD', '/product/sheetMetl', 'sheet_metal'],
  ['date 01/04/2027', 'plan_schedule', P({ start_date: '01/04/2027' }), 'INVALID_DATE', '/start_date'],
  ['30 February', 'plan_schedule', P({ needed_by: '2027-02-30' }), 'INVALID_DATE', '/needed_by'],
  ['year 2030', 'plan_schedule', P({ needed_by: '2030-03-01' }), 'NO_HOLIDAY_DATA', '/needed_by'],
  ['start 2031', 'plan_schedule', P({ start_date: '2031-01-01', needed_by: '2031-06-01' }), 'NO_HOLIDAY_DATA', '/start_date'],
  ['runs into 2030', 'plan_schedule', P({ start_date: '2029-09-01', needed_by: '2029-12-30' }), 'NO_HOLIDAY_DATA', '/start_date'],
  ['needed before start', 'plan_schedule', P({ needed_by: '2027-01-01' }), 'INCOMPATIBLE_VALUES', '/needed_by'],
  ['rail to the US', 'plan_schedule', P({ freight_mode: 'rail' }), 'INCOMPATIBLE_VALUES', '/freight_mode'],
  ['nothing is made', 'plan_schedule', P({ product: { assembly: true } }), 'NO_PARTS', '/product'],
  ['US alone', 'plan_schedule', P({ destination: 'US' }), 'AMBIGUOUS_VALUE', '/destination'],
  [
    'finish without metal',
    'plan_schedule',
    P({ product: { circuit_board: true, surface_finish: true } }),
    'INCOMPATIBLE_VALUES',
    '/product/surface_finish',
  ],
  ['flag as text', 'plan_schedule', P({}, { assembly: 'yes' }), 'WRONG_TYPE', '/product/assembly'],
  ['no such function', 'estimate', C(), 'UNKNOWN_VALUE', '/function', 'estimate_cost'],
];
for (const [name, fn, req, code, pointer, mean] of bad) {
  const R = await runFull(fn, JSON.parse(JSON.stringify(req)), env),
    e = R.errors?.find((x) => x.code === code && x.pointer === pointer);
  assert.ok(R.status === 'error' && e, `${name}: ${JSON.stringify(R.errors || R.answer).slice(0, 400)}`);
  if (mean) assert.equal(e.did_you_mean, mean, name);
  assert.ok(e.detail.en && e.detail.zh, name);
  assert.ok(!('answer' in R), name);
  assert.ok(exitCode(R) >= 2, name);
}
// every error comes at once
const many = await runFull(
  'estimate_cost',
  C({ freight: { mode: 'plane' }, quantities: [0], customs: { class: 'x9' } }, { process: 'laser' }),
  env,
);
assert.deepEqual(many.errors.map((e) => e.pointer).sort(), ['/customs/class', '/freight/mode', '/parts/0/process', '/quantities/0']);
// common names are understood, and the change is reported
const soft = await runFull(
  'estimate_cost',
  C(
    { destination: { country: 'Germany' }, quantity: 50, quantities: undefined, freight: { mode: 'air freight' } },
    { material: '5052', finish: 'powder coat' },
  ),
  env,
);
assert.equal(soft.answer.seller, 'not_stated');
assert.ok(soft.answer.factory.delivered_per_product.value > 0 && soft.answer.online_platform.delivered_per_product.value > 0);
assert.deepEqual(
  soft.corrections.map((c) => c.to).sort(),
  ['AL_5052', 'DE', 'air_freight', 'powder_coat', 'quantities', [50]]
    .map(String)
    .sort()
    .map((x) => (x === '50' ? [50] : x)),
);
// a field that is left out is listed, never silent
const less = await runFull('plan_schedule', P(), env);
assert.ok(less.assumptions.find((a) => a.pointer === '/product').fields.includes('electronics_not_in_stock'));
assert.ok(less.assumptions.some((a) => a.pointer === '/prototype_rounds' && a.value === 2));
console.log(`${bad.length} wrong inputs give errors, all at once, with pointers. Defaults and changed words are reported.`);
