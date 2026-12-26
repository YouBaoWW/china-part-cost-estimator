// 3D parts with known volume, flat length, holes and bends. Run: node test/step.test.mjs
import fs from 'node:fs';
import zlib from 'node:zlib';
import assert from 'node:assert';
import opencascade from '../vendor/opencascade.js';
import { analyseFile } from '../geo-step.mjs';
const at = (f) => new URL(f, import.meta.url),
  wasm = zlib.gunzipSync(fs.readFileSync(at('../vendor/opencascade.wasm.gz')));
const OC = await opencascade({
  instantiateWasm(imports, done) {
    WebAssembly.instantiate(wasm, imports).then((r) => done(r.instance));
    return {};
  },
  print() {},
  printErr() {},
});
const read = (f) => analyseFile(OC, new Uint8Array(fs.readFileSync(at('./drawings/' + f))), { kf: 0.42 }),
  near = (a, b, t = 0.002) => assert(Math.abs(a - b) <= t, `${a} against ${b}`);
const PI = Math.PI,
  bend = (r, t) => (PI / 2) * (r + 0.42 * t); // length of a 90 degree bend at K 0.42
{
  const [p] = read('plate-3mm.step'),
    s = p.sheet;
  near(p.volume, 17060.708);
  assert.equal(s.t, 3);
  assert.equal(s.holes, 4);
  near(s.cut, 455.398);
  assert.equal(s.bends.length, 0);
}
{
  const [p] = read('l-bracket-2mm.step'),
    s = p.sheet;
  near(p.volume, 10058.451);
  near(s.blank[0], 80 - 4 + (50 - 4) + bend(2, 2), 0.01);
  near(s.blank[1], 40);
  assert.equal(s.bends.length, 1);
  assert.equal(s.holes, 2);
}
{
  const [p] = read('l-sharp-2mm.step');
  near(p.sheet.blank[1], 40);
  assert.equal(p.sheet.bends.length, 1);
}
{
  const [p] = read('u-channel-1.5mm.step'),
    s = p.sheet;
  near(p.volume, 18912.345);
  near(s.blank[1], 60 - 6 + 2 * (25 - 3) + 2 * bend(1.5, 1.5), 0.01);
  assert.equal(s.bends.length, 2);
}
{
  const [p] = read('tray-1.5mm.step'),
    s = p.sheet;
  near(p.volume, 42057.229);
  near(s.blank[0], 150 - 6 + 2 * (30 - 3) + 2 * bend(1.5, 1.5), 0.01);
  assert.equal(s.bends.length, 4);
  assert.equal(s.holes, 4);
}
{
  const [p] = read('cnc-block.step');
  near(p.volume, 60566.549);
  assert.equal(p.process, 'mill');
  assert.equal(p.solid.holes.length, 4);
}
{
  const [p] = read('turned-spacer.step');
  near(p.volume, 10273.008);
  assert.equal(p.process, 'turn');
  near(p.round.d, 20);
  near(p.round.l, 50);
}
{
  const v = read('two-parts.step')
    .map((p) => p.volume)
    .sort((a, b) => a - b);
  near(v[0], 1800);
  near(v[1], 3200);
}
// Countersinks, chamfers, fillets, bosses and an assembly: cones and rings have no direct call in the slim kernel.
{
  const [p] = read('plate-countersunk-3mm.step');
  assert.equal(p.process, 'sheet');
  assert.equal(p.sheet.t, 3);
  assert.equal(p.sheet.holes, 4);
  near(p.sheet.minHole, 5, 0.01);
  assert.equal(p.sinks, 4);
}
{
  const [p] = read('block-chamfered.step');
  assert.equal(p.process, 'mill');
  assert.equal(p.sinks, 0);
  assert.equal(p.solid.setups, 2);
  assert.equal(p.solid.holes.length, 2);
}
{
  const [p] = read('block-filleted.step');
  assert.equal(p.process, 'mill');
  near(p.size[0], 80, 0.01);
  near(p.size[2], 20, 0.01);
}
{
  const [p] = read('tray-with-bosses.step');
  assert.equal(p.process, 'mill');
  assert(!p.sheet);
  near(p.size[2], 16, 0.01);
}
{
  const l = read('assembly-four-parts.step');
  assert.deepEqual(
    l.map((p) => [p.process, p.count]),
    [
      ['sheet', 1],
      ['turn', 2],
      ['mill', 1],
    ],
  );
  assert.equal(l[0].sheet.bends.length, 1);
  near(l[1].round.d, 10, 0.01);
  assert(!l[2].tube, 'a block with a pocket is no tube');
}
{
  const [p] = read('turned-cone.step');
  assert.equal(p.process, 'turn');
  near(p.round.d, 24, 0.01);
  near(p.round.l, 40, 0.01);
  assert.equal(p.unread, 0);
}
// One face that cannot be read stops nothing else.
{
  const A = OC.BRepAdaptor_Surface,
    keep = A.prototype.Cylinder;
  A.prototype.Cylinder = () => {
    throw new Error('no such call');
  };
  try {
    const [p] = read('plate-3mm.step');
    near(p.volume, 17060.708);
    assert(p.unread > 0);
  } finally {
    A.prototype.Cylinder = keep;
  }
}
assert.throws(() => read('garbage.step'));
console.log('ALL PASS');
