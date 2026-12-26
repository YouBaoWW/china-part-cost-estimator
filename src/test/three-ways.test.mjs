// 20 fixed requests through the command line, the MCP server and the web page: the same result to the last character. Run: node test/three-ways.test.mjs [folder with the built files]
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { browser } from './browser.mjs';
const here = path.dirname(fileURLToPath(import.meta.url)),
  root = path.resolve(process.argv[2] || path.join(here, '..', '..')),
  CAD = path.join(here, 'drawings'),
  EX = (n) => path.join(here, '..', '..', 'examples', n),
  CLI = path.join(root, 'ruan.mjs'),
  ask = (dir, f) => {
    const file = fs.readdirSync(EX(dir)).find((x) => x.endsWith(`-${f}.request.json`));
    return JSON.parse(fs.readFileSync(path.join(EX(dir), file), 'utf8'));
  };
const c = (name, q, dir = CAD) => ({ name, q, dir }),
  ex = (d, name) => c(name, ask(d, name), EX(d));
export const CASES = [
  c('estimate_cost', {
    parts: [{ file: 'tray-1.5mm.step', material: 'AL_5052', finish: 'powder_coat' }],
    quantities: [50, 100],
    destination: { country: 'DE' },
    freight: { mode: 'air_freight' },
  }),
  c('estimate_cost', { parts: [{ file: 'two-parts.step', material: 'AL_6061' }], quantities: [10], destination: 'US', freight: 'courier' }),
  c('estimate_cost', {
    parts: [
      { file: 'panel-mm.dxf', thickness_mm: 2, material: 'STEEL_SPCC', finish: 'powder_coat', quantity_per_product: 2 },
      { file: 'turned-spacer.step', material: 'SS_304' },
    ],
    quantities: [200],
    destination: { country: 'US' },
    freight: { mode: 'sea_lcl' },
    detail: 'detailed',
  }),
  c('estimate_cost', {
    parts: [
      {
        process: 'cnc_milling',
        length_mm: 120,
        width_mm: 80,
        height_mm: 20,
        material: 'AL_6061',
        finish: 'anodize_clear',
        tolerance_mm: 0.05,
        tapped_holes: 4,
      },
    ],
    quantities: [25],
    destination: { country: 'GB' },
    freight: { mode: 'courier' },
  }),
  c('estimate_cost', {
    parts: [{ process: 'cnc_turning', diameter_mm: 20, length_mm: 45, material: 'BRASS' }],
    bought_items: [{ name: 'Circuit board', kind: 'circuit_board', unit_price_usd: 14, one_time_usd: 60, weight_kg: 0.05 }],
    quantities: [100],
    destination: { country: 'NL' },
    freight: { mode: 'sea_lcl' },
  }),
  c('estimate_cost', {
    parts: [{ process: 'printing_3d', length_mm: 90, width_mm: 60, height_mm: 40, volume_percent: 30 }],
    quantities: [5],
    destination: { country: 'FR' },
    freight: { mode: 'ex_works' },
  }),
  c('estimate_cost', {
    parts: [{ length_mm: 200, width_mm: 150, thickness_mm: 1.5, material: 'plane', finish: 'laser' }],
    quantities: [0],
    destination: { country: 'DE' },
  }),
  c('read_part_file', { file: 'plate-3mm.step' }),
  c('read_part_file', { file: 'open-contour.dxf' }),
  c('list_assumptions', { tool: 'cost', evidence: 'guess' }),
  c('plan_schedule', {
    start_date: '2027-01-11',
    needed_by: '2027-08-31',
    quantity: 100,
    product: { sheet_metal: true, circuit_board: true, assembly: true },
    destination: 'US_EAST',
    freight_mode: 'air_freight',
  }),
  c('plan_schedule', {
    start_date: '2027-02-01',
    needed_by: '2027-06-30',
    quantity: 500,
    prototype_rounds: 2,
    product: { molded_parts: true, packaging: true },
    destination: 'DE',
    freight_mode: 'sea_lcl',
  }),
  c('read_part_file', { file: 'panel-mm.dxf', detail: 'detailed' }),
  c('list_assumptions', { tool: 'schedule' }),
  ex('lamp', 'estimate_cost'),
  ex('lamp', 'plan_schedule'),
  ex('enclosure', 'estimate_cost'),
  ex('enclosure', 'plan_schedule'),
  ex('bracket', 'estimate_cost'),
  ex('bracket', 'plan_schedule'),
];
function server(dir) {
  const p = spawn(process.execPath, [path.join(root, 'ruan-mcp.mjs')], { cwd: dir, stdio: ['pipe', 'pipe', 'inherit'] }),
    wait = new Map();
  let buf = '',
    n = 0;
  p.stdout.setEncoding('utf8').on('data', (d) => {
    buf += d;
    let i;
    while ((i = buf.indexOf('\n')) >= 0) {
      const l = buf.slice(0, i);
      buf = buf.slice(i + 1);
      if (l.trim()) {
        const m = JSON.parse(l);
        wait.get(m.id)?.(m);
      }
    }
  });
  const call = (method, params) =>
      new Promise((ok) => {
        const id = ++n;
        wait.set(id, ok);
        p.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n');
      }),
    ready = call('initialize', { protocolVersion: '2025-11-25', capabilities: {}, clientInfo: { name: 'test', version: '1' } }).then(() =>
      p.stdin.write('{"jsonrpc":"2.0","method":"notifications/initialized"}\n'),
    );
  return {
    tool: async (name, args) => {
      await ready;
      return (await call('tools/call', { name, arguments: args })).result;
    },
    end: () => p.stdin.end(),
  };
}
const sorted = (o) =>
    Array.isArray(o)
      ? o.map(sorted)
      : o && typeof o === 'object'
        ? Object.fromEntries(
            Object.keys(o)
              .sort()
              .map((k) => [k, sorted(o[k])]),
          )
        : o,
  text = (o) => JSON.stringify(sorted(o)),
  B = await browser();
if (!B) {
  console.log('No Edge or Chrome found. Set BROWSER.');
  process.exit(1);
}
const pages = {
    cost: await B.open(path.join(root, 'part-cost-estimate.html')),
    plan: await B.open(path.join(root, 'delivery-date-planner.html')),
    map: await B.open(path.join(root, 'decision-map.html')),
  },
  S = {};
let bad = 0,
  webs = 0;
const wrong = (i, what, a, b) => {
  bad++;
  let k = 0;
  while (a[k] === b[k] && k < a.length) k++;
  console.log(`WRONG ${i} ${what}\n  ${a.slice(Math.max(0, k - 80), k + 120)}\n  ${b.slice(Math.max(0, k - 80), k + 120)}`);
};
if (CASES.length !== 20) throw new Error('20 cases expected');
for (const [i, { name, q, dir }] of CASES.entries()) {
  const run = (...a) =>
      spawnSync(process.execPath, [CLI, name, ...a], { cwd: dir, input: JSON.stringify(q), encoding: 'utf8', maxBuffer: 1e8 }),
    cli = JSON.parse(run().stdout),
    md = run('--format', 'md', '--lang', 'zh').stdout.trim(),
    m = (await (S[dir] ||= server(dir)).tool(name, { ...q, page: 'zh' })).structuredContent,
    { page, ...rest } = m;
  if (text(rest) !== text(cli)) wrong(i + 1, name + ' MCP', text(cli), text(rest));
  if ((page || '').trim() !== md) wrong(i + 1, name + ' MCP page', md, page || '');
  const files = fs
      .readdirSync(dir)
      .filter((f) => /\.(step|dxf)$/i.test(f) || f === 'project.json')
      .filter((f) => q.project || JSON.stringify(q).includes(f))
      .map((f) => [f, fs.readFileSync(path.join(dir, f)).toString('base64')]),
    step = files.some((f) => /step$/i.test(f[0]));
  for (const k of step ? ['cost'] : ['cost', 'plan', 'map']) {
    const w = await pages[k].run(
        `for (const [f, base64] of ${JSON.stringify(files)}) ruanTools.add_file(f, { base64 }); return JSON.stringify(await ruanTools.run(${JSON.stringify(name)}, ${JSON.stringify({ ...q, page: 'zh' })}));`,
      ),
      { page: wp, ...r } = JSON.parse(w);
    webs++;
    if (text(r) !== text(cli)) wrong(i + 1, `${name} page ${k}`, text(cli), text(r));
    if ((wp || '').trim() !== md) wrong(i + 1, `${name} text on page ${k}`, md, wp || '');
  }
  const a = cli.answer;
  console.log(
    String(i + 1).padStart(2),
    name.padEnd(17),
    cli.status.padEnd(6),
    cli.status === 'ok'
      ? (a?.delivered_per_product?.value ?? a?.factory_per_product ?? a?.arrival ?? a?.typical?.arrival ?? '')
      : (cli.errors || []).map((e) => e.pointer).join(' '),
  );
}
for (const s of Object.values(S)) s.end();
const err = pages.cost.errors;
if (err.length) {
  bad++;
  console.log('PAGE', err);
}
await B.close();
console.log(
  bad ? `${bad} differences` : `ALL PASS: 20 requests, command line = MCP = web (${webs} runs in the three pages), result and plain page`,
);
process.exitCode = bad ? 1 : 0;
