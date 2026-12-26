// Cost of one part design at one quantity. All money in CNY. r(id) returns a rate value.
import { MATERIALS, TOLERANCES } from './cost-rates.mjs';
import { FIXED } from './cost-consts.mjs';

const wt = (mm3, rho) => (mm3 / 1e6) * rho; // kg

// r.at(line) and r.say(line, text) are only there when a caller wants to know which rates a line reads and how it is worked out.
const F = (v, d = 2) => String(+v.toFixed(d));
// Beyond the last row the value grows with the weight, not on a flat line.
export const along = (T, x) => {
  if (x <= T[0][0]) return T[0][1];
  if (x > T.at(-1)[0]) return (T.at(-1)[1] * x) / T.at(-1)[0];
  for (let i = 1; i < T.length; i++)
    if (x <= T[i][0]) {
      const [a, b] = [T[i - 1], T[i]];
      return a[1] + ((b[1] - a[1]) * (x - a[0])) / (b[0] - a[0]);
    }
  return T.at(-1)[1];
};
const speed = (m, id, r) => (FIXED('speed.' + id) ? r('speed.' + id) : 1),
  drill = (m, id, r) => (FIXED('drill.' + id) ? r('drill.' + id) : 1);
const METAL = ['steel', 'alum', 'copper', 'titanium'];
// An online platform collects parts of many buyers. It has no lowest order, and its price already holds overhead and profit.
export const ONLINE = ['sheet', 'mill', 'turn', 'print', 'laser', 'vcast'];
// A part can have a mechanical finish before the main one, for example bead blast and then anodize.
export const finishesOf = (p) => (!p.finish || p.finish === 'none' ? [] : [p.pre, p.finish].filter(Boolean));
const surface = (p, f, n, area, r, say) => {
  const fx = r('fx'),
    m = MATERIALS[p.material];
  if (f === 'paint') {
    const v = n * Math.max(r('paintEach'), area * r('paintArea')) * fx;
    say('finish', `${n} × max(${r('paintEach')} USD, ${F(area, 4)} m² × ${r('paintArea')} USD/m²)`);
    return v;
  }
  const a = f === 'brush' ? area / 2 : area,
    usd = f === 'anod' ? r('oAnod') : f === 'anodC' ? r('oAnodC') : r(f === 'blast' && m.duty !== 'steel' ? 'blastAl' : f) / fx;
  say('finish', `${r('oFinOnce')} USD + ${n} × ${F(a, 4)} m² × ${F(usd)} USD/m²`);
  return (r('oFinOnce') + n * a * usd) * fx;
};
const extras = (p, n, r, m, weight) => {
  const kh = p.process === 'sheet' ? 1 : drill(m, p.material, r),
    each =
      (p.taps ? p.taps * r('tap') * kh : 0) +
      (p.sinks ? p.sinks * r('sink') : 0) +
      (p.pems ? p.pems * r('pem') : 0) +
      (p.spots ? p.spots * r('spotWeld') : 0) +
      (p.wire ? p.wire * r('wireSlow') : 0) +
      (p.heat ? weight * r(p.heat) : 0) +
      (p.silk ? p.silk * r('silkHit') : 0),
    once =
      (p.weld ? Math.max(r('weldMin'), ((n * p.weld) / 1000) * r('weld')) : 0) +
      (p.cmm ? r('cmmReport') : 0) +
      (p.silk ? p.silk * r('silkScreen') : 0) +
      (p.mark ? r('oMark') * r('fx') : 0);
  return n * each + once;
};
function onlineCost(p, n, r) {
  const m = MATERIALS[p.material],
    g = p.geo,
    L = { material: 0, tool: 0, setup: 0, cut: 0, bend: 0, extra: 0, hand: 0, finish: 0, margin: 0, minimum: 0 },
    info = { factor: 1 },
    at = (k) => r.at?.(k),
    say = (k, t) => r.say?.(k, t),
    fx = r('fx'),
    rho = r('rho.' + p.material),
    net = METAL.includes(m.duty) ? 1 + r('metalVat') / 100 : 1;
  let area, weight;
  if (p.process === 'sheet' || p.process === 'laser') {
    const s = g.sheet,
      t = p.t;
    if (!s || !(t > 0)) return null;
    const w = s.blank[0] + r('edge'),
      l = s.blank[1] + r('edge'),
      y = r('sheetYield') / 100;
    area = (s.area / 1e6) * 2;
    weight = wt(s.area * t, rho);
    at('material');
    if (p.sheetPrice != null) L.material = (((n * w * l) / 1e6) * p.sheetPrice) / y;
    else if (m.perM2) L.material = (((n * w * l) / 1e6) * r(m.rate) * along(r('pmmaT'), t)) / y;
    else if (m.rate) L.material = (((n * wt(w * l * t, rho) * r(m.rate)) / net) * r(p.process === 'sheet' ? 'lotSheet' : 'lotPl')) / y;
    else info.unpriced = 'board';
    say('material', `${n} × ${F((w * l) / 1e6, 4)} m², ${F(t)} mm, ${F(L.material / n)} CNY each`);
    if (p.process === 'sheet') {
      const bends = p.bends ?? s.bends.length,
        perM = (r('lz' + m.lz + '1') + r('lz' + m.lz + 'k') * Math.max(-0.5, t - 1)) * (m.lx ? r('laser.' + p.material) : 1),
        hole = r('pierce') * Math.max(1, t / r('pierceT'));
      at('setup');
      L.setup = (r('oShOnce') + bends * r('oShBendOnce')) * fx;
      say('setup', `${r('oShOnce')} USD + ${bends} bends × ${r('oShBendOnce')} USD`);
      at('cut');
      L.cut = n * (r('oShEach') * fx + (s.cut / 1000) * perM + s.pierces * hole);
      say('cut', `${n} × (${r('oShEach')} USD + ${F(s.cut / 1000, 3)} m × ${F(perM)} CNY/m + ${s.pierces} × ${F(hole)} CNY)`);
      if (bends) {
        at('bend');
        L.bend = n * bends * r('oShBend') * fx * (t > 3 ? r('bendThick') : 1);
        say('bend', `${n} × ${bends} × ${r('oShBend')} USD`);
      }
    } else {
      at('cut');
      const per = r('lz' + m.lz) * Math.max(1, t / 3);
      L.cut = n * ((s.cut / 1000) * per + r('oLzEach') * fx);
      say('cut', `${n} × (${F(s.cut / 1000, 3)} m × ${F(per)} CNY/m + ${r('oLzEach')} USD)`);
    }
  } else if (p.process === 'vcast') {
    weight = wt(g.volume, rho);
    area = g.area / 1e6;
    const z = sizeFactor(g.size, 125, r),
      molds = Math.ceil(n / r('vcShots'));
    at('tool');
    L.tool = (r('oVcMaster') + molds * r('oVcMold')) * z;
    say('tool', `(${r('oVcMaster')} CNY + ${molds} × ${r('oVcMold')} CNY) × ${F(z)} for the size`);
    at('cut');
    L.cut = n * r('oVcPart') * z;
    say('cut', `${n} × ${r('oVcPart')} CNY × ${F(z)} for the size`);
    info.molds = molds;
  } else if (p.process === 'print') {
    weight = wt(g.volume, rho);
    area = g.area / 1e6;
    at('cut');
    L.cut = n * weight * 1000 * r(m.rate);
    say('cut', `${n} × ${F(weight * 1000, 1)} g × ${r(m.rate)} CNY/g`);
  } else {
    const isTurn = p.process === 'turn',
      k = Math.sqrt(Math.min(1, speed(m, p.material, r))),
      tol = TOLERANCES[p.tol || 'standard'];
    weight = wt(g.volume, rho);
    area = g.area / 1e6;
    const box = isTurn
        ? (Math.PI / 4) * (g.round ? g.round.d : g.size[1]) ** 2 * (g.round ? g.round.l : g.size[0])
        : g.size[0] * g.size[1] * g.size[2],
      add = r('stockAdd'),
      stock = isTurn ? box * 1.15 : (g.size[0] + add) * (g.size[1] + add) * (g.size[2] + Math.min(add, 3)),
      setups = isTurn ? 1 : (g.solid?.setups ?? 2);
    at('material');
    const lot = r(m.plastic ? 'lotPl' : 'lotBar');
    L.material = ((n * wt(stock, rho) * r(m.rate)) / net) * lot;
    say('material', `${n} × ${F(wt(stock, rho), 3)} kg × ${r(m.rate)} CNY/kg × ${lot}`);
    const small = !isTurn && g.solid?.minCorner ? Math.min(3, Math.max(1, r('smallTool') / g.solid.minCorner)) : 1;
    let each =
      (r('oMEach') +
        ((g.area / 100) * r('oMArea') * small * (g.freeform ? r('freeform') : 1) + (Math.max(0, box - g.volume) / 1000) * r('oMVol'))) /
      k;
    if (tol) each *= 1 + r(tol) / 100;
    const fall = Math.min(n, r('oMFallTo')) ** -r('oMFall');
    if (!isTurn) each *= fall;
    at('cut');
    L.cut = n * each * fx;
    say(
      'cut',
      `${n} × ${isTurn ? '' : `${F(fall)} for the quantity × `}(${r('oMEach')} + ${F(g.area / 100, 1)} cm² × ${r('oMArea')} + ${F(Math.max(0, box - g.volume) / 1000, 1)} cm³ × ${r('oMVol')}) USD ÷ ${F(k)}`,
    );
    at('setup');
    L.setup = (isTurn ? r('oTOnce') : setups * r('oMOnce')) * fx;
    say('setup', isTurn ? `${r('oTOnce')} USD` : `${setups} × ${r('oMOnce')} USD`);
    info.setups = setups;
  }
  at('extra');
  L.extra = extras(p, n, r, m, weight);
  if (L.extra) say('extra', `${F(L.extra)} CNY for threads, hardware, marking and reports`);
  at('finish');
  L.finish = finishesOf(p).reduce((s, f) => s + surface(p, f, n, area, r, say), 0);
  return { lines: L, total: Object.values(L).reduce((s, v) => s + v, 0), weight, area, info };
}
// Processes that are bought at a finished price: no factory overhead and profit on top.
export const BOUGHT = { vcast: true, mold: true, print: true };
// Casting and molding: price by the block around the part, against the size of the published examples (in cm³).
const sizeFactor = (s, base, r) => ((s[0] * s[1] * s[2]) / 1000 / base) ** r('sizePow');
// The spread of published prices around this calculation, as a factor: it widens the range and never moves the value itself.
export const spreadId = (p, n) =>
  p.process === 'vcast' && p.seller === 'online_platform'
    ? 'xCastOn'
    : p.process === 'vcast' || p.process === 'mold'
      ? 'xCast'
      : { sheet: 'xSheet', mill: 'xMill', turn: 'xTurn', print: 'xPrint', laser: 'xLaser' }[p.process] +
        (p.seller === 'online_platform' ? 'On' : n <= 5 && p.process === 'sheet' ? 'Few' : 'Fa');
export function partCost(p, n, r) {
  const o = p.seller === 'online_platform' && ONLINE.includes(p.process) ? onlineCost(p, n, r) : factoryCost(p, n, r);
  if (!o) return o;
  r.at?.('spread');
  const x = r(spreadId(p, n));
  r.at?.(null);
  if (x !== 1) {
    for (const k of Object.keys(o.lines)) o.lines[k] *= x;
    o.total *= x;
    for (const k of ['finishRaw', 'finishPre']) if (o.info[k] != null) o.info[k] *= x;
  }
  o.unit = o.total / n;
  return o;
}
function factoryCost(p, n, r) {
  const m = MATERIALS[p.material],
    L = { material: 0, tool: 0, setup: 0, cut: 0, bend: 0, extra: 0, hand: 0, finish: 0 },
    g = p.geo,
    info = {},
    at = (k) => r.at?.(k),
    say = (k, t) => r.say?.(k, t);
  const rho = r('rho.' + p.material);
  let area = 0,
    weight = 0,
    min = 0; // area in m2 of one part surface, both sides
  const net = METAL.includes(m.duty) ? () => 1 + r('metalVat') / 100 : () => 1,
    netText = () => (METAL.includes(m.duty) ? ` ÷ ${F(net())} VAT` : '');
  if (p.process === 'sheet') {
    const s = g.sheet,
      t = p.t;
    if (!s || !(t > 0)) return null;
    at('material');
    const blank = (s.blank[0] + r('edge')) * (s.blank[1] + r('edge')),
      kg = wt(blank * t, rho);
    L.material = (((n * kg * r(m.rate)) / net()) * r('lotSheet')) / (r('sheetYield') / 100);
    say('material', `${n} × ${F(kg, 3)} kg × ${r(m.rate)} CNY/kg${netText()} × ${r('lotSheet')} ÷ ${r('sheetYield')}%`);
    at('cut');
    const perM = (r('lz' + m.lz + '1') + r('lz' + m.lz + 'k') * Math.max(-0.5, t - 1)) * (m.lx ? r('laser.' + p.material) : 1),
      hole = r('pierce') * Math.max(1, t / r('pierceT'));
    L.cut = n * ((s.cut / 1000) * perM + s.pierces * hole + r('deburr'));
    say('cut', `${n} × (${F(s.cut / 1000, 3)} m × ${F(perM)} CNY/m + ${s.pierces} × ${F(hole)} CNY + ${r('deburr')} CNY)`);
    const bends = p.bends ?? s.bends.length,
      long = s.bends.length ? Math.max(...s.bends.map((b) => b.len)) : 0;
    if (bends) {
      at('bend');
      const one = r('bend') * (long > 1000 ? r('bendLong') : 1) * (t > 3 ? r('bendThick') : 1),
        low = r('bendMin');
      L.bend = Math.max(low, n * bends * one);
      say('bend', `max(${F(low)} CNY, ${n} × ${bends} × ${F(one)} CNY)`);
    }
    at('setup');
    L.setup = r('sheetSetup');
    say('setup', `${r('sheetSetup')} CNY`);
    at('minimum');
    min = r('sheetMin');
    area = (s.area / 1e6) * 2;
    weight = wt(s.area * t, rho);
  } else if (p.process === 'laser') {
    const s = g.sheet,
      t = p.t;
    if (!s || !(t > 0)) return null;
    const lay = r('sheetYield') / 100;
    at('material');
    const blank = ((s.blank[0] + r('edge')) * (s.blank[1] + r('edge'))) / 1e6;
    if (p.sheetPrice != null) {
      L.material = (n * blank * p.sheetPrice) / lay;
      say('material', `${n} × ${F(blank, 4)} m² × ${p.sheetPrice} CNY/m² ÷ ${r('sheetYield')}%`);
    } else if (m.perM2) {
      const k = along(r('pmmaT'), t);
      L.material = (n * blank * r(m.rate) * k) / lay;
      say('material', `${n} × ${F(blank, 4)} m² × ${r(m.rate)} CNY/m² × ${F(k)} ÷ ${r('sheetYield')}%`);
    } else if (m.rate) {
      const kg = blank * t * rho;
      L.material = (n * kg * r(m.rate) * r('lotPl')) / lay;
      say('material', `${n} × ${F(kg, 3)} kg × ${r(m.rate)} CNY/kg × ${r('lotPl')} ÷ ${r('sheetYield')}%`);
    } else info.unpriced = 'board';
    at('cut');
    const per = r('lz' + m.lz) * Math.max(1, t / 3);
    L.cut = ((n * s.cut) / 1000) * per;
    say('cut', `${n} × ${F(s.cut / 1000, 3)} m × ${F(per)} CNY/m`);
    at('setup');
    L.setup = r('sheetSetup');
    say('setup', `${r('sheetSetup')} CNY`);
    at('minimum');
    min = r('lzMin');
    area = (s.area / 1e6) * 2;
    weight = wt(s.area * t, rho);
  } else if (p.process === 'vcast') {
    weight = wt(g.volume, rho);
    area = g.area / 1e6;
    at('tool');
    const molds = Math.ceil(n / r('vcShots'));
    const z = sizeFactor(g.size, 240, r);
    L.tool = (r('vcMaster') + molds * r('vcMold')) * z;
    say('tool', `(${r('vcMaster')} CNY + ${molds} × ${r('vcMold')} CNY) × ${F(z)} for the size`);
    info.molds = molds;
    at('cut');
    L.cut = n * r('vcPart') * z;
    say('cut', `${n} × ${r('vcPart')} CNY × ${F(z)} for the size`);
  } else if (p.process === 'mold') {
    weight = wt(g.volume, rho);
    area = g.area / 1e6;
    at('tool');
    const k = p.sideActions || 0,
      fx = r('fx');
    const z = sizeFactor(g.size, 750, r);
    L.tool = (r('imTool') * z + (k ? k * r('imSide') : 0)) * fx;
    say('tool', `${r('imTool')} USD × ${F(z)} for the size${k ? ` + ${k} × ${r('imSide')} USD` : ''}`);
    at('cut');
    L.cut = n * r('imPart') * z * fx;
    say('cut', `${n} × ${r('imPart')} USD × ${F(z)} for the size`);
  } else if (p.process === 'print') {
    weight = wt(g.volume, rho);
    area = g.area / 1e6;
    at('level');
    const level = r('pLevel');
    info.level = level < 1.5 ? 1 : 2;
    info.levels = true;
    if (level < 1.5) {
      const fx = r('fx');
      at('cut');
      const per = m.fab ? r(m.fab) * fx : r(m.rate) * r('fOther');
      L.cut = n * weight * 1000 * per;
      say('cut', `${n} × ${F(weight * 1000, 1)} g × ${F(per, 3)} CNY/g`);
      at('minimum');
      min = r(m.fabMin) * fx;
    } else {
      at('cut');
      const metal = m.metal,
        low = r(metal ? 'pMinM' : 'pMin');
      L.material = 0;
      L.cut = n * Math.max(weight * 1000 * r(m.rate) * r('pX'), low);
      say('cut', `${n} × max(${F(weight * 1000, 1)} g × ${r(m.rate)} CNY/g × ${r('pX')}, ${low} CNY)`);
      at('setup');
      L.setup = r('pOnce');
      say('setup', `${r('pOnce')} CNY`);
      at('hand');
      L.hand = n * r('pHand');
      say('hand', `${n} × ${r('pHand')} CNY`);
    }
  } else {
    const turn = p.process === 'turn',
      k = speed(m, p.material, r),
      kh = drill(m, p.material, r),
      tol = TOLERANCES[p.tol || 'standard'],
      fine = tol && tol !== 'tight05';
    at('material');
    let stock, setups, holes;
    const add = r('stockAdd');
    if (turn) {
      const d = g.round ? g.round.d : Math.max(g.size[1], g.size[2]),
        l = g.round ? g.round.l : g.size[0];
      stock = (Math.PI / 4) * (d + add / 2) ** 2 * (l + add);
      setups = g.round?.offAxis ? 2 : 1;
      holes = g.round?.offAxis ? Math.max(2, g.solid?.holes.length || 0) : 1;
    } else {
      stock = (g.size[0] + add) * (g.size[1] + add) * (g.size[2] + add);
      setups = g.solid?.setups ?? 2;
      holes = g.solid?.holes.length ?? 0;
    }
    weight = wt(g.volume, rho);
    area = g.area / 1e6;
    const lot = r(m.plastic ? 'lotPl' : 'lotBar');
    L.material = ((n * wt(stock, rho) * r(m.rate)) / net()) * lot;
    say('material', `${n} × ${F(wt(stock, rho), 3)} kg × ${r(m.rate)} CNY/kg${netText()} × ${lot}`);
    at('cut');
    const corner = !turn && g.solid?.minCorner,
      small = corner ? Math.min(3, Math.max(1, r('smallTool') / corner)) : 1,
      deep = !turn && g.solid?.cornerDepth > 8 ? r('deepPocket') : 1;
    const work =
        (stock - g.volume) / 1000 / (r('mrr') * k) +
        (g.area / 100 / (r('sfr') * Math.max(0.35, k))) * small * deep * (g.freeform ? r('freeform') : 1) +
        holes * r('hole') * kh,
      time = (s) => (work + s * r('load')) * (tol ? 1 + r(tol) / 100 : 1),
      hand = r('bench') * (fine ? r('benchTight') : 1),
      sum = (s, h) => ((n * time(s)) / 60 + r('prog') + s * r('setupH')) * h;
    let rate = turn ? r('lathe') : r('mill');
    // Many clampings on 3 axes, or a few on 5 axes: the cheaper way counts.
    info.machine = turn ? 'lathe' : '3-axis';
    if (!turn && setups > r('setups5') && sum(r('setups5'), r('mill5')) < sum(setups, rate)) {
      rate = r('mill5');
      setups = r('setups5');
      info.machine = '5-axis';
    }
    const mins = time(setups);
    L.cut = ((n * mins) / 60) * rate + ((n * hand) / 60) * r('benchRate');
    say('cut', `${n} × (${F(mins, 1)} min × ${rate} CNY/h + ${F(hand, 1)} min × ${r('benchRate')} CNY/h)`);
    at('setup');
    const prep = r('prog') + setups * r('setupH');
    L.setup = prep * rate;
    say('setup', `(${r('prog')} h + ${setups} × ${r('setupH')} h) × ${rate} CNY/h`);
    at('minimum');
    min = r('cncMin');
    info.minutes = mins;
    info.setups = setups;
  }
  if (p.taps || p.sinks || p.pems || p.weld || p.spots || p.heat || p.cmm || p.wire || p.silk) {
    at('extra');
    const tap = p.taps ? r('tap') * (p.process === 'sheet' ? 1 : drill(m, p.material, r)) : 0;
    const w = [
      [p.taps, tap],
      [p.sinks, p.sinks ? r('sink') : 0],
      [p.pems, p.pems ? r('pem') : 0],
      [p.spots, p.spots ? r('spotWeld') : 0],
      [p.wire, p.wire ? r('wireSlow') : 0],
      [p.heat ? weight : 0, p.heat ? r(p.heat) : 0],
      [p.silk, p.silk ? r('silkHit') : 0],
    ].filter((x) => x[0]);
    const each = w.reduce((s, x) => s + x[0] * x[1], 0),
      seam = p.weld ? Math.max(r('weldMin'), ((n * p.weld) / 1000) * r('weld')) : 0,
      once = (p.cmm ? r('cmmReport') : 0) + (p.silk ? p.silk * r('silkScreen') : 0);
    L.extra += n * each + seam + once;
    say(
      'extra',
      [
        each ? `${n} × (${w.map((x) => `${F(x[0], 3)} × ${F(x[1], 3)}`).join(' + ')})` : '',
        seam ? `max(${r('weldMin')}, ${n} × ${F(p.weld / 1000, 3)} m × ${r('weld')})` : '',
        once ? F(once) + ' once' : '',
      ]
        .filter(Boolean)
        .join(' + ') + ' CNY',
    );
  }
  for (const f of finishesOf(p)) {
    at('finish');
    if (f === 'paint') L.finish += surface(p, f, n, area, r, say);
    else {
      const a = f === 'brush' ? area / 2 : area,
        fr = r(f === 'blast' && m.duty !== 'steel' ? 'blastAl' : f),
        low = r(n <= r('finFew') ? 'finPcFew' : 'finPc'),
        raw = n * Math.max(low, a * fr),
        v = Math.max(r('finMin'), raw);
      if (f === p.finish) info.finishRaw = raw;
      else info.finishPre = v;
      L.finish += v;
      say('finish', `max(${r('finMin')} CNY, ${n} × max(${low} CNY, ${F(a, 4)} m² × ${fr} CNY/m²))`);
    }
  }
  at('margin');
  let direct = Object.values(L).reduce((s, v) => s + v, 0);
  if (p.mark) {
    const v = (direct * r('laserMark')) / 100;
    L.extra += v;
    say('extra', `laser marking ${r('laserMark')}% of ${F(direct)} CNY`);
    direct += v;
  }
  const f = BOUGHT[p.process] ? 1 : (1 + r('over') / 100) * (1 + r('profit') / 100),
    full = direct * f;
  info.factor = f;
  L.margin = direct * (f - 1);
  if (f !== 1) say('margin', `${F(direct)} CNY × ((1 + ${r('over')}%) × (1 + ${r('profit')}%) − 1)`);
  // A supplier that sells abroad adds more for each design than a domestic shop. Only known for sheet metal.
  const abroad = p.process === 'sheet' && !p.home;
  if (abroad) {
    const x = r('expX'),
      v = direct * f * (x - 1) + r('expOnce');
    at('margin');
    L.margin += v;
    say('margin', `${F(direct * f)} CNY × (${x} − 1) + ${r('expOnce')} CNY for an export order`);
  }
  const cost = full + (abroad ? direct * f * (r('expX') - 1) + r('expOnce') : 0),
    total = Math.max(cost, min + (L.finish + L.extra) * f);
  L.minimum = total - cost;
  if (L.minimum > 0) say('minimum', `${min} CNY`);
  at(null);
  return { lines: L, total, unit: total / n, weight, area, info };
}

/* order: parts plus bought items, at one product quantity */
export function orderCost(state, qty, r, ship) {
  const out = { qty, parts: [], items: [], lines: {}, goods: 0, weight: 0, oneTime: 0 };
  const online = state.seller === 'online_platform',
    home = !!state.vatCN;
  let own = 0; // own: goods that no platform packs
  for (const p0 of state.parts) {
    if (!p0.ok) continue;
    const p = p0.seller === state.seller && !!p0.home === home ? p0 : { ...p0, seller: state.seller, home };
    const n = qty * p.per,
      c = partCost(p, n, r);
    if (!c) continue;
    if (!online || !ONLINE.includes(p.process)) own += c.total;
    out.parts.push({ id: p.id, n, ...c });
    out.goods += c.total;
    out.weight += c.weight * n;
    for (const [k, v] of Object.entries(c.lines)) out.lines[k] = (out.lines[k] || 0) + v;
  }
  if (state.oneLot) {
    // parts with the same finish go to the finisher together and share one minimum charge
    const G = {};
    for (const c of out.parts) if (c.info.finishRaw != null) (G[state.parts.find((p) => p.id === c.id).finish] ||= []).push(c);
    for (const g of Object.values(G))
      if (g.length > 1) {
        const own = (c) => c.lines.finish - (c.info.finishPre || 0),
          sum = g.reduce((s, c) => s + own(c), 0),
          now = Math.max(
            r('finMin'),
            g.reduce((s, c) => s + c.info.finishRaw, 0),
          );
        for (const c of g) {
          const cut = ((sum - now) * own(c)) / sum,
            all = cut * c.info.factor;
          c.total -= all;
          c.unit = c.total / c.n;
          out.goods -= all;
          out.lines.finish -= cut;
          out.lines.margin -= all - cut;
        }
      }
  }
  r.at?.('bought');
  for (const i of state.items) {
    const v = i.minutes ? (i.minutes / 60) * qty * r('asmRate') + i.once * r('fx') : (i.unit * i.per * qty + i.once) * r('fx');
    out.items.push({ id: i.id, total: v });
    out.goods += v;
    own += v;
    out.lines.bought = (out.lines.bought || 0) + v;
    out.weight += (i.kg || 0) * i.per * qty;
    out.oneTime += i.once * r('fx');
  }
  if (state.oneLot) own = out.goods;
  r.at?.('pack');
  const pack = (own * r('pack')) / 100;
  r.say?.('pack', `${F(own)} CNY × ${r('pack')}%`);
  out.lines.pack = pack;
  out.goods += pack;
  r.at?.('orderMin');
  const floor = online ? 0 : r('orderMin') * r('fx');
  out.lines.orderMin = out.goods > 0 ? Math.max(0, floor - out.goods) : 0;
  out.goods += out.lines.orderMin;
  out.net = out.goods;
  if (state.vatCN) {
    r.at?.('vatCN');
    out.lines.vatCN = (out.goods * r('vatCN')) / 100;
    r.say?.('vatCN', `${F(out.goods)} CNY × ${r('vatCN')}%`);
    out.goods += out.lines.vatCN;
  }
  if (ship) ship(out, state, r);
  r.at?.(null);
  out.total = out.goods + (out.freight || 0) + (out.duty || 0) + (out.clear || 0);
  return out;
}

/* range: move one rate at a time to its low and high, then combine as independent errors. Errors of prices are factors, so the logarithms are added. */
export function withRange(calc, base, ids, bounds) {
  const mid = calc((id) => base(id));
  let lo = 0,
    hi = 0;
  const moves = [];
  for (const id of ids) {
    const [a, b] = bounds(id),
      v = base(id);
    if (a === v && b === v) continue;
    const x = calc((q) => (q === id ? a : base(q))).total - mid.total,
      y = calc((q) => (q === id ? b : base(q))).total - mid.total;
    const dn = Math.min(0, x, y),
      up = Math.max(0, x, y);
    if (up - dn < 1e-9) continue;
    lo += Math.log(Math.max(0.02, 1 + dn / mid.total)) ** 2;
    hi += Math.log(1 + up / mid.total) ** 2;
    moves.push({ id, dn, up, span: up - dn });
  }
  return {
    mid,
    lo: mid.total * Math.exp(-Math.sqrt(lo)),
    hi: mid.total * Math.exp(Math.sqrt(hi)),
    moves: moves.sort((a, b) => b.span - a.span),
  };
}
