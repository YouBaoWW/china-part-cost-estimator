// Sums that can be repeated with a pocket calculator. Run: node test/cost.test.mjs
import assert from 'node:assert';
import { partCost, orderCost } from '../cost-model.mjs';
import { ship } from '../cost-ship.mjs';
import { valueOf } from '../cost-consts.mjs';
import { fromForm, setProcess } from '../cost-parts.mjs';
const r = valueOf,
  near = (a, b, t = 1e-6) => assert(Math.abs(a - b) < t, a + ' vs ' + b),
  st = (p, o = {}) => ({ parts: [p], items: [], dest: 'US', mode: 'courier', cls: 'parts', ownRate: null, freightOwn: null, ...o });
const box = fromForm({ kind: 'sheet', name: 'a', w: 300, h: 200, t: 1.5, holes: 0, bends: 0, d: 5 });
box.per = 1;
{
  // aluminum 5052 plate, 50 pieces. Metal price without 13% VAT.
  const c = partCost(box, 50, r),
    kg = ((302 * 202 * 1.5) / 1e6) * 2.68,
    metal = (((kg * 20.65) / 1.13) * 1.2) / 0.8,
    cut = 1 * (3.25 + 2.1 * 0.5) + 0.12 + r('deburr');
  near(c.lines.material, 50 * metal);
  near(c.lines.cut, 50 * cut);
  near(c.weight, ((300 * 200 * 1.5) / 1e6) * 2.68);
  const direct = 50 * (metal + cut) + 30;
  near(c.total, direct * 1.1 * 1.14 * r('expX') + r('expOnce'));
  near(partCost({ ...box, home: true }, 50, r).total, direct * 1.1 * 1.14);
  const o = orderCost(st(box), 50, r, ship);
  assert.ok(o.goods > c.total && Math.abs(o.goods - c.total * 1.07) < 1e-6);
  near(o.duty, o.goods * 0.775);
  near(o.total, o.goods + o.freight + o.duty + o.clear);
  assert.ok(o.billed * 2 === Math.round(o.billed * 2) && o.billed >= 50 * c.weight);
}
{
  // two bends on 10 pieces cost less than the minimum of 30 CNY, so the minimum counts
  const p = fromForm({ kind: 'sheet', name: 'b', w: 300, h: 200, t: 1.5, holes: 0, bends: 2, d: 5 });
  near(partCost(p, 10, r).lines.bend, Math.max(30, 10 * 2 * r('bend')));
  near(partCost(p, 200, r).lines.bend, 200 * 2 * r('bend'));
}
{
  // milled block, by hand: 2 clampings
  const p = fromForm({ kind: 'mill', name: 'm', w: 80, h: 50, z: 25, fill: 50, holes: 4, setups: 2 }),
    c = partCost(p, 50, r),
    a = r('stockAdd'),
    stock = (80 + a) * (50 + a) * (25 + a);
  near(c.lines.setup, (r('prog') + 2 * r('setupH')) * r('mill'));
  near(c.info.minutes, (stock - p.geo.volume) / 1000 / r('mrr') + p.geo.area / 100 / r('sfr') + 4 * 0.3 + 2 * r('load'));
  near(c.lines.cut, ((50 * c.info.minutes) / 60) * 150 + ((50 * 8) / 60) * r('benchRate'));
  const t = partCost({ ...p, tol: '0.02' }, 50, r);
  near(t.info.minutes, c.info.minutes * (1 + r('tight02') / 100));
}
{
  // vacuum casting: one master, one silicone mold for every 20 pieces, no overhead or profit on top
  const p = fromForm({ kind: 'mill', name: 'v', w: 80, h: 50, z: 30, fill: 30, holes: 0, setups: 2 });
  p.process = 'vcast';
  p.material = 'PU';
  const c = partCost(p, 41, r);
  const z = ((80 * 50 * 30) / 1000 / 240) ** r('sizePow'),
    y = ((80 * 50 * 30) / 1000 / 750) ** r('sizePow');
  near(c.total, (r('vcMaster') + 3 * r('vcMold') + 41 * r('vcPart')) * z);
  p.process = 'mold';
  p.material = 'ABS';
  p.sideActions = 1;
  near(partCost(p, 100, r).total, (r('imTool') * y + r('imSide') + 100 * r('imPart') * y) * r('fx'));
}
{
  const a = orderCost(st(box, { mode: 'sea' }), 50, r, ship);
  near(a.freight, (2 * 215 + 650) * 6.704);
  const e = orderCost(st(box, { mode: 'sea', dest: 'DE' }), 50, r, ship);
  near(e.freight, (1 * 125 + 540) * 6.704);
} // smallest billed volumes
{
  const a = orderCost(st(box, { mode: 'air' }), 50, r, ship);
  near(a.freight, (Math.max(200, a.billed * 9.68) + 350) * 6.704);
} // below 45 kg: price per kg with a minimum, plus fixed charges
{
  const a = orderCost(st(box, { vatCN: true }), 50, r, ship),
    b = partCost({ ...box, home: true }, 50, r);
  near(a.goods, b.total * 1.07 * 1.13);
} // a domestic Chinese price
{
  const a = orderCost(st(box, { cls: 'own' }), 50, r, ship);
  assert.equal(a.noDuty, true);
  assert.equal(a.duty, 0);
  assert.equal(orderCost(st(box, { cls: 'own', ownRate: 0 }), 50, r, ship).noDuty, false);
} // an empty duty rate is not zero
{
  const p = fromForm({ kind: 'mill', name: 'b', w: 80, h: 50, z: 25, fill: 50, holes: 4, setups: 2 });
  p.finish = 'anod';
  setProcess(p, 'print');
  assert.equal(p.finish, 'none');
  setProcess(p, 'mill');
  assert.equal(p.finish, 'anod');
  assert.equal(p.material, 'A6061');
} // trying a process loses nothing
{
  const p = fromForm({ kind: 'print', name: 'c', w: 80, h: 50, z: 30, fill: 40, holes: 4, setups: 2 }),
    c = partCost(p, 50, r);
  near(c.lines.cut, 50 * c.weight * 1000 * r('fMJF') * r('fx'));
  near(partCost(p, 50, (id) => (id === 'pLevel' ? 2 : r(id))).lines.hand, 50 * r('pHand'));
  near(partCost({ ...p, seller: 'online_platform' }, 50, r).total, 50 * c.weight * 1000 * r('pMJF'));
  assert.equal(c.lines.extra, 0);
  assert.equal(p.geo.solid.holes.length, 0);
}
console.log('cost sums ok');
