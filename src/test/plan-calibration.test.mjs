// The planner against real projects with published dates. The test fails when a change of a duration moves a project that was not used as a source. Run: node test/plan-calibration.test.mjs
import assert from 'node:assert';
import { calibratePlan } from '../plan-calibration.mjs';
const T = calibratePlan(1),
  L = calibratePlan(2);
for (const [i, r] of T.entries())
  console.log(
    r.id.padEnd(18),
    'real',
    String(r.real_days).padStart(4),
    ' typical',
    String(r.planned_days).padStart(4),
    ' long',
    String(L[i].planned_days).padStart(4),
    ' normal times',
    String(r.planned_days_without_cosmetic_route).padStart(4),
    r.in_sample ? ' same log as the durations' : ' independent',
  );
const x = (id) => T.find((r) => r.id === id),
  cos = T.filter((r) => r.id.startsWith('cosmetic'));
for (const id of ['boards_112', 'lamp_500']) assert.ok(Math.abs(x(id).difference) / x(id).real_days < 0.3, id);
assert.ok(
  cos.every((r) => r.planned_days_without_cosmetic_route < r.real_days / 4),
  'normal times are far too short for cosmetic parts',
);
assert.ok(cos.every((r) => r.in_sample));
assert.ok(T.every((r) => /^https:/.test(r.url)));
console.log('plan calibration ok');
