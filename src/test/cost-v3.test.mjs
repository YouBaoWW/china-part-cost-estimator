// Version 3: prices and drawings. Each name starts with the number of the fault of version 2. Run: node test/cost-v3.test.mjs
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url)),
  src = path.resolve(process.argv[2] || path.join(here, '..')),
  load = (f) => import('file:///' + path.join(src, f).replace(/\\/g, '/'));
const { runFull, view } = await load('api.mjs'),
  { nodeEnv } = await load('env-node.mjs'),
  { page } = await load('people.mjs'),
  env = nodeEnv(path.join(here, 'drawings', 'v3'));
let bad = 0;
const yes = async (name, f) => {
  let v,
    why = '';
  try {
    v = await f();
  } catch (e) {
    why = ' ' + e.message.slice(0, 160);
  }
  if (v !== true) {
    bad++;
    console.log('WRONG', name + why, v === true ? '' : (JSON.stringify(v)?.slice(0, 300) ?? ''));
  } else console.log('ok', name);
};
const cost = (part, o = {}) =>
    runFull('estimate_cost', { parts: [].concat(part), quantities: [50], destination: 'DE', freight: 'courier', ...o }, env),
  sheet = (o) => ({ process: 'sheet_metal', material: 'STEEL_SPCC', length_mm: 300, width_mm: 200, thickness_mm: 2, ...o });
const sides = (R) => (R.answer.seller === 'not_stated' ? [R.answer.factory, R.answer.online_platform] : [R.answer]),
  codes = (R) => (R.warnings || []).map((w) => w.code),
  read = (file, o = {}) => runFull('read_part_file', { file, ...o }, env),
  zh = (R) => page('estimate_cost', R, 'zh'),
  first = (R) => zh(R).split('\n')[0];

/* drawings */
await yes('cost1* bend extent lines are no bends', async () => {
  const a = (await read('layer1.dxf')).parts[0],
    b = (await read('layer2.dxf')).parts[0];
  return b.bends === 2 && a.bends === 2 && b.layers.find((y) => /EXTENT/.test(y.layer)).read_as === 'ignored';
});
await yes('cost1* the price stays the same with extent lines', async () => {
  const p = (f) => cost({ file: f, material: 'STEEL_SPCC', thickness_mm: 2 }, { freight: 'ex_works' }),
    [a, b] = [await p('layer1.dxf'), await p('layer2.dxf')];
  return sides(a)[0].factory_order === sides(b)[0].factory_order;
});
await yes('cost1* a layer named Innenkanten or SPLINES holds cut lines', async () => {
  const r = [await read('kant3.dxf'), await read('kant4.dxf')];
  return r.every((R) => R.parts[0].bends === 0);
});
await yes(
  'cost1* every layer is listed with how it was read',
  async () =>
    (await read('layer2.dxf')).parts[0].layers.length === 3 && /BEND_EXTENT/.test(page('read_part_file', await read('layer2.dxf'), 'zh')),
);
await yes('cost9 lines from edge to edge raise a question and a warning', async () => {
  const R = await cost({ file: 'bend-layer-0.dxf', material: 'STEEL_SPCC', thickness_mm: 2 }, { freight: 'ex_works' });
  return (
    codes(view('estimate_cost', R, 'concise')).includes('LINES_ACROSS') &&
    R.questions.some((q) => /折弯线吗/.test(q.zh)) &&
    /折弯/.test(zh(R))
  );
});
await yes('cost10* a unit against the unit of the file is an error', async () => {
  const a = await read('rect-inch.dxf', { drawing_unit: 'mm' }),
    b = await cost({ file: 'rect-inch.dxf', material: 'STEEL_SPCC', thickness_mm: 2, drawing_unit: 'mm' }),
    c = await read('rect-mm.dxf', { drawing_unit: 'inch' });
  return [a, b, c].every((R) => R.status === 'error' && R.errors.some((e) => /drawing_unit$/.test(e.pointer)));
});
await yes('cost10* the matching unit is accepted', async () => (await read('rect-inch.dxf', { drawing_unit: 'inch' })).status === 'ok');
await yes('cost14 thickness and folded size agree', async () => {
  const R = await read('rect-mm.dxf'),
    t = page('read_part_file', R, 'en');
  return R.parts[0].folded_size_mm[2] === 2 && !/null|folded_size_mm/.test(t);
});
await yes('cost15 an assumed thickness stands beside the price', async () => {
  const R = await cost({ file: 'rect-mm.dxf', material: 'STEEL_SPCC' }, { freight: 'ex_works' });
  return codes(view('estimate_cost', R, 'concise')).includes('THICKNESS_ASSUMED') && /2 mm/.test(zh(R).slice(0, 900));
});
await yes('gap: an open outline is reported with its place', async () => {
  const R = await read('open-gap.dxf'),
    e = JSON.stringify(R.errors || R.parts);
  return /\(?-?\d+(\.\d+)?, -?\d+(\.\d+)?\)?/.test(e) && /gap|open/i.test(e);
});
await yes('K factor is stated and can be given', async () => {
  const e = nodeEnv(path.join(here, 'drawings')),
    a = await runFull('read_part_file', { file: 'tray-1.5mm.step' }, e),
    b = await runFull('read_part_file', { file: 'tray-1.5mm.step', bend_k_factor: 0.5 }, e);
  return a.parts[0].k_factor.value > 0.3 && b.parts[0].k_factor.value === 0.5 && b.parts[0].flat_size_mm[0] > a.parts[0].flat_size_mm[0];
});

/* freight */
const part = sheet({ bends: 2, folded_size_mm: [260, 200, 20] });
await yes('cost2* one more piece never makes the order cheaper', async () => {
  for (const destination of ['DE', 'US', 'NL', 'GB', 'FR']) {
    let last = [0, 0];
    for (let q = 15; q <= 60; q++) {
      const now = sides(await cost(part, { quantities: [q], destination, freight: 'air_freight' })).map((x) => x.delivered_order);
      if (now.some((v, i) => v < last[i] - 0.005)) return `${destination} ${q}: ${now} after ${last}`;
      last = now;
    }
  }
  return true;
});
await yes('cost2* the weight step is named', async () =>
  codes(await cost(part, { quantities: [36], freight: 'air_freight' })).includes('BILLED_AT_WEIGHT_STEP'),
);
await yes('cost13 long and heavy pieces pay the courier surcharge', async () => {
  const R = await cost(sheet({ length_mm: 2300, width_mm: 100 }), { quantities: [10] }),
    S = await cost(sheet({ length_mm: 900, width_mm: 100 }), { quantities: [10] });
  return codes(R).includes('COURIER_SIZE_SURCHARGE') && !codes(S).includes('COURIER_SIZE_SURCHARGE');
});
await yes('cost17 gross weight, volume weight and the billed one are shown', async () => {
  const w = (await cost(part)).freight_weight;
  return w.gross_kg > 0 && w.volume_kg > 0 && w.billed >= Math.max(w.gross_kg, w.volume_kg) - 0.51 && w.billed_from === 'gross';
});
await yes('item without weight* is not counted as 0 kg in silence', async () => {
  const R = await runFull(
    'estimate_cost',
    { parts: [part], bought_items: [{ name: 'Motor', unit_price_usd: 12 }], quantities: [50], destination: 'DE', freight: 'courier' },
    env,
  );
  return codes(view('estimate_cost', R, 'concise')).includes('ITEM_WITHOUT_WEIGHT') && /Motor/.test(zh(R));
});
await yes('read6 an unknown import VAT is unknown', async () => {
  const R = await cost(
    { process: 'sheet_metal', material: 'AL_5052', length_mm: 180, width_mm: 120, thickness_mm: 1.5 },
    { destination: 'ES', customs: { duty_rate_percent: 6 } },
  );
  return sides(R)[0].import_vat_not_included === null && R.not_included.includes('import VAT') && R.questions.some((q) => /VAT/.test(q.en));
});

/* shapes that cannot be made, or hardly */
const said = (R) => (R.status === 'error' ? R.errors.map((e) => e.code) : R.answer.check_first || []);
await yes('cost7* bends in 25 mm steel are refused or named first', async () =>
  said(await cost(sheet({ thickness_mm: 25, bends: 4, holes: 4 }))).some(
    (c) => /BEND/.test(c) || c === 'GEOMETRY_NOT_PRICED' || c === 'OUT_OF_RANGE',
  ),
);
await yes(
  'cost7* 60 bends on 30 x 20 mm are refused or named first',
  async () =>
    said(await cost({ process: 'sheet_metal', material: 'AL_6061', length_mm: 30, width_mm: 20, thickness_mm: 10, bends: 60 })).length > 0,
);
await yes('cost7* 6061 with bends is named first', async () =>
  said(await cost(sheet({ material: 'AL_6061', thickness_mm: 3, bends: 2 }))).includes('ALLOY_CRACKS'),
);
for (const [name, p, o] of [
  [
    '0.2 mm milled plate',
    { process: 'cnc_milling', material: 'AL_6061', length_mm: 100, width_mm: 60, height_mm: 0.2, volume_percent: 100 },
  ],
  ['0.2 mm nylon print', { process: 'printing_3d', material: 'NYLON_PA12_MJF', length_mm: 100, width_mm: 60, height_mm: 0.2 }],
  ['1 mm x 2 m turned bar', { process: 'cnc_turning', material: 'SS_304', diameter_mm: 1, length_mm: 2000 }, { quantities: [10] }],
  [
    '300 mm block hollowed to 1%',
    { process: 'cnc_milling', material: 'AL_6061', length_mm: 300, width_mm: 300, height_mm: 300, volume_percent: 1, sides_machined: 1 },
  ],
  [
    '2 m nylon print',
    { process: 'printing_3d', material: 'NYLON_PA12_MJF', length_mm: 2000, width_mm: 1500, height_mm: 1000, volume_percent: 2 },
    { quantities: [10] },
  ],
  [
    '2.3 m casting',
    { process: 'vacuum_casting', length_mm: 2300, width_mm: 2000, height_mm: 1500, volume_percent: 2 },
    { quantities: [10] },
  ],
])
  await yes(`cost8* ${name} is refused or named first`, async () => {
    const R = await cost(p, o);
    return said(R).length > 0 && (R.status === 'error' || zh(R).indexOf('先看这几条') < 900);
  });
await yes('cost7 a usual bracket gives none of these', async () => {
  const R = await cost(sheet({ material: 'AL_5052', bends: 2, holes: 4, folded_size_mm: [240, 200, 30] }));
  return R.status === 'ok' && !(R.answer.check_first || []).length;
});

/* prices */
await yes('cost4 printing on a platform is the published price per gram, without 34% on top', async () => {
  const R = await cost(
      { process: 'printing_3d', material: 'NYLON_PA12_MJF', length_mm: 100, width_mm: 100, height_mm: 49.5, volume_percent: 20 },
      { quantities: [10], destination: 'US', freight: 'ex_works' },
    ),
    v = R.answer.online_platform.factory_per_product;
  return v > 22 && v < 33;
});
for (const process of ['vacuum_casting', 'injection_molding_soft_tool'])
  await yes(`cost5 ${process} follows the size, or refuses it`, async () => {
    const at = async (l, w, h) => {
        const R = await cost(
          { process, length_mm: l, width_mm: w, height_mm: h, volume_percent: 20 },
          { quantities: [process === 'vacuum_casting' ? 20 : 100], freight: 'ex_works' },
        );
        return R.status === 'error' ? null : sides(R)[0].factory_per_product;
      },
      a = await at(30, 30, 15),
      b = await at(100, 100, 50),
      c = await at(600, 600, 300);
    return a < b && (c === null || c > b) ? true : [a, b, c];
  });
await yes('cost6 a small casting: the published example, with 7% packing, lies in the range', async () => {
  const R = await cost(
      { process: 'vacuum_casting', length_mm: 100, width_mm: 60, height_mm: 30, volume_percent: 20 },
      { quantities: [30], destination: 'US', freight: 'ex_works' },
    ),
    a = sides(R)[0];
  return a.factory_per_product_low <= 10.94 * 1.07 && a.reference_only === true ? true : a;
});
await yes('cost16 25 mm acrylic is not the price of 20 mm', async () => {
  const at = async (t) => {
      const R = await cost(
        { process: 'laser_cut_plastic_or_wood', material: 'ACRYLIC', length_mm: 300, width_mm: 200, thickness_mm: t },
        { destination: 'US', freight: 'ex_works' },
      );
      return R.status === 'error' ? null : sides(R)[0].factory_per_product;
    },
    a = await at(20),
    b = await at(25);
  return b === null || b > a;
});
await yes('sellers: without a choice both prices stand side by side', async () => {
  const R = await cost(part),
    t = first(R);
  return (
    R.answer.online_platform.delivered_per_product.value !== R.answer.factory.delivered_per_product.value &&
    /线上平台/.test(t) &&
    /工厂/.test(t)
  );
});
await yes('sellers: a process that misses the pass line says so in the first sentence', async () => {
  const R = await cost({ process: 'cnc_milling', material: 'AL_6061', length_mm: 80, width_mm: 50, height_mm: 20 });
  return /只作参考，不比 AI 自己估得准/.test(first(R));
});
await yes('sellers: sheet metal passes and does not say so', async () => !/只作参考/.test(first(await cost(part))));
await yes('cost12 left out notes are counted', async () => {
  const R = await cost([
      sheet({ bends: 4, holes: 4 }),
      sheet({ length_mm: 2300, width_mm: 100 }),
      { process: 'laser_cut_plastic_or_wood', material: 'ACRYLIC', length_mm: 300, width_mm: 200, thickness_mm: 5 },
    ]),
    t = zh(R);
  return R.warnings.length <= 2 || R.warnings.every((w) => t.includes(w.detail.zh.slice(0, 12))) || /另有 \d+ 条/.test(t);
});
await yes('read8 the first sentence names what has no price', async () => {
  const P = {
      schema: 'project/1',
      project: { id: 'x', title_en: 'Lamp', title_zh: '灯' },
      parts: [
        { id: 'P1', name_en: 'Base', name_zh: '底座', kind: 'make', process: null, per_set: 1 },
        { id: 'P2', name_en: 'Shade', name_zh: '灯罩', kind: 'make', process: 'print', per_set: 1 },
      ],
      lines: [
        { id: 'L1', field: 'quantity_batch', value: { v: 30, status: 'said' } },
        { id: 'L2', part: 'P2', field: 'overall_size', value: { v: [80, 50, 20], unit: 'mm', status: 'said' } },
      ],
    },
    R = await runFull('estimate_cost', { project: P, destination: 'US', freight: 'courier' }, env);
  return /不是整套的价，还缺底座（缺工艺）/.test(first(R)) && R.questions[0].zh === '底座：怎么做？';
});
await yes('read9 a set is 套, never 件', async () => {
  const t = zh(await cost({ ...part, quantity_per_product: 4 }));
  return /每套/.test(first(await cost(part))) && !/送到[^。]*每件/.test(t);
});
await yes('read10 the page says that the typed size is the flat size', async () => {
  const R = await cost({
    process: 'sheet_metal',
    material: 'AL_5052',
    length_mm: 180,
    width_mm: 120,
    thickness_mm: 1.5,
    bends: 4,
    holes: 6,
  });
  return (
    /180 × 120 mm 当作折弯前的展开尺寸/.test(zh(R)) &&
    /180 × 120 mm is taken as the flat size before bending/.test(page('estimate_cost', R, 'en'))
  );
});
await yes('read12 a molded part sends the buyer to a mold maker', async () => {
  const R = await cost(
      { name: 'Housing', process: 'injection_molding_soft_tool', material: 'ABS', length_mm: 120, width_mm: 80, height_mm: 30 },
      { quantities: [200], destination: 'US', freight: 'sea' },
    ),
    t = page('estimate_cost', R, 'en') + zh(R);
  return !/printing service|打印服务商/.test(t);
});
await yes('read13 the next step asks for the number that moves the result most', async () => {
  const R = await cost(part, { seller: undefined }),
    t = R.top_uncertainties[0];
  return (
    R.next_step.en.startsWith(t.how_to_settle.en) ||
    (/real price/.test(R.next_step.en) && t.per_product_up >= R.top_uncertainties[1].per_product_up)
  );
});
console.log(bad ? bad + ' WRONG' : 'ALL PASS');
process.exitCode = bad ? 1 : 0;
