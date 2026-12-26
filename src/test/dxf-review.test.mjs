// Drawings that misled the first version, and freight sizes. All values worked out by hand. Run: node test/dxf-review.test.mjs
import assert from 'node:assert';
import { parseDXF, partsFromDXF, foldedBox, assumedBox } from '../geo-flat.mjs';
const near = (a, b, t = 1e-3) => assert(Math.abs(a - b) < t, a + ' vs ' + b),
  PI = Math.PI;
const line = (a, b, c, d, l = '0') => `0\nLINE\n8\n${l}\n10\n${a}\n20\n${b}\n11\n${c}\n21\n${d}\n`,
  circ = (x, y, r) => `0\nCIRCLE\n8\n0\n10\n${x}\n20\n${y}\n40\n${r}\n`;
const rect = (x, y, w, h) => line(x, y, x + w, y) + line(x + w, y, x + w, y + h) + line(x + w, y + h, x, y + h) + line(x, y + h, x, y);
export const file = (body) => `0\nSECTION\n2\nHEADER\n9\n$INSUNITS\n70\n4\n0\nENDSEC\n0\nSECTION\n2\nENTITIES\n${body}0\nENDSEC\n0\nEOF\n`;
const run = (body, o = {}) => {
    const d = parseDXF(file(body));
    return partsFromDXF(d, { scale: 1, ...o });
  },
  has = (r, c) => r.issues.find((i) => i.code === c);

// two holes drawn as circles on one centre: one part, two holes, only the 5 mm circle is cut
{
  const r = run(rect(0, 0, 100, 60) + circ(20, 30, 2.5) + circ(20, 30, 3) + circ(80, 30, 2.5) + circ(80, 30, 3)),
    p = r.parts[0];
  assert.equal(r.parts.length, 1);
  assert.equal(p.holes, 2);
  near(p.cut, 320 + 10 * PI);
  assert.equal(has(r, 'marks').n, 2);
}
// a washer alone is a part with a hole
{
  const r = run(circ(0, 0, 5) + circ(0, 0, 2.5));
  assert.equal(r.parts.length, 1);
  near(r.parts[0].cut, 15 * PI);
  assert(!has(r, 'marks'));
}
// centre lines, and extension lines that start on the corners, do not open a closed plate
{
  const r = run(
      line(0, 0, 0, -20) +
        line(200, 0, 200, -20) +
        line(200, 120, 230, 120) +
        rect(0, 0, 200, 120) +
        line(-10, 60, 210, 60) +
        line(100, -10, 100, 130) +
        circ(50, 60, 5),
    ),
    p = r.parts[0];
  assert.equal(r.parts.length, 1);
  near(p.cut, 640 + 10 * PI);
  near(p.area, 24000 - 25 * PI, 0.05);
  assert(has(r, 'open-lines') && !has(r, 'open-outline'));
}
// a cutout with a gap of 0.5 mm is reported, and counted after closing
{
  const cut = line(20.5, 20, 40, 20) + line(40, 20, 40, 40) + line(40, 40, 20, 40) + line(20, 40, 20, 20),
    r = run(rect(0, 0, 100, 60) + cut);
  near(r.parts[0].cut, 320);
  near(has(r, 'open-cutout').mm, 0.5);
  const q = run(rect(0, 0, 100, 60) + cut, { closeGaps: 0.5 });
  assert.equal(q.parts.length, 1);
  assert.equal(q.parts[0].inners.length, 1);
  near(q.parts[0].cut, 320 + 79.5, 0.6);
}
// an outline with two gaps: the gap is stated, not the length of a side
{
  const two = line(0, 0, 100, 0) + line(100, 0.2, 100, 60) + line(100, 60, 0, 60) + line(0, 59.8, 0, 0),
    r = run(two);
  assert.equal(r.parts.length, 0);
  near(has(r, 'open-outline').mm, 0.2);
  assert.equal(run(two, { closeGaps: 0.2 }).parts.length, 1);
}
// three sides of a rectangle: no closing is offered
{
  const r = run(line(0, 0, 100, 0) + line(100, 0, 100, 60) + line(100, 60, 0, 60));
  assert.equal(has(r, 'open-outline').mm, null);
}
// a tray, 360 x 310 flat, sides of 80: 200 x 150 x 80 outside, less nothing for the bend allowance
{
  const d = parseDXF(
      file(
        rect(0, 0, 360, 310) +
          line(80, 80, 80, 230, 'BEND') +
          line(280, 80, 280, 230, 'BEND') +
          line(80, 80, 280, 80, 'BEND') +
          line(80, 230, 280, 230, 'BEND'),
      ),
    ),
    p = partsFromDXF(d, { scale: 1 }).parts[0];
  assert.equal(p.bends.length, 4);
  assert.deepEqual(foldedBox(p).map(Math.round), [200, 150, 80]);
}
// an L from 100 x 60 bent at 30
{
  const d = parseDXF(file(rect(0, 0, 100, 60) + line(30, 0, 30, 60, 'BEND'))),
    p = partsFromDXF(d, { scale: 1 }).parts[0];
  assert.deepEqual(foldedBox(p).map(Math.round), [70, 60, 30]);
}
assert.deepEqual(assumedBox(360, 310, 4).map(Math.round), [236, 186, 62]);
assert.deepEqual(assumedBox(100, 60, 1), [60, 50, 50]);
console.log('drawings from the review ok');
