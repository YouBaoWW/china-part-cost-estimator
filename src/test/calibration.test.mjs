// The model against published prices, for each process and seller. "used": the price set the rates. "unseen": it did not. Run: node test/calibration.test.mjs
import assert from 'node:assert';
import { calibrate, PUBLISHED } from '../cost-calibration.mjs';
const { rows, by } = calibrate();
assert.ok(PUBLISHED.every((p) => p.source === null || /^https:/.test(p.source)));
for (const r of rows)
  console.log(
    r.id.padEnd(16),
    String(r.pieces).padStart(5),
    'pcs  published',
    String(r.mid).padStart(8),
    ' model',
    String(r.model).padStart(8),
    ` ${r.model_low} to ${r.model_high}`.padEnd(20),
    `ratio ${r.ratio.toFixed(2)}${r.used ? '' : '  unseen'}${r.inside ? '' : '  outside the range'}`,
  );
for (const [k, v] of Object.entries(by))
  console.log(
    k.padEnd(22),
    `all ${v.n}: ${v.typical_error}, ${v.inside_range} inside. used ${v.used.n}: ${v.used.typical_error}. unseen ${v.unseen.n}: ${v.unseen.typical_error}, ${v.unseen.inside_range} inside`,
  );
// Sheet metal of both sellers must stay below 1.5 times on prices that did not set the rates, and every process must hold 8 of 10 prices in its range.
for (const k of ['sheet.factory', 'sheet.online_platform', 'print.online_platform'])
  assert.ok(by[k].unseen.n >= 3 && by[k].unseen.typical_error < 1.5, k + ' ' + by[k].unseen.typical_error);
for (const [k, v] of Object.entries(by)) assert.ok(v.inside_range >= 0.8 * v.n && v.unseen.inside_range >= 0.8 * v.unseen.n, k + ' range');
const all = rows.filter((r) => !r.used);
console.log('unseen in all', all.length, 'inside', all.filter((r) => r.inside).length);
assert.ok(rows.length >= 119 - 3, String(rows.length));
console.log('calibration ok');
