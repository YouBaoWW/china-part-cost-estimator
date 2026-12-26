// The seventh version. Part 1: the twelve faults that had to be repaired, each fails on version 6. Part 2: the smaller ones. Run: node test/seventh.test.mjs [source folder]
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url)),
  src = path.resolve(process.argv[2] || path.join(here, '..')),
  load = (f) => import('file:///' + path.join(src, f).replace(/\\/g, '/'));
const { runFull, view } = await load('api.mjs'),
  { page } = await load('people.mjs'),
  { nodeEnv } = await load('env-node.mjs'),
  PS = await load('page-state.mjs'),
  { mapResult } = await load('decision-view.mjs');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'seven-')),
  env = nodeEnv(dir);
process.on('exit', () => fs.rmSync(dir, { recursive: true, force: true }));
for (const f of fs.readdirSync(path.join(here, 'drawings')))
  if (f.endsWith('.step')) fs.copyFileSync(path.join(here, 'drawings', f), path.join(dir, f));
let bad = 0;
const failed = new Set(),
  yes = async (name, f) => {
    let v,
      why = '';
    try {
      v = await f();
    } catch (e) {
      why = ' ' + e.message.slice(0, 200);
    }
    if (v !== true) {
      bad++;
      failed.add(name.split(' ')[0]);
      console.log('WRONG', name + why, JSON.stringify(v)?.slice(0, 400) ?? '');
    } else console.log('ok', name);
  };
const go = (parts, more = {}) =>
    runFull('estimate_cost', { parts, quantities: [20], destination: 'US', freight: 'ex_works', ...more }, env),
  read = (file) => runFull('read_part_file', { file }, env),
  md = (R, l = 'zh') => page('estimate_cost', R, l),
  codes = (R) => (R.warnings || []).map((w) => w.code),
  warn = (R, c) => (R.warnings || []).find((w) => w.code === c),
  price = (R, s = 'factory') => R.answer[s].factory_per_product,
  near = (a, b, k = 0.01) => Math.abs(a - b) <= k * Math.max(Math.abs(b), 1),
  all = (R) => JSON.stringify(R),
  brief = (R) => [R.status, R.errors?.map((e) => e.detail.en), codes(R), R.answer?.factory?.factory_per_product];
const line = (l, a, b, c, d) => `0\nLINE\n8\n${l}\n10\n${a}\n20\n${b}\n11\n${c}\n21\n${d}\n`,
  poly = (l, pts, closed = 1) =>
    `0\nLWPOLYLINE\n8\n${l}\n90\n${pts.length}\n70\n${closed}\n${pts.map(([x, y]) => `10\n${x}\n20\n${y}\n`).join('')}`,
  box = (l, x, y, w, h, closed = 1) =>
    poly(
      l,
      [
        [x, y],
        [x + w, y],
        [x + w, y + h],
        [x, y + h],
      ],
      closed,
    ),
  circle = (l, x, y, r) => `0\nCIRCLE\n8\n${l}\n10\n${x}\n20\n${y}\n40\n${r}\n`;
let n = 0,
  unit = 4;
const dxf = (...e) => {
    const f = `s${++n}.dxf`;
    fs.writeFileSync(
      path.join(dir, f),
      `0\nSECTION\n2\nHEADER\n9\n$INSUNITS\n70\n${unit}\n0\nENDSEC\n0\nSECTION\n2\nENTITIES\n${e.join('')}0\nENDSEC\n0\nEOF\n`,
    );
    return f;
  },
  flat = (file, more = {}) => ({ file, material: 'AL_5052', thickness_mm: 2, ...more });

/* ---------- 1 the decision map ---------- */
const idea = (text, more = {}) => ({
    id: 'i' + ++n,
    kind: 'idea',
    text,
    exact_words: '',
    said_by: 'Buyer',
    said_on: null,
    status: 'in_answer',
    note: null,
    children: [],
    ...more,
  }),
  ask = (more) => ({
    id: 'D' + ++n,
    group: 'A',
    question: 'Which wall?',
    answer: '1.5 mm steel',
    status: 'settled',
    recorded_in: 'Drawing A',
    decided_on: null,
    line_ids: [],
    discussion: [],
    history: [],
    ...more,
  }),
  MAP = (...decisions) =>
    mapResult(
      { schema: 'project/1', project: { id: 'x', title_en: 'Map' }, parties: [], sources: [], parts: [], lines: [], decisions },
      '2026-12-25',
    ),
  next = (R) => R.next_step.zh,
  DONE = /都定了/;
await yes('1 an answer that lacks a number of its idea', () => {
  const t = next(MAP(ask({ discussion: [idea('Mask 9 mm around the stud')] })));
  return (!DONE.test(t) && /Which wall\?/.test(t) && /9/.test(t)) || t;
});
await yes('1 settled with an empty answer', () => {
  const t = next(MAP(ask({ question: 'Which color?', answer: '' })));
  return (!DONE.test(t) && /没有答案/.test(t) && /Which color\?/.test(t)) || t;
});
await yes('1 an open question below a settled one', () => {
  const t = next(MAP(ask({ discussion: [idea('Steel', { children: [{ ...idea('Who bends it?'), kind: 'question', status: 'open' }] })] })));
  return (!DONE.test(t) && /Who bends it\?/.test(t)) || t;
});
await yes('1 a map without a question', () => {
  const t = next(MAP());
  return (!DONE.test(t) && /还没有问题/.test(t)) || t;
});
await yes('1 control: a map where everything is settled says so', () => DONE.test(next(MAP(ask({})))));

/* ---------- 2 one fact with two settled values ---------- */
const bracket = () => JSON.parse(fs.readFileSync(path.join(here, '..', '..', 'examples', 'bracket', 'project.json'), 'utf8')),
  put = (name, P) => {
    fs.writeFileSync(path.join(dir, name), JSON.stringify(P));
    return name;
  };
const twice = (field, change, first = false) => {
  const P = bracket(),
    L = P.lines.find((l) => l.field === field && l.value.status === 'settled'),
    M = structuredClone(L);
  M.id = 'L900';
  M.value.v = change(M.value.v);
  first ? P.lines.unshift(M) : P.lines.push(M);
  return [put(`two${++n}.json`, P), L.id, L.value.v];
};
await yes('2 cost: both values, both ids, the one that is used, and on top of the page', async () => {
  const [project, id, v] = twice('quantity_batch', () => 730),
    R = await runFull('estimate_cost', { project, freight: 'courier' }, env),
    w = warn(R, 'TWO_VALUES'),
    top = md(R).split('\n').slice(0, 3).join(' ');
  return (
    (R.answer.factory.quantity !== 730 &&
      R.answer.quantity !== 730 &&
      [String(v), '730', id, 'L900'].every((x) => w?.detail.zh.includes(x) && top.includes(x)) &&
      w.used === id) || [w, top]
  );
});
await yes('2 dates: the same', async () => {
  const [project, id] = twice('quantity_batch', () => 730),
    R = await runFull('plan_schedule', { project }, env),
    w = warn(R, 'TWO_VALUES');
  return (w?.detail.en.includes('730') && w.detail.en.includes(id)) || [R.errors, codes(R)];
});
await yes('2 another field: the material of one part', async () => {
  const [project, id] = twice('material', () => '7075-T6'),
    R = await runFull('estimate_cost', { project, freight: 'courier' }, env),
    w = warn(R, 'TWO_VALUES');
  return (w?.detail.en.includes('7075-T6') && w.detail.en.includes(id)) || [R.errors, codes(R)];
});
await yes('2 control: the same value twice is no question', async () => {
  const [project] = twice('quantity_batch', (v) => v),
    R = await runFull('estimate_cost', { project, freight: 'courier' }, env);
  return !warn(R, 'TWO_VALUES') || codes(R);
});

/* ---------- 3 sizes in inches, centimeters, meters and feet ---------- */
const said = (R) => R.errors?.map((e) => e.detail.en + e.detail.zh).join(' ') || '';
for (const [u, k, how] of [
  ['in', 25.4, '25.4'],
  ['cm', 10, '10'],
  ['m', 1000, '1000'],
  ['ft', 304.8, '304.8'],
])
  await yes(`3 length_${u}: the error names the factor and the converted size`, async () => {
    const R = await go([{ process: 'cnc_milling', material: 'AL_6061', ['length_' + u]: 3, ['width_' + u]: 2, height_mm: 10 }]),
      t = said(R);
    return (
      (R.status === 'error' && t.includes(how) && t.includes(String(+(3 * k).toFixed(4))) && t.includes(String(+(2 * k).toFixed(4)))) || t
    );
  });
await yes('3 a tiny sheet part with two bends: is that in millimeters?', async () => {
  const R = await go([{ process: 'sheet_metal', material: 'STEEL_SPCC', thickness_mm: 1.5, bends: 2, length_mm: 12, width_mm: 7 }]);
  return (R.status === 'ok' && !!warn(R, 'SIZE_UNIT_DOUBT')) || brief(R);
});
await yes('3 control: the same part at its right size gets no question', async () => {
  const R = await go([{ process: 'sheet_metal', material: 'STEEL_SPCC', thickness_mm: 1.5, bends: 2, length_mm: 304.8, width_mm: 177.8 }]);
  return (R.status === 'ok' && !warn(R, 'SIZE_UNIT_DOUBT')) || brief(R);
});

/* ---------- 4 drawing_unit belongs to a DXF ---------- */
await yes('4 typed sizes with drawing_unit inch stop', async () => {
  const R = await go([{ process: 'cnc_milling', material: 'AL_6061', length_mm: 5, width_mm: 3, height_mm: 1, drawing_unit: 'inch' }]);
  return (
    (R.status === 'error' && R.errors.some((e) => e.pointer === '/parts/0/drawing_unit') && /DXF/.test(said(R)) && /127/.test(said(R))) ||
    brief(R)
  );
});
await yes('4 a STEP file with drawing_unit inch stops', async () => {
  const R = await go([{ file: 'sharp-u-2mm.step', material: 'AL_5052', drawing_unit: 'inch' }]);
  return (R.status === 'error' && /DXF/.test(said(R))) || brief(R);
});
await yes('4 "unit" and "units" are not sent to drawing_unit', async () => {
  for (const k of ['unit', 'units']) {
    const R = await go([{ process: 'cnc_milling', material: 'AL_6061', length_mm: 5, width_mm: 3, height_mm: 1, [k]: 'inch' }]);
    if (
      R.status !== 'error' ||
      R.errors.some((e) => /drawing_unit/.test(all(e.did_you_mean)) || /drawing_unit/.test(e.detail.en)) ||
      !/25\.4/.test(said(R))
    )
      return R.errors;
  }
  return true;
});
await yes('4 control: a DXF in inches is still converted', async () => {
  unit = 0;
  const f = dxf(box('0', 0, 0, 8, 5));
  unit = 4;
  const a = await go([flat(f, { drawing_unit: 'inch' })]),
    b = await go([{ process: 'sheet_metal', material: 'AL_5052', thickness_mm: 2, length_mm: 203.2, width_mm: 127 }]);
  return near(price(a), price(b)) || [brief(a), brief(b)];
});

/* ---------- 5 the cost page fills nothing in without saying so (the page itself: seventh-pages) ---------- */
await yes('5 an unknown country stays empty and is not replaced', () => {
  const s = PS.costState({ parts: [], quantities: [50], destination: { country: 'Japan' }, freight: { mode: 'courier' } }),
    o = s.o || s;
  return (JSON.stringify(s).includes('Japan') && !JSON.stringify(s).includes('"US"')) || s;
});

/* ---------- 6 more than 60 outlines ---------- */
await yes('6 90 different plates in one drawing cost the same as three drawings of 30', async () => {
  const P = Array.from({ length: 90 }, (_, i) => box('0', (i % 10) * 200, Math.floor(i / 10) * 200, 60 + i, 50 + i / 2)),
    a = await go([flat(dxf(...P))], { seller: 'factory' }),
    b = await go(
      [0, 30, 60].map((k) => flat(dxf(...P.slice(k, k + 30)))),
      { seller: 'factory' },
    ),
    p = (R) => R.answer.factory_per_product;
  return (a.status === 'ok' && near(p(a), p(b), 0.002) && a.parts.length === 90) || [p(a), p(b), a.parts?.length];
});

/* ---------- 7 an outer line that is not closed ---------- */
for (const l of ['FRAME', 'BORDER'])
  for (const [how, make] of [
    ['a polyline that is not closed', () => box(l, 0, 0, 180, 110, 0)],
    ['a gap of 30 mm', () => line(l, 0, 0, 180, 0) + line(l, 180, 0, 180, 110) + line(l, 180, 110, 0, 110) + line(l, 0, 110, 0, 30)],
  ])
    await yes(`7 ${l}, ${how}: right, or a warning that names the layer`, async () => {
      const R = await go([flat(dxf(make(), circle('0', 90, 55, 10)))]),
        ok = await go([flat(dxf(box('0', 0, 0, 180, 110), circle('0', 90, 55, 10)))]),
        w = warn(R, 'OPEN_OUTLINE_IGNORED');
      return near(price(R), price(ok)) || (w?.detail.en.includes(l) && R.answer.check_first.includes('OPEN_OUTLINE_IGNORED')) || brief(R);
    });
for (const [how, make] of [
  [
    'a gap of 25 mm',
    () => line('FRAME', 40, 30, 140, 30) + line('FRAME', 140, 30, 140, 80) + line('FRAME', 140, 80, 40, 80) + line('FRAME', 40, 80, 40, 55),
  ],
  ['a polyline that is not closed', () => box('FRAME', 40, 30, 100, 50, 0)],
])
  await yes(`7 a window with ${how}`, async () =>
    warn(await go([flat(dxf(box('0', 0, 0, 180, 110), make()))]), 'OPEN_OUTLINE_IGNORED')?.detail.en.includes('FRAME'),
  );
await yes('7 control: a dimension of three lines inside the part gives no warning', async () => {
  const R = await go([
    flat(dxf(box('0', 0, 0, 180, 110), line('DIM', 40, 30, 40, 60), line('DIM', 40, 60, 100, 60), line('DIM', 100, 60, 100, 30))),
  ]);
  return !warn(R, 'OPEN_OUTLINE_IGNORED') || codes(R);
});
await yes('7 a window with a gap of 0.1 mm', async () => {
  const R = await go([
    flat(
      dxf(
        box('0', 0, 0, 180, 110),
        line('FRAME', 40, 30, 140, 30),
        line('FRAME', 140, 30, 140, 80),
        line('FRAME', 140, 80, 40, 80),
        line('FRAME', 40, 80, 40, 30.1),
      ),
    ),
  ]);
  return warn(R, 'OPEN_OUTLINE_IGNORED')?.detail.en.includes('FRAME') || brief(R);
});

/* ---------- 8 a frame of bend lines on the cutting layer ---------- */
const tray = (c, l) =>
  dxf(
    poly('0', [
      [c, 0],
      [260 - c, 0],
      [260 - c, c],
      [260, c],
      [260, 180 - c],
      [260 - c, 180 - c],
      [260 - c, 180],
      [c, 180],
      [c, 180 - c],
      [0, 180 - c],
      [0, c],
      [c, c],
    ]),
    box(l, 25, 25, 210, 130),
  );
for (const c of [22, 28]) {
  await yes(`8 notch ${c}: bends: 4 as advised gives the price of the frame on BEND`, async () => {
    const a = await go([flat(tray(c, '0'), { bends: 4 })]),
      b = await go([flat(tray(c, 'BEND'))]);
    return (near(price(a), price(b)) && !warn(a, 'BOX_ON_CUT')) || [brief(a), brief(b)];
  });
  await yes(`8 notch ${c}: the warning says what the frame counts as now`, async () => {
    const w = warn(await go([flat(tray(c, '0'))]), 'BOX_ON_CUT');
    return (
      ((c === 28 ? /another plate|second plate|plate/ : /opening/).test(w?.detail.en) && (c === 28 ? /板/ : /开口/).test(w.detail.zh)) || w
    );
  });
}

/* ---------- 9 a line across the part beside real bends ---------- */
const three = (...o) =>
  dxf(box('0', 0, 0, 220, 90), line('BEND', 50, 0, 50, 90), line('BEND', 120, 0, 120, 90), line('CENTER', 180, -5, 180, 95), ...o);
await yes('9 the warning states the total, and that a center line needs nothing', async () => {
  const w = warn(await go([flat(three())]), 'LINES_ACROSS');
  return (/bends: 3/.test(w?.detail.en) && !/bends: 1/.test(w.detail.en) && /中心线/.test(w.detail.zh)) || w;
});
await yes('9 after bends: 3 it is not said again', async () => {
  const R = await go([flat(three(), { bends: 3 })]);
  return (R.status === 'ok' && !warn(R, 'LINES_ACROSS')) || brief(R);
});
await yes('9 fewer bends than the drawing shows: that is said', async () => {
  const R = await go([flat(three(), { bends: 1 })]);
  return (!!warn(R, 'BENDS_BELOW_DRAWING') && !warn(R, 'LINES_ACROSS')) || brief(R);
});

/* ---------- 10 sheet parts with sharp corners ---------- */
for (const [f, bends] of [
  ['sharp-u-2mm', 2],
  ['sharp-z-2mm', 2],
  ['sharp-hat-2mm', 4],
])
  for (const more of [{}, { process: 'sheet_metal' }])
    await yes(`10 ${f}${more.process ? ' with sheet_metal' : ''}: ${bends} bends`, async () => {
      const R = await go([{ file: f + '.step', material: 'AL_5052', ...more }]),
        r = R.parts?.[0]?.recognized;
      return (r?.process === 'sheet_metal' && r.bends === bends && price(R) < 6) || brief(R);
    });
await yes('10 a channel of 5 mm with sharp corners is milled as before, and the price as bent sheet stands beside it', async () => {
  const R = await go([{ file: 'sharp-u-5mm.step', material: 'AL_6061' }]),
    x = R.answer?.process_prices?.other;
  return (R.parts?.[0]?.recognized.process === 'cnc_milling' && x?.length === 1 && x[0].process === 'sheet_metal') || [brief(R), x];
});
await yes('10 the same channel in a sheet alloy, or stated as sheet, is bent', async () => {
  const a = await go([{ file: 'sharp-u-5mm.step', material: 'AL_5052' }]),
    b = await go([{ file: 'sharp-u-5mm.step', material: 'AL_6061', process: 'sheet_metal' }]);
  return (
    [a, b].every((R) => R.parts?.[0]?.recognized.process === 'sheet_metal' && R.parts[0].recognized.bends === 2) || [brief(a), brief(b)]
  );
});

/* ---------- 11 round parts in any position ---------- */
await yes('11 six equal pins at different angles are one design at the price of the parallel ones', async () => {
  const a = await go([{ file: 'pins-tilted.step', material: 'AL_6061' }]),
    b = await go([{ file: 'pins-parallel.step', material: 'AL_6061' }]);
  return (
    (near(price(a), price(b)) && a.parts.length === 1 && a.parts[0].pieces === b.parts[0].pieces) || [brief(a), brief(b), a.parts?.length]
  );
});
await yes('11 a tilted disc is measured along its own axis', async () => {
  const R = await read('disc-tilted.step'),
    p = R.answer.parts ? R.parts[0] : null,
    s = [...p.size_mm].sort((a, b) => b - a);
  return (near(s[0], 80, 0.002) && near(s[1], 80, 0.002) && near(s[2], 10, 0.01) && !warn(R, 'SIZE_BEYOND_PRICES')) || [s, codes(R)];
});

/* ---------- 12 holes are not in the platform price ---------- */
const block = (holes) => ({
    process: 'cnc_milling',
    material: 'AL_6061',
    length_mm: 150,
    width_mm: 100,
    height_mm: 12,
    holes,
    ...(holes ? { hole_diameter_mm: 5 } : {}),
  }),
  disc = (holes) => ({
    process: 'cnc_turning',
    material: 'AL_6061',
    diameter_mm: 85,
    length_mm: 15,
    holes,
    ...(holes ? { hole_diameter_mm: 4 } : {}),
  }),
  NOTE = /平台价没有算孔/;
await yes('12 many holes: the reason is the holes, not overhead', async () => {
  const R = await go([block(200)]),
    t = md(R);
  return (
    (NOTE.test(t) && /主要差在孔/.test(t) && !/管理费和利润/.test(t.split('\n').find((l) => /主要差在/.test(l)) || '')) ||
    t.split('\n').find((l) => /不算运费|平台价/.test(l))
  );
});
await yes('12 a turned part with holes: the note stands there', async () => {
  const t = md(await go([disc(24)], { quantities: [1] }));
  return NOTE.test(t) || t.slice(0, 600);
});
await yes('12 the platform price does not change with the holes, and without holes nothing is said', async () => {
  const a = await go([block(0)]),
    b = await go([block(200)]);
  return (
    (price(a, 'online_platform') === price(b, 'online_platform') && !NOTE.test(md(a))) || [
      price(a, 'online_platform'),
      price(b, 'online_platform'),
    ]
  );
});

/* ---------- part 2: the first six are faults that the fifth version brought in ---------- */
await yes('b1 twelve toothed discs that differ by 0.2 mm in a hole are read in less than 2.5 seconds', async () => {
  const gear = (cx, k) =>
      poly(
        '0',
        Array.from({ length: 240 }, (_, i) => {
          const r = i % 4 < 2 ? 40 : 37,
            a = (i * Math.PI) / 120;
          return [cx + r * Math.cos(a), r * Math.sin(a)];
        }),
      ) +
      circle('0', cx + 15 + k * 0.2, 0, 3) +
      circle('0', cx, 0, 5),
    f = dxf(...Array.from({ length: 12 }, (_, k) => gear(k * 100, k))),
    t = Date.now(),
    R = await go([flat(f)], { seller: 'factory' });
  t;
  const s = (Date.now() - t) / 1000;
  return (s < 2.5 && R.parts.length === 12) || [s, R.parts?.length];
});
const pair = () => dxf(...[0, 150].map((x) => box('0', x, 0, 100, 60) + circle('0', x + 20, 20, 3) + circle('0', x + 70, 35, 5)));
await yes('b2 body: 1 of two equal outlines is one piece, body: 2 can be chosen, and the note goes', async () => {
  const f = pair(),
    one = price(await go([flat(dxf(box('0', 0, 0, 100, 60), circle('0', 20, 20, 3), circle('0', 70, 35, 5)))]));
  for (const body of [1, 2]) {
    const R = await go([flat(f, { body })]);
    if (!(near(price(R), one) && !warn(R, 'EQUAL_OUTLINES'))) return [body, one, brief(R)];
  }
  return true;
});
await yes('b2 quantity_per_product: 2 counts every outline twice, and the note says the same number', async () => {
  const R = await go([flat(pair(), { quantity_per_product: 2 })]),
    w = warn(R, 'EQUAL_OUTLINES');
  return (R.parts[0].pieces === 80 && /\b4\b/.test(w?.detail.en)) || [R.parts[0].pieces, w];
});
await yes('b3 a window on the layer BEND_OPENING is an opening', async () => {
  for (const l of ['BEND_OPENING', 'BEND_WINDOW', 'BEND_CUTOUT']) {
    const a = await go([flat(dxf(box('0', 0, 0, 190, 110), box(l, 20, 20, 150, 70)))]),
      b = await go([flat(dxf(box('0', 0, 0, 190, 110), box('0', 20, 20, 150, 70)))]);
    if (!near(price(a), price(b))) return [l, brief(a), brief(b)];
  }
  return true;
});
await yes(
  'b8 a copper sheet, a titanium part and a plate of 30 mm have no price: the other plate is priced and the odd one is named',
  async () => {
    const plate = { name: 'plate', process: 'sheet_metal', material: 'AL_5052', length_mm: 130, width_mm: 80, thickness_mm: 1.5 };
    for (const odd of [
      { process: 'sheet_metal', material: 'COPPER_C110', length_mm: 100, width_mm: 60, thickness_mm: 2 },
      { process: 'cnc_milling', material: 'TITANIUM_TC4', length_mm: 60, width_mm: 40, height_mm: 10 },
      { process: 'sheet_metal', material: 'STEEL_SPCC', length_mm: 100, width_mm: 60, thickness_mm: 30 },
    ]) {
      const R = await go([plate, { name: 'odd', ...odd }], { quantities: [50], freight: 'courier' });
      if (!(R.status === 'ok' && warn(R, 'PART_WITHOUT_PRICE')?.detail.en.includes('odd'))) return [odd, brief(R)];
    }
    return true;
  },
);
await yes('b7 PLA with a thickness is priced as printing', async () => {
  const R = await go([{ material: 'PLA', length_mm: 90, width_mm: 60, thickness_mm: 3 }]);
  return R.parts?.[0]?.recognized.process === 'printing_3d' || brief(R);
});
await yes('b11 40 castings: the price gap is explained by the molds, not by cutting', async () => {
  const t = md(
      await go([{ process: 'vacuum_casting', length_mm: 90, width_mm: 60, height_mm: 30, volume_percent: 20 }], {
        quantities: [40],
        destination: 'DE',
      }),
      'en',
    ),
    l = t.split('\n').find((x) => /mostly because of/.test(x));
  return (/mold/.test(l) && !/because of cutting/.test(l)) || l;
});
await yes('b12 asking for a small quantity as well does not take the large one away', async () => {
  const p = [
      { process: 'sheet_metal', material: 'AL_5052', length_mm: 120, width_mm: 80, thickness_mm: 1.5 },
      { process: 'cnc_turning', material: 'AL_6061', diameter_mm: 20, length_mm: 20, volume_percent: 70 },
    ],
    a = await go(p, { seller: 'online_platform', quantities: [60] }),
    b = await go(p, { seller: 'online_platform', quantities: [60, 5] });
  return (
    (a.answer.quantity === b.answer.quantity && a.answer.factory_per_product === b.answer.factory_per_product) || [
      a.answer.quantity,
      b.answer.quantity,
    ]
  );
});
await yes('b4 a solid L block with sharp corners: the milled price stands beside the sheet price', async () => {
  const R = await go([{ file: 'solid-l-6mm.step' }]);
  return R.answer.process_prices?.other.some((x) => x.process === 'cnc_milling') || [codes(R), R.answer.process_prices];
});
await yes('b6 a U part with rounded bends gets no note on raised features', async () => {
  const R = await go([{ file: 'u-inner-radius.step', material: 'AL_5052' }]);
  return (R.status === 'ok' && !warn(R, 'RAISED_FEATURES')) || brief(R);
});
await yes('b10 a shape made of many small facets: printed or milled is asked', async () => {
  const R = await go([{ file: 'faceted-horn.step' }], { quantities: [10] });
  return (!!warn(R, 'PROCESS_UNCERTAIN') && R.answer.process_prices.other.some((x) => x.process === 'printing_3d')) || brief(R);
});
await yes('b15 assembly with minutes is priced: the first question is the item without a price', async () => {
  const R = await go([block(0)], {
      bought_items: [{ name: 'LED driver' }, { name: 'Assembly', kind: 'assembly', minutes_per_product: 12 }],
    }),
    q = R.questions[0];
  return (
    (/LED driver/.test(all(q)) && !R.questions.some((x) => /[Aa]ssembly: no price|组装还没有价/.test(all(x)))) || R.questions.slice(0, 3)
  );
});
await yes('b14 height_mm of a sheet part is not dropped without a word', async () => {
  const R = await go([
    { process: 'sheet_metal', material: 'AL_5052', length_mm: 100, width_mm: 80, height_mm: 40, thickness_mm: 2, bends: 2 },
  ]);
  return R.status === 'error' ? /flat|folded_size_mm/.test(said(R)) : codes(R).some((c) => /SIZE_NOT_USED/.test(c)) || brief(R);
});
await yes('b17 a missing freight comes with the words that can stand there', async () => {
  const R = await runFull('estimate_cost', { parts: [block(0)], quantities: [20], destination: 'US' }, env),
    e = R.errors.find((x) => x.pointer === '/freight');
  return e?.allowed?.includes('courier') || e;
});
await yes('b18 without a price the first sentence is the reason', async () => {
  const R = await go([{ process: 'sheet_metal', material: 'STEEL_SPCC', length_mm: 200, width_mm: 100, thickness_mm: 25, bends: 1 }]),
    t = page('estimate_cost', R, 'zh').split('\n')[0];
  return (R.status === 'error' && !/输入有/.test(t) && /25/.test(t)) || t;
});

/* ---------- part 3: small things ---------- */
await yes('c1 bend lines of an acrylic plate are named', async () => {
  const R = await go([
    {
      file: dxf(box('CUT', 0, 0, 200, 100), line('BEND', 50, 0, 50, 100)),
      material: 'ACRYLIC',
      process: 'laser_cut_plastic_or_wood',
      thickness_mm: 3,
    },
  ]);
  return /bend/.test(warn(R, 'BENDS_BELOW_DRAWING')?.detail.en) || brief(R);
});
await yes('c2 a request in UTF-16, as Windows PowerShell writes it', () => {
  fs.writeFileSync(
    path.join(dir, 'u16.json'),
    Buffer.concat([
      Buffer.from([255, 254]),
      Buffer.from(JSON.stringify({ parts: [block(0)], quantities: [20], destination: 'US', freight: 'ex_works' }), 'utf16le'),
    ]),
  );
  const r = spawnSync(process.execPath, [path.join(src, 'cli.mjs'), 'estimate_cost', path.join(dir, 'u16.json')], { encoding: 'utf8' });
  return JSON.parse(r.stdout).status === 'ok' || r.stdout.slice(0, 300);
});
await yes('c3 a removed function says what takes its place', () => {
  const r = spawnSync(process.execPath, [path.join(src, 'cli.mjs'), 'check_' + 'project', 'x.json'], { encoding: 'utf8' });
  return (r.status === 2 && /check-china-factory-order/.test(r.stdout + r.stderr)) || r.stdout.slice(0, 300);
});
await yes('c4 one piece only: no word of a batch', async () => {
  for (const p of [
    { process: 'cnc_milling', material: 'SS_304', length_mm: 60, width_mm: 40, height_mm: 20 },
    { process: 'cnc_turning', material: 'SS_304', diameter_mm: 40, length_mm: 60 },
    { process: 'cnc_milling', material: 'SS_304', length_mm: 100, width_mm: 80, height_mm: 30, volume_percent: 30 },
  ]) {
    const t = md(await go([p], { quantities: [1] }));
    if (/摊到整批/.test(t)) return t.split('\n').find((l) => /摊到整批/.test(l));
  }
  return true;
});
await yes('c5 holes that were stated are not listed as assumed', async () => {
  const R = await go([disc(24)]);
  return !R.assumptions.some((a) => /\/holes$/.test(a.pointer)) || R.assumptions;
});
await yes('c6 layers called constructor and toString do not stop the page', async () => {
  const f = dxf(box('OUT', 0, 0, 120, 80), circle('constructor', 60, 40, 5), circle('__proto__', 30, 40, 5)),
    R = await runFull('read_part_file', { file: f, dxf_layers: { toString: 'bend' } }, env);
  return (R.status === 'ok' && page('read_part_file', R, 'zh').length > 50) || brief(R);
});

if (failed.size) console.log('wrong items:', [...failed].join(' '));
console.log(bad ? bad + ' WRONG' : 'ALL PASS');
process.exitCode = bad ? 1 : 0;
