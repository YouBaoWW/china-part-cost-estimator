// The fifth version: the price and its words. Run: node test/cost-v5.test.mjs [source folder]
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url)),
  src = path.resolve(process.argv[2] || path.join(here, '..')),
  load = (f) => import('file:///' + path.join(src, f).replace(/\\/g, '/'));
const { runFull, view } = await load('api.mjs'),
  { page } = await load('people.mjs'),
  { nodeEnv } = await load('env-node.mjs');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cost5-')),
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
    console.log('WRONG', name + why, JSON.stringify(v)?.slice(0, 600) ?? '');
  } else console.log('ok', name);
};
const go = (parts, more = {}) =>
    runFull('estimate_cost', { parts, quantities: [50], destination: 'US', freight: 'ex_works', ...more }, env),
  md = (R, l = 'zh') => page('estimate_cost', R, l),
  find = (R, c) => (R.warnings || []).find((w) => w.code === c),
  codes = (R) => (R.warnings || []).map((w) => w.code),
  price = (R, s = 'factory') => (R.answer[s] || R.answer).factory_per_product,
  near = (a, b, k = 0.02) => Math.abs(a - b) <= k * Math.max(Math.abs(b), 1);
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
    volume_percent: 60,
    ...more,
  }),
  disc = (more = {}) => ({ name: 'Flange', process: 'cnc_turning', material: 'AL_6061', diameter_mm: 100, length_mm: 12, ...more });

/* 1 duty */
await yes('1 a duty rate of 0.4 is used as 0.4 % and asked about', async () => {
  const R = await go([plate()], { freight: 'courier', customs: { duty_rate_percent: 0.4 } }),
    w = find(R, 'DUTY_RATE_SMALL');
  return (/0\.4%/.test(w?.detail.en) && /write 40/.test(w.detail.en) && R.answer.check_first.includes('DUTY_RATE_SMALL')) || codes(R);
});
await yes('1 usual rates and 0 are not asked about', async () => {
  for (const v of [0, 1, 4, 40])
    if (find(await go([plate()], { freight: 'courier', customs: { duty_rate_percent: v } }), 'DUTY_RATE_SMALL')) return v;
  return true;
});
await yes('1 the page states the rate that was used', async () => {
  const R = await go([plate()], { freight: 'courier', customs: { duty_rate_percent: 40.1 } }),
    S = await go([plate()], { freight: 'courier' });
  return /40\.1%/.test(md(R)) && /rate 40\.1%/.test(md(R, 'en')) && /税率 [\d.]+%/.test(md(S));
});
/* 2 holes of a turned part */
await yes('2 holes beside the axis change the price of a turned part', async () => {
  const p = [];
  for (const holes of [0, 1, 6, 24]) p.push(price(await go([disc({ holes })])));
  return (p[0] === p[1] && p[2] > p[1] * 1.05 && p[3] > p[2] * 1.05) || p;
});
await yes('2 the result says how the holes were understood', async () => {
  const a = (await go([disc({ holes: 6 })])).assumptions.find((x) => x.pointer.endsWith('/hole_position'));
  return /second clamping/.test(a?.why.en) || a;
});
/* 3 one part without a price */
const bad1 = [
  { name: 'Too thick', ...plate({ thickness_mm: 25, bends: 2 }) },
  { name: 'Too large', process: 'printing_3d', material: 'NYLON_PA12_MJF', length_mm: 900, width_mm: 40, height_mm: 20 },
  { name: 'Too thin', process: 'vacuum_casting', length_mm: 100, width_mm: 60, height_mm: 0.4 },
];
for (const b of bad1)
  await yes(`3 "${b.name}" beside another part: the rest is priced and the part is named`, async () => {
    const R = await go([plate(), { ...b, name: b.name }]),
      a = await go([plate()]);
    return (
      (R.status === 'ok' &&
        price(R) === price(a) &&
        R.without_price?.[0]?.en === b.name &&
        find(R, 'PART_WITHOUT_PRICE')?.detail.en.startsWith(b.name) &&
        md(R).includes(b.name)) || [R.errors, R.without_price, codes(R)]
    );
  });
await yes('3 alone it is an error that names the part', async () => {
  const R = await go([{ ...bad1[0], name: 'Too thick' }]);
  return (R.status === 'error' && R.errors[0].code === 'GEOMETRY_NOT_PRICED' && R.errors[0].detail.en.startsWith('Too thick:')) || R;
});
await yes(
  '3 a wrong field stays an error for the whole request',
  async () => (await go([plate(), plate({ material: 'WOOD' })])).status === 'error',
);
/* 4 platform prices for each quantity */
await yes('4 platform prices do not depend on the order of the quantities', async () => {
  const b = [block()],
    q = async (l) => {
      const R = await go(b, { seller: 'online_platform', quantities: l }),
        o = {};
      if (R.status !== 'ok') return R.errors;
      o[R.answer.quantity] = price(R);
      for (const x of R.other_quantities) o[x.quantity] = x.no_price ? 'none' : x.factory_per_product;
      return o;
    },
    a = await q([20, 500]),
    c = await q([500, 20]);
  return (a[20] > 0 && a[20] === c[20] && a[500] === c[500] && a[500] === 'none') || [a, c];
});
await yes('4 the quantity without a platform price is named with the part', async () => {
  const w = find(await go([block()], { seller: 'online_platform', quantities: [500, 20] }), 'QUANTITY_WITHOUT_PLATFORM_PRICE');
  return (/^500 products: Block/.test(w?.detail.en) && /answer is for 20/.test(w.detail.en)) || w;
});
/* 5 why a factory costs more */
await yes('5 at 1000 pieces the reason is not the setup', async () => {
  const a = (await go([plate({ bends: 2 })], { quantities: [1000] })).answer.why_prices_differ,
    b = (await go([plate({ bends: 2 })], { quantities: [2] })).answer.why_prices_differ;
  return (
    (a &&
      !/one order pays/.test(a.en) &&
      /mostly because/.test(a.en) &&
      /make [0-5]% of the gap/.test(a.en) &&
      /one order pays the setup/.test(b?.en)) || [a, b]
  );
});
/* 6 long parts */
for (const [l, w] of [
  [2000, /large machine/],
  [4000, /Few shops/],
])
  await yes(`6 a milled bar of ${l} mm is named by its length`, async () => {
    const x = find(await go([block({ length_mm: l, width_mm: 40, height_mm: 20 })]), 'LONG_TO_MACHINE');
    return (w.test(x?.detail.en) && x.detail.en.includes(`${l} mm long`)) || x;
  });
await yes('6 a part of 250 mm is not', async () => !find(await go([block({ length_mm: 250 })]), 'LONG_TO_MACHINE'));
await yes('6 sheet of 12 mm says that no price for it was published', async () =>
  /3\.17 mm/.test(find(await go([plate({ thickness_mm: 12 })]), 'THICK_SHEET')?.detail.en),
);
/* 7 the command line */
const cli = path.join(src, 'cli.mjs'),
  req = path.join(dir, 'r.json');
fs.writeFileSync(req, JSON.stringify({ parts: [plate()], quantities: [50], destination: 'US', freight: 'ex_works' }));
await yes(
  '7 --detail detailed is stated in inputs_used',
  async () =>
    JSON.parse(
      spawnSync(process.execPath, [cli, 'estimate_cost', req, '--detail', 'detailed'], { encoding: 'utf8', maxBuffer: 1e8 }).stdout,
    ).inputs_used.detail === 'detailed',
);
await yes(
  '7 a request that arrives late through a pipe is read to its end',
  () =>
    new Promise((r) => {
      const c = spawn(process.execPath, [cli, 'estimate_cost']),
        t = fs.readFileSync(req, 'utf8');
      let o = '';
      c.stdout.on('data', (d) => (o += d));
      c.stdin.on('error', () => {});
      setTimeout(() => c.stdin.write(t.slice(0, 30)), 19000);
      setTimeout(() => c.stdin.end(t.slice(30)), 21000);
      c.on('close', () => {
        let j;
        try {
          j = JSON.parse(o);
        } catch {
          j = null;
        }
        r(j?.status === 'ok' || o.slice(0, 300));
      });
    }),
);
/* 8 the words of the page */
await yes('8 the first sentence is the price, the second says that it is an estimate', async () => {
  const R = await go([plate()]),
    z = md(R).split('\n')[0],
    e = md(R, 'en').split('\n')[0];
  return (
    (/^\*\*线上平台每套 \$[\d.]+/.test(z) &&
      /。\*\* .*按公开价估算的，不是报价/.test(z) &&
      /^\*\*Online platform \$[\d.]+/.test(e) &&
      /\.\*\* .*An estimate from published prices, not a quotation/.test(e)) || [z, e]
  );
});
await yes('8 no factor and no typical error on the page: real prices stand in dollars', async () => {
  const R = await go([plate(), block()]),
    z = md(R),
    e = md(R, 'en');
  return (
    (!/典型误差|是这个算法的|罩住/.test(z) &&
      !/typical error|times this calculation/.test(e) &&
      /真实的价格通常落在这个区间.*\$[\d.]+ 到 \$[\d.]+/.test(z) &&
      /Real prices usually lie in this range.*\$[\d.]+ to \$[\d.]+/.test(e)) ||
    z.slice(-1500)
  );
});
await yes('8 the short answer keeps a price for every part', async () => {
  const R = await go([plate({ name: 'A', bends: 2 }), plate({ name: 'B', bends: 3 }), block({ name: 'C' })], {
      quantities: [10, 20, 50, 100, 200, 500],
      freight: 'courier',
    }),
    V = view('estimate_cost', R);
  return ['A', 'B', 'C'].every((n) => V.priced.some((x) => x.startsWith(n + ':') && /USD each/.test(x))) || V.priced;
});
await yes('8 the longest form does not send the caller to the longest form', async () => {
  const R = await go(
      Array.from({ length: 12 }, (_, i) => plate({ name: 'P' + i, bends: i % 5 })),
      { freight: 'courier', quantities: [10, 50, 100] },
    ),
    V = view('estimate_cost', R, 'detailed');
  return !V.omitted || !/"detail": "detailed"/.test(V.omitted_note) || V.omitted_note;
});

await yes('5 when the factory adds overhead and packing to equal rates, that is the reason named', async () => {
  const R = await go([{ process: 'sheet_metal', material: 'AL_5052', length_mm: 300, width_mm: 200, thickness_mm: 2, bends: 2 }], {
      quantities: [50],
    }),
    w = R.answer.why_prices_differ;
  return (/overhead, profit/.test(w.en) && /管理费、利润/.test(w.zh) && !/材料/.test(w.zh)) || w;
});

console.log(bad ? `${bad} WRONG` : 'cost-v5: ALL OK');
process.exitCode = bad ? 1 : 0;
