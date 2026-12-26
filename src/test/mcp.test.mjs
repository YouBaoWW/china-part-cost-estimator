// Speaks to the built ruan-mcp.mjs in both protocol eras with plain JSON-RPC lines. Usage: node mcp.test.mjs [path to ruan-mcp.mjs]
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { schemaOf } from '../api.mjs';
const here = path.dirname(fileURLToPath(import.meta.url)),
  file = path.resolve(process.argv[2] || path.join(here, '..', '..', 'ruan-mcp.mjs'));
let bad = 0;
const eq = (n, a, b) => {
  const x = JSON.stringify(a),
    y = JSON.stringify(b);
  if (x !== y) {
    bad++;
    console.log('WRONG', n, '\n  got ', x?.slice(0, 500), '\n  want', y?.slice(0, 500));
  } else console.log('ok', n);
};
export function connect(era) {
  const p = spawn(process.execPath, [file], { cwd: path.join(here, 'drawings'), stdio: ['pipe', 'pipe', 'pipe'] }),
    wait = new Map();
  let buf = '',
    n = 0,
    err = '';
  p.stderr.on('data', (d) => {
    err += d;
  });
  p.stdout.setEncoding('utf8').on('data', (d) => {
    buf += d;
    let i;
    while ((i = buf.indexOf('\n')) >= 0) {
      const l = buf.slice(0, i);
      buf = buf.slice(i + 1);
      if (!l.trim()) continue;
      const m = JSON.parse(l);
      if (wait.has(m.id)) {
        wait.get(m.id)({ ...m, bytes: l.length });
        wait.delete(m.id);
      }
    }
  });
  const meta =
    era === 'new'
      ? {
          _meta: {
            'io.modelcontextprotocol/protocolVersion': '2026-07-28',
            'io.modelcontextprotocol/clientInfo': { name: 'test', version: '1' },
            'io.modelcontextprotocol/clientCapabilities': {},
          },
        }
      : {};
  const call = (method, params = {}) =>
    new Promise((ok, no) => {
      const id = ++n,
        t = setTimeout(() => no(new Error('no answer to ' + method + ' ' + err)), 20000);
      wait.set(id, (m) => {
        clearTimeout(t);
        ok(m);
      });
      p.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params: { ...params, ...meta } }) + '\n');
    });
  return {
    call,
    note: (method) => p.stdin.write(JSON.stringify({ jsonrpc: '2.0', method }) + '\n'),
    end: () =>
      new Promise((r) => {
        p.on('exit', r);
        p.stdin.end();
      }),
    tool: async (name, args) => (await call('tools/call', { name, arguments: args })).result,
    err: () => err,
  };
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url))
  for (const era of ['old', 'new']) {
    const t0 = Date.now(),
      c = connect(era);
    let init;
    if (era === 'old') {
      init = await c.call('initialize', { protocolVersion: '2025-11-25', capabilities: {}, clientInfo: { name: 'test', version: '1' } });
      eq('old era version', init.result?.protocolVersion, '2025-11-25');
      c.note('notifications/initialized');
    } else {
      init = await c.call('server/discover');
      eq('new era versions', init.result?.supportedVersions?.includes('2026-07-28'), true);
    }
    eq(era + ' instructions', /project/.test(init.result?.instructions || ''), true);
    const L = await c.call('tools/list'),
      ms = Date.now() - t0,
      tools = L.result.tools;
    console.log(
      `${era}: tools listed ${ms} ms after start, ${L.bytes} characters, longest description ${Math.max(...tools.map((t) => t.description.length))}`,
    );
    eq(
      era + ' 4 tools',
      tools.map((t) => t.name),
      ['read_part_file', 'estimate_cost', 'plan_schedule', 'list_assumptions'],
    );
    eq(era + ' within 1 s', ms < 1000, true);
    eq(
      era + ' read only',
      tools.every(
        (t) =>
          t.annotations.readOnlyHint && !t.annotations.openWorldHint && t.inputSchema.type === 'object' && t.outputSchema.type === 'object',
      ),
      true,
    );
    eq(
      era + ' descriptions',
      tools.every((t) => t.description.length < 2048 && /^Not /.test(t.description)),
      true,
    );
    eq(era + ' definitions up to 12,000 characters', JSON.stringify(tools).length <= 12000, true);
    eq(
      era + ' no function needs a project record',
      tools.filter((t) => (t.inputSchema.required || []).includes('project')).map((t) => t.name),
      [],
    );
    const holes = [];
    for (const t of tools)
      (function go(s, at) {
        if (!s || typeof s !== 'object') return;
        if ([].concat(s.type).includes('array') && !s.items && at.startsWith(t.name + ' in')) holes.push(at);
        for (const [k, v] of Object.entries(s)) if (typeof v === 'object' && k !== 'enum') go(v, at + '/' + k);
      })(t.inputSchema, t.name + ' in');
    eq(era + ' every list names its items', holes, []);
    const cut = [],
      dates = [];
    for (const t of tools)
      for (const [k, v] of Object.entries(t.inputSchema.properties)) {
        const full = schemaOf(t.name).properties[k]?.description,
          own = (v.description || '').replace(/(?:^|\. )(?:\[?\{.*|\[.*\]|YYYY-MM-DD)$/s, '');
        if (full && own && !`${full} `.startsWith(own + '. ') && full !== own) cut.push(`${t.name}/${k}: ${own}`);
        if (schemaOf(t.name).properties[k]?.format === 'date' && !/YYYY-MM-DD/.test(v.description)) dates.push(`${t.name}/${k}`);
      }
    eq(era + ' descriptions are whole sentences', cut, []);
    eq(era + ' every date names its form', dates, []);
    const of = (t, k) => tools.find((x) => x.name === t).inputSchema.properties[k].description;
    eq(
      era + ' the flat size and the stored duty rates are named',
      [
        /length_mm and width_mm of sheet metal are the flat size before bending/.test(of('estimate_cost', 'parts')),
        /duty rates are stored for the US, the EU and GB/.test(of('estimate_cost', 'destination')),
      ],
      [true, true],
    );
    let R = await c.tool('estimate_cost', {
      parts: [{ file: 'tray-1.5mm.step', material: '5052', finish: 'powder coat' }],
      quantities: [50],
      destination: 'Germany',
      freight: { mode: 'air_freight' },
      page: 'zh',
    });
    eq(
      era + ' estimate',
      [
        R.isError ?? false,
        R.structuredContent.status,
        typeof R.structuredContent.answer.online_platform.delivered_per_product.value,
        /^\*\*/.test(R.structuredContent.page),
      ],
      [false, 'ok', 'number', true],
    );
    eq(era + ' text is the same JSON', JSON.parse(R.content[0].text), R.structuredContent);
    R = await c.tool('estimate_cost', { parts: [], quantities: [50], destination: 'DE', freight: { mode: 'plane' } });
    eq(era + ' wrong words', [R.isError, R.structuredContent.errors.map((e) => e.pointer).sort()], [true, ['/freight/mode', '/parts']]);
    R = await c.tool('estimate_cost', {});
    eq(era + ' empty request', [R.isError, R.structuredContent.status], [true, 'error']);
    R = await c.tool('read_part_file', { file: 'nothing.step' });
    eq(era + ' missing file', [R.isError, R.structuredContent.errors[0].code], [true, 'FILE_NOT_FOUND']);
    R = await c.tool('read_part_file', { file: 'panel-mm.dxf', page: 'fr' });
    eq(era + ' wrong page', R.isError, true);
    const X = await c.call('tools/call', { name: 'nothing', arguments: {} });
    eq(era + ' unknown tool', !!(X.error || X.result?.isError), true);
    const code = await c.end();
    eq(era + ' ends with its client', code, 0);
    if (c.err()) console.log('stderr:', c.err());
  }
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  console.log(bad ? bad + ' WRONG' : 'ALL PASS');
  process.exitCode = bad ? 1 : 0;
}
