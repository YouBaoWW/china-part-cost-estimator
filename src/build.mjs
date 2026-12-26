// Builds each tool into one HTML file, and the command line into one program. Run: npm install, then node build.mjs [cost|plan|map|cli|mcp]
import { build } from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { FUNCTIONS, TOOL_VERSION, runFull, readProject, Checker } from './api.mjs';
import { page } from './people.mjs';
import { decisionView } from './decision-view.mjs';
import { EXAMPLE } from './map-model.mjs';
import { READ } from './cost-rates.mjs';
import { HOW, ABOUT, SAMPLE, aboutText } from './web-how.mjs';
const here = path.dirname(fileURLToPath(import.meta.url)),
  rd = (f) => fs.readFileSync(path.join(here, f)),
  out = process.env.OUT || path.join(here, '..');
const font = rd('vendor/studio.woff2').toString('base64'),
  logo = 'data:image/svg+xml;base64,' + rd('ruan.svg').toString('base64');
// The text for people and programs stands first in the file, then the list of functions. The large parts come last.
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;'),
  json = (o) => JSON.stringify(o).replace(/</g, '\\u003c');
const manifest = (k) => ({
  name: ABOUT[k].en[0],
  tool_version: TOOL_VERSION,
  data_date: READ,
  ...(ABOUT[k].fn ? { main_function: ABOUT[k].fn } : {}),
  about: ABOUT[k].en[1],
  how: HOW,
  functions: Object.entries(FUNCTIONS).map(([name, f]) => ({
    name,
    about: f.about,
    ...(name === ABOUT[k].fn ? { example: f.example } : {}),
  })),
  network: 'none',
});
async function worked(k) {
  if (k === 'map') {
    const D = async (l) => {
        const ck = new Checker(),
          R = await readProject(EXAMPLE[l], ck, {});
        if (!R || ck.errors.length) throw new Error('map example ' + JSON.stringify(ck.errors));
        return decisionView(R);
      },
      one = (l, a, b) => D(l).then((d) => [...d.settled.map((x) => a(x)), ...d.not_settled.map((x) => b(x))].join(' ')),
      S = { said: ['said, not settled', '说过没定'], open: ['open', '未定'], on_hold: ['on hold', '先放着'] };
    return [
      `Worked example, an invented product, not a real one: four questions of a sensor housing. ${await one(
        'en',
        (x) => `${x.question} Settled on ${x.decided_on}: ${x.answer} (${x.recorded_in}).`,
        (x) =>
          `${x.question} ${S[x.status][0][0].toUpperCase() + S[x.status][0].slice(1)}${x.answer_so_far ? ': ' + x.answer_so_far : ''}.`,
      )}`,
      `例子，虚构的，不是真实产品：一个传感器外壳的四个问题。${await one(
        'zh',
        (x) => `${x.question}已定（${x.decided_on}）：${x.answer}（${x.recorded_in}）。`,
        (x) => `${x.question}${S[x.status][1]}${x.answer_so_far ? '：' + x.answer_so_far : ''}。`,
      )}`,
    ];
  }
  const s = SAMPLE[k],
    fn = ABOUT[k].fn,
    R = await runFull(fn, s.request, {});
  if (R.status !== 'ok') throw new Error(k + ' example ' + JSON.stringify(R.errors));
  const first = (l) => page(fn, R, l).split('\n')[0].replace(/\*\*/g, '').replace(/\\(.)/g, '$1');
  return [
    `Worked example, an invented order, not a real one: ${s.en}. Result of this tool with the data of ${READ}: ${first('en')}`,
    `算好的例子，虚构的，不是真实订单：${s.zh}。用 ${READ} 的数据算出来：${first('zh')}`,
  ];
}
const TOOLS = [
  { entry: 'cost-app.mjs', file: 'part-cost-estimate.html', key: 'cost', kernel: true },
  { entry: 'plan-app.mjs', file: 'delivery-date-planner.html', key: 'plan' },
  { entry: 'map-app.mjs', file: 'decision-map.html', key: 'map', css: 'map.css' },
];
for (const t of TOOLS) {
  if (!fs.existsSync(path.join(here, t.entry)) || (process.argv[2] && !t.entry.startsWith(process.argv[2]))) continue;
  const r = await build({
    entryPoints: [path.join(here, t.entry)],
    bundle: true,
    format: 'iife',
    target: 'es2022',
    minify: true,
    write: false,
    charset: 'utf8',
    platform: 'browser',
    external: ['module', 'fs', 'path', 'url', 'node:*'],
    define: { 'import.meta.url': '"https://local.invalid/"' },
    logLevel: 'error',
  });
  const js = r.outputFiles[0].text.replaceAll('__LOGO__', logo).replace(/<\/script/gi, '<\\/script');
  const css = (rd('common.css').toString() + (t.css ? rd(t.css).toString() : '')).replace('__FONT__', font);
  const kernel = t.kernel
    ? `<script id="kernel" type="application/octet-stream">${rd('vendor/opencascade.wasm.gz').toString('base64')}</script>\n<!-- STEP reading uses Open CASCADE Technology, LGPL 2.1, https://github.com/Open-Cascade-SAS/OCCT, compiled in https://github.com/sgenoud/replicad -->\n`
    : '';
  const about = aboutText(t.key),
    size = Buffer.byteLength(about.join('\n')),
    more = await worked(t.key);
  if (size > 2048) throw new Error(`${t.file}: the first text has ${size} bytes`);
  const html = `<!doctype html>\n<!-- Program: MIT License, Copyright (c) 2026 Ruan. Typeface: Geist, Copyright 2024 The Geist Project Authors (https://github.com/vercel/geist-font), SIL Open Font License 1.1. Texts and source: https://github.com/sourcewithruan/china-part-cost-estimator -->\n<html lang="en">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width,initial-scale=1">\n<title>${ABOUT[t.key].en[0]}</title>\n<meta name="description" content="${esc(ABOUT[t.key].en[1].split('. ')[0])}.">\n<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'${t.kernel ? " 'unsafe-eval'" : ''}; style-src 'unsafe-inline'; img-src data: blob:; font-src data:; connect-src 'none'; form-action 'none'">\n<style>.js #about{display:none}</style><script>document.documentElement.className='js'</script>\n</head>\n<body>\n<div id="about">\n<h1>${esc(about[0])}</h1>\n${[...about.slice(1), ...more].map((x) => `<p>${esc(x)}</p>`).join('\n')}\n</div>\n<script type="application/json" id="tool-manifest">${json(manifest(t.key))}</script>\n<script type="application/json" id="result">{"status":"empty"}</script>\n<style>${css}</style>\n<div id="app"></div>\n<div id="print"></div>\n<script>${js}</script>\n${kernel}</body>\n</html>\n`;
  fs.writeFileSync(path.join(out, t.file), html);
  console.log(t.file, (html.length / 1e6).toFixed(2) + ' MB');
}
// The STEP reader is kept in a comment at the end of the program, so that it costs no time until the first STEP file.
const PROGRAMS = [
  { entry: 'cli.mjs', file: 'ruan.mjs' },
  { entry: 'mcp.mjs', file: 'ruan-mcp.mjs' },
];
for (const t of PROGRAMS) {
  if (!fs.existsSync(path.join(here, t.entry)) || (process.argv[2] && !t.entry.startsWith(process.argv[2]))) continue;
  const r = await build({
    entryPoints: [path.join(here, t.entry)],
    bundle: true,
    format: 'esm',
    target: 'node20',
    platform: 'node',
    minify: true,
    write: false,
    charset: 'utf8',
    logLevel: 'error',
    legalComments: 'none',
    define: { __BUNDLED__: 'true' },
    banner: {
      js:
        '// Cost and delivery dates for custom parts made in China. MIT License, Copyright (c) 2026 Ruan. Source, license texts and the source of the STEP reader: https://github.com/sourcewithruan/china-part-cost-estimator. STEP reading uses Open CASCADE Technology, LGPL 2.1, https://github.com/Open-Cascade-SAS/OCCT, compiled in https://github.com/sgenoud/replicad\n' +
        (t.entry === 'mcp.mjs'
          ? '// Contains @modelcontextprotocol/server and core 2.6.0 (Apache-2.0), zod 4.6.7 (MIT), @opentelemetry/api 1.9.1 (Apache-2.0), ajv 8.18.0, ajv-formats 3.0.1, fast-deep-equal 3.1.3, json-schema-traverse 1.0.0 and content-type 1.0.5 (MIT), fast-uri 3.1.9 (BSD-3-Clause). Texts: THIRD-PARTY-NOTICES.md and licenses/ in the repository.\n'
          : '') +
        "import { createRequire as __cr } from 'node:module'; import { fileURLToPath as __fp } from 'node:url'; import { dirname as __dn } from 'node:path'; const require = __cr(import.meta.url), __filename = __fp(import.meta.url), __dirname = __dn(__filename);",
    },
  });
  const js = r.outputFiles[0].text + '\n/*KERNEL:' + rd('vendor/opencascade.wasm.gz').toString('base64') + '*/\n';
  fs.writeFileSync(path.join(out, t.file), js);
  console.log(t.file, (js.length / 1e6).toFixed(2) + ' MB');
}
