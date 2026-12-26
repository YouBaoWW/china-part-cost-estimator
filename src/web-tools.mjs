// Connects a page to the same functions as the command line: window.ruanTools, the current result as JSON in script#result, the text for an AI, and project files.
import { FUNCTIONS, describe, schemaOf, resultSchemaOf, projectSchema, runFull, view, readProject, Checker, TOOL_VERSION } from './api.mjs';
import { page as onePage, assumed } from './people.mjs';
import { sha256 } from './sha.mjs';
import { ReadError } from './geo-flat.mjs';
import { failed } from './result.mjs';
import { L, lang, today, download, copy, toast, pickFile } from './common.mjs';
import { N } from './text.mjs';
import { HOW } from './web-how.mjs';

/* ---------- files that the person or a program gave to this page ---------- */
// files: what stands on the page. given: what a program added. A program can replace its own file under the same name.
const files = new Map(),
  given = new Map(),
  solids = new WeakMap(),
  sums = new WeakMap(),
  equal = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);
const bytesOf = (d) =>
  typeof d === 'string'
    ? new TextEncoder().encode(d)
    : d instanceof Uint8Array
      ? d
      : d instanceof ArrayBuffer
        ? new Uint8Array(d)
        : Array.isArray(d)
          ? Uint8Array.from(d)
          : typeof d?.base64 === 'string'
            ? Uint8Array.from(atob(d.base64), (c) => c.charCodeAt(0))
            : null;
// Returns the name under which the file is kept. Another file of the same name gets a number.
export function addFile(name, data) {
  const b = bytesOf(data);
  if (!b) throw new Error('Give the content as text, Uint8Array, ArrayBuffer or {base64}.');
  const base = last1(name);
  let k = base,
    n = 2;
  while (files.has(k) && !equal(files.get(k), b)) k = base.replace(/(\.[^.]*)?$/, (x) => ` (${n++})${x}`);
  if (!files.has(k)) files.set(k, b);
  return k;
}
const last1 = (name) => String(name).split(/[\\/]/).pop();
export function fileOf(name) {
  const k = last1(name),
    b = files.get(k) || given.get(k) || null;
  if (b && !files.has(k)) files.set(k, b);
  return b;
} // for the page: from now on the page keeps this file
function give(name, data) {
  const b = bytesOf(data);
  if (!b) throw new Error('Give the content as text, Uint8Array, ArrayBuffer or {base64}.');
  given.set(last1(name), b);
  return last1(name);
}
let P = null;
const read =
  (...maps) =>
  async (p) => {
    const k = last1(p),
      b = maps.map((m) => m.get(k)).find(Boolean);
    if (!b)
      throw Object.assign(new Error('missing'), {
        pathNote: N(
          `This page holds no file named "${p}". Drop it on the page, or call ruanTools.add_file(name, content).`,
          `网页里没有「${p}」这个文件。请把它拖进来，或调用 ruanTools.add_file(name, content)。`,
        ),
      });
    return b;
  };
export const env = {
    readFile: read(files, given),
    async analyseSTEP(b, kf) {
      if (!P?.analyseSTEP) throw new ReadError('no-kernel');
      let m = solids.get(b);
      if (!m) solids.set(b, (m = {}));
      return (m[kf] ||= await P.analyseSTEP(b, kf));
    },
    sha256: (b) => {
      let s = sums.get(b);
      if (!s) sums.set(b, (s = sha256(b)));
      return s;
    },
    today,
  },
  runEnv = { ...env, readFile: read(given, files) };

/* ---------- the result on the screen ---------- */
// The decision map has no function: it makes its result from the record on the page. The record is read by the same rules as a file.
const ownResult = async (q) => {
  const r = await readRecord(q.project);
  return r.errors ? failed('decision-map/1', today(), r.errors) : P.result(r.record, today());
};
const brief = (q) => (q.project && typeof q.project === 'object' ? { ...q, project: 'ruanTools.project()' } : q);
export async function current(detail = 'concise') {
  const q = P.request();
  if (!q) return { page: P.page, status: 'empty', next_step: P.empty };
  let R = P.fn ? await runFull(P.fn, { ...q, detail }, env) : await ownResult(q);
  const left = P.left?.() || [],
    two = P.fn ? P.twins?.(q) || [] : [],
    own = P.fn ? P.defaults?.() || [] : [];
  // Two values for one fact come first. A value that nobody chose is an assumption, also when the request has to state it.
  if (two.length || own.length)
    R = {
      ...R,
      ...(two.length ? { warnings: [...two, ...(R.warnings || [])] } : {}),
      ...(own.length ? { assumptions: [...own, ...(R.assumptions || [])] } : {}),
    };
  return {
    page: P.page,
    ...(P.fn ? { function: P.fn } : {}),
    ...(isSample(q) ? { is_example: true, example_note: 'The built-in example of this page. Nobody has entered these values.' } : {}),
    request: brief(q),
    ...(own.length && !isSample(q)
      ? { not_chosen: N(own.map((x) => assumed(x, 'en')).join('; '), own.map((x) => assumed(x, 'zh')).join('；')) }
      : {}),
    ...(left.length ? { not_in_the_request: left } : {}),
    result: P.fn || R.status === 'error' ? view(P.fn, R, detail) : P.view(R, detail),
    full: R,
  };
}
const show = (c) => {
  const { full, ...o } = c;
  void full;
  return o;
};
// The values that a page fills in as its own example. The result says so until a value changes.
let sample = null;
export const markExample = () => {
  sample = JSON.stringify(P.request());
  refresh();
};
const isSample = (q) => sample !== null && JSON.stringify(q) === sample;
let timer = 0,
  turn = 0,
  last = '';
export function refresh() {
  clearTimeout(timer);
  timer = setTimeout(async () => {
    const n = ++turn,
      k = JSON.stringify([P.request(), P.left?.()]);
    if (k === last) return;
    const c = show(await current());
    if (n !== turn) return;
    last = k;
    document.getElementById('result').textContent = JSON.stringify(c).replace(/</g, '\\u003c');
  }, 200);
}

/* ---------- copy for an AI: one plain page and the same result as JSON, at most 6,000 characters ---------- */
const MAX = 6000,
  HEAD = {
    estimate_cost: () =>
      L(
        `Copied on ${today()} from the page "Part cost estimate". This is an estimate from published prices and labeled guesses, not a quotation from a factory.`,
        `${today()} 从「零件成本估算」网页复制。这是按公开价格和标明的猜测估算的，不是工厂报价。`,
      ),
    plan_schedule: () =>
      L(
        `Copied on ${today()} from the page "Delivery date planner". The dates are estimates from published durations. No factory has promised them.`,
        `${today()} 从「上市日期倒推」网页复制。日期是按公开工期估算的，没有工厂承诺过。`,
      ),
    decisions: () =>
      L(
        `Copied on ${today()} from the page "Decision map". It holds what people wrote down. Only answers marked as settled are agreed.`,
        `${today()} 从「对话图谱」网页复制。这里是大家写下来的内容，只有标了已定的才算数。`,
      ),
  };
// What the JSON leaves out first when the room is short. The plain text above it names the main warnings and questions.
const LAST = [
    'corrections',
    'next_step',
    'inputs_used',
    'not_included',
    'record_changes',
    'from_project',
    'assumptions',
    'questions',
    'warnings',
  ],
  len = (o) => JSON.stringify(o).length;
const small = (o) =>
  Array.isArray(o)
    ? o.map(small)
    : o && typeof o === 'object'
      ? Object.fromEntries(
          Object.entries(o)
            .filter(([, v]) => v !== 0 && v !== false && v != null && !(Array.isArray(v) && !v.length))
            .map(([k, v]) => [k, small(v)]),
        )
      : o;
function aiData(c, room) {
  const o = [],
    request = small(c.request),
    R = { ...c.result },
    D = { function: c.function, request, result: R };
  for (const k of ['parts', 'bought_items'])
    while (len(request) > room / 2 && request[k]?.length > 1) {
      request[k] = request[k].slice(0, -1);
      if (!o.includes('request.' + k)) o.push('request.' + k);
    }
  for (const k of [
    ...LAST,
    ...Object.keys(R)
      .filter((k) => !LAST.includes(k) && !['status', 'schema', 'answer', 'errors'].includes(k))
      .sort((x, y) => len(R[y] ?? null) - len(R[x] ?? null)),
  ]) {
    if (len(D) + 80 + len(o) <= room) break;
    if (k in R) {
      delete R[k];
      o.push(k);
    }
  }
  if (o.length) D.left_out_for_length = o;
  return D;
}
export async function aiText() {
  const c = await current();
  if (!c.result) return null;
  const own = P.copy?.(c),
    head = HEAD[P.fn || P.page](),
    left = c.not_in_the_request,
    note =
      (left ? '\n' + L(`Left out, because it has no price yet: ${left.join(', ')}.`, `还没有价格，没有算进去：${left.join('、')}。`) : '') +
      (c.not_chosen
        ? '\n' +
          L(
            `Nobody chose these values, they are defaults of the page: ${c.not_chosen.en}.`,
            `这几项没有人选过，是网页的默认值：${c.not_chosen.zh}。`,
          )
        : '') +
      (c.is_example
        ? '\n' + L('This is the built-in example of the page. Nobody has entered these values.', '这是网页自带的例子，没有人填过这些值。')
        : ''),
    all = (own?.text || onePage(P.fn, c.full, lang)).trim();
  const intro = L(
      'Request and result as JSON. Fields of the request that are 0, false or empty are left out.',
      '输入和结果的 JSON。输入里是 0、否、空的字段没有写出来。',
    ),
    frame = head.length + note.length + intro.length + 120,
    data = own?.data || aiData(c, MAX - frame - Math.min(all.length, 2200)),
    foot = `\n\n${intro}\n\n\`\`\`json\n${JSON.stringify(data)}\n\`\`\`\n`,
    room = MAX - head.length - note.length - foot.length - 60;
  let t = all;
  if (t.length > room) {
    const l = t.split('\n');
    while (l.length > 1 && l.join('\n').length > room) l.pop();
    while (l.length > 1 && /^(\s*|\*\*[^*]+\*\*|\|[-| ]+\|)$/.test(l.at(-1))) l.pop();
    t = l.join('\n').trimEnd() + '\n\n' + L('(The page is longer. The rest is left out here.)', '（后面还有，这里没放。）');
  }
  return `${head}${note}\n\n${t}${foot}`;
}
export async function copyForAI() {
  const t = await aiText();
  if (!t) {
    toast(L('Nothing to copy yet', '还没有内容可以复制'));
    return;
  }
  await copy(t);
  toast(
    L(
      `Copied, ${t.length.toLocaleString('en-US')} characters. Paste it into a chat with an AI.`,
      `已复制 ${t.length.toLocaleString('en-US')} 个字符，可以粘贴给 AI。`,
    ),
    5000,
  );
}

/* ---------- project files ---------- */
export function saveProject() {
  const r = P.save();
  if (!r) {
    toast(L('Nothing to save yet', '还没有内容可以保存'));
    return;
  }
  download('project.json', JSON.stringify(r.project, null, 2) + '\n', 'application/json');
  if (r.note) toast(r.note, 12000);
}
// Reads project.json, an old decision map, or an old file of this page. The record is only taken when it has no fault.
export async function readRecord(j) {
  const ck = new Checker(),
    R = await readProject(j, ck, env);
  return R && !ck.errors.length ? { record: R } : { errors: ck.errors };
}
export async function openProject(j) {
  const own = P.old?.(j);
  if (own) return own;
  const r = await readRecord(j);
  if (r.errors) {
    const e = r.errors[0];
    toast(
      L(
        `The file was not opened. ${r.errors.length === 1 ? '' : r.errors.length + ' entries are wrong. The first: '}${e.pointer.replace('/project', '')} ${e.detail.en}`,
        `没有打开。${r.errors.length === 1 ? '' : `有 ${r.errors.length} 处不对，第一处：`}${e.pointer.replace('/project', '')} ${e.detail.zh}`,
      ),
      14000,
    );
    return { status: 'error', errors: r.errors };
  }
  const note = await P.open(r.record);
  toast(note || L('Project opened', '项目已打开'), note ? 12000 : 2600);
  return { status: 'ok', ...(note ? { note } : {}) };
}
export const pickProject = () =>
  pickFile('.json', false, async (f) => {
    let j;
    try {
      j = JSON.parse((await f[0].text()).replace(/^\ufeff/, ''));
    } catch {
      toast(L('This file is not readable JSON. It was not opened.', '这个文件不是有效的 JSON，没有打开。'), 9000);
      return;
    }
    await openProject(j);
  });

/* ---------- for programs ---------- */
export function connect(o) {
  P = o;
  window.ruanTools = {
    version: TOOL_VERSION,
    page: o.page,
    how: HOW,
    describe: (name) =>
      name === undefined
        ? { ...describe(), page: o.page, how: HOW }
        : name === 'project'
          ? projectSchema()
          : FUNCTIONS[name]
            ? {
                name,
                about: FUNCTIONS[name].about,
                example: FUNCTIONS[name].example,
                request: schemaOf(name),
                result: resultSchemaOf(name),
              }
            : { status: 'error', allowed: [...Object.keys(FUNCTIONS), 'project'] },
    async run(name, request = {}) {
      let q = request,
        l = null;
      if (q && typeof q === 'object' && !Array.isArray(q) && 'page' in q) {
        ({ page: l, ...q } = q);
      }
      const R = await runFull(name, q, runEnv),
        V = view(name, R, R.inputs_used?.detail || (q?.detail === 'detailed' ? 'detailed' : 'concise'));
      return structuredClone(l === 'zh' || l === 'en' ? { ...V, page: onePage(name, R, l) } : V);
    },
    add_file: give,
    files: () => [...new Set([...files.keys(), ...given.keys()])],
    current: async (detail) => structuredClone(show(await current(detail))),
    project: () => {
      const r = P.save(true);
      return r ? structuredClone(r.project) : null;
    },
    open_project: openProject,
    text_for_ai: aiText,
  };
}
