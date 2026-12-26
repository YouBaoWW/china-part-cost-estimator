// Freight, duty and clearance for one order. Adds to the order record in CNY.
import { DESTS, MATERIALS } from './cost-rates.mjs';
import { foldedBox, assumedBox } from './geo-flat.mjs';

// DHL Express Worldwide, export from China, list price in CNY before fuel. The table is the constant dhlList.
export function courierList(kg, us, T) {
  const c = us ? 1 : 2;
  if (kg <= T[0][0]) return T[0][c];
  for (let i = 1; i < T.length; i++)
    if (kg <= T[i][0]) {
      const [a, b] = [T[i - 1], T[i]],
        t = (kg - a[0]) / (b[0] - a[0]);
      return a[c] + (b[c] - a[c]) * t;
    }
  return (T[T.length - 1][c] / 100) * kg;
}

const billedKg = (kg) => (kg <= 30 ? Math.ceil(kg * 2 - 1e-9) / 2 : Math.ceil(kg - 1e-9)); // the DHL guide: up to the next 0.5 kg, above 30 kg to the next 1 kg

// Outside size of one finished part, and where it comes from: file, flat, own, lines, assumed.
export function partBox(p) {
  const g = p.geo;
  if (g.kind !== 'flat') return { size: g.size, how: 'file' };
  const n = p.bends ?? g.sheet.bends.length;
  if (!n) return { size: [g.size[0], g.size[1], p.t + 1], how: 'flat' };
  if (p.folded) return { size: p.folded, how: 'own' };
  const b = p.bends == null && p.src.type === 'dxf' ? foldedBox(g.sheet) : null;
  return b ? { size: b.map((v) => Math.max(v, p.t)), how: 'lines' } : { size: assumedBox(g.size[0], g.size[1], n), how: 'assumed' };
}

const F = (v, d = 2) => String(+v.toFixed(d));
export function ship(o, st, r) {
  const at = (k) => r.at?.(k),
    say = (k, t) => r.say?.(k, t);
  at('freight');
  const fx = r('fx'),
    d = DESTS[st.dest],
    z = d.z,
    us = z === 'US';
  let vol = 0; // cm3 before packing
  for (const c of o.parts) {
    const s = partBox(st.parts.find((q) => q.id === c.id)).size;
    vol += (c.n * s[0] * s[1] * s[2]) / 1000;
  }
  for (const i of st.items) vol += (i.kg || 0) * i.per * o.qty * r('itemVol');
  vol *= 1 + r('packVol') / 100;
  const gross = o.weight * (1 + r('packKg') / 100) + (o.goods > 0 ? r('cartonKg') : 0);
  o.gross = gross;
  o.net = o.weight;
  o.volume = vol / 1e6;
  o.billed = gross;
  if (st.mode === 'courier') {
    o.billed = billedKg(Math.max(1, gross, vol / r('volDiv')));
    const list = courierList(o.billed, us, r('dhlList'));
    o.freight = ((list * r('courier')) / 100) * (1 + r('fuel') / 100);
    let t = `${F(o.billed, 1)} kg: ${F(list, 0)} CNY × ${r('courier')}% × (1 + ${r('fuel')}%)`;
    // Long or heavy pieces. A part travels as one carton of its own length, with many small parts together in one carton.
    let long = 0,
      heavy = 0;
    for (const c of o.parts) {
      const s = partBox(st.parts.find((q) => q.id === c.id)).size,
        kg = c.weight;
      if (s[0] > 1000 || s[1] > 800) long += Math.max(1, Math.ceil((c.n * kg) / 30));
      if (kg > 70) heavy += c.n;
    }
    o.pieces = { long, heavy };
    if (long) {
      const v = long * r('dhlLong');
      o.freight += v;
      t += ` + ${long} × ${r('dhlLong')} CNY for pieces over 100 × 80 cm`;
    }
    if (heavy) {
      const v = heavy * r('dhlOver70');
      o.freight += v;
      t += ` + ${heavy} × ${r('dhlOver70')} CNY for pieces over 70 kg`;
    }
    if (st.remote) {
      const v = Math.max(r('dhlRemote'), r('dhlRemoteKg') * o.billed);
      o.freight += v;
      t += ` + ${F(v)} CNY remote area`;
    }
    if (st.battery) {
      const v = r(st.battery);
      o.freight += v;
      t += ` + ${F(v)} CNY battery`;
    }
    say('freight', t);
  } else if (st.mode === 'air') {
    o.billed = Math.max(gross, vol / r('airVol'));
    const at45 = r('airBreak'),
      light = o.billed < at45,
      over = r(us ? 'airUS' : 'airEU'),
      k = light ? Math.max(r('airLow'), over) : over,
      low = light ? r('airMinUsd') : 0,
      own = Math.max(low, o.billed * k);
    // Below the step a forwarder may bill the weight of the step at the lower rate, if that is less.
    o.stepped = light && at45 * over < own;
    o.lightAir = light && !o.stepped && o.billed * k < low;
    o.freight = ((o.stepped ? at45 * over : own) + r('airFix')) * fx;
    say(
      'freight',
      o.stepped
        ? `billed as ${at45} kg × ${over} USD/kg, less than ${F(o.billed, 1)} kg × ${k} USD/kg, + ${r('airFix')} USD`
        : light
          ? `max(${low} USD, ${F(o.billed, 1)} kg × ${k} USD/kg) + ${r('airFix')} USD`
          : `${F(o.billed, 1)} kg × ${k} USD/kg + ${r('airFix')} USD`,
    );
  } else if (st.mode === 'sea') {
    o.billed = Math.max(r(us ? 'seaMinUS' : 'seaMinEU'), vol / 1e6, gross / 1000);
    const k = r(us ? 'seaUS' : 'seaEU'),
      f = r(us ? 'seaFix' : 'seaFixEU');
    o.freight = (o.billed * k + f) * fx;
    say('freight', `${F(o.billed, 2)} m³ × ${k} USD/m³ + ${f} USD`);
  } else {
    o.billed = gross;
    o.freight = 0;
  }
  // How the billed weight comes about.
  o.weights =
    st.mode === 'none'
      ? null
      : {
          net_kg: +F(o.weight, 2),
          gross_kg: +F(gross, 2),
          volume_m3: +F(vol / 1e6, 4),
          volume_kg: st.mode === 'sea' ? null : +F(vol / r(st.mode === 'air' ? 'airVol' : 'volDiv'), 2),
          billed: +F(o.stepped ? r('airBreak') : o.billed, 2),
          billed_unit: st.mode === 'sea' ? 'm³' : 'kg',
          billed_from: o.stepped
            ? 'weight_step'
            : st.mode === 'sea'
              ? vol / 1e6 >= gross / 1000 && vol / 1e6 >= r(us ? 'seaMinUS' : 'seaMinEU')
                ? 'volume'
                : gross / 1000 >= r(us ? 'seaMinUS' : 'seaMinEU')
                  ? 'gross'
                  : 'minimum'
              : vol / r(st.mode === 'air' ? 'airVol' : 'volDiv') > gross
                ? 'volume'
                : 'gross',
        };
  if (st.freightOwn != null && st.mode !== 'none') {
    o.freight = st.freightOwn * fx;
    say('freight', `${st.freightOwn} USD, as quoted to you`);
  }
  const within = st.freightOwn != null ? st.freightCovers : null; // what the quotation of the forwarder holds beside the freight: clear, or duty as well
  if (st.mode === 'none' || !(o.goods > 0)) {
    o.duty = 0;
    o.clear = 0;
    o.vat = 0;
    return;
  }
  // Duty base: goods only in the US, goods plus freight in the EU and the UK.
  at('duty');
  o.noDuty = (st.cls === 'own' || z === 'XX') && st.ownRate == null;
  const base = us ? 0 : o.freight,
    stored = (kind) => !['titanium', 'wood'].includes(kind),
    rate = (kind) => (st.cls === 'own' || z === 'XX' ? st.ownRate || 0 : stored(kind) ? r('d' + z + kind) : 0) / 100,
    on = us ? 'goods' : '(goods + freight)';
  o.dutyBy = [];
  if (st.cls === 'elec' || st.cls === 'own' || z === 'XX') {
    o.duty = (o.goods + base) * rate('elec');
    say('duty', `${F(rate('elec') * 100)}% × ${on}`);
    o.dutyBy.push(['elec', rate('elec') * 100, o.duty]);
  } else {
    const paid = o.parts.reduce((s, c) => s + c.total, 0) + o.items.reduce((s, i) => s + i.total, 0) || 1;
    o.duty = 0;
    const share = (v) => (v / paid) * (o.goods + base),
      put = (kind, v) => {
        const x = share(v) * rate(kind),
          h = o.dutyBy.find((q) => q[0] === kind);
        o.duty += x;
        if (h) h[2] += x;
        else o.dutyBy.push([kind, rate(kind) * 100, x]);
      }; // packing and freight follow the goods
    for (const c of o.parts) put(MATERIALS[st.parts.find((q) => q.id === c.id).material].duty, c.total);
    for (const i of o.items) put(st.items.find((q) => q.id === i.id).duty || 'elec', i.total);
    say(
      'duty',
      o.dutyBy
        .map(
          (q) =>
            `${F(q[1])}% × ${on}${o.dutyBy.length > 1 ? ' of the ' + ({ alum: 'aluminum', elec: 'electronic' }[q[0]] || q[0]) + ' share' : ''}`,
        )
        .join(' + '),
    );
  }
  if (within === 'duty') {
    o.duty = 0;
    o.noDuty = false;
    o.dutyBy = [];
    o.dutyInQuote = true;
    say('duty', 'in the freight quotation');
  }
  at('clearance');
  const usd = o.goods / fx;
  let fee = 0,
    big = false;
  if (us) {
    big = usd > r('formalAt');
    fee = big ? Math.min(r('mpfMax'), Math.max(r('mpfMin'), (usd * r('mpfPct')) / 100)) : r('mpfInf');
    if (st.mode === 'sea' && big) fee += (usd * r('hmf')) / 100;
    if (st.mode === 'courier' && big) fee += r('formal');
    if (st.mode !== 'courier' && big) fee += r('usBond');
  }
  o.vatKnown = !!d.vat || us;
  o.vat = d.vat ? (o.goods + o.freight + o.duty) * (r('vat.' + st.dest) / 100) : 0;
  const serve = st.mode === 'courier' ? Math.max(r('advMin'), ((o.duty / fx + (us ? fee : o.vat / fx)) * r('adv')) / 100) : r('broker');
  if (within) {
    o.clear = 0;
    o.clearInQuote = true;
    say('clearance', 'in the freight quotation');
    return;
  }
  o.clear = (fee + serve) * fx;
  say(
    'clearance',
    `${us ? F(fee) + (st.mode !== 'courier' && big ? ' USD customs fee and bond + ' : ' USD customs fee + ') : ''}${F(serve)} USD ${st.mode === 'courier' ? 'courier fee' : 'broker'}`,
  );
}
