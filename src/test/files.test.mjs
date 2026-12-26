// Files on this computer. Findings safety4, safety5, safety6, safety7, safety8, safety11, safety12, safety13, safety14 and flow33(4). The built files one folder up are tested, because they need nothing else. argv[2]: another folder with ruan.mjs and ruan-mcp.mjs. "source": run the sources, which needs "npm install" first.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';
const here = path.dirname(fileURLToPath(import.meta.url)),
  src = path.resolve(here, '..'),
  root = process.argv[2] === 'source' ? null : path.resolve(process.argv[2] || path.join(src, '..')),
  CLI = root ? path.join(root, 'ruan.mjs') : path.join(src, 'cli.mjs'),
  MCP = root ? path.join(root, 'ruan-mcp.mjs') : path.join(src, 'mcp.mjs'),
  EX = path.join(src, '..', 'examples');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ruan-files-')),
  at = (n) => path.join(dir, n),
  put = (n, t) => {
    fs.writeFileSync(at(n), typeof t === 'string' ? t : JSON.stringify(t));
    return at(n);
  },
  text = (n) => fs.readFileSync(at(n), 'utf8');
for (const f of [CLI, MCP])
  if (!fs.existsSync(f)) {
    console.log(`WRONG ${f} does not exist. Run "npm run build" first.`);
    process.exit(1);
  }
if (!root && !fs.existsSync(path.join(src, 'node_modules'))) {
  console.log('WRONG The sources need their packages: run "npm install" in this folder, or leave "source" out to test the built files.');
  process.exit(1);
}
let bad = 0;
const eq = (n, a, b) => {
    const x = JSON.stringify(a),
      y = JSON.stringify(b);
    if (x !== y) {
      bad++;
      console.log('WRONG', n, '\n  got ', x?.slice(0, 600), '\n  want', y);
    } else console.log('ok', n);
  },
  yes = (n, a, m) => {
    if (!a) {
      bad++;
      console.log('WRONG', n, m === undefined ? '' : JSON.stringify(m).slice(0, 700));
    } else console.log('ok', n);
  };
const cli = (args, { env = {}, input, seconds = 90, cwd = dir } = {}) =>
  new Promise((r) => {
    const t0 = Date.now(),
      p = spawn(process.execPath, [CLI, ...args], { cwd, env: { ...process.env, ...env } });
    let o = '',
      e = '';
    const k = setTimeout(() => p.kill(), seconds * 1000);
    p.stdout.on('data', (d) => {
      o += d;
    });
    p.stderr.on('data', (d) => {
      e += d;
    });
    p.on('close', (code) => {
      clearTimeout(k);
      let j = null;
      try {
        j = JSON.parse(o);
      } catch {
        /* not one JSON */
      }
      r({ code, o, e, j, ms: Date.now() - t0 });
    });
    if (input !== undefined) p.stdin.end(input);
    else p.stdin.end();
  });
const err = (r) => r.j?.errors?.[0]?.code,
  record = () => ({ estimates: [], ...JSON.parse(fs.readFileSync(path.join(EX, 'enclosure', 'project.json'), 'utf8')) });
const H = (n) => ({ project: n, freight: 'courier' });

// safety5
fs.copyFileSync(path.join(EX, 'enclosure', 'enclosure.step'), at('enclosure.step'));
put('project.json', record());
put('h.json', H('project.json'));
put('notes.txt', 'private words');
put('part.step', 'ISO-10303-21;');
const req0 = text('h.json');
for (const [n, f] of [
  ['a private text', 'notes.txt'],
  ['the request itself', 'h.json'],
  ['a CAD file', 'part.step'],
]) {
  const b = text(f),
    r = await cli(['estimate_cost', 'h.json', '--save', f]);
  eq(`safety5 --save over ${n}`, [r.code, err(r), text(f) === b, !!r.j?.result?.answer], [3, 'NOT_SAVED', true, true]);
}
{
  const b = text('project.json'),
    r = await cli(['estimate_cost', 'h.json', '--out', 'project.json']);
  eq('safety5 --out over a record', [r.code, err(r), text('project.json') === b], [3, 'NOT_SAVED', true]);
  const q = await cli(['estimate_cost', 'h.json', '--out', 'h.json']);
  eq('safety5 --out over the request', [err(q), text('h.json') === req0], ['NOT_SAVED', true]);
  const s = await cli(['estimate_cost', 'h.json', '--out', 'notes.txt', '--format', 'md']);
  yes('safety5 --out over a private text', s.code === 3 && text('notes.txt') === 'private words', s);
  const a = await cli(['estimate_cost', 'h.json', '--out', 'r.json']),
    c = await cli(['estimate_cost', 'h.json', '--out', 'r.json']);
  eq('--out replaces an earlier result', [a.code, c.code], [0, 0]);
}
{
  put('project.json.tmp', 'mine');
  const n0 = record().estimates.length,
    r = await cli(['estimate_cost', 'h.json', '--save', 'project.json']);
  eq(
    '--save into the record',
    [r.code, r.j?.saved, JSON.parse(text('project.json')).estimates.length, text('project.json.tmp')],
    [0, at('project.json'), n0 + 1, 'mine'],
  );
  const s = await cli(['estimate_cost', 'h.json', '--save', 'second.json']);
  yes(
    'flow33 a second file is named as one',
    s.code === 0 && /second file/.test(s.j?.saved_note?.en || '') && fs.existsSync(at('second.json')),
    s.j?.saved_note,
  );
  put('other.json', { ...record(), sources: [...record().sources, { id: 'S99', kind: 'buyer_message', text: 'only here' }] });
  const l = await cli(['estimate_cost', 'h.json', '--save', 'other.json']);
  yes(
    'another record with own entries stays',
    l.code === 3 && err(l) === 'NOT_SAVED' && /S99/.test(l.j.errors[0].detail.en) && /only here/.test(text('other.json')),
    l.j?.errors,
  );
}
eq(
  'no lock or temporary file is left',
  fs.readdirSync(dir).filter((f) => /\.lock|\.[0-9a-f]{6}\.tmp$/.test(f)),
  [],
);
// safety4
{
  let lost = 0,
    faults = 0,
    n = 0;
  for (let round = 0; round < 4; round++) {
    put('race.json', record());
    put('w.json', H('race.json'));
    const base = record().estimates.length,
      all = await Promise.all([1, 2, 3, 4].map(() => cli(['estimate_cost', 'w.json', '--save', 'race.json']))),
      good = all.filter((r) => r.j?.saved).length;
    n += good;
    if (all.some((r) => !r.j)) faults++;
    if (JSON.parse(text('race.json')).estimates.length !== base + good) lost++;
  }
  eq('safety4 four programs at once, four rounds', { lost, faults, saved: n }, { lost: 0, faults: 0, saved: 16 });
  put('race.json', record());
  put('race.json.lock', '999999 gone');
  const r = await cli(['estimate_cost', 'w.json', '--save', 'race.json']);
  eq('the lock of a program that has ended', [r.code, !!r.j?.saved], [0, true]);
}
// safety12
for (const a of [
  ['--save', 'nofolder/x.json'],
  ['--save', '.'],
  ['--out', '.'],
  ['--out', 'nofolder/x.json'],
]) {
  const r = await cli(['estimate_cost', 'h.json', ...a]);
  eq(`safety12 ${a.join(' ')}`, [r.code, err(r), !!r.j?.result?.answer, r.e], [3, 'NOT_SAVED', true, '']);
}
// flow25(2)
{
  put('c.json', {
    parts: [{ process: 'cnc_milling', material: 'AL_6061', length_mm: 80, width_mm: 40, height_mm: 10 }],
    quantities: [10],
    destination: { country: 'DE' },
  });
  const r = await cli(['estimate_cost', 'c.json', '--save', 'x.json']);
  yes('flow25 nothing saved is said', r.j?.saved === null && /Nothing was saved/.test(r.j?.saved_note?.en || ''), r.j);
}
// safety11
put('empty.json', {});
for (const a of [
  ['constructor', 'empty.json'],
  ['schema', 'toString'],
  ['__proto__', 'empty.json'],
]) {
  const r = await cli(a);
  eq(`safety11 ${a[0]}`, [r.code, err(r)], [2, 'UNKNOWN_VALUE']);
}
put('deep.json', '['.repeat(20000) + ']'.repeat(20000));
{
  const r = await cli(['estimate_cost', 'deep.json']);
  eq('safety11 20,000 nested lists', [r.code, r.j?.status], [2, 'error']);
  put('deep2.json', '{"project":' + '['.repeat(20000) + ']'.repeat(20000) + '}');
  const s = await cli(['estimate_cost', 'deep2.json']);
  eq('safety11 nested lists as project', [s.code, s.j?.status], [2, 'error']);
}
// safety7
{
  const P = record();
  P.files[0].name = '\\\\localhost\\c$\\none\\enclosure.step';
  put('unc.json', P);
  put('unc-q.json', { project: 'unc.json', freight: { mode: 'courier' } });
  let r = await cli(['estimate_cost', 'unc-q.json']);
  yes(
    'safety7 a network path in the record is refused',
    r.j?.errors?.some((e) => e.code === 'NETWORK_PATH'),
    r.j?.errors || r.j?.status,
  );
  for (const p of [
    '\\\\localhost\\c$\\Windows\\win.ini',
    '//localhost/c$/Windows/win.ini',
    '\\\\?\\UNC\\localhost\\c$\\Windows\\win.ini',
  ]) {
    put('ini.json', { project: p });
    r = await cli(['estimate_cost', 'ini.json']);
    eq(`safety7 ${p.slice(0, 14)}`, [r.code, err(r)], [3, 'NETWORK_PATH']);
  }
}
// safety8
{
  put('secret.txt', 'password = hunter2 and more\nsecond line');
  put('s.json', { project: 'secret.txt' });
  let r = await cli(['estimate_cost', 's.json']);
  yes('safety8 a text file is not quoted', r.code !== 0 && !/hunter2|password/.test(r.o) && /line 1, column 1\b/.test(r.o), r.o);
  put('config.json', { api_key: 'sk-secret-123', nested: { token: 'abc' } });
  put('s2.json', { project: 'config.json' });
  r = await cli(['estimate_cost', 's2.json']);
  yes(
    'safety8 another JSON file is not quoted',
    r.code !== 0 && !/sk-secret|api_key|token/.test(r.o) && err(r) === 'NOT_A_PROJECT_RECORD',
    r.o,
  );
  put('list.json', ['FAKE-list-content']);
  put('s3.json', { project: 'list.json' });
  r = await cli(['estimate_cost', 's3.json']);
  yes('safety8 a list is not quoted', r.code !== 0 && !/FAKE/.test(r.o), r.o);
  r = await cli(['estimate_cost', 'secret.txt']);
  yes('safety8 a request that is no JSON is not quoted', r.code === 2 && !/hunter2|password/.test(r.o), r.o);
}
// safety6 and safety14
const G = (...x) => x.join('\n') + '\n',
  head = G(0, 'SECTION', 2, 'BLOCKS'),
  circle = G(0, 'CIRCLE', 8, 0, 10, 0, 20, 0, 40, 1),
  ins = (n, c = 1, r = 1) => G(0, 'INSERT', 2, n, 10, 0, 20, 0, 70, c, 71, r, 44, 5, 45, 5),
  block = (n, body) => G(0, 'BLOCK', 2, n, 10, 0, 20, 0) + body + G(0, 'ENDBLK'),
  dxf = (blocks, body) => head + blocks + G(0, 'ENDSEC', 0, 'SECTION', 2, 'ENTITIES') + body + G(0, 'ENDSEC', 0, 'EOF');
const bombs = {
  'array.dxf': dxf(block('A', circle), ins('A', 1000, 1000)),
  'array300.dxf': dxf(block('A', circle), ins('A', 300, 300)),
  'nested.dxf': dxf(
    [1, 2, 3, 4, 5, 6, 7].reduce((s, i) => s + block('B' + i, ins('B' + (i - 1), 10, 10)), block('B0', circle)),
    ins('B7', 10, 10),
  ),
  'spline.dxf': dxf(
    '',
    G(0, 'SPLINE', 8, 0, 71, 500) +
      Array.from({ length: 1100 }, (_, i) => G(40, i)).join('') +
      Array.from({ length: 599 }, (_, i) => G(10, i, 20, i % 7)).join('') +
      circle,
  ),
};
for (const [n, t] of Object.entries(bombs)) {
  put(n, t);
  put('b.json', { file: n });
  const r = await cli(['read_part_file', 'b.json']);
  yes(`safety6 ${n} (${t.length} bytes)`, r.j && r.ms < 20000 && (r.j.status === 'ok' || (r.code === 3 && err(r) === 'FILE_UNREADABLE')), [
    r.code,
    r.ms,
    r.o.slice(0, 300),
    r.e.slice(0, 300),
  ]);
}
{
  const f = fs.openSync(at('big.step'), 'w');
  fs.writeSync(f, 'ISO-10303-21;');
  fs.ftruncateSync(f, 900e6);
  fs.closeSync(f);
  put('b.json', { file: 'big.step' });
  const r = await cli(['read_part_file', 'b.json'], { seconds: 20 });
  yes(
    'safety14 the size is named before reading',
    r.code === 3 && err(r) === 'FILE_UNREADABLE' && /900 MB/.test(r.j.errors[0].detail.en) && r.ms < 8000,
    [r.ms, r.o],
  );
  fs.truncateSync(at('big.step'), 0);
  const g = fs.openSync(at('big.json'), 'w');
  fs.ftruncateSync(g, 600e6);
  fs.closeSync(g);
  put('b.json', { project: 'big.json' });
  const s = await cli(['estimate_cost', 'b.json'], { seconds: 20 });
  yes('safety14 a large record', s.code === 3 && /600 MB/.test(s.o), s.o);
  fs.truncateSync(at('big.json'), 0);
}
const step = fs.readFileSync(path.join(here, 'drawings', 'tray-1.5mm.step'), 'utf8'),
  hang = fs
    .readFileSync(path.join(EX, 'enclosure', 'enclosure.step'), 'utf8')
    .replace(/CARTESIAN_POINT\s*\(\s*'[^']*'\s*,\s*\([^)]*\)\s*\)/g, "CARTESIAN_POINT('',(1E999,0.,-1E999))");
put('hang.step', hang);
put('tray.step', step);
{
  put('b.json', { file: 'hang.step' });
  const r = await cli(['read_part_file', 'b.json'], { env: { RUAN_FILE_SECONDS: '6' }, seconds: 40 });
  yes('safety6 the damaged STEP file ends in time', r.j && r.ms < 25000 && r.code === 3 && err(r) === 'FILE_UNREADABLE', [
    r.code,
    r.ms,
    r.o.slice(0, 400),
    r.e.slice(0, 200),
  ]);
}
// The server answers other calls while a file is read, and reads the next file afterwards.
{
  const p = spawn(process.execPath, [MCP], { cwd: dir, env: { ...process.env, RUAN_FILE_SECONDS: '6' } }),
    got = [];
  let buf = '',
    closed = null;
  p.stdout.setEncoding('utf8').on('data', (d) => {
    buf += d;
    let i;
    while ((i = buf.indexOf('\n')) >= 0) {
      const l = buf.slice(0, i);
      buf = buf.slice(i + 1);
      if (l.trim()) got.push(JSON.parse(l));
    }
  });
  p.stderr.on('data', () => {});
  p.on('close', (c) => {
    closed = c;
  });
  const send = (o) => p.stdin.write((typeof o === 'string' ? o : JSON.stringify(o)) + '\n'),
    want = async (f, s = 40) => {
      for (const t = Date.now(); Date.now() - t < s * 1000;) {
        const x = got.find(f);
        if (x) return x;
        await new Promise((r) => setTimeout(r, 30));
      }
      return null;
    },
    call = (id, name, args) => send({ jsonrpc: '2.0', id, method: 'tools/call', params: { name, arguments: args } });
  send({
    jsonrpc: '2.0',
    id: 1,
    method: 'initialize',
    params: { protocolVersion: '2025-03-26', capabilities: {}, clientInfo: { name: 't', version: '1' } },
  });
  yes('the server starts', (await want((x) => x.id === 1))?.result);
  send({ jsonrpc: '2.0', method: 'notifications/initialized' });
  call(2, 'read_part_file', { file: at('hang.step') });
  await new Promise((r) => setTimeout(r, 2500));
  let t0 = Date.now();
  send({ jsonrpc: '2.0', id: 3, method: 'ping' });
  yes('safety6 a ping is answered while the file is read', await want((x) => x.id === 3, 3), Date.now() - t0);
  const a = await want((x) => x.id === 2, 30);
  yes('safety6 the damaged file is given up', a?.result?.structuredContent?.errors?.[0]?.code === 'FILE_UNREADABLE', a);
  call(4, 'read_part_file', { file: at('tray.step') });
  const b = await want((x) => x.id === 4, 40);
  eq('safety6 the next file is read', b?.result?.structuredContent?.status, 'ok');
  call(5, 'read_part_file', { file: at('array.dxf') });
  yes('safety6 the DXF does not end the server', (await want((x) => x.id === 5, 20))?.result?.isError);
  send([
    { jsonrpc: '2.0', id: 12, method: 'ping' },
    { jsonrpc: '2.0', id: 13, method: 'ping' },
  ]);
  const c = await want((x) => Array.isArray(x), 5);
  eq('safety13 a batch gets one list', c?.map((x) => x.id).sort(), [12, 13]);
  send('{"jsonrpc":"2.0","id":14,"method":"ping"');
  eq('safety13 broken JSON', (await want((x) => x.error?.code === -32700, 5))?.id, null);
  send(
    JSON.stringify({
      jsonrpc: '2.0',
      id: 15,
      method: 'tools/call',
      params: { name: 'estimate_cost', arguments: { project: { note: 'x'.repeat(21e6) } } },
    }),
  );
  yes('safety13 a message that is too long', await want((x) => x.error?.code === -32600 && /20 MB/.test(x.error.message), 10));
  send({ jsonrpc: '2.0', id: 16, method: 'ping' });
  yes('safety13 the server is still there', await want((x) => x.id === 16, 5));
  call(17, 'read_part_file', { file: at('hang.step') });
  await new Promise((r) => setTimeout(r, 1500));
  t0 = Date.now();
  p.stdin.end();
  for (; closed === null && Date.now() - t0 < 10000;) await new Promise((r) => setTimeout(r, 50));
  yes('safety6 the server ends with its client', closed !== null && Date.now() - t0 < 3000, Date.now() - t0);
  if (closed === null) p.kill();
}
fs.rmSync(dir, { recursive: true, force: true });
console.log(bad ? bad + ' WRONG' : 'ALL PASS');
process.exitCode = bad ? 1 : 0;
