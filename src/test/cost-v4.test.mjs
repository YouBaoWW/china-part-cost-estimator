// The fourth version of the estimate. Run: node test/cost-v4.test.mjs [source folder]
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url)),
  src = path.resolve(process.argv[2] || path.join(here, '..')),
  load = (f) => import('file:///' + path.join(src, f).replace(/\\/g, '/'));
const { runFull, view } = await load('api.mjs'),
  { page } = await load('people.mjs'),
  { nodeEnv } = await load('env-node.mjs'),
  { RATES } = await load('cost-rates.mjs');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cost4-')),
  env = nodeEnv(dir);
process.on('exit', () => fs.rmSync(dir, { recursive: true, force: true }));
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
const go = (parts, more = {}) => runFull('estimate_cost', { parts, quantities: [50], destination: 'US', freight: 'courier', ...more }, env),
  md = (R, l = 'zh') => {
    const p = page('estimate_cost', R, l);
    return typeof p === 'string' ? p : p.text;
  },
  codes = (R) => (R.errors || []).map((e) => e.code + ' ' + e.pointer),
  warned = (R, c) => (R.warnings || []).filter((w) => w.code === c),
  text = (R) => JSON.stringify(view('estimate_cost', R)),
  near = (a, b, k = 0.02) => Math.abs(a - b) <= k * Math.max(Math.abs(b), 1);
const each = (R, s) => (s && R.answer[s] ? R.answer[s] : R.answer).factory_per_product;
const plate = (more = {}) => ({
    name: 'Plate',
    process: 'sheet_metal',
    material: 'AL_5052',
    length_mm: 300,
    width_mm: 200,
    thickness_mm: 2,
    ...more,
  }),
  block = (more = {}) => ({
    name: 'Block',
    process: 'cnc_milling',
    material: 'AL_6061',
    length_mm: 100,
    width_mm: 60,
    height_mm: 20,
    volume_percent: 40,
    ...more,
  }),
  shell = { name: 'Shell', process: 'printing_3d', material: 'resin', length_mm: 80, width_mm: 60, height_mm: 25, volume_percent: 25 };
const line = (l, a, b, c, d) => `0\nLINE\n8\n${l}\n10\n${a}\n20\n${b}\n11\n${c}\n21\n${d}\n`,
  box = (l, x, y, w, h) =>
    `0\nLWPOLYLINE\n8\n${l}\n90\n4\n70\n1\n10\n${x}\n20\n${y}\n10\n${x + w}\n20\n${y}\n10\n${x + w}\n20\n${y + h}\n10\n${x}\n20\n${y + h}\n`,
  dxf = (name, ...e) => {
    fs.writeFileSync(
      path.join(dir, name),
      `0\nSECTION\n2\nHEADER\n9\n$INSUNITS\n70\n4\n0\nENDSEC\n0\nSECTION\n2\nENTITIES\n${e.join('')}0\nENDSEC\n0\nEOF\n`,
    );
    return name;
  };

/* 1 printing by a service that quotes each order */
await yes('1 a resin part of 35 g is not five times dearer than the published price', async () => {
  const R = await go([shell], { seller: 'factory' });
  return each(R) < 6 || each(R);
});
await yes('1 both published print levels stand on the page, with no value between them', async () => {
  const R = await go([shell], { seller: 'factory' }),
    p = R.answer.print_prices,
    t = md(R);
  return (
    p.other.printed_parts_per_product > 3 * p.used.printed_parts_per_product &&
    t.includes(p.used.website) &&
    t.includes(p.other.website) &&
    /没有取中间数/.test(t)
  );
});
await yes('1 the page says which kind of seller a print service is', async () =>
  /按单报价的 3D 打印服务商也算在工厂/.test(md(await go([shell]))),
);
/* 2 milling on a platform */
await yes('2 a milled part on a platform costs clearly less at 20 pieces than at 1', async () => {
  const R = await go([block()], { seller: 'online_platform', quantities: [1, 20] });
  const a = each(R),
    b = R.other_quantities[0].factory_per_product;
  return b / a < 0.72 || [a, b];
});
/* 3 two prices far apart */
await yes('3 a large difference between platform and factory has a reason', async () => {
  const R = await go([block()], { quantities: [100] }),
    o = R.answer.online_platform,
    f = each(R, 'factory');
  return (
    !!o.no_price ||
    (o.factory_per_product / f < 1.5 && f / o.factory_per_product < 1.5) ||
    (!!R.answer.why_prices_differ?.zh && md(R).includes(R.answer.why_prices_differ.zh))
  );
});
await yes('3 no platform price without support: turning and color anodizing', async () => {
  const a = await go([{ name: 'Pin', process: 'cnc_turning', material: 'STAINLESS_304', diameter_mm: 30, length_mm: 60 }]),
    b = await go([plate({ finish: 'anodize_color' })], { quantities: [100] });
  return (
    !!a.answer.online_platform.no_price?.zh &&
    !!b.answer.online_platform.no_price?.en &&
    !!a.answer.factory.factory_per_product &&
    /没有平台价/.test(md(a))
  );
});
/* 4 every asked quantity, and each warning once */
await yes('4 four asked quantities give four prices in the short answer', async () => {
  const R = await go([shell, plate({ bends: 2, finish: 'powder_coat' })], { quantities: [10, 50, 100, 200] }),
    V = view('estimate_cost', R);
  return (
    (V.other_quantities?.length === 3 &&
      V.other_quantities.every((x) => x.online_platform.delivered_per_product.value > 0 && x.factory.delivered_per_product.value > 0) &&
      JSON.stringify(V).length <= 4000) || [V.other_quantities?.length, JSON.stringify(V).length]
  );
});
await yes('4 the same warning about four parts is one entry that names all four', async () => {
  const R = await go(['A', 'B', 'C', 'D'].map((n) => plate({ name: n, bends: 2 }))),
    w = warned(R, 'FOLDED_ASSUMED');
  return w.length === 1 && ['A', 'B', 'C', 'D'].every((n) => w[0].detail.zh.includes(n)) && w[0].also_at.length === 3;
});
await yes(
  '4 each quantity is not warned about one by one',
  async () => warned(await go([plate()], { quantities: [1, 2, 3, 200] }), 'OUTSIDE_USUAL_QUANTITY').length === 1,
);
/* 5 what was priced */
await yes('5 the page says under the first sentence what was priced', async () => {
  const t = md(await go([plate({ finish: 'powder_coat' })]))
    .split('\n')
    .filter(Boolean);
  return t[1] === '**算的是什么**' && /Plate.*钣金.*5052.*2 mm.*300 × 200.*喷粉/.test(t[2]);
});
await yes('5 a material that the tool chose is said first', async () => {
  const R = await go([plate({ material: undefined })].map((p) => JSON.parse(JSON.stringify(p)))),
    t = md(R).split('\n').filter(Boolean);
  return /没写材料/.test(t[2]) && R.answer.check_first[0] === 'MATERIAL_ASSUMED' && /MATERIAL_ASSUMED/.test(text(R));
});
await yes(
  '5 Q235 priced as cold-rolled steel is said',
  async () =>
    /您写的是 Q235/.test(md(await go([plate({ material: 'Q235' })]))) &&
    /you wrote Q235/.test(text(await go([plate({ material: 'Q235' })]))),
);
// Version 5 puts the price first and the caution second. cost-v5.test.mjs reads both.
await yes(
  '5 the first line calls it an estimate, not a quotation',
  async () =>
    /按公开价估算的，不是报价/.test(md(await go([plate()])).split('\n')[0]) &&
    /An estimate from published prices, not a quotation/.test(md(await go([plate()]), 'en').split('\n')[0]),
);
/* 6 limits of the platform with both prices */
await yes('6 with both prices the limits of the platform stay', async () => {
  const p = plate({ length_mm: 1900, width_mm: 900, thickness_mm: 2, bends: 0 }),
    one = await go([p], { seller: 'online_platform' }),
    two = await go([p]);
  const need = (one.warnings || []).map((w) => w.code),
    got = (two.warnings || []).map((w) => w.code);
  return need.every((c) => got.includes(c)) || [need, got];
});
/* 7 folded size */
await yes('7 a folded side longer than the diagonal of the flat sheet is an error', async () => {
  const R = await go([plate({ bends: 2, folded_size_mm: [2200, 2000, 400] })]);
  return codes(R)[0] === 'INCOMPATIBLE_VALUES /parts/0/folded_size_mm' || codes(R);
});
await yes(
  '7 a possible folded size is used',
  async () => (await go([plate({ bends: 2, folded_size_mm: [220, 200, 40] })])).status === 'ok',
);
await yes(
  '7 a folded size smaller than the metal is an error',
  async () => codes(await go([plate({ bends: 2, folded_size_mm: [22, 20, 4] })]))[0] === 'INCOMPATIBLE_VALUES /parts/0/folded_size_mm',
);
/* 8 the quote of a forwarder */
const air = (o = {}) => go([plate()], { seller: 'factory', destination: 'DE', freight: { mode: 'air_freight', quoted_usd: 400, ...o } }),
  cl = (R) => R.lines_order_usd.find((l) => l.id === 'clearance')?.usd ?? 0;
await yes('8 a freight quote without its scope gives a warning with the amount added', async () => {
  const R = await air(),
    w = warned(R, 'FREIGHT_QUOTE_SCOPE')[0];
  return !!w && /160/.test(w.detail.zh) && near(cl(R), 160);
});
await yes('8 clearance inside the quote is not added again', async () => {
  const R = await air({ quote_includes: 'freight_and_clearance' });
  return cl(R) === 0 && !warned(R, 'FREIGHT_QUOTE_SCOPE').length;
});
await yes('8 duty inside the quote is not added again', async () => {
  const R = await air({ quote_includes: 'freight_clearance_and_duty' });
  return !(R.lines_order_usd.find((l) => l.id === 'duty')?.usd > 0) && near(R.answer.delivered_order - R.answer.factory_order, 400);
});
await yes('8 the quote holds for its own quantity only', async () => {
  const R = await go([plate()], {
      seller: 'factory',
      destination: 'DE',
      quantities: [50, 200],
      freight: { mode: 'air_freight', quoted_usd: 400, quoted_for_quantity: 50, quote_includes: 'freight_and_clearance' },
    }),
    A = await go([plate()], { seller: 'factory', destination: 'DE', quantities: [200], freight: 'air_freight' });
  return (
    (near(R.other_quantities[0].delivered_order, A.answer.delivered_order) && warned(R, 'FREIGHT_QUOTE_OTHER_QUANTITY').length === 1) || [
      R.other_quantities[0].delivered_order,
      A.answer.delivered_order,
    ]
  );
});
/* 9 lithium batteries */
for (const mode of ['air_freight', 'sea_lcl'])
  await yes(`9 a lithium battery by ${mode} is named as not priced`, async () => {
    const R = await go([plate()], { destination: 'DE', freight: { mode, lithium_battery: 'inside_product' } });
    return R.status !== 'ok'
      ? codes(R)
      : R.answer.check_first.includes('BATTERY_NOT_PRICED') &&
          R.not_included.includes('battery surcharge') &&
          R.questions.some((q) => q.to === 'forwarder' && /锂电池/.test(q.zh));
  });
/* 10 a part without a price, clampings, other countries of the EU */
const knob = { name: 'Knob', process: 'vacuum_casting', length_mm: 25, width_mm: 25, height_mm: 15 };
await yes('10 one small part without a price does not stop the others', async () => {
  const R = await go([knob, plate()]),
    A = await go([plate()]);
  return (
    (R.status === 'ok' &&
      R.without_price.some((x) => x.zh === 'Knob') &&
      near(each(R, 'factory'), each(A, 'factory')) &&
      /还缺\s*Knob/.test(md(R))) ||
    codes(R)
  );
});
await yes('10 the part alone still gives an error', async () => /^GEOMETRY_NOT_PRICED/.test(codes(await go([knob]))[0]));
await yes('10 one more clamping never makes a milled part 1.6 times dearer', async () => {
  const l = [];
  for (let n = 1; n <= 6; n++) l.push(each(await go([block({ sides_machined: n })], { seller: 'factory' })));
  return l.every((x, i) => !i || (x >= l[i - 1] * 0.999 && x / l[i - 1] < 1.6)) || l;
});
for (const c of ['IT', 'Poland'])
  await yes(`10 ${c} uses the stored duty of the EU`, async () => {
    const R = await go([plate()], { destination: c, seller: 'factory' }),
      D = await go([plate()], { destination: 'DE', seller: 'factory' });
    return R.status !== 'ok'
      ? codes(R)
      : near(R.duty.by_goods[0].percent, D.duty.by_goods[0].percent) && R.answer.import_vat_not_included === null;
  });
/* 11 layers of a DXF */
await yes('11 MANIFOLD is no bend layer, and the outline on it is cut', async () => {
  const f = dxf('a.dxf', box('MANIFOLD', 0, 0, 200, 120)),
    R = await go([{ file: f, material: 'AL_5052', thickness_mm: 2 }], { seller: 'factory' });
  return R.status !== 'ok' ? codes(R) : R.parts[0].recognized.bends === 0 && Math.max(...R.parts[0].recognized.flat_size_mm) === 200;
});
await yes('11 the estimate warns when an ignored layer holds the largest outline', async () => {
  const f = dxf('b.dxf', box('FRAME', 0, 0, 200, 120), box('CUT', 20, 20, 20, 20)),
    R = await go([{ file: f, material: 'AL_5052', thickness_mm: 2 }], { seller: 'factory' });
  return R.answer.check_first.includes('IGNORED_SHAPES') && /FRAME/.test(md(R));
});
/* 12 net area, and two finishes */
await yes('12 volume_percent and cut_length_mm change the price of a sheet part', async () => {
  const a = each(await go([plate()], { seller: 'factory' })),
    b = each(await go([plate({ volume_percent: 40, cut_length_mm: 5000 })], { seller: 'factory' })),
    R = await go([plate({ volume_percent: 40 })], { seller: 'factory' });
  return (Math.abs(a - b) > 0.05 && R.parts[0].recognized.weight_g < (0.5 * 2.68 * 300 * 200 * 2) / 1000) || [a, b];
});
await yes('12 for a molded part it says that only the weight follows', async () =>
  /只影响重量/.test(
    md(
      await go(
        [
          {
            name: 'Case',
            process: 'injection_molding_soft_tool',
            material: 'ABS',
            length_mm: 100,
            width_mm: 60,
            height_mm: 30,
            volume_percent: 20,
          },
        ],
        { quantities: [100] },
      ),
    ),
  ),
);
await yes('12 bead blasting before anodizing costs more than anodizing', async () => {
  const q = (f) => go([block({ finish: 'anodize_clear', ...f })], { seller: 'factory' }),
    a = await q({}),
    b = await q({ pre_finish: 'bead_blast' });
  return b.status !== 'ok' ? codes(b) : each(b) > each(a) && /喷砂，再做阳极氧化/.test(md(b));
});
await yes('every new text has both languages', async () => (RATES.pLevel?.[1].en && RATES.pLevel[1].zh ? true : 'no level'));
console.log(bad ? `${bad} WRONG` : 'ALL PASS');
process.exitCode = bad ? 1 : 0;
