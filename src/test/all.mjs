// Runs every test. The last two use the built files one folder up: run "npm run build" and "npm run package" first.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url)),
  LAST = ['mcp', 'three-ways'],
  all = fs
    .readdirSync(here)
    .filter((f) => f.endsWith('.test.mjs'))
    .map((f) => f.slice(0, -9))
    .sort((a, b) => LAST.indexOf(a) - LAST.indexOf(b) || a.localeCompare(b));
let bad = 0;
for (const t of all) {
  const t0 = Date.now(),
    r = spawnSync(process.execPath, [path.join(here, t + '.test.mjs')], { encoding: 'utf8', maxBuffer: 1e9 }),
    ok = r.status === 0;
  if (!ok) bad++;
  const lines = (r.stdout + r.stderr).trim().split('\n');
  console.log(
    ok ? 'ok  ' : 'FAIL',
    t.padEnd(18),
    ((Date.now() - t0) / 1000).toFixed(1).padStart(5) + ' s ',
    ok ? lines.at(-1).slice(0, 110) : '\n' + lines.slice(-25).join('\n'),
  );
}
console.log(bad ? `${bad} of ${all.length} failed` : `All ${all.length} test files pass`);
process.exitCode = bad ? 1 : 0;
