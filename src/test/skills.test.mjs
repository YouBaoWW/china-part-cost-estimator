// The published folder: skill packages and names. The built files one folder up are tested. Run "npm run build" and "npm run package" first.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
const here = path.dirname(fileURLToPath(import.meta.url)),
  src = path.resolve(here, '..'),
  root = path.resolve(src, '..'),
  D = path.join(root, 'skills'),
  rel = (f) => path.relative(root, f).replace(/\\/g, '/');
let bad = 0;
const eq = (n, a, b) => {
  const x = JSON.stringify(a),
    y = JSON.stringify(b);
  if (x !== y) {
    bad++;
    console.log('WRONG', n, '\n  got ', x?.slice(0, 900), '\n  want', y?.slice(0, 900));
  } else console.log('ok', n);
};
const walk = (d, skip = () => false) =>
  fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => {
    const f = path.join(d, e.name);
    return e.isSymbolicLink() || skip(rel(f)) ? [] : e.isDirectory() ? walk(f, skip) : [f];
  });
const unzip = (f) => {
  const b = fs.readFileSync(f),
    o = new Map();
  let e = b.length - 22;
  while (b.readUInt32LE(e) !== 0x06054b50) e--;
  let p = b.readUInt32LE(e + 16);
  for (let i = b.readUInt16LE(e + 10); i > 0; i--) {
    const n = b.readUInt16LE(p + 28),
      at = b.readUInt32LE(p + 42),
      s = at + 30 + b.readUInt16LE(at + 26) + b.readUInt16LE(at + 28),
      raw = b.subarray(s, s + b.readUInt32LE(p + 20));
    o.set(b.toString('utf8', p + 46, p + 46 + n), b.readUInt16LE(p + 10) ? zlib.inflateRawSync(raw) : raw);
    p += 46 + n + b.readUInt16LE(p + 30) + b.readUInt16LE(p + 32);
  }
  return o;
};
const NAMES = ['check-china-factory-order', 'estimate-part-cost-china', 'plan-china-delivery-dates'],
  LIST = NAMES[0],
  zips = Object.fromEntries(NAMES.map((n) => [n, unzip(path.join(D, n + '.zip'))]));

eq('three packages, each with a ZIP, and nothing else', fs.readdirSync(D).sort(), NAMES.flatMap((n) => [n, n + '.zip']).sort());
for (const n of NAMES) {
  const files = walk(path.join(D, n))
    .map((f) => path.relative(D, f).replace(/\\/g, '/'))
    .sort();
  eq(
    `${n}: the ZIP holds the same files as the folder`,
    [[...zips[n].keys()].sort(), files.filter((f) => !zips[n].get(f)?.equals(fs.readFileSync(path.join(D, f))))],
    [files, []],
  );
  const t = fs.readFileSync(path.join(D, n, 'SKILL.md'), 'utf8'),
    d = /^description: (.*)$/m.exec(t)?.[1] || '';
  eq(
    `${n}: name equals the folder, description up to 1,024 characters`,
    [/^name: (.*)$/m.exec(t)?.[1], d.length > 0 && d.length <= 1024],
    [n, true],
  );
}
eq(
  'the list holds text only',
  [...zips[LIST].keys()].sort(),
  ['SKILL.md', 'references/customs.md', 'references/sources.md'].map((f) => `${LIST}/${f}`),
);
{
  const from = path.join(src, 'skill-sources', LIST);
  if (fs.existsSync(from))
    eq(
      'the list is an exact copy of its source',
      walk(from)
        .filter((f) => !fs.readFileSync(f).equals(fs.readFileSync(path.join(D, LIST, path.relative(from, f)))))
        .map(rel),
      [],
    );
}
{
  const text = (f) => zips[LIST].get(`${LIST}/${f}`).toString('utf8'),
    codes = [...text('SKILL.md').matchAll(/\[([A-Z]{1,2}\d+(?:, [A-Z]{1,2}\d+)*)\]/g)].flatMap((m) => m[1].split(', ')),
    S = new Map(
      text('references/sources.md')
        .split(/^### /m)
        .slice(1)
        .map((s) => [s.slice(0, s.indexOf(':')), /\]\(https:\/\//.test(s)]),
    );
  eq('every code in the list has an entry with a link', [codes.length > 50, [...new Set(codes)].filter((c) => !S.get(c))], [true, []]);
}

// Each package works alone, from its ZIP, in an empty folder.
for (const [n, fn, q] of [
  [
    NAMES[1],
    'estimate_cost',
    {
      parts: [{ process: 'sheet_metal', length_mm: 180, width_mm: 120, thickness_mm: 1.5, bends: 4 }],
      quantities: [50],
      destination: 'DE',
      freight: { mode: 'air_freight' },
    },
  ],
  [NAMES[2], 'plan_schedule', { count_working_days: { first_day: '2027-01-18', days: 25 } }],
]) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ruan-skill-'));
  for (const [f, b] of zips[n]) {
    fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true });
    fs.writeFileSync(path.join(dir, f), b);
  }
  fs.writeFileSync(path.join(dir, 'q.json'), JSON.stringify(q));
  const r = spawnSync(process.execPath, [path.join(dir, n, 'scripts', 'ruan.mjs'), fn, 'q.json'], { cwd: dir, encoding: 'utf8' });
  let j;
  try {
    j = JSON.parse(r.stdout);
  } catch {
    j = null;
  }
  eq(`${n} runs alone`, [r.status, j?.status], [0, 'ok']);
  fs.rmSync(dir, { recursive: true, force: true });
}

// The eight functions that version 6 took out are named only in the change log.
const GONE = 'check project|write request|check reply|compare quotes|check inspection|apply change|check shipping|write handover'
    .split('|')
    .map((w) => w.replace(' ', '_')),
  OLD = ['check', 'factory', 'requests'].join('-'),
  skip = (r) => ['node_modules', '.git'].includes(r),
  all = walk(root, skip),
  found = new Set();
let n = 0;
for (const f of all) {
  const one = (name, b) => {
    n++;
    const t = b.toString('utf8');
    if ([...GONE, OLD].some((w) => t.includes(w))) found.add(name);
  };
  if (f.endsWith('.zip')) for (const [k, b] of unzip(f)) one(rel(f) + '/' + k, b);
  else one(rel(f), f.endsWith('.gz') ? zlib.gunzipSync(fs.readFileSync(f)) : fs.readFileSync(f));
}
eq(
  'the eight names and the old package stand only in the change log',
  [...found].filter((f) => f !== 'CHANGELOG.md'),
  [],
);
console.log(bad ? `${bad} WRONG` : `ALL PASS: ${n} files searched`);
process.exitCode = bad ? 1 : 0;
