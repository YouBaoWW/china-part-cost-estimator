// Working calendar, task network, and the two passes: from the start date, and back from the needed date.
import { DUR, HOLIDAYS, EXTRA_WORK, LNY, OFF, OFF_OF, LANES } from './plan-data.mjs';

export const day = (s) => {
  const m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(s || '');
  if (!m) return NaN;
  const t = Date.UTC(+m[1], m[2] - 1, +m[3]),
    d = new Date(t);
  return d.getUTCMonth() === m[2] - 1 && d.getUTCDate() === +m[3] ? t / 864e5 : NaN;
};
export const iso = (n) => new Date(n * 864e5).toISOString().slice(0, 10);
export const STEP_CALENDAR = {
  cn: 'factory_days_china',
  desk: 'office_days_china',
  bank: 'bank_days_china',
  own: 'working_days_buyer',
  day: 'calendar_days',
  week: 'weekdays',
};
export const weekday = (n) => new Date(n * 864e5).getUTCDay();

// How much of a normal day is worked on day n: 1, 0, or less in the slow weeks around New Year.
// off: which country's holidays count for customs, delivery and your own work. closing: the factory's own closing dates, in place of the usual New Year closing.
export function calendar(get, off, closing = []) {
  const cnOff = new Set(),
    away = new Set(),
    on = new Set(EXTRA_WORK.map(day)),
    shut = new Set(),
    slow = new Set(),
    mine = new Set((OFF[off]?.days || []).map((x) => day(x[0])));
  for (const [a, b] of HOLIDAYS)
    for (let n = day(a); n <= day(b); n++) {
      cnOff.add(n);
      if (day(b) - day(a) >= 3) away.add(n);
    }
  const own = closing.map((c) => [day(c.from), day(c.to)]);
  for (const y of Object.values(LNY)) {
    const c = day(y),
      mineToo = own.find(([a, b]) => a <= c + 30 && b >= c - 30);
    if (mineToo) continue;
    for (let n = c - get('cnyBefore'); n <= c + get('cnyAfter'); n++) shut.add(n);
  }
  for (const [a, b] of own) for (let n = a; n <= b; n++) shut.add(n);
  for (const y of Object.values(LNY)) {
    const c = day(y);
    for (let n = c - get('slowBefore'); n <= c + get('slowAfter'); n++) slow.add(n);
  }
  const pace = Math.min(1, Math.max(0.1, get('slowPace') / 100)),
    mf = (n) => {
      const w = weekday(n);
      return w > 0 && w < 6;
    };
  const cn = (n) => {
    if (shut.has(n)) return 0;
    if (on.has(n)) return slow.has(n) ? pace : 1;
    return !mf(n) || cnOff.has(n) ? 0 : slow.has(n) ? pace : 1;
  };
  return {
    cn,
    desk: (n) => (cn(n) ? 1 : 0),
    own: (n) => (mf(n) && !mine.has(n) ? 1 : 0),
    bank: (n) => (on.has(n) || (mf(n) && !cnOff.has(n)) ? 1 : 0),
    week: (n) => (mf(n) && !shut.has(n) ? 1 : 0),
    day: () => 1,
    shut,
    closed: (n) => shut.has(n) || away.has(n),
  }; // closed: no goods leave. A holiday of up to three days counts like a weekend, when couriers still collect.
}
// First day of work and last day of work for a task of `len` days that may start on day s. A task of 0 days ends on the day before s, so that the next one can start on s.
export function ahead(work, s, len) {
  if (!(len > 0)) return [s, s - 1];
  let n = s,
    left = len,
    first = null,
    guard = 0;
  while (guard++ < 4000) {
    const w = work(n);
    if (w) {
      first ??= n;
      left -= w;
      if (left <= 1e-9) return [first, n];
    }
    n++;
  }
  return [first ?? s, n];
}
export function behind(work, f, len) {
  if (!(len > 0)) return [f + 1, f];
  let n = f,
    left = len,
    last = null,
    guard = 0;
  while (guard++ < 4000) {
    const w = work(n);
    if (w) {
      last ??= n;
      left -= w;
      if (left <= 1e-9) return [n, last];
    }
    n--;
  }
  return [n, last ?? f];
}

/* ---------- network ---------- */
export const FINISH_DAYS = { powder: 'finish', anodize: 'finish', blast: 'finishBlast', hard: 'finishHard', chrome: 'finishChrome' };
export const HOLDS = { docs: 'customsHoldDocs', xray: 'customsXray', tail: 'customsTail', exam: 'customsExam', bio: 'biosecurityAU' };
export const lane = (s) => LANES[s.dest]?.[s.mode];
export const pieces = (s) => s.qty * (s.per || 1);
export function network(s) {
  // alt: ways that run side by side, each a list of durations. The longest one counts.
  const T = [],
    add = (id, alt, pre, more = {}) => {
      T.push({ id, alt: (Array.isArray(alt) ? alt : [[alt]]).map((a) => [].concat(a)), pre: pre.filter(Boolean), ...more });
      return id;
    };
  const metal = s.cnc || s.sheet,
    fin = metal && s.finish ? FINISH_DAYS[s.finishKind] || 'finish' : null,
    look = metal && s.cosmetic,
    pay = !s.shop;
  let last = null;
  const seq = (id, alt, more) => {
    last = add(id, alt, [last], more);
    return last;
  };
  if (s.stage < 1) seq('files', 'files');
  if (s.stage < 2 && pay) seq('quotes', 'quotes'); // an instant-quote site shows its price on upload: no search for a supplier
  if (s.contract && s.stage < 3) seq('contract', 'contract');
  if (s.stage < 3) seq('dfm', s.shop ? 'dfmShop' : 'dfm');
  const rounds = s.stage >= 3 ? 0 : s.rounds;
  let lastBuild = null,
    beforeLast = last;
  for (let i = 1; i <= rounds; i++) {
    const r = { round: i, rounds },
      f = fin && !(s.rawProto && i < rounds) ? [fin] : [];
    if (i === rounds) beforeLast = last;
    if (pay) seq('payP' + i, 'pay', r);
    const alt = [
      ...(look ? [['cnccosProto']] : [s.cnc && ['pCnc', ...f], s.sheet && ['pSheet', ...f]]),
      (s.print || s.mold) && ['pPrint'],
      s.pcb && [s.longParts ? 'pPcbaL' : 'pPcba'],
      s.vacuum && ['vacuumCast'],
      s.cable && ['cableProto'],
    ].filter(Boolean);
    seq('build' + i, alt.length ? alt : [['pCnc']], r);
    lastBuild = last;
    seq('sample' + i, 'sample', { ...r, dispatch: true });
    seq('test' + i, 'test', r);
  }
  const ok = last; // the last prototype is approved
  let mold = null;
  if (s.mold && s.stage < 4) {
    mold = add('mold', 'mold', [
      pay ? add('payM', 'pay', [s.earlyMold && rounds ? lastBuild : ok]) : s.earlyMold && rounds ? lastBuild : ok,
    ]);
    mold = add('moldFix', 'moldFix', s.earlyMold ? [mold, ok] : [mold]);
    if (s.moldAgain) mold = add('moldRev', 'moldRevision', [mold]);
  }
  // The batch waits for the approval tests, unless the buyer takes that risk.
  let cert = null;
  if (s.pcb && s.cert) {
    const from = s.earlyCert && rounds ? lastBuild : mold || ok,
      plain = !['own', 'module'].includes(s.radio),
      queue = plain && s.labQueue;
    cert = add('cert', s.radio === 'own' ? 'radioOwn' : s.radio === 'module' ? 'radio' : queue ? 'sdocLab' : 'sdoc', [
      queue ? add('labQ', 'certQueue', [from]) : from,
    ]);
    if (s.failTest) cert = add('certFix', 'certFix', [cert]);
  }
  const gate = [ok, !s.batchEarly && cert].filter(Boolean),
    order = pay ? [add('payB', 'pay', gate)] : gate,
    parts = s.pcb && s.longParts !== false ? add('parts', 'parts', s.earlyParts && rounds ? [beforeLast || lastBuild] : order) : null,
    qty = s.qty,
    n = pieces(s),
    ends = [];
  if (metal) {
    let m = add(
      'make',
      look ? 'cnccosBatch' : s.sheet && !s.cnc && n <= 50 ? 'makeSheet' : n <= 100 ? 'make100' : n <= 500 ? 'make500' : 'make1000',
      order,
    );
    if (fin && !look) m = add('finishB', fin, [m]);
    ends.push(m);
  }
  if (s.print) ends.push(add('printB', 'print100', order));
  if (s.vacuum) ends.push(add('vacB', 'vacuumCast', order));
  if (s.cable) ends.push(add('cableB', n <= 25 ? 'cableProto' : 'cableBatch', order));
  if (s.silicone) ends.push(add('silB', 'siliconeBatch', [add('silM', 'siliconeMold', order)]));
  if (s.mold) ends.push(add('molded', 'molded', [mold, ...order]));
  if (s.pcb) ends.push(add('pcba', 'pcba', [add('boards', 'pcbBare', order), parts]));
  if (s.softcase)
    ends.push(
      add('softB', 'softCaseBatch', [add('softS', 'softCaseSample', [s.earlyPack && rounds ? beforeLast || lastBuild : ok]), ...order]),
    );
  if (s.pack) {
    const a = add('packS', 'packS', [s.earlyPack && rounds ? beforeLast || lastBuild : ok]);
    ends.push(add('packR', 'packR', s.earlyPack ? [a, ok] : [a]));
  }
  let base = ends.length ? ends : order;
  if (s.assy) base = [add('assy', qty <= 100 ? 'assy' : 'assyN', base)];
  if (s.burnin) base = [add('burn', 'burnIn', base)];
  const un = s.battery === 'new' ? add('un383', 'un383', [ok]) : null;
  if (s.inspect) {
    base = [add('inspect', 'inspect', base)];
    if (s.failInspect) base = [add('rework', 'rework', base)];
  }
  if (pay) base = [add('payF', 'pay', base)];
  const [ids, covers] = lane(s),
    has = (k) => covers.includes(k);
  if (s.exportDocs || !has('export')) base = [add('papers', 'exportDocs', base)];
  let end = add('freight', [ids], [...base, cert, un], { dispatch: true, covers });
  if (!has('customs')) end = add('customs', s.mode === 'rail' ? 'customsRail' : 'customsSea', [end]);
  if (HOLDS[s.hold]) end = add('hold', HOLDS[s.hold], [end]);
  if (!has('inland')) end = add('inland', 'inland', [end]);
  return { tasks: T, end };
}
export const idsOf = (t) => [...new Set(t.alt.flat())];
const best = (get, t) => t.alt.map((a) => a.reduce((s, id) => s + get(id), 0)).reduce((m, v, i, all) => (v > all[m] ? i : m), 0);
const len = (get, t) => t.alt[best(get, t)].reduce((s, id) => s + get(id), 0);

// Steps rarely all run long together, so the plan with margin holds one reserve: the root of the summed squares
// of (long - typical) over the steps that follow. It is counted from the end. A latest date therefore depends only
// on the steps still ahead, and does not move when earlier steps finish on time.
function reserve(tasks, get, done) {
  const sq = {},
    d = (t) => (done.has(t.id) ? 0 : Math.max(0, len((id) => get(id, 2), t) - len((id) => get(id, 1), t))),
    out = {},
    by = Object.fromEntries(tasks.map((t) => [t.id, []]));
  for (const t of tasks) for (const p of t.pre) by[p].push(t.id);
  for (let i = tasks.length - 1; i >= 0; i--) {
    const t = tasks[i],
      tail = Math.max(0, ...by[t.id].map((n) => sq[n]));
    sq[t.id] = d(t) ** 2 + tail;
    out[t.id] = Math.round(Math.sqrt(sq[t.id])) - Math.round(Math.sqrt(tail));
  }
  return out;
}

// get(id, level) returns the days for a duration. level: 0 short, 1 typical, 2 long
// s.actual and s.promised: { step id: 'YYYY-MM-DD' }, the day a step was or will be finished. Actual counts before promised, promised before calculated.
export function plan(s, get, margin) {
  const { tasks, end } = network(s),
    by = Object.fromEntries(tasks.map((t) => [t.id, t])),
    actual = s.actual || {},
    promised = s.promised || {},
    start = day(s.start),
    need = day(s.need),
    asOf = s.asOf ? day(s.asOf) : -Infinity;
  const done = new Set();
  {
    const mark = (id) => {
      if (done.has(id)) return;
      done.add(id);
      by[id].pre.forEach(mark);
    };
    for (const t of tasks) if (actual[t.id]) mark(t.id);
  }
  const more = margin ? reserve(tasks, get, done) : {},
    cal = calendar((id) => get(id, margin ? 2 : 1), OFF_OF[s.dest], s.closing || []);
  for (const t of tasks) {
    const g = (id) => get(id, 1),
      ids = t.alt[best(g, t)];
    t.base = len(g, t);
    t.len = t.base + (more[t.id] || 0);
    t.kind = DUR[ids[0]][2];
    t.work = cal[t.kind] || cal.day;
    t.next = [];
    t.done = done.has(t.id);
  }
  for (const t of tasks) for (const p of t.pre) by[p].next.push(t.id);
  // Goods leave China only on a day when the factory is open.
  const go = (t, a) => {
      if (t.dispatch && t.len > 0) while (cal.closed(a)) a++;
      return a;
    },
    leave = (t, r) => {
      if (t.dispatch && t.len > 0 && cal.closed(r[0])) {
        let a = r[0];
        while (cal.closed(a)) a--;
        return [a, a + t.len - 1];
      }
      return r;
    };
  // The needed date is the day the goods arrive.
  const back = (target) => {
    for (let i = tasks.length - 1; i >= 0; i--) {
      const t = tasks[i],
        f = t.id === end ? target : Math.min(...t.next.map((n) => by[n].ls - 1));
      [t.ls, t.lf] = leave(t, behind(t.work, f, t.len));
    }
    const left = tasks.filter((t) => !t.done);
    return Math.min(...(left.length ? left : [by[end]]).map((t) => t.ls));
  };
  for (const t of tasks) {
    const s0 = Math.max(t.pre.length ? Math.max(...t.pre.map((p) => by[p].ef + 1)) : start, t.done ? -Infinity : asOf);
    [t.es, t.ef] = ahead(t.work, go(t, s0), t.len);
    t.ready = s0;
    t.used = 'estimated';
    t.guess = t.ef;
    if (actual[t.id]) {
      t.used = 'actual';
      t.ef = day(actual[t.id]);
      t.es = Math.min(t.es, t.ef);
    } else if (promised[t.id] && !t.done) {
      const p = day(promised[t.id]);
      t.used = 'promised';
      t.early = p < s0 && t.len > 0;
      if (t.early) t.used = 'estimated';
      else {
        t.ef = p;
        if (more[t.id]) t.ef = ahead(t.work, p + 1, more[t.id])[1];
        t.es = Math.min(t.es, t.ef);
      }
    }
  }
  for (let i = tasks.length - 1; i >= 0; i--) {
    const t = tasks[i];
    if (t.done && !actual[t.id]) {
      t.used = 'before_actual';
      t.ef = Math.min(t.ef, ...t.next.filter((n) => done.has(n)).map((n) => by[n].ef));
      t.es = Math.min(t.es, t.ef);
    }
  }
  const finish = by[end].ef;
  back(finish);
  for (const t of tasks) {
    t.crit = false;
    t.free = Math.max(0, t.ls - t.es);
  } // free: calendar days the start can slip without moving the arrival
  // The path that sets the date: follow the predecessor that finished last.
  for (let t = by[end]; t;) {
    t.crit = true;
    t = t.pre.length ? t.pre.map((p) => by[p]).reduce((a, b) => (b.ef > a.ef ? b : a)) : null;
  }
  const latest = Number.isFinite(need) ? back(need) : NaN;
  return { tasks, by, end, finish, latest, start, need, slack: need - finish, cal, margin };
}
// The dates to show. A step of 0 days happens on the day when the step before it ends.
export const shown = (t, last) => {
  const [a, b] = last ? [t.ls, t.lf] : [t.es, t.ef];
  return b < a ? [b, b] : [a, b];
};
