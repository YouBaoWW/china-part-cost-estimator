// Flat drawings with lengths and areas worked out by hand. Run: node test/dxf.test.mjs
import fs from 'node:fs';
import assert from 'node:assert';
import { parseDXF, partsFromDXF, guessUnit } from '../geo-flat.mjs';
const rd = (f) => fs.readFileSync(new URL('./drawings/' + f, import.meta.url), 'utf8');
const PI = Math.PI,
  near = (a, b, t = 1e-3) => assert(Math.abs(a - b) < t, a + ' vs ' + b);
const run = (f, o = {}) => {
  const d = parseDXF(rd(f));
  return partsFromDXF(d, { scale: d.unitScale || guessUnit(d).scale, ...o });
};
{
  const r = run('panel-mm.dxf'),
    p = r.parts[0];
  assert.equal(r.parts.length, 1);
  near(p.cut, 600 + 4 * 8 * PI + 40 + 10 * PI);
  near(p.area, 20000 - 4 * 16 * PI - (200 + 25 * PI), 0.3);
  assert.equal(p.holes, 4);
  assert.equal(p.pierces, 6);
  assert.equal(p.bends.length, 1);
  near(p.holeToBend, 5);
  near(p.flange, 40);
  console.log('panel ok', p.cut, p.area, p.blank);
}
{
  const r = run('plate-nounits.dxf'),
    p = r.parts[0];
  near(p.cut, (12 + PI * 0.25) * 25.4);
  near(p.blank[0], 101.6);
  near(p.minHole, 6.35);
  console.log('inch ok');
}
{
  const r = run('open-contour.dxf');
  assert.equal(r.parts.length, 0);
  assert(r.issues.some((i) => i.code === 'open-outline' && Math.abs(i.mm - 3) < 1e-6));
  const q = run('open-contour.dxf', { closeGaps: 3 });
  assert.equal(q.parts.length, 1);
  assert.equal(q.parts[0].holes, 1);
  near(q.parts[0].cut, 297 + 10 * PI, 3.1);
  console.log('open ok', q.parts[0].cut);
}
{
  const r = run('duplicate-lines.dxf');
  assert.equal(r.parts.length, 1);
  near(r.parts[0].cut, 300 + 10 * PI);
  assert.equal(r.parts[0].holes, 1);
  assert.equal(r.issues[0].n, 5);
  console.log('dup ok');
}
{
  const p = run('small-holes.dxf').parts[0];
  near(p.minHole, 1);
  near(p.holeToBend, -1);
  console.log('small ok');
}
for (const f of ['garbage.dxf', 'empty.dxf']) assert.throws(() => run(f));
console.log('bad files ok');
