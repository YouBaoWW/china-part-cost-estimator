// Version 4: faults that were left after the first repair. Usage: node recheck-v4.test.mjs [source folder]
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url)),
  root = path.resolve(process.argv[2] || path.join(here, '..')),
  load = (f) => import(pathToFileURL(path.join(root, f)).href),
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'recheck4-'));
process.on('exit', () => fs.rmSync(dir, { recursive: true, force: true }));
const { runFull } = await load('api.mjs'),
  { nodeEnv, endReader } = await load('env-node.mjs');
let bad = 0;
const yes = async (n, f) => {
    let r;
    try {
      r = await f();
    } catch (e) {
      r = String(e?.stack || e).slice(0, 400);
    }
    if (r === true) console.log('ok', n);
    else {
      bad++;
      console.log('WRONG', n, JSON.stringify(r)?.slice(0, 700));
    }
  },
  env = { ...nodeEnv(dir), today: () => '2026-12-25' },
  run = (f, q) => runFull(f, q, env),
  codes = (R) => [...(R.errors || []), ...(R.warnings || [])].map((w) => w.code);

/* ---------- drawings ---------- */
const line = (l, a, b, c, d) => `0\nLINE\n8\n${l}\n10\n${a}\n20\n${b}\n11\n${c}\n21\n${d}\n`,
  poly = (l, pts) => `0\nLWPOLYLINE\n8\n${l}\n90\n${pts.length}\n70\n1\n${pts.map(([x, y]) => `10\n${x}\n20\n${y}\n`).join('')}`,
  rect = (l, x, y, w, h) =>
    poly(l, [
      [x, y],
      [x + w, y],
      [x + w, y + h],
      [x, y + h],
    ]),
  lines = (l, x, y, w, h) =>
    line(l, x, y, x + w, y) + line(l, x + w, y, x + w, y + h) + line(l, x + w, y + h, x, y + h) + line(l, x, y + h, x, y);
const dxf = (name, ...e) => {
  fs.writeFileSync(
    path.join(dir, name),
    `0\nSECTION\n2\nHEADER\n9\n$INSUNITS\n70\n4\n0\nENDSEC\n0\nSECTION\n2\nENTITIES\n${e.join('')}0\nENDSEC\n0\nEOF\n`,
  );
  return name;
};
const cost = (part, more = {}) =>
    run('estimate_cost', {
      parts: [{ process: 'sheet_metal', material: 'AL_5052', ...part }],
      quantities: [50],
      destination: 'DE',
      freight: 'ex_works',
      seller: 'factory',
      ...more,
    }),
  each = (R) => R.answer?.factory_per_product,
  bends = (R) => R.parts?.[0]?.recognized?.bends;
// The blank of a box: the corners are cut out, so the four bend lines meet the inner corners of the outline.
const cross = [
  [30, 0],
  [270, 0],
  [270, 30],
  [300, 30],
  [300, 120],
  [270, 120],
  [270, 150],
  [30, 150],
  [30, 120],
  [0, 120],
  [0, 30],
  [30, 30],
];
await yes('box blank: bend lines on the cut layer count like bend lines on a layer of their own', async () => {
  const a = await cost({ file: dxf('tray0.dxf', poly('0', cross), lines('0', 30, 30, 240, 90)), thickness_mm: 1.5 }),
    b = await cost({ file: dxf('trayB.dxf', poly('0', cross), lines('BEND', 30, 30, 240, 90)), thickness_mm: 1.5 });
  return (
    (bends(a) === 4 && bends(b) === 4 && Math.abs(each(a) - each(b)) < 0.005 && codes(a).includes('CORNER_LINES')) || [
      bends(a),
      bends(b),
      each(a),
      each(b),
      codes(a),
    ]
  );
});
for (const l of ['CENTER', 'HIDDEN', '中心线'])
  await yes(`lines from edge to edge on the ignored layer ${l} are named`, async () => {
    const R = await cost({
      file: dxf('c.dxf', rect('0', 0, 0, 200, 120), line(l, 50, 0, 50, 120), line(l, 150, 0, 150, 120)),
      thickness_mm: 2,
    });
    return (
      (bends(R) === 0 && R.warnings.some((w) => w.code === 'LINES_ACROSS' && w.detail.en.includes(l) && w.detail.zh.includes(l))) ||
      codes(R)
    );
  });
await yes('the edges of a bend zone beside a counted bend line are not called bends', async () => {
  const R = await cost({
    file: dxf(
      'zone.dxf',
      rect('0', 0, 0, 200, 120),
      ...[50, 150].map((x) => line('BEND', x, 0, x, 120)),
      ...[46, 54, 146, 154].map((x) => line('BEND_EXTENT', x, 0, x, 120)),
    ),
    thickness_mm: 2,
  });
  return (bends(R) === 2 && !codes(R).includes('LINES_ACROSS')) || [bends(R), R.warnings];
});
await yes('an outline of single lines on a layer that reads like bends is the outline', async () => {
  const mk = (n, l) => dxf(n, lines(l, 0, 0, 200, 120), '0\nCIRCLE\n8\nHOLES\n10\n100\n20\n60\n40\n20\n'),
    a = await cost({ file: mk('o1.dxf', 'BEND_BRACKET'), thickness_mm: 2 }),
    b = await cost({ file: mk('o2.dxf', 'CUT'), thickness_mm: 2 });
  return (
    (Math.abs(each(a) - each(b)) < 0.005 && bends(a) === 0 && codes(a).includes('BEND_LAYER_SHAPES')) || [
      each(a),
      each(b),
      codes(a),
      a.errors,
    ]
  );
});
await yes('the two edges of a bend zone are noticed in thick sheet as well', async () => {
  const e = (d) => [rect('0', 0, 0, 200, 120), line('BEND', 60, 0, 60, 120), line('BEND', 60 + d, 0, 60 + d, 120)],
    a = await cost({ file: dxf('z4.dxf', ...e(7)), thickness_mm: 4 }),
    b = await cost({ file: 'z4.dxf', thickness_mm: 1.5 });
  return (codes(a).includes('BEND_PAIRS') && !codes(b).includes('BEND_PAIRS')) || [codes(a), codes(b)];
});
await yes('a folded size that the sheet cannot give is named, a possible one is not', async () => {
  const f = (l, w, folded) => cost({ length_mm: l, width_mm: w, thickness_mm: 1.5, bends: 4, folded_size_mm: folded }),
    odd = [
      await f(180, 120, [180, 120, 18]),
      await f(400, 300, [400, 300, 30]),
      await cost({ length_mm: 800, width_mm: 600, thickness_mm: 1, bends: 4, folded_size_mm: [100, 100, 60] }),
    ],
    fine = [await f(800, 600, [600, 400, 100]), await f(180, 120, [150, 90, 15]), await f(300, 200, [220, 200, 40])],
    has = (R) => codes(R).includes('FOLDED_SIZE_UNLIKELY');
  return (odd.every(has) && !fine.some(has)) || [odd.map(has), fine.map(has)];
});
await yes('a molded wall below the published smallest wall is named', async () => {
  const w = (h) =>
      cost({
        process: 'injection_molding_soft_tool',
        material: 'ABS',
        length_mm: 100,
        width_mm: 80,
        height_mm: 60,
        volume_percent: 10,
        thickness_mm: h,
      }).then(codes),
    a = await cost({ process: 'injection_molding_soft_tool', material: 'ABS', length_mm: 200, width_mm: 150, height_mm: 0.9 });
  return a.status === 'error' || codes(a).includes('THIN_TO_MOLD') || codes(a);
});
await yes('a part that cannot be priced is not called a wrong field', async () => {
  const R = await cost({ file: dxf('open.dxf', line('0', 0, 0, 200, 0), line('0', 200, 0, 200, 120)), thickness_mm: 2 });
  return (R.status === 'error' && /Nothing in the request is wrong/.test(R.next_step.en)) || R.next_step || R.status;
});
await yes('laser with acrylic leads to laser cutting', async () => {
  const f = async (material) =>
    (await cost({ process: 'laser', material, length_mm: 100, width_mm: 80, thickness_mm: 3 })).errors?.[0]?.did_you_mean;
  return (
    ((await f('ACRYLIC')) === 'laser_cut_plastic_or_wood' && (await f('AL_5052')) === 'sheet_metal') || [
      await f('ACRYLIC'),
      await f('AL_5052'),
    ]
  );
});
await yes('the accuracy names a finish and a size that no compared part had', async () => {
  const a = await cost({ length_mm: 1500, width_mm: 800, thickness_mm: 2 }),
    b = await cost({ length_mm: 200, width_mm: 120, thickness_mm: 2 });
  return (
    (/a side above \d+ mm \(here 1500 mm\)/.test(a.accuracy.text.en) &&
      /1500 mm/.test(a.accuracy.text.zh) &&
      !/None of these parts had/.test(b.accuracy.text.en)) ||
    a.accuracy.text
  );
});

/* ---------- the start record that versions 4 and 5 wrote ---------- */
await yes('a record made from the example of the start record says so everywhere', async () => {
  const P = {
      schema: 'project/1',
      project: { id: 'my-project', title_en: 'My project' },
      sources: [
        {
          id: 'S1',
          kind: 'buyer_message',
          party: 'BUYER',
          received: '2026-12-01',
          text: 'I want to make about 30 desk lamps with an aluminum base.',
        },
      ],
      parties: [{ id: 'BUYER', role: 'buyer', name: 'Buyer' }],
      parts: [],
      lines: [
        {
          id: 'L1',
          field: 'quantity_batch',
          value: { v: 30, unit: 'products', status: 'said', basis: 'stated', src: ['S1'], quote: 'about 30 desk lamps', by: 'BUYER' },
        },
      ],
    },
    o = [];
  for (const [f, q] of [
    ['plan_schedule', { product: { cnc_parts: true }, destination: 'DE', freight_mode: 'air_freight' }],
    [
      'estimate_cost',
      {
        parts: [{ process: 'cnc_milling', material: 'AL_6061', length_mm: 100, width_mm: 60, height_mm: 20 }],
        destination: 'DE',
        freight: 'courier',
      },
    ],
  ]) {
    const r = await run(f, { project: P, ...q });
    if (!codes(r).includes('START_RECORD_NOT_EDITED')) o.push([f, codes(r)]);
  }
  return !o.length || o;
});

console.log(bad ? bad + ' WRONG' : 'ALL PASS');
endReader?.();
process.exit(bad ? 1 : 0);
