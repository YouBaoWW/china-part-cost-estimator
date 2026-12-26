// The fifth version: reading drawings. Run: node test/draw-v5.test.mjs [source folder]
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url)),
  src = path.resolve(process.argv[2] || path.join(here, '..')),
  load = (f) => import('file:///' + path.join(src, f).replace(/\\/g, '/'));
const { runFull, view } = await load('api.mjs'),
  { page } = await load('people.mjs'),
  { nodeEnv } = await load('env-node.mjs');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'draw5-')),
  env = nodeEnv(dir);
process.on('exit', () => fs.rmSync(dir, { recursive: true, force: true }));
for (const f of fs.readdirSync(path.join(here, 'drawings')))
  if (f.endsWith('.step')) fs.copyFileSync(path.join(here, 'drawings', f), path.join(dir, f));
let bad = 0;
const yes = async (name, f) => {
  let v,
    why = '';
  try {
    v = await f();
  } catch (e) {
    why = ' ' + e.message.slice(0, 200);
  }
  if (v !== true) {
    bad++;
    console.log('WRONG', name + why, JSON.stringify(v)?.slice(0, 500) ?? '');
  } else console.log('ok', name);
};
const go = (parts, more = {}) =>
    runFull('estimate_cost', { parts, quantities: [20], destination: 'US', freight: 'ex_works', ...more }, env),
  read = (file, more = {}) => runFull('read_part_file', { file, ...more }, env),
  md = (R, l = 'zh') => page('estimate_cost', R, l),
  has = (R, c) => (R.warnings || []).some((w) => w.code === c),
  near = (a, b, k = 0.02) => Math.abs(a - b) <= k * Math.max(Math.abs(b), 1),
  price = (R, s = 'factory') => R.answer[s].factory_per_product,
  one = (R) => R.parts[0],
  codes = (R) => (R.warnings || []).map((w) => w.code);
const line = (l, a, b, c, d) => `0\nLINE\n8\n${l}\n10\n${a}\n20\n${b}\n11\n${c}\n21\n${d}\n`,
  poly = (l, pts, closed = 1) =>
    `0\nLWPOLYLINE\n8\n${l}\n90\n${pts.length}\n70\n${closed}\n${pts.map(([x, y]) => `10\n${x}\n20\n${y}\n`).join('')}`,
  box = (l, x, y, w, h) =>
    poly(l, [
      [x, y],
      [x + w, y],
      [x + w, y + h],
      [x, y + h],
    ]),
  circle = (l, x, y, r) => `0\nCIRCLE\n8\n${l}\n10\n${x}\n20\n${y}\n40\n${r}\n`;
let n = 0;
const dxf = (...e) => {
    const f = `d${++n}.dxf`;
    fs.writeFileSync(
      path.join(dir, f),
      `0\nSECTION\n2\nHEADER\n9\n$INSUNITS\n70\n4\n0\nENDSEC\n0\nSECTION\n2\nENTITIES\n${e.join('')}0\nENDSEC\n0\nEOF\n`,
    );
    return f;
  },
  turned = (pts, w, dx = 0, dy = 0) =>
    pts.map(([x, y]) => [x * Math.cos(w) - y * Math.sin(w) + dx, x * Math.sin(w) + y * Math.cos(w) + dy]);
const sheet = (file, more = {}) => ({ file, process: 'sheet_metal', material: 'AL_5052', ...more }),
  flat = (file, more = {}) => sheet(file, { thickness_mm: 2, ...more });

/* 1 sheet parts with flanged holes, half-shears and beads */
for (const [f, count, size] of [
  ['sheet-flanged-holes', 6, [160, 100]],
  ['sheet-half-shear', 2, [100, 60]],
  ['sheet-beads', 2, [200, 120]],
]) {
  await yes(`1 ${f}: read as sheet metal with its flat size`, async () => {
    const p = one(await read(f + '.step'));
    return (p.process === 'sheet_metal' && near(p.flat_size_mm[0], size[0]) && near(p.flat_size_mm[1], size[1])) || p;
  });
  await yes(`1 ${f}: sheet_metal is obeyed, and the price says what it leaves out`, async () => {
    const R = await go([sheet(f + '.step')]),
      w = (R.warnings || []).find((x) => x.code === 'RAISED_FEATURES');
    return (
      (R.status === 'ok' &&
        w?.detail.en.includes(`${count} features`) &&
        /没有算它们/.test(w.detail.zh) &&
        R.answer.check_first.includes('RAISED_FEATURES')) || [R.errors, codes(R)]
    );
  });
}
await yes('1 a bent bracket with a flanged hole stays a sheet part with one bend', async () => {
  const p = one(await read('l-bracket-flanged.step'));
  return (p.process === 'sheet_metal' && p.bends === 1) || p;
});
await yes('1 six flanged holes do not make the part six times dearer', async () => {
  const a = await go([{ file: 'sheet-flanged-holes.step', material: 'AL_5052' }]),
    b = await go([
      { process: 'sheet_metal', material: 'AL_5052', length_mm: 160, width_mm: 100, thickness_mm: 1.5, holes: 6, hole_diameter_mm: 9 },
    ]);
  return near(price(a), price(b), 0.15) || [price(a), price(b)];
});
await yes('1 a milled plate with ribs stays milled', async () => one(await read('milled-ribs.step')).process === 'cnc_milling');
await yes('1 half-shears drawn without the dent below are read as sheet metal as well', async () => {
  const p = one(await read('sheet-half-shear-solid.step'));
  return (p.process === 'sheet_metal' && near(p.flat_size_mm[0], 120)) || p;
});
await yes('1 a pressed cover with one large raised panel is a sheet part', async () => {
  const p = one(await read('sheet-large-panel.step')),
    R = await go([sheet('sheet-large-panel.step')]);
  return (p.process === 'sheet_metal' && near(p.flat_size_mm[0], 220) && R.status === 'ok' && has(R, 'RAISED_FEATURES')) || [p, codes(R)];
});
await yes('1 a slot on a bend does not stop the unfolding', async () => {
  const p = one(await read('l-bracket-slot-on-bend.step'));
  return (p.process === 'sheet_metal' && p.bends === 1) || p;
});
await yes('1 solid bosses on a thin plate stay milled, and the price as sheet metal stands beside it', async () => {
  const R = await go([{ file: 'milled-bosses-3mm.step' }]),
    p = R.answer.process_prices,
    a = await go([sheet('milled-bosses-3mm.step')]);
  return (
    (one(R).recognized.process === 'cnc_milling' &&
      has(R, 'PROCESS_UNCERTAIN') &&
      p.other.some((x) => x.process === 'sheet_metal') &&
      a.status === 'ok' &&
      has(a, 'RAISED_FEATURES')) || [one(R).recognized, codes(R), a.errors]
  );
});
await yes('1 with a material that is only milled there is a price as well', async () => {
  for (const f of ['milled-bosses-3mm', 'sheet-flanged-holes']) {
    const R = await go([{ file: f + '.step', material: 'POM' }]);
    if (R.status !== 'ok' || one(R).recognized.process !== 'cnc_milling') return [f, R.errors];
  }
  return true;
});
await yes('1 a turned hub with a 3 mm flange stays turned, without a question', async () => {
  const R = await go([{ file: 'turned-hub-3mm.step' }]);
  return (one(R).recognized.process === 'cnc_turning' && !has(R, 'PROCESS_UNCERTAIN')) || [one(R).recognized, codes(R)];
});
await yes('1 a gusset in a bend is named', async () => {
  const R = await go([sheet('l-bracket-gusset.step')]),
    w = (R.warnings || []).find((x) => x.code === 'RAISED_FEATURES');
  return (R.status === 'ok' && /more metal than the flat sheet/.test(w?.detail.en)) || [R.errors, codes(R)];
});

/* 2 thin and hollow parts */
await yes('2 a housing with 2.5 mm walls is asked about, and no sheet price stands beside it', async () => {
  const R = await go([{ file: 'housing-2.5mm.step' }]),
    p = R.answer.process_prices;
  return (
    (has(R, 'PROCESS_UNCERTAIN') &&
      p.other.some((x) => x.process === 'printing_3d') &&
      !p.other.some((x) => x.process === 'sheet_metal')) || [codes(R), p]
  );
});
for (const f of ['thin-box', 'thin-vase'])
  await yes(`2 ${f}: without a process the printed price stands beside the milled one`, async () => {
    const R = await go([{ file: f + '.step' }]),
      p = R.answer.process_prices,
      o = p?.other.find((x) => x.process === 'printing_3d');
    return (
      (has(R, 'PROCESS_UNCERTAIN') &&
        has(R, 'LITTLE_MATERIAL') &&
        p.as_priced.process === 'cnc_milling' &&
        o.factory_per_product < p.as_priced.factory_per_product &&
        R.questions[0].code === 'process' &&
        /没写工艺/.test(md(R)) &&
        /3D 打印/.test(md(R))) || [codes(R), p, R.questions[0]]
    );
  });
await yes('2 with a stated process nothing is asked', async () => {
  const a = await go([{ file: 'thin-box.step', process: 'cnc_milling', material: 'AL_6061' }]),
    b = await go([{ file: 'thin-box.step', process: 'printing_3d' }]);
  return (
    (!has(a, 'PROCESS_UNCERTAIN') && has(a, 'LITTLE_MATERIAL') && !has(b, 'PROCESS_UNCERTAIN') && !a.answer.process_prices) || [
      codes(a),
      codes(b),
    ]
  );
});
await yes('2 a solid block, a turned part and a tray are not asked about', async () => {
  for (const f of ['cnc-block', 'turned-spacer', 'tray-1.5mm', 'milled-lid-standoffs', 'tray-with-bosses', 'block-filleted']) {
    const R = await go([{ file: f + '.step' }]);
    if (has(R, 'PROCESS_UNCERTAIN')) return [f, codes(R)];
  }
  return true;
});
await yes('2 a 2 mm plate with a rib is milled, and the price as sheet metal stands beside it', async () => {
  const R = await go([{ file: 'milled-ribs.step' }]),
    p = R.answer.process_prices;
  return (
    (has(R, 'PROCESS_UNCERTAIN') && p.as_priced.process === 'cnc_milling' && p.other.some((x) => x.process === 'sheet_metal')) || [
      codes(R),
      p,
    ]
  );
});
/* 3 a printing material */
for (const m of ['PLA_FDM', 'RESIN_SLA', 'NYLON_PA12_MJF'])
  await yes(`3 ${m} without a process is priced as printing`, async () => {
    const R = await go([{ file: 'thin-box.step', material: m }]);
    return (
      (R.status === 'ok' &&
        one(R).recognized.process === 'printing_3d' &&
        R.assumptions.some((a) => a.pointer.endsWith('/process') && /material/i.test(a.why.en))) || [R.errors, R.assumptions]
    );
  });
await yes('3 typed dimensions with a printing material need no process', async () => {
  const R = await go([{ material: 'PLA_FDM', length_mm: 60, width_mm: 40, height_mm: 20, volume_percent: 40 }]);
  return (R.status === 'ok' && one(R).recognized.process === 'printing_3d') || R.errors;
});

/* 4 bend lines of a tray drawn as one closed box */
const notched = (a, b, c) => [
    [c, 0],
    [a - c, 0],
    [a - c, c],
    [a, c],
    [a, b - c],
    [a - c, b - c],
    [a - c, b],
    [c, b],
    [c, b - c],
    [0, b - c],
    [0, c],
    [c, c],
  ],
  four = (l, x, y, w, h) => [
    line(l, x, y, x + w, y),
    line(l, x + w, y, x + w, y + h),
    line(l, x + w, y + h, x, y + h),
    line(l, x, y + h, x, y),
  ];
for (const c of [18, 25, 28])
  await yes(`4 corner notch ${c} mm: a closed box on the bend layer counts like four lines`, async () => {
    const a = await go([flat(dxf(poly('CUT', notched(250, 170, c)), box('BEND', 25, 25, 200, 120)))]),
      b = await go([flat(dxf(poly('CUT', notched(250, 170, c)), ...four('BEND', 25, 25, 200, 120)))]);
    return (
      (a.parts.length === 1 &&
        one(a).recognized.bends === 4 &&
        price(a) === price(b) &&
        has(a, 'BEND_FRAME') &&
        !has(a, 'BEND_LAYER_SHAPES') &&
        !has(a, 'CORNER_LINES')) || [a.parts.map((p) => p.recognized.bends), price(a), price(b), codes(a)]
    );
  });
await yes('4 the box may be turned with the part', async () => {
  const w = 0.4,
    a = await go([
      flat(
        dxf(
          poly('CUT', turned(notched(250, 170, 25), w)),
          poly(
            'BEND',
            turned(
              [
                [25, 25],
                [225, 25],
                [225, 145],
                [25, 145],
              ],
              w,
            ),
          ),
        ),
      ),
    ]);
  return one(a).recognized.bends === 4 || one(a).recognized;
});
await yes('4 with the layer stated as cut lines the box is an opening', async () => {
  const R = await go([flat(dxf(box('CUT', 0, 0, 250, 170), box('BEND', 50, 50, 150, 70)), { dxf_layers: { BEND: 'cut' } })]);
  return one(R).recognized.bends === 0 && near(one(R).recognized.cut_length_mm, 840 + 440);
});
await yes('4 a small closed shape on the bend layer stays an opening', async () => {
  const R = await go([flat(dxf(box('CUT', 0, 0, 250, 170), box('BEND', 50, 50, 20, 10)))]);
  return one(R).recognized.bends === 0 && has(R, 'BEND_LAYER_SHAPES');
});
await yes('4 sides of the box that run on the outline are no bends', async () => {
  const O = box('CUT', 0, 0, 250, 170);
  for (const [e, want] of [
    [box('BEND', 45, 0, 160, 170), 2],
    [box('BEND', 0, 0, 205, 170), 1],
    [box('BEND', 45, 0, 160, 135), 3],
    [
      poly(
        'BEND',
        [
          [45, 0],
          [45, 170],
          [205, 170],
          [205, 0],
        ],
        0,
      ),
      2,
    ],
    [box('BEND', 0, 0, 250, 170) + line('BEND', 45, 0, 45, 170), 1],
    [four('BEND', 45, 0, 160, 170).join(''), 2],
  ]) {
    const R = await go([flat(dxf(O, e))]);
    if (R.parts.length !== 1 || one(R).recognized.bends !== want) return [want, R.parts.map((p) => p.recognized.bends)];
  }
  return true;
});
await yes('4 an opening drawn on the bend layer beside real bend lines stays an opening', async () => {
  const a = await go([flat(dxf(box('CUT', 0, 0, 250, 170), line('BEND', 40, 0, 40, 170), box('BEND', 100, 50, 80, 45)))]),
    b = await go([flat(dxf(poly('CUT', notched(250, 170, 25)), box('BEND', 25, 25, 200, 120), box('BEND', 80, 55, 85, 50)))]);
  return (
    (one(a).recognized.bends === 1 &&
      near(one(a).recognized.cut_length_mm, 840 + 250) &&
      one(b).recognized.bends === 4 &&
      near(one(b).recognized.cut_length_mm, 840 + 270)) || [one(a).recognized, one(b).recognized]
  );
});
await yes('4 with the layer stated as bend lines the box is split as well', async () => {
  for (const l of ['BEND', 'CENTER', 'Layer7']) {
    const R = await go([flat(dxf(poly('CUT', notched(250, 170, 25)), box(l, 25, 25, 200, 120)), { dxf_layers: { [l]: 'bend' } })]);
    if (one(R).recognized.bends !== 4) return [l, one(R).recognized.bends];
  }
  return true;
});
await yes('4 the same box on a cut layer is asked about', async () => {
  for (const c of [18, 28]) {
    const R = await go([flat(dxf(poly('CUT', notched(250, 170, c)), box('BLUE', 25, 25, 200, 120)))]),
      w = R.warnings.find((x) => x.code === 'BOX_ON_CUT');
    if (!w || !w.detail.en.includes('{"BLUE": "bend"}')) return [c, codes(R)];
  }
  const R = await go([flat(dxf(box('CUT', 0, 0, 250, 170), box('CUT', 60, 50, 90, 60)))]);
  return !has(R, 'BOX_ON_CUT') || codes(R);
});
/* 5 bend lines on an ignored layer, too long, too short or dashed */
const outline = box('0', 0, 0, 200, 120),
  pair = (l, d) => [line(l, 60, -d, 60, 120 + d), line(l, 140, -d, 140, 120 + d)],
  dashes = (l) => [60, 140].flatMap((x) => Array.from({ length: 10 }, (_, i) => line(l, x, 12 * i, x, 12 * i + 8)));
for (const [t, e] of [
  ['0.5 mm too long', pair('CENTER', 0.5)],
  ['5 mm too long', pair('CENTER', 5)],
  ['30 mm too long', pair('AXIS', 30)],
  ['2 mm short', pair('CENTER', -2)],
  ['5 mm short', pair('HIDDEN', -5)],
  ['dashed', dashes('CENTER')],
])
  await yes(`5 lines on an ignored layer, ${t}, are named`, async () => {
    const R = await go([flat(dxf(outline, ...e))]),
      w = (R.warnings || []).find((x) => x.code === 'LINES_ACROSS');
    return (!!w && w.detail.en.includes('2 lines') && R.answer.check_first.includes('LINES_ACROSS')) || codes(R);
  });
await yes('5 the same on a cut layer', async () => {
  for (const e of [pair('0', 3), dashes('0')]) {
    const R = await go([flat(dxf(outline, ...e))]);
    if (!has(R, 'LINES_ACROSS') || !/2 lines/.test(R.warnings.find((x) => x.code === 'LINES_ACROSS').detail.en)) return codes(R);
  }
  return true;
});
await yes('5 with the number of bends stated the lines set the folded size and nothing is open', async () => {
  const R = await go([flat(dxf(outline, ...pair('CENTER', 5)), { bends: 2 })]);
  return (one(R).recognized.bends === 2 && !has(R, 'LINES_ACROSS') && !has(R, 'FOLDED_ASSUMED')) || [one(R).recognized, codes(R)];
});
await yes('5 centre marks of holes and lines beside the part are no bends', async () => {
  const R = await go([
    flat(
      dxf(
        outline,
        circle('0', 100, 60, 8),
        line('CENTER', 88, 60, 112, 60),
        line('CENTER', 100, 48, 100, 72),
        line('CENTER', 220, 0, 220, 120),
        line('CENTER', 0, -10, 200, -10),
      ),
    ),
  ]);
  return !has(R, 'LINES_ACROSS') || codes(R);
});
await yes('5 centre lines of a round plate and of a row of holes are no bends', async () => {
  const disc = await go([
      flat(dxf(circle('0', 0, 0, 55), circle('0', 0, 0, 12), line('CENTER', -60, 0, 60, 0), line('CENTER', 0, -60, 0, 60))),
    ]),
    row = await go([flat(dxf(outline, ...[40, 100, 160].map((x) => circle('0', x, 60, 5)), line('CENTER', -5, 60, 205, 60)))]);
  return (!has(disc, 'LINES_ACROSS') && !has(row, 'LINES_ACROSS')) || [codes(disc), codes(row)];
});
await yes('5 the two edges of one bend, 8 mm apart on 2 mm, are asked about', async () => {
  const R = await go([flat(dxf(outline, ...[50, 58, 142, 150].map((x) => line('BEND', x, 0, x, 120))))]);
  return has(R, 'BEND_PAIRS') || codes(R);
});
/* 6 an outline with a gap on an ignored layer */
for (const g of [0.1, 1, 4, 6])
  await yes(`6 a gap of ${g} mm in the frame around a hole is named`, async () => {
    const f = dxf(
        line('FRAME', 0, 0, 200, 0),
        line('FRAME', 200, 0, 200, 120),
        line('FRAME', 200, 120, 0, 120),
        line('FRAME', 0, 120, 0, g),
        circle('0', 60, 60, 10),
      ),
      R = await go([flat(f)]),
      w = (R.warnings || []).find((x) => x.code === 'OPEN_OUTLINE_IGNORED');
    return (!!w && w.detail.en.includes(`${g} mm`) && R.answer.check_first.includes('OPEN_OUTLINE_IGNORED')) || codes(R);
  });
await yes('6 the advice in the message gives the right part', async () => {
  const f = dxf(
      poly(
        'BORDER',
        [
          [0, 0],
          [200, 0],
          [200, 120],
          [0, 120],
          [0, 0.5],
        ],
        0,
      ),
      circle('0', 60, 60, 10),
    ),
    R = await go([flat(f, { dxf_layers: { BORDER: 'cut' }, close_gaps_mm: 0.5 })]);
  return near(one(R).recognized.flat_size_mm[0], 200) && one(R).recognized.holes === 1;
});
/* 7 layers that speak of bends and hold none */
await yes('7 relief notches are no bends', async () => {
  const u = (x, y, s) => [
      [x - 2, y],
      [x - 2, y + 8 * s],
      [x + 2, y + 8 * s],
      [x + 2, y],
    ],
    N = [u(60, 0, 1), u(60, 120, -1), u(140, 0, 1), u(140, 120, -1)],
    bend = pair('BEND', 0);
  for (const l of ['BEND_RELIEF', 'Relief Bend', 'BEND', '折弯止裂槽'])
    for (const e of [N.map((p) => poly(l, p, 0)), N.flatMap((p) => [0, 1, 2].map((i) => line(l, ...p[i], ...p[i + 1])))]) {
      const R = await go([flat(dxf(outline, ...bend, ...e))]);
      if (one(R).recognized.bends !== 2) return [l, one(R).recognized.bends];
    }
  return true;
});
await yes('7 NO_BEND, BEND-TEXT and Bend Notes hold no bends, and their lines are named', async () => {
  for (const l of ['NO_BEND', 'BEND-TEXT', 'Bend Notes', '不折弯', '折弯说明']) {
    const R = await go([flat(dxf(outline, ...pair(l, 0)))]);
    if (one(R).recognized.bends !== 0 || !has(R, 'LINES_ACROSS')) return [l, one(R).recognized.bends, codes(R)];
  }
  return true;
});
await yes('7 names that say the bends are not cut stay bend layers', async () => {
  for (const l of ['BEND LINES - NO CUT', 'BENDS_DO_NOT_CUT', '折弯线(不切割)', 'NOTE_BEND_LINES', 'FALTUNG', 'Knicklinie']) {
    const R = await go([flat(dxf(outline, ...pair(l, 0)))]);
    if (one(R).recognized.bends !== 2) return [l, one(R).recognized.bends];
  }
  return true;
});
await yes('7 the usual names stay bend layers', async () => {
  for (const l of ['BEND', 'Bend_Up', 'BENDLINES', 'IV_BEND_DOWN', 'Fold Lines', '折弯线', 'Biegelinien', 'BEND_90']) {
    const R = await go([flat(dxf(outline, ...pair(l, 0)))]);
    if (one(R).recognized.bends !== 2) return [l, one(R).recognized.bends];
  }
  return true;
});

/* 8 left and right hand */
await yes('8 a left and a right hand are two parts', async () => {
  const R = await go([{ file: 'left-right-pair.step', process: 'cnc_milling', material: 'AL_6061' }]);
  return (
    (R.parts.length === 2 && R.parts.every((p) => p.pieces === 20) && has(R, 'MIRRORED_PART')) || [R.parts?.map((p) => p.pieces), codes(R)]
  );
});
await yes('8 two equal parts stay one part with a count, and the count is not called assumed', async () => {
  const R = await go([{ file: 'equal-pair.step', process: 'cnc_milling', material: 'AL_6061' }]),
    a = R.assumptions.find((x) => x.pointer.endsWith('/quantity_per_product'));
  return (
    (R.parts.length === 1 && one(R).pieces === 40 && !has(R, 'MIRRORED_PART') && a?.value === 2 && /counted/.test(a.why.en)) || [
      R.parts?.map((p) => p.pieces),
      a,
    ]
  );
});
await yes('8 a body number beyond the list says how equal bodies are counted', async () => {
  const R = await go([{ file: 'equal-pair.step', body: 2, process: 'cnc_milling', material: 'AL_6061' }]);
  return (/1 different body/.test(R.errors?.[0].detail.en) && /2 times/.test(R.errors[0].detail.en)) || R.errors;
});
/* 9 equal outlines in one DXF */
const L = [
    [0, 0],
    [90, 0],
    [90, 30],
    [40, 30],
    [40, 60],
    [0, 60],
  ],
  hole = (w, dx, dy, m = 1) => {
    const [[x, y]] = turned([[m * 20, 45]], w, dx, dy);
    return circle('0', x, y, 4);
  },
  copy = (w, dx, dy, m = 1) =>
    poly(
      '0',
      turned(
        L.map(([x, y]) => [m * x, y]),
        w,
        dx,
        dy,
      ),
    ) + hole(w, dx, dy, m);
await yes('9 six equal plates are one part with six pieces', async () => {
  const R = await go([flat(dxf(...[0, 1, 2, 3, 4, 5].map((i) => copy(0, 150 * i, 0))))]),
    one6 = await go([flat(dxf(copy(0, 0, 0)), { quantity_per_product: 6 })]);
  return (
    (R.parts.length === 1 && one(R).pieces === 120 && price(R) === price(one6) && has(R, 'EQUAL_OUTLINES')) || [
      R.parts?.length,
      price(R),
      price(one6),
    ]
  );
});
await yes('9 turned and flipped copies are the same flat plate', async () => {
  const R = await go([flat(dxf(copy(0, 0, 0), copy(Math.PI / 2, 300, 0), copy(0.7, 500, 0), copy(0, 900, 0, -1)))]);
  return (R.parts.length === 1 && one(R).pieces === 80) || R.parts.map((p) => p.pieces);
});
await yes('9 a copy with a moved hole stays its own part', async () => {
  const R = await go([
    flat(
      dxf(
        copy(0, 0, 0),
        poly(
          '0',
          L.map(([x, y]) => [x + 200, y]),
        ) + circle('0', 225, 45, 4),
      ),
    ),
  ]);
  return R.parts.length === 2 || R.parts.length;
});
await yes('9 with bend lines a mirrored copy is the other hand', async () => {
  const b = (dx, m) => line('BEND', dx + m * 15, 0, dx + m * 15, 60),
    R = await go([flat(dxf(copy(0, 0, 0), b(0, 1), copy(0, 400, 0, -1), b(400, -1)))]);
  return (R.parts.length === 2 && has(R, 'MIRRORED_PART')) || [R.parts.length, codes(R)];
});
await yes('9 the same outline bent the other way is another part', async () => {
  const at = (dx, l, m = 1) => copy(0, dx, 0, m) + line(l, dx + m * 15, 0, dx + m * 15, 60),
    a = await go([flat(dxf(at(0, 'BEND_UP'), at(200, 'BEND_DOWN')))]),
    b = await go([flat(dxf(at(0, 'BEND_UP'), at(400, 'BEND_DOWN', -1)))]);
  return (a.parts.length === 2 && b.parts.length === 1 && one(b).pieces === 40) || [a.parts.length, b.parts.length];
});
/* 10 counterbores, pockets and chamfers in sheet, 11 volume */
await yes('10 counterbores in a 5 mm plate are named with their number', async () => {
  const R = await go([sheet('plate-counterbored-5mm.step')]),
    w = (R.warnings || []).find((x) => x.code === 'STEPS_NOT_PRICED');
  return (
    (!!w &&
      w.detail.en.includes('6 counterbores') &&
      w.detail.zh.includes('没有算进去') &&
      R.answer.check_first.includes('STEPS_NOT_PRICED')) ||
    codes(R)
  );
});
await yes('10 holes in a pocket are counted and cut', async () => {
  const R = await go([sheet('plate-pocket-holes.step')]),
    r = one(R).recognized;
  return (
    (r.holes === 2 &&
      near(r.cut_length_mm, 2 * (150 + 95) - 8 * 5 + 2 * Math.PI * 5 + 2 * Math.PI * 5.5, 0.01) &&
      has(R, 'STEPS_NOT_PRICED')) || [r, codes(R)]
  );
});
await yes('10 a plain plate and a countersunk plate have no such remark', async () => {
  for (const f of ['z-bracket-15deg.step', 'plate-3mm.step', 'plate-countersunk-3mm.step', 'l-bracket-2mm.step', 'tray-1.5mm.step']) {
    const R = await go([sheet(f)]);
    if (has(R, 'STEPS_NOT_PRICED') || has(R, 'RAISED_FEATURES')) return [f, codes(R)];
  }
  return true;
});
await yes('11 sheet parts state their volume', async () => {
  const a = one(await read('plate-3mm.step')),
    b = one(await go([flat(dxf(outline, circle('0', 60, 60, 10)))])).recognized;
  return (a.volume_cm3 > 0 && near(b.volume_cm3, ((200 * 120 - Math.PI * 100) * 2) / 1000, 0.01)) || [a.volume_cm3, b.volume_cm3];
});
await yes('11 without a stated thickness a DXF has no volume', async () => one(await read(dxf(outline))).volume_cm3 === null);
await yes('11 the remark about several outlines stands once', async () => {
  const R = await read(dxf(outline, box('0', 300, 0, 50, 60)));
  return R.parts.length === 2 && [...R.warnings, ...R.notes].filter((w) => w.code === 'SEVERAL').length === 1;
});

/* from the last review: parts that version 4 read right and an early state of version 5 did not */
await yes('1 collars with solid metal below them stay milled, and the sheet price stands beside it', async () => {
  const R = await go([{ file: 'plate-spacers-3mm.step' }]);
  return (
    (one(R).recognized.process === 'cnc_milling' &&
      has(R, 'PROCESS_UNCERTAIN') &&
      R.answer.process_prices.other.some((x) => x.process === 'sheet_metal')) || [one(R).recognized, codes(R)]
  );
});
await yes('1 a turned cover with a raised cap stays turned', async () => {
  const R = await go([{ file: 'turned-hat-5mm.step' }]);
  return (
    (one(R).recognized.process === 'cnc_turning' && !has(R, 'PROCESS_UNCERTAIN') && !has(R, 'RAISED_FEATURES')) || [
      one(R).recognized,
      codes(R),
    ]
  );
});
await yes('1 a channel with sharp corners gets no price as a flat sheet', async () => {
  const R = await go([{ file: 'u-channel-sharp-2mm.step' }]),
    p = R.answer.process_prices;
  return !(p?.other || []).some((x) => x.process === 'sheet_metal') || p;
});
await yes('10 countersinks as deep as the sheet and rounded edges are no steps', async () => {
  for (const [f, h] of [
    ['plate-countersunk-2mm', 4],
    ['plate-rounded-edges-2mm', 2],
  ]) {
    const R = await go([sheet(f + '.step')]);
    if (has(R, 'STEPS_NOT_PRICED') || one(R).recognized.holes !== h) return [f, one(R).recognized, codes(R)];
  }
  return true;
});
await yes('10 a hole counterbored from both sides is cut at its small diameter', async () => {
  const R = await go([sheet('plate-counterbored-both-6mm.step')]);
  return (
    (near(one(R).recognized.cut_length_mm, 423.4, 0.005) && one(R).recognized.holes === 2 && has(R, 'STEPS_NOT_PRICED')) ||
    one(R).recognized
  );
});
await yes('10 a countersunk hole in a pocket is counted', async () => {
  const R = await go([sheet('plate-pocket-countersunk-4mm.step')]);
  return (R.status === 'ok' && one(R).recognized.holes === 1 && has(R, 'STEPS_NOT_PRICED')) || [R.errors, one(R)?.recognized];
});

const cross = [
    [50, 0],
    [150, 0],
    [150, 50],
    [200, 50],
    [200, 150],
    [150, 150],
    [150, 200],
    [50, 200],
    [50, 150],
    [0, 150],
    [0, 50],
    [50, 50],
  ],
  tee = [
    [0, 0],
    [240, 0],
    [240, 50],
    [150, 50],
    [150, 200],
    [90, 200],
    [90, 50],
    [0, 50],
  ],
  reads = (R, b, cut) => R.parts?.length === 1 && one(R).recognized.bends === b && near(one(R).recognized.cut_length_mm, cut, 0.003);
await yes('4 a window on the bend layer inside the bends of a cross, a T or a narrow turned strip stays an opening', async () => {
  const strip = (p) => turned(p, 0.8),
    a = await go([flat(dxf(poly('CUT', cross), ...four('BEND', 50, 50, 100, 100), box('BEND', 65, 65, 70, 70)))]),
    b = await go([flat(dxf(poly('CUT', tee), line('BEND', 90, 50, 150, 50), box('BEND', 100, 65, 40, 95)))]),
    c = await go([
      flat(
        dxf(
          poly(
            'CUT',
            strip([
              [0, 0],
              [220, 0],
              [220, 50],
              [0, 50],
            ]),
          ),
          poly(
            'BEND',
            strip([
              [25, 0],
              [25, 50],
            ]),
            0,
          ),
          poly(
            'BEND',
            strip([
              [195, 0],
              [195, 50],
            ]),
            0,
          ),
          poly(
            'BEND',
            strip([
              [60, 12],
              [160, 12],
              [160, 38],
              [60, 38],
            ]),
          ),
        ),
      ),
    ]);
  return (reads(a, 4, 1080) && reads(b, 1, 1150) && reads(c, 2, 792)) || [a, b, c].map((R) => one(R).recognized);
});
await yes('4 a window inside a closed bend box, when both are drawn as one shape', async () => {
  const R = await go([flat(dxf(poly('CUT', cross), box('BEND', 50, 50, 100, 100), box('BEND', 65, 65, 70, 70)))]);
  return reads(R, 4, 1080) || one(R).recognized;
});
await yes('4 an ordinary window on a cut layer is not asked about', async () => {
  for (const e of [
    [poly('CUT', cross), ...four('BEND', 50, 50, 100, 100), box('CUT', 65, 65, 70, 70)],
    [poly('CUT', tee), box('CUT', 100, 60, 40, 100)],
    [poly('CUT', notched(240, 160, 25)), ...four('BEND', 25, 25, 190, 110), box('CUT', 30, 30, 180, 100)],
  ]) {
    const R = await go([flat(dxf(...e))]);
    if (has(R, 'BOX_ON_CUT')) return codes(R);
  }
  return true;
});
for (const [b, h, f, c] of [
  [14, 14, 10, 9],
  [14, 14, 10, 10],
  [14, 14, 10, 11],
  [15, 12, 9, 8.5],
  [30, 20, 50, 49],
])
  await yes(`4 a small base of ${b} x ${h} mm with ${f} mm sides, notch ${c} mm, has four bends`, async () => {
    const O = poly('CUT', notched(b + 2 * f, h + 2 * f, c)),
      a = await go([flat(dxf(O, ...four('BEND', f, f, b, h)), { thickness_mm: 0.5 })]),
      z = await go([flat(dxf(O, box('BEND', f, f, b, h)), { thickness_mm: 0.5 })]);
    return (
      [a, z].every((R) => reads(R, 4, 2 * (b + h + 4 * f)) && !has(R, 'BEND_LAYER_SHAPES') && !has(R, 'CORNER_LINES')) ||
      [a, z].map((R) => [one(R).recognized, codes(R)])
    );
  });
await yes('4 a box beside bends on a layer stated as bend lines is split, and the answer says so', async () => {
  const R = await go([
    flat(dxf(box('CUT', 0, 0, 240, 150), line('BEND', 30, 0, 30, 150), line('BEND', 210, 0, 210, 150), box('BEND', 70, 40, 100, 70)), {
      dxf_layers: { BEND: 'bend' },
    }),
  ]);
  return (one(R).recognized.bends === 6 && has(R, 'BEND_FRAME')) || [one(R).recognized, codes(R)];
});
await yes('5 one bend line through several tabs counts once', async () => {
  for (const s of [1, -1])
    for (const t of [
      [
        [20, 40],
        [110, 140],
        [165, 185],
      ],
      [[60, 90]],
      [
        [10, 40],
        [160, 190],
      ],
    ])
      for (const [x, y] of [
        [0, 200],
        [t[0][0], t[t.length - 1][1]],
      ]) {
        const P = [
            [0, 0],
            [200, 0],
            [200, 80],
            ...t
              .slice()
              .reverse()
              .flatMap(([a, b]) => [
                [b, 80],
                [b, 105],
                [a, 105],
                [a, 80],
              ]),
            [0, 80],
          ].map(([a, b]) => [a, s * b]),
          R = await go([flat(dxf(poly('CUT', P), line('BEND', x, s * 80, y, s * 80)))]);
        if (one(R).recognized.bends !== 1) return [s, t, x, one(R).recognized.bends];
      }
  return true;
});
await yes('5 a line on the edge of the part is no bend', async () => {
  const R = await go([flat(dxf(outline, line('BEND', 0, 120, 200, 120), line('BEND', 50, 0, 50, 120)))]);
  return one(R).recognized.bends === 1 || one(R).recognized;
});
await yes('5 centre lines of wide bores, of holes near the edge and of slots are no bends', async () => {
  const cl = (...v) => line('CENTER', ...v),
    slot = `0\nLWPOLYLINE\n8\n0\n90\n4\n70\n1\n10\n50\n20\n25\n10\n70\n20\n25\n42\n1\n10\n70\n20\n35\n10\n50\n20\n35\n42\n1\n`;
  for (const e of [
    [box('0', 0, 0, 80, 80), circle('0', 40, 40, 30), cl(-4, 40, 84, 40), cl(40, -4, 40, 84)],
    [box('0', 0, 0, 120, 30), circle('0', 10, 15, 4), circle('0', 110, 15, 4), cl(-3, 15, 123, 15)],
    [box('0', 0, 0, 120, 60), slot, cl(-3, 30, 123, 30), cl(60, -3, 60, 63)],
  ]) {
    const R = await go([flat(dxf(...e))]);
    if (has(R, 'LINES_ACROSS')) return codes(R);
  }
  return true;
});
await yes('5 a line from edge to edge through a hole on a centre layer is asked about', async () => {
  const R = await go([flat(dxf(outline, line('CENTER', 50, 0, 50, 120), circle('0', 50, 60, 4)))]);
  return has(R, 'LINES_ACROSS') || codes(R);
});
await yes('7 more names that hold bends', async () => {
  for (const l of [
    'BEND LINES - NO CUTS',
    'BEND LINES (NOT FOR CUTTING)',
    'BEND LINES WITHOUT CUTTING',
    'BEND NO LASER CUT',
    'BEND DON’T CUT',
    'NoCut_Bend',
    '折弯线(无需切割)',
    '折弯线-不可切割',
    '折弯线 禁止切割',
    '折弯线 免切割',
    'Bend Lines No Text',
    'Bend lines and notes',
    'BENDS + TEXT',
    'Biegelinien mit Text',
    'Biegelinie ohne Text',
    '折弯线及标注',
    'NO.1 BEND',
    'No 2 Bend',
    'Biegung',
    'Biegungen',
  ]) {
    const R = await go([flat(dxf(outline, ...pair(l, 0)))]);
    if (one(R).recognized.bends !== 2) return [l, one(R).recognized.bends];
  }
  return true;
});
await yes('7 more names that hold none', async () => {
  for (const l of ["DON'T BEND", 'NICHT BIEGEN', '禁止折弯', 'Biegetext', '折弯尺寸']) {
    const R = await go([flat(dxf(outline, ...pair(l, 0)))]);
    if (one(R).recognized.bends !== 0 || !has(R, 'LINES_ACROSS')) return [l, one(R).recognized.bends, codes(R)];
  }
  return true;
});
await yes('9 rounded plates drawn from another start point or the other way round are one part', async () => {
  const B = Math.tan(Math.PI / 8),
    P = [
      [6, 0],
      [94, 0, B],
      [100, 6],
      [100, 54, B],
      [94, 60],
      [6, 60, B],
      [0, 54],
      [0, 6, B],
    ],
    bulged = (pts) =>
      `0\nLWPOLYLINE\n8\n0\n90\n${pts.length}\n70\n1\n${pts.map(([x, y, b]) => `10\n${x}\n20\n${y}\n${b ? `42\n${b}\n` : ''}`).join('')}`,
    back = P.map((_, i) => [...P[7 - i].slice(0, 2), P[(14 - i) % 8][2] ? -P[(14 - i) % 8][2] : undefined]),
    move = (pts, w) => pts.map(([x, y, b]) => [...turned([[x, y]], w, 300)[0], b]);
  for (const q of [P.slice(3).concat(P.slice(0, 3)), back])
    for (const w of [0, 0.7]) {
      const [[a, b]] = turned([[20, 15]], w, 300),
        R = await go([flat(dxf(bulged(P), circle('0', 20, 15, 3), bulged(move(q, w)), circle('0', a, b, 3)))]);
      if (R.parts.length !== 1 || one(R).pieces !== 40) return [w, R.parts.map((p) => p.recognized)];
    }
  return true;
});

console.log(bad ? `${bad} WRONG` : 'draw-v5: ALL OK');
process.exitCode = bad ? 1 : 0;
void view;
