// The STEP reader stands at the end of the page. A STEP file that is given before the page has arrived in full waits for the rest. A small server on this computer sends the page in two pieces. argv[2]: another folder with the built pages.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { browser } from './browser.mjs';
const here = path.dirname(fileURLToPath(import.meta.url)),
  root = path.resolve(process.argv[2] || path.join(here, '..', '..')),
  page = fs.readFileSync(path.join(root, 'part-cost-estimate.html')),
  at = page.indexOf('id="kernel"'),
  step = fs.readFileSync(path.join(here, 'drawings', 'tray-1.5mm.step')).toString('base64');
if (at < 0) throw new Error('no reader in the page');
let rest, broken;
const server = http.createServer((q, r) => {
  if (q.url !== '/') {
    r.writeHead(404);
    r.end();
    return;
  }
  r.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
  r.write(page.subarray(0, at + 2e6));
  rest = () => r.end(page.subarray(at + 2e6));
  broken = () => r.destroy();
});
await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
const B = await browser();
if (!B) {
  console.log('No Edge or Chrome found. Set BROWSER.');
  process.exit(1);
}
const P = await B.open(`http://127.0.0.1:${server.address().port}/`),
  half = await P.run(
    "for (let i = 0; i < 100 && !document.getElementById('kernel'); i++) await new Promise(r => setTimeout(r, 50)); return [document.readyState, document.getElementById('kernel')?.textContent.length || 0]",
  );
const answer = P.run(
  `ruanTools.add_file('tray.step', { base64: '${step}' }); const r = await ruanTools.run('read_part_file', { file: 'tray.step' }); return [r.status, r.errors?.[0]?.detail.en || r.answer.parts]`,
);
await new Promise((r) => setTimeout(r, 800));
rest();
const got = await answer;
// The connection breaks off halfway: after about 20 seconds without anything new the page says what to do.
const Q = await B.open(`http://127.0.0.1:${server.address().port}/`);
await Q.run("for (let i = 0; i < 100 && !document.getElementById('kernel'); i++) await new Promise(r => setTimeout(r, 50))");
broken();
const cut = await Promise.race([
  Q.run(
    `ruanTools.add_file('tray.step', { base64: '${step}' }); const r = await ruanTools.run('read_part_file', { file: 'tray.step' }); return r.errors?.[0]?.detail.en || r.status`,
  ),
  new Promise((r) => setTimeout(() => r('still reading after 40 seconds'), 40000)),
]);
await B.close();
server.close();
const ok = half[0] === 'loading' && half[1] > 0 && got[0] === 'ok' && got[1] === 1 && /did not arrive completely/.test(cut);
console.log(ok ? 'ALL PASS' : 'WRONG', 'page while waiting', JSON.stringify(half), 'result', JSON.stringify(got), 'broken off:', cut);
process.exitCode = ok ? 0 : 1;
