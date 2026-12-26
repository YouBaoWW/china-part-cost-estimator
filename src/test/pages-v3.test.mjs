// Version 3: pages for people, and paths that must not be published. Uses the built files one folder up. Run: node test/pages-v3.test.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url)),
  root = path.resolve(here, '..', '..'),
  EX = (n) => path.join(root, 'examples', n);
let bad = 0;
const yes = (n, v) => {
  if (v !== true) {
    bad++;
    console.log('WRONG', n, JSON.stringify(v)?.slice(0, 600));
  } else console.log('ok', n);
};
const cli = (dir, input, ...a) => {
    const r = spawnSync(process.execPath, [path.join(root, 'ruan.mjs'), ...a], {
      cwd: dir,
      input: JSON.stringify(input),
      encoding: 'utf8',
      maxBuffer: 1e9,
    });
    return r.stdout;
  },
  md = (dir, q, fn, l = 'zh', ...a) => cli(dir, q, fn, '--format', 'md', '--lang', l, ...a),
  json = (dir, q, fn, ...a) => JSON.parse(cli(dir, q, fn, ...a));

/* ---------- pages ---------- */
{
  const r = json(os.tmpdir(), { tool: 'cost', detail: 'detailed' }, 'list_assumptions');
  yes(
    'read18 the list of numbers says how to get the rest',
    /"group"/.test(r.omitted_note) && /"ids"/.test(r.omitted_note) ? true : r.omitted_note,
  );
}
{
  const t = md(EX('lamp'), JSON.parse(fs.readFileSync(path.join(EX('lamp'), '01-estimate_cost.request.json'), 'utf8')), 'estimate_cost');
  yes(
    'read21 the page names each part and what it lacks',
    /灯罩：缺长、宽、高/.test(t) && /底座：缺工艺/.test(t) && !/sheet|mill/.test(t) ? true : t,
  );
}
{
  const n = cli(
    os.tmpdir(),
    {
      parts: Array.from({ length: 60 }, () => ({ process: 'laser', material: 'alu', finish: 'paint', colour: 1 })),
      quantities: [50],
      destination: 'US',
      freight: 'courier',
    },
    'estimate_cost',
  ).length;
  yes('read23 equal faults are one entry', n < 12000 ? true : n);
}

/* ---------- price of a small platform order: 11.32, 4.29 and 3.44 USD were published for this case ---------- */
{
  const out = [];
  for (const [n, usd] of [
    [1, 11.32],
    [10, 4.29],
    [100, 3.44],
  ]) {
    const p = json(
        os.tmpdir(),
        {
          parts: [
            {
              process: 'sheet_metal',
              material: 'AL_5052',
              length_mm: 283,
              width_mm: 80,
              thickness_mm: 2,
              bends: 8,
              holes: 6,
              hole_diameter_mm: 3.3,
              finish: 'powder_coat',
            },
          ],
          quantities: [n],
          destination: 'US',
          freight: 'ex_works',
        },
        'estimate_cost',
      ).answer.online_platform,
      lo = p.factory_per_product_low,
      hi = p.factory_per_product_high;
    if (!(lo <= usd && usd <= hi)) out.push([n, usd, lo, hi]);
  }
  yes('cost11 the range of the platform holds the published prices', out.length ? out : true);
}

/* ---------- text of the HTML files, read without a browser ---------- */
for (const f of ['part-cost-estimate.html', 'delivery-date-planner.html', 'decision-map.html']) {
  const h = fs.readFileSync(path.join(root, f), 'utf8'),
    about = /id="about"[\s\S]*?<\/(?:section|div|noscript|article|main)>/.exec(h)?.[0] || '';
  yes(
    `read19 ${f} holds one calculated example, marked as one`,
    /例子|示例/.test(about) && /[Ee]xample/.test(about) && (/\$\d/.test(about) || /20\d\d/.test(about) || /？|\?/.test(about))
      ? true
      : about.slice(0, 300),
  );
}

/* ---------- paths of a private computer (safety10) ---------- */
{
  const words = [/[A-Z]:[\\/]+Users[\\/]+(?!someone)/i],
    hits = [],
    walk = (d) => {
      for (const e of fs.readdirSync(d, { withFileTypes: true })) {
        const p = path.join(d, e.name);
        if (e.isSymbolicLink() || e.name === 'node_modules' || e.name === '.git' || /^_\w+\.mjs$/.test(e.name)) continue;
        if (e.isDirectory()) walk(p);
        else if (!/\.(zip|wasm)$/.test(e.name)) {
          const t = fs.readFileSync(p, 'utf8');
          for (const w of words) if (w.test(t)) hits.push([path.relative(root, p), String(w).slice(0, 12)]);
        }
      }
    };
  walk(root);
  yes('safety10 no path of a private computer', hits.length ? hits : true);
}
console.log(bad ? bad + ' WRONG' : 'ALL PASS');
process.exitCode = bad ? 1 : 0;
