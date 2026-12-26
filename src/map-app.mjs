import {
  h,
  $,
  L,
  Lo,
  lang,
  onRender,
  redraw,
  frame,
  panels,
  paged,
  fitRows,
  fitFor,
  stack,
  narrow,
  field,
  textField,
  pick,
  seg,
  act,
  today,
  store,
  download,
  csv,
  copy,
  toast,
  tooMany,
  setPage,
} from './common.mjs';
import { connect, refresh, markExample, copyForAI, saveProject, pickProject } from './web-tools.mjs';
import { newProject } from './page-state.mjs';
import { fromOldMap, toOldMap, twinWarnings } from './project.mjs';
import { mapResult, mapView, decisionView, remarks } from './decision-view.mjs';
import {
  KIND,
  STATE,
  MARK,
  SIGN,
  tidy,
  blank,
  node,
  walk,
  find,
  parseLines,
  toLines,
  specText,
  askText,
  COMMON,
  EXAMPLE,
  LIM,
  tooLong,
} from './map-model.mjs';

let map = tidy(store.get('ruan-map')) || blank();
// The project record that was opened. Everything in it except the questions is kept when the page saves.
let record = store.get('ruan-map-project');
const setRecord = (p) => {
  record = p;
  store.set('ruan-map-project', p && { ...p, decisions: [] });
};
const ui = { cur: 0, q: map.items[0]?.id || '', n: '', only: '', paste: false, text: '', draft: '', kind: 'spec', lang, pan: null };
const past = [],
  keep = () => {
    if (store.set('ruan-map', map) === false && !ui.full) {
      ui.full = true;
      toast(L('This browser does not keep the map. Save it as a file in step 3.', '这个浏览器存不下图谱，请在第 3 步保存成文件。'), 9000);
    }
  },
  snap = () => {
    past.push([JSON.stringify(map), record]);
    if (past.length > 60) past.shift();
  };
const change = (fn) => {
  snap();
  fn();
  keep();
  redraw();
};
const undo = () => {
  if (!past.length) return;
  const [m, p] = past.pop();
  map = JSON.parse(m);
  if (p !== record) setRecord(p);
  if (!item()) ui.q = map.items[0]?.id || '';
  if (!sel()) ui.n = '';
  keep();
  redraw();
};
const item = () => map.items.find((x) => x.id === ui.q),
  sel = () => (item() ? find(item(), ui.n) : null);
const focus = (k) => setTimeout(() => setTimeout(() => $(`[data-k="${CSS.escape(k)}"]`)?.focus(), 5), 40);
const listed = () => {
  const g = [...new Set(map.items.map((x) => x.g))];
  return g.flatMap((n) => map.items.filter((x) => x.g === n));
};
const prune = () => {
  for (const it of map.items)
    walk(it.kids, (n, list) => {
      if (!n.t && !n.x && !n.kids.length && n.id !== ui.n) list.splice(list.indexOf(n), 1);
    });
};
const go = (id) => {
    ui.q = id;
    ui.n = '';
    ui.pan = null;
    prune();
  },
  select = (id) => {
    ui.n = id;
    prune();
    redraw();
  };

// The same map open in two tabs: take over what the other tab wrote, so that neither overwrites the other.
addEventListener('storage', (e) => {
  if (e.key !== 'ruan-map' || !e.newValue || e.newValue === JSON.stringify(map)) return;
  let m = null;
  try {
    m = tidy(JSON.parse(e.newValue));
  } catch {
    return;
  }
  if (!m) return;
  const i = map.items.findIndex((x) => x.id === ui.q);
  snap();
  map = m;
  record = store.get('ruan-map-project');
  ui.q = (map.items[i] || map.items[0])?.id || '';
  ui.n = '';
  toast(L('Changed in another tab. This page now shows that version.', '另一个标签页改过图谱，这里已换成那边的版本。'), 5000);
  redraw();
});

// What does not match on this map, by question, and facts for which the opened project states two values.
const notes = () => remarks(decisionView({ decisions: fromOldMap(map).decisions, lines: record?.lines }));
const twins = () => (record?.lines?.length ? twinWarnings(record) : []);
const twinLines = () => twins().map((w) => h('p', { class: 'small', style: 'padding:0 0 8px;color:var(--ink)' }, Lo(w.detail)));

/* ---------- step 1: the list ---------- */
const stateName = (s) => Lo(STATE[s]);
function addQuestion(text, g = '') {
  if (!text.trim()) return;
  change(() => {
    map.items.push(tidy({ items: [{ q: text.trim(), g }] }).items[0]);
    ui.only = '';
    setPage('list', 1e6);
  });
}
function starters() {
  return h(
    'div',
    { class: 'acts', style: 'gap:12px 24px' },
    act('common', L('Usual questions for a custom product', '定制产品的常用问题'), () =>
      change(() => {
        for (const [g, list] of COMMON) for (const q of list) map.items.push(tidy({ items: [{ q: Lo(q), g: Lo(g) }] }).items[0]);
      }),
    ),
    act('paste', L('Paste lines', '粘贴多行文字'), () => {
      ui.paste = true;
      redraw();
    }),
    act('open', L('Open a project', '打开项目'), pickProject),
    map.items.length
      ? null
      : act('ex', L('Load an example', '看一个例子'), () =>
          change(() => {
            setRecord(null);
            map = tidy(EXAMPLE[lang]);
            go(map.items[0].id);
            setTimeout(markExample);
          }),
        ),
  );
}
function step1() {
  if (ui.paste) return pasting();
  const all = listed(),
    list = ui.only ? all.filter((x) => x.st === ui.only) : all,
    tall = innerHeight > 760,
    rh = narrow() ? 60 : tall ? 55 : 51;
  const add = h('input', {
      type: 'text',
      'data-k': 'add',
      placeholder: L('A question to settle', '写一个要定下来的问题'),
      'aria-label': L('New question', '新问题'),
      style: 'flex:1',
      autocomplete: 'off',
      value: ui.draft,
    }),
    group = all.at(-1)?.g || '';
  add.addEventListener('input', () => {
    ui.draft = add.value;
  });
  const put = () => {
    const v = add.value;
    if (!v.trim()) {
      add.focus();
      return;
    }
    if (v.trim().length > LIM.q) {
      tooMany(v.trim().length, LIM.q);
      return;
    }
    add.value = ui.draft = '';
    addQuestion(v, group);
    focus('add');
  };
  add.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.isComposing) {
      e.preventDefault();
      put();
    }
  });
  const two = twinLines(),
    head = [
      ...two,
      h('h2', null, L('Questions and answers', '问题和答案')),
      h(
        'div',
        { style: 'display:flex;gap:16px;align-items:center;margin-bottom:10px' },
        add,
        act('addq', group && !narrow() ? L(`Add to ${group}`, `加到「${group}」`) : L('Add', '加上'), put),
      ),
    ];
  if (!all.length)
    return h(
      'div',
      { class: 'panel', style: 'height:100%;max-width:820px' },
      head,
      h(
        'p',
        { class: 'lead', style: 'margin:10px 0 12px' },
        L(
          'One line for each question a project has to settle. The answer stands next to it, and behind it the ideas, the points for and against, and the exact words.',
          '项目里每一个要定下来的问题占一行。旁边是现在的答案，点进去是各种想法、支持和反对的理由，还有谁的原话。',
        ),
      ),
      starters(),
      h(
        'div',
        { class: 'dl', style: 'margin-top:22px;max-width:640px' },
        Object.entries(STATE).flatMap(([, v]) => [h('div', null, Lo(v)), h('div', { style: 'text-align:left' }, L(v.den, v.dzh))]),
      ),
    );
  const count = (s) => all.filter((x) => x.st === s).length,
    opts = [
      ['', L(`All ${all.length}`, `全部 ${all.length}`)],
      ...Object.keys(STATE)
        .filter((s) => count(s) || ui.only === s)
        .map((s) => [s, `${stateName(s)} ${count(s)}`]),
    ];
  const pg = paged('list' + ui.only, list, fitRows(190 + two.length * 30, rh, 'l', 2)),
    odd = notes();
  let last = null;
  const open = (x) => {
    go(x.id);
    ui.cur = 1;
    redraw();
  };
  const rows = pg.rows.map((x) => {
    const g = x.g === last ? '' : x.g;
    last = x.g;
    const qs = [];
    walk(x.kids, (n) => {
      if (n.k === 'q' && n.m !== 'done') qs.push(n);
    });
    const main = h(
      'td',
      { class: 'qa' },
      h(
        'button',
        { type: 'button', 'data-k': 'q' + x.id, onclick: () => open(x), title: x.q + (x.a ? '\n' + x.a : '') },
        h('span', { class: 'cut small' }, narrow() && g ? g + ' / ' : '', x.q),
        h('span', { class: 'cut' + (x.a ? ' b' : ' grey') }, x.a || L('No answer yet', '还没有答案')),
      ),
    );
    return narrow()
      ? h(
          'tr',
          { class: 'pick' },
          main,
          h(
            'td',
            { class: 'tiny', style: 'width:84px' },
            stateName(x.st),
            odd[x.id] ? h('div', { class: 'b' }, L('Check', '要核对')) : null,
          ),
        )
      : h(
          'tr',
          { class: 'pick' },
          h('td', { class: 'small cutc' }, g),
          main,
          h(
            'td',
            { class: 'nw small', style: 'color:var(--ink)' },
            stateName(x.st),
            h(
              'div',
              { class: 'tiny', title: odd[x.id]?.map(Lo).join('\n') || null },
              [odd[x.id] ? L('Check', '要核对') : '', qs.length ? L(`${qs.length} open below`, `下面还有 ${qs.length} 个没答`) : '']
                .filter(Boolean)
                .join(L(', ', '，')),
            ),
          ),
          h('td', { class: 'small cutc' }, x.ref, h('div', { class: 'tiny' }, x.date)),
        );
  });
  return h(
    'div',
    { class: 'panel', style: 'height:100%' },
    head,
    seg(
      'only',
      ui.only,
      opts,
      (v) => {
        ui.only = v;
      },
      L('State', '状态'),
    ),
    h(
      'table',
      { class: 'fix' },
      narrow()
        ? null
        : h(
            'thead',
            null,
            h(
              'tr',
              null,
              h('th', { style: 'width:17%' }, L('Group', '分组')),
              h('th', null, L('Question and answer', '问题和答案')),
              h('th', { style: 'width:150px' }, L('State', '状态')),
              h('th', { style: 'width:18%' }, L('Recorded in', '记在哪里')),
            ),
          ),
      h('tbody', null, rows),
    ),
    h(
      'div',
      { style: 'display:flex;gap:14px 30px;flex-wrap:wrap;align-items:center;padding-top:10px' },
      pg.bar,
      narrow() ? null : starters(),
    ),
  );
}
function pasting() {
  const t = h('textarea', {
    'data-k': 'lines',
    'aria-label': L('Lines', '文字'),
    placeholder: L(
      '? Which finish?\n  = Powder coat, black\n  ! Powder coat\n    + Hides small scratches\n    - Adds about 0.1 mm to each face\n    > "We want it to look like the first one"\n    @ Buyer | 2027-01-12',
      '? 表面怎么处理？\n  = 喷粉，黑色\n  ! 喷粉\n    + 遮得住小划痕\n    - 每面大约厚 0.1 毫米\n    > 「要和第一台看起来一样」\n    @ 买家 | 2027-01-12',
    ),
  });
  t.value = ui.text;
  t.addEventListener('input', () => {
    ui.text = t.value;
  });
  const key = [
    ['?', L('Question. A line with no indent is a question too.', '问题。不缩进的行也算问题。')],
    ['=', L('Answer to the question above', '上面那个问题的答案')],
    ['!', L('Idea', '想法')],
    ['+', L('Point for', '支持')],
    ['-', L('Point against', '反对')],
    ['>', L('Exact words', '原话')],
    ['@', L('Who | when', '谁说的 | 什么时候')],
    ['~', L('Note', '备注')],
  ];
  const left = [
    h('h2', null, L('Lines to add', '要加进来的文字')),
    h('div', { style: 'flex:1 1 0;min-height:0;padding-bottom:10px' }, t),
    h(
      'div',
      { class: 'acts' },
      h(
        'button',
        {
          type: 'button',
          class: 'btn ink',
          'data-k': 'doadd',
          onclick: () => {
            const a = parseLines(ui.text);
            if (!a.length) {
              toast(L('No lines to add', '没有可以加的文字'));
              return;
            }
            if (a.long.length) {
              const k = a.long.slice(0, 5).join(lang === 'zh' ? '、' : ', ');
              toast(
                L(
                  `Nothing was added. The text is too long in line ${k}. Please split it: a question or an idea takes up to ${LIM.q.toLocaleString('en-US')} characters, exact words up to ${LIM.x.toLocaleString('en-US')}.`,
                  `没有加进来。第 ${k} 行的文字太长，请拆开：问题和想法最多 ${LIM.q.toLocaleString('en-US')} 个字符，原话最多 ${LIM.x.toLocaleString('en-US')} 个。`,
                ),
                12000,
              );
              return;
            }
            ui.paste = false;
            ui.text = '';
            change(() => {
              map.items.push(...a);
              go(a[0].id);
            });
            toast(
              L(`${a.length} ${a.length === 1 ? 'question' : 'questions'} added.`, `加了 ${a.length} 个问题。`) +
                (a.lost
                  ? L(
                      ` ${a.lost} ${a.lost === 1 ? 'line' : 'lines'} had no place and ${a.lost === 1 ? 'is' : 'are'} missing: a sign needs an item above it.`,
                      `有 ${a.lost} 行没有加进来：它上面没有可以接的内容。`,
                    )
                  : ''),
              a.lost ? 9000 : 2600,
            );
          },
        },
        L('Add these lines', '加进来'),
      ),
      act('noadd', L('Cancel', '取消'), () => {
        ui.paste = false;
        redraw();
      }),
    ),
  ];
  return panels('c21', 'pp', [
    { tab: L('Lines', '文字'), body: left },
    {
      tab: L('Signs', '记号'),
      body: [
        h('h2', null, L('Sign at the start of a line', '每行开头的记号')),
        h(
          'table',
          null,
          h(
            'tbody',
            null,
            key.map(([a, b]) => h('tr', null, h('td', { class: 'b', style: 'width:34px' }, a), h('td', null, b))),
          ),
        ),
        h(
          'p',
          { class: 'small', style: 'padding-top:10px' },
          L(
            'Two spaces of indent place a line under the line above. The full map in step 3 comes out in the same form.',
            '前面空两格，表示属于上一行。第 3 步导出的「整张图谱」也是这个格式。',
          ),
        ),
      ],
    },
  ]);
}

/* ---------- step 2: one question ---------- */
// A text over the limit is not saved and stays in the field, also when the page is drawn again. Nothing is cut.
const held = {};
const area = (key, label, value, put, rows, { max = LIM.x, enter, live } = {}) => {
  const hk = [key, ui.q, ui.n].join(),
    cap = Math.max(max, (value || '').length),
    t = h('textarea', { 'data-k': key, rows, 'aria-label': label, class: hk in held ? 'bad' : null });
  t.value = held[hk] ?? (value || '');
  let before = null;
  const over = () => {
    const bad = now().trim().length > cap;
    t.classList.toggle('bad', bad);
    if (bad) {
      if (!(hk in held)) tooMany(now().trim().length, cap);
      held[hk] = t.value;
    } else delete held[hk];
    return bad;
  };
  const now = () => (enter ? t.value.replace(/\s*\n\s*/g, ' ') : t.value);
  t.addEventListener('input', () => {
    if (over()) return;
    if (before == null) {
      before = 1;
      snap();
    }
    put(now());
    keep();
    live?.(now());
  });
  t.addEventListener('change', () => {
    if (over()) {
      tooMany(now().trim().length, cap);
      return;
    }
    put(now().trim());
    keep();
    redraw();
  });
  if (enter)
    t.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.isComposing && !e.shiftKey) {
        e.preventDefault();
        if (over()) return;
        put(now().trim());
        keep();
        enter();
      }
    });
  return h('div', { class: 'ar' }, h('label', null, label), t);
};
const line = (key, label, o, k, at = {}) =>
  field(
    label,
    textField(
      key,
      o[k],
      (v) => {
        if (v !== o[k]) {
          snap();
          o[k] = v;
          keep();
        }
      },
      { 'aria-label': label, class: 'w', maxlength: LIM.s, ...at },
    ),
  );
const live = (id) => (v) => {
  const e = $(`[data-n="${CSS.escape(id)}"] .tx`);
  if (e) {
    e.firstChild.nodeValue = v || L('Empty', '空');
    layout();
  }
};
function add(to, kind) {
  const n = node(kind);
  change(() => {
    to.kids.push(n);
    ui.n = n.id;
    prune();
  });
  setTab2(1);
  focus('nt');
}
function shift(list, x, d) {
  const i = list.indexOf(x),
    j = i + d;
  if (j < 0 || j >= list.length) return;
  change(() => {
    list.splice(i, 1);
    list.splice(j, 0, x);
  });
}
const parentOf = (it, id) => {
  let r = null;
  const f = (p) => {
    for (const c of p.kids) {
      if (c.id === id) r = p;
      f(c);
    }
  };
  f(it);
  return r;
};
let setTab2 = () => {};
const adders = (to, label, key = 'ad') =>
  h(
    'div',
    { class: 'acts', style: 'gap:8px 16px;padding:10px 0 2px' },
    h('span', { class: 'grey', style: 'min-width:74px' }, label),
    Object.keys(KIND).map((k) => act(key + k, `${SIGN[k]} ${Lo(KIND[k])}`, () => add(to, k))),
  );
// Every place an item can move to: the question, and all items that are not below it.
const places = (it, n) => {
  const o = [[it.id, L('The question', '问题本身')]],
    f = (list, d) =>
      list.forEach((x) => {
        if (x === n) return;
        o.push([x.id, '\u2003'.repeat(d) + SIGN[x.k] + ' ' + (x.t.length > 46 ? x.t.slice(0, 44) + '…' : x.t || L('Empty', '空'))]);
        f(x.kids, d + 1);
      });
  f(it.kids, 1);
  return o;
};
// An idea becomes the answer. What was settled before is open for a check again.
function useAsAnswer(it, n) {
  const was = it.st === 'done',
    near = new Set([n]);
  walk(n.kids, (x) => near.add(x));
  walk(it.kids, (x) => {
    if (find({ kids: [x] }, n.id)) near.add(x);
  });
  change(() => {
    if (it.a && it.a !== n.t)
      walk(it.kids, (x) => {
        if (x.m === 'sel' && !near.has(x)) x.m = 'old';
      });
    it.a = n.t;
    n.m = 'sel';
    if (it.st !== 'hold') it.st = 'said';
    if (was) {
      it.ref = '';
      it.date = '';
    }
  });
  toast(
    was
      ? L(
          'The settled answer was replaced. The state is "Said, not settled" again and the record is empty. Undo is at the top.',
          '已定的答案换掉了。状态退回「说过，没定」，记录也清空了。上方可以撤销。',
        )
      : L('Set as the answer. Choose "Settled" when it is agreed and recorded.', '已填进答案。说好并写进记录后，再把状态改成「已定」。'),
    7000,
  );
}
function editor(it) {
  const n = sel();
  if (!n)
    return [
      h('h2', null, L('Question', '问题')),
      ...stack(
        'eq',
        [
          area(
            'qt',
            L('Question', '问题'),
            it.q,
            (v) => {
              if (v) it.q = v;
            },
            2,
            { max: LIM.q, enter: () => redraw(), live: live(it.id) },
          ),
          area(
            'qa',
            L('Answer now', '现在的答案'),
            it.a,
            (v) => {
              it.a = v;
              if (v.trim() && it.st === 'open') it.st = 'said';
              else if (!v.trim() && it.st === 'said') it.st = 'open';
            },
            3,
            { max: LIM.a },
          ),
          field(
            L('State', '状态'),
            pick(
              'qs',
              it.st,
              Object.keys(STATE).map((s) => [s, stateName(s)]),
              (v) => {
                if (v === 'done' && !it.a.trim()) {
                  toast(L('Write the answer first, then set it to Settled.', '请先写答案，再改成「已定」。'), 5000);
                  return;
                }
                snap();
                it.st = v;
                if (v === 'done' && !it.date) it.date = today();
                keep();
              },
              { 'aria-label': L('State', '状态') },
            ),
          ),
          (notes()[it.id] || []).map((t) => h('p', { class: 'small', style: 'padding:6px 0;color:var(--ink)' }, Lo(t))),
          it.st === 'done' && it.a && !it.ref
            ? h(
                'p',
                { class: 'small', style: 'padding:6px 0;color:var(--ink)' },
                L('Settled, but not recorded. Name the drawing or file below.', '标了已定，但还没写记在哪里。请在下面填图纸或文件名。'),
              )
            : null,
          line('qg', L('Group', '分组'), it, 'g', { list: 'groups' }),
          line('qr', L('Recorded in', '记在哪里'), it, 'ref'),
          line('qd', L('Date', '日期'), it, 'date'),
          adders(it, L('Add', '加')),
          h(
            'div',
            { class: 'acts', style: 'padding-top:8px;gap:8px 18px' },
            act('up', L('Move up', '上移'), () => shift(map.items, it, -1)),
            act('dn', L('Move down', '下移'), () => shift(map.items, it, 1)),
            act('del', L('Delete the question', '删除这个问题'), () => {
              change(() => {
                const i = map.items.indexOf(it);
                map.items.splice(i, 1);
                go((map.items[i] || map.items[i - 1])?.id || '');
              });
              toast(L('Deleted. Undo is at the top.', '已删除。上方可以撤销。'));
            }),
          ),
        ],
        34,
        48,
        'r',
      ),
      h(
        'datalist',
        { id: 'groups' },
        [...new Set(map.items.map((x) => x.g).filter(Boolean))].map((g) => h('option', { value: g })),
      ),
    ];
  const p = parentOf(it, n.id) || it;
  return [
    h('h2', null, Lo(KIND[n.k])),
    ...stack(
      'en',
      [
        area(
          'nt',
          L('Short text', '一句话'),
          n.t,
          (v) => {
            n.t = v;
          },
          2,
          {
            max: LIM.q,
            enter: () => {
              if (n.t) add(p, n.k);
            },
            live: live(n.id),
          },
        ),
        area(
          'nx',
          L('Exact words, as said', '原话，一字不改'),
          n.x,
          (v) => {
            n.x = v;
          },
          3,
        ),
        field(
          L('Kind', '类型'),
          pick(
            'nk',
            n.k,
            Object.keys(KIND).map((k) => [k, `${SIGN[k]} ${Lo(KIND[k])}`]),
            (v) => {
              snap();
              n.k = v;
              if (!MARK[v]?.[n.m]) n.m = '';
              keep();
            },
            { 'aria-label': L('Kind', '类型') },
          ),
        ),
        MARK[n.k]
          ? field(
              L('Mark', '标记'),
              pick(
                'nm',
                n.m,
                Object.entries(MARK[n.k]).map(([k, v]) => [k, Lo(v)]),
                (v) => {
                  snap();
                  n.m = v;
                  keep();
                },
                { 'aria-label': L('Mark', '标记') },
              ),
            )
          : null,
        line('nw', L('Who', '谁说的'), n, 'who'),
        line('ne', L('When and where', '什么时候，在哪'), n, 'when'),
        line('no', L('Note', '备注'), n, 'n', { maxlength: LIM.n }),
        field(
          L('Belongs to', '属于'),
          pick(
            'np',
            p.id,
            places(it, n),
            (v) => {
              const to = v === it.id ? it : find(it, v);
              if (!to || to === p) return;
              snap();
              p.kids.splice(p.kids.indexOf(n), 1);
              to.kids.push(n);
              ui.seen = null;
              keep();
            },
            { 'aria-label': L('Belongs to', '属于'), class: 'w' },
          ),
        ),
        adders(p, L('Next to it', '和它并列'), 'as'),
        adders(n, L('Under it', '放在它下面')),
        h(
          'div',
          { class: 'acts', style: 'padding-top:8px;gap:8px 18px' },
          n.k === 'i' && n.t ? act('use', L('Use as the answer', '用作答案'), () => useAsAnswer(it, n)) : null,
          act('nu', L('Up', '上移'), () => shift(p.kids, n, -1)),
          act('nd', L('Down', '下移'), () => shift(p.kids, n, 1)),
          act('ndel', L('Delete', '删除'), () => {
            let c = 0;
            walk(n.kids, () => {
              c++;
            });
            change(() => {
              p.kids.splice(p.kids.indexOf(n), 1);
              ui.n = p === it ? '' : p.id;
            });
            toast(
              c
                ? L(`Deleted with ${c} below it. Undo is at the top.`, `连同下面 ${c} 条一起删了。上方可以撤销。`)
                : L('Deleted. Undo is at the top.', '已删除。上方可以撤销。'),
            );
          }),
        ),
      ],
      34,
      50,
      'r',
    ),
  ];
}
const by = (n) => [n.who, n.when, MARK[n.k]?.[n.m] && n.m ? Lo(MARK[n.k][n.m]) : ''].filter(Boolean).join(', ');
const card = (n, root) =>
  h(
    'button',
    {
      type: 'button',
      class:
        `nd k${root ? 'r' : n.k}` +
        ((root ? !sel() : ui.n === n.id) ? ' on' : '') +
        (n.m === 'no' || n.m === 'old' ? ' off' : '') +
        (n.m === 'sel' ? ' sel' : ''),
      'data-n': n.id,
      'data-k': 'n' + n.id,
      title: n.x ? `“${n.x}”` : null,
      'aria-label': `${root ? L('Question', '问题') : Lo(KIND[n.k])}: ${root ? n.q : n.t}`,
      onclick: () => {
        if (!moved) {
          select(root ? '' : n.id);
          setTab2(1);
        }
      },
    },
    h('span', { class: 'sg', 'aria-hidden': 'true' }, root ? '?' : SIGN[n.k]),
    h(
      'span',
      { class: 'bd' },
      h(
        'span',
        { class: 'tx' },
        (root ? n.q : n.t) || L('Empty', '空'),
        !root && n.x ? h('span', { class: 'qm', title: L('Has exact words', '有原话') }, '\u00a0“ ”') : null,
      ),
      root ? h('span', { class: 'an' }, n.a || L('No answer yet', '还没有答案')) : by(n) ? h('span', { class: 'by' }, by(n)) : null,
    ),
  );
let moved = false;
function canvas(it) {
  const box = h('div', { class: 'wire' }),
    lines = h('svg:svg', { class: 'ln', 'aria-hidden': 'true' });
  box.append(lines, card(it, true));
  walk(it.kids, (n) => box.append(card(n)));
  const c = h('div', { id: 'map' }, box);
  let s = null;
  c.addEventListener('pointerdown', (e) => {
    moved = false;
    s = [e.clientX, e.clientY, ...(ui.pan || [0, 0])];
  });
  c.addEventListener('pointermove', (e) => {
    if (!s || !(e.buttons & 1)) return;
    const dx = e.clientX - s[0],
      dy = e.clientY - s[1];
    if (!moved && Math.hypot(dx, dy) < 5) return;
    moved = true;
    ui.pan = [s[2] + dx, s[3] + dy];
    layout();
  });
  c.addEventListener(
    'wheel',
    (e) => {
      ui.pan = [(ui.pan?.[0] || 0) - (e.shiftKey ? e.deltaY : e.deltaX), (ui.pan?.[1] || 0) - (e.shiftKey ? 0 : e.deltaY)];
      layout();
    },
    { passive: true },
  );
  addEventListener(
    'pointerup',
    () => {
      s = null;
    },
    { once: true },
  );
  c.addEventListener('keydown', (e) => {
    const d = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[e.key];
    if (!d) return;
    e.preventDefault();
    e.stopPropagation();
    const from = $(`[data-n="${CSS.escape(ui.n || it.id)}"]`),
      a = pos(from);
    let best = null,
      bd = 1e9;
    c.querySelectorAll('.nd').forEach((o) => {
      if (o === from) return;
      const b = pos(o),
        x = b[0] - a[0],
        y = b[1] - a[1];
      if (d[0] ? x * d[0] < 5 : Math.abs(x) > 5 || y * d[1] <= 0) return;
      const q = Math.abs(x) * (d[0] ? 4 : 1) + Math.abs(y);
      if (q < bd) {
        bd = q;
        best = o;
      }
    });
    if (best) {
      select(best.dataset.n === it.id ? '' : best.dataset.n);
      focus('n' + best.dataset.n);
    }
  });
  return c;
}
const pos = (e) => [parseFloat(e.style.left), parseFloat(e.style.top) + e.offsetHeight / 2];
// Tree from left to right. Each parent stands level with the middle of its children.
function layout() {
  const c = $('#map'),
    it = item();
  if (!c || !it || !c.offsetHeight) return;
  const box = c.firstChild,
    el = (id) => box.querySelector(`[data-n="${CSS.escape(id)}"]`),
    GX = 30,
    GY = 12,
    P = new Map();
  let y = 0,
    deep = 0;
  const dig = (n, lv) => {
    deep = Math.max(deep, lv);
    n.kids.forEach((k) => dig(k, lv + 1));
  };
  dig(it, 0);
  const W = Math.round(Math.max(158, Math.min(250, (c.clientWidth - deep * GX) / (deep + 1))));
  box.style.setProperty('--w', W + 'px');
  const down = (n, d) => {
    P.get(n.id)[1] += d;
    n.kids.forEach((k) => down(k, d));
  };
  const put = (n, lv) => {
    const hh = el(n.id).offsetHeight,
      top = y;
    if (!n.kids.length) {
      P.set(n.id, [lv, y, hh]);
      y += hh + GY;
      return;
    }
    n.kids.forEach((k) => put(k, lv + 1));
    const mid = (k) => {
      const p = P.get(k.id);
      return p[1] + p[2] / 2;
    };
    let t = (mid(n.kids[0]) + mid(n.kids.at(-1))) / 2 - hh / 2;
    P.set(n.id, [lv, t, hh]);
    if (t < top) {
      down(n, top - t);
      y += top - t;
      t = top;
    }
    y = Math.max(y, t + hh + GY);
  };
  put(it, 0);
  const cw = (deep + 1) * (W + GX) - GX,
    ch = y - GY,
    w = c.clientWidth,
    H = c.clientHeight,
    z = Math.max(0.88, Math.min(1, w / cw, H / ch));
  let d = '';
  const wire = (n) => {
    const a = P.get(n.id);
    n.kids.forEach((k) => {
      const b = P.get(k.id),
        x1 = a[0] * (W + GX) + W,
        y1 = a[1] + a[2] / 2,
        x2 = b[0] * (W + GX) - 5,
        y2 = b[1] + b[2] / 2,
        m = x1 + GX / 2 - 2;
      d += `M${x1 + 4} ${y1.toFixed(1)}H${m}V${y2.toFixed(1)}H${x2}`;
      wire(k);
    });
  };
  wire(it);
  for (const [id, p] of P) {
    const e = el(id);
    e.style.left = p[0] * (W + GX) + 'px';
    e.style.top = p[1] + 'px';
  }
  const s = box.querySelector('.ln');
  s.setAttribute('width', cw);
  s.setAttribute('height', ch);
  s.replaceChildren(h('svg:path', { d }));
  const sx = w - cw * z,
    sy = H - ch * z,
    cl = (v, r) => (r >= 0 ? 0 : Math.min(0, Math.max(r, v)));
  if (!ui.pan) {
    const p = P.get(ui.n || it.id);
    ui.pan = [w / 2 - (p[0] * (W + GX) + W / 2) * z, H / 2 - (p[1] + p[2] / 2) * z];
  } else if (!moved && ui.n && ui.n !== ui.seen) {
    const p = P.get(ui.n),
      l = p[0] * (W + GX) * z + ui.pan[0],
      t = p[1] * z + ui.pan[1];
    if (l < 0) ui.pan[0] -= l;
    else if (l + W * z > w) ui.pan[0] -= l + W * z - w;
    if (t < 0) ui.pan[1] -= t;
    else if (t + p[2] * z > H) ui.pan[1] -= t + p[2] * z - H;
  }
  ui.seen = ui.n;
  ui.pan = [cl(ui.pan[0], sx), cl(ui.pan[1], sy)];
  box.style.transform = `translate(${ui.pan[0]}px,${ui.pan[1]}px) scale(${z})`;
  c.classList.toggle('more', sx < 0 || sy < 0);
  const tip = $('#maptip');
  if (tip) tip.hidden = !(sx < -1 || sy < -1);
}
function outline(it) {
  const rows = [[it, 0]];
  const f = (list, d) =>
    list.forEach((n) => {
      rows.push([n, d]);
      f(n.kids, d + 1);
    });
  f(it.kids, 1);
  const pg = paged('out' + it.id, rows, fitRows(96, 54, 'l', 2));
  return [pg.rows.map(([n, d]) => h('div', { class: 'ot', style: `padding-left:${Math.min(d, 5) * 16}px` }, card(n, d === 0))), pg.bar];
}
function step2() {
  if (!item() && map.items.length) ui.q = listed()[0].id;
  const it = item(),
    all = listed();
  if (!it) return none();
  const i = all.indexOf(it),
    hop = (d) => {
      const x = all[i + d];
      if (x) {
        go(x.id);
        redraw();
      }
    };
  const bar = h(
    'div',
    { class: 'hop' },
    pick(
      'hop',
      it.id,
      all.map((x, k) => [x.id, `${k + 1}. ${x.q}`]),
      (v) => go(v),
      { 'aria-label': L('Question', '问题') },
    ),
    h('button', { type: 'button', class: 't', 'data-k': 'h-', disabled: i === 0, onclick: () => hop(-1) }, L('Back', '上一个')),
    h(
      'button',
      { type: 'button', class: 't', 'data-k': 'h+', disabled: i === all.length - 1, onclick: () => hop(1) },
      L('Forward', '下一个'),
    ),
  );
  return panels('cmap', 'pm', [
    {
      tab: L('Map', '图'),
      body: narrow()
        ? [bar, outline(it)]
        : [
            bar,
            canvas(it),
            h(
              'p',
              { class: 'tiny' },
              L('“ ” marks an item with exact words.', '“ ” 表示这一条有原话。'),
              h('span', { id: 'maptip', hidden: true }, L(' Drag the map to see the rest.', '按住图可以拖动。')),
            ),
          ],
    },
    { tab: L('Selected', '选中的'), body: editor(it) },
  ]);
}
const none = () =>
  h(
    'div',
    { class: 'panel', style: 'height:100%' },
    h('h2', null, L('No questions yet', '还没有问题')),
    h(
      'div',
      null,
      act('back', L('Add the first question in step 1', '去第 1 步加一个问题'), () => {
        ui.cur = 0;
        redraw();
        focus('add');
      }),
    ),
  );

/* ---------- step 3: text and copies ---------- */
const text = () => (ui.kind === 'spec' ? specText(map, ui.lang) : ui.kind === 'ask' ? askText(map, ui.lang) : toLines(map));
const file = (x) => (map.name || 'decision-map').replace(/[\\/:*?"<>|]/g, '-') + x;
const table = () => {
  const o = [
    [
      L('Group', '分组'),
      L('Question', '问题'),
      L('Level', '层级'),
      L('Kind', '类型'),
      L('Text', '文字'),
      L('State or mark', '状态或标记'),
      L('Exact words', '原话'),
      L('Who', '谁说的'),
      L('When', '什么时候'),
      L('Recorded in', '记在哪里'),
      L('Note', '备注'),
    ],
  ];
  for (const x of listed()) {
    o.push([x.g, x.q, 0, L('Answer', '答案'), x.a, stateName(x.st), '', '', x.date, x.ref, '']);
    const f = (list, d) =>
      list.forEach((n) => {
        o.push([x.g, x.q, d, Lo(KIND[n.k]), n.t, n.m ? Lo(MARK[n.k][n.m]) : '', n.x, n.who, n.when, '', n.n]);
        f(n.kids, d + 1);
      });
    f(x.kids, 1);
  }
  return o;
};
function fillPrint() {
  const tree = (list) =>
    h(
      'ul',
      null,
      list.map((n) =>
        h(
          'li',
          null,
          h('span', { class: 'b' }, SIGN[n.k] + ' '),
          n.t,
          by(n) ? h('span', { class: 'small' }, '  ' + by(n)) : null,
          n.x ? h('div', { class: 'small' }, '“' + n.x + '”') : null,
          n.n ? h('div', { class: 'small' }, n.n) : null,
          n.kids.length ? tree(n.kids) : null,
        ),
      ),
    );
  let g = null;
  $('#print').replaceChildren(
    h('h1', null, map.name || L('Decision map', '对话图谱')),
    h(
      'p',
      { class: 'small' },
      Object.keys(STATE)
        .map((s) => `${stateName(s)} ${map.items.filter((x) => x.st === s).length}`)
        .join(', ') +
        '. ' +
        today(),
    ),
    ...listed()
      .flatMap((x) => {
        const t = x.g !== g ? h('h2', null, x.g || L('Other', '其他')) : null;
        g = x.g;
        return [
          t,
          h(
            'div',
            { class: 'pq' },
            h('div', { class: 'small' }, x.q),
            h('div', { class: x.a ? 'b' : 'grey' }, x.a || L('No answer yet', '还没有答案')),
            h('div', { class: 'small' }, [stateName(x.st), x.ref, x.date].filter(Boolean).join(', ')),
            x.kids.length ? tree(x.kids) : null,
          ),
        ];
      })
      .filter(Boolean),
  );
}
addEventListener('beforeprint', fillPrint); // the browser's own print command gives the current map too
const printAll = () => {
  fillPrint();
  window.print();
};
const sure = (t) => !map.items.length || confirm(t);
// The questions of the page as a project record. A record that was opened keeps everything else.
function toRecord() {
  if (!map.items.length && !record) return null;
  const zh = /[\u3400-\u9fff]/.test(map.name),
    D = fromOldMap(map),
    P = record ? structuredClone(record) : newProject(map.name, zh, today());
  for (const k of Object.keys(D)) if (!(k in P)) P[k] = D[k];
  P.decisions = D.decisions;
  P.project = { ...P.project, updated: today() };
  if (map.name && ![P.project.title_en, P.project.title_zh].includes(map.name)) P.project[zh ? 'title_zh' : 'title_en'] = map.name;
  return P;
}
connect({
  page: 'decisions',
  result: mapResult,
  view: mapView,
  request: () => {
    const p = toRecord();
    return p ? { project: p } : null;
  },
  empty: {
    en: 'No questions yet. Add them on the page, or call ruanTools.open_project(object) with a project record or an old decision map.',
    zh: '还没有问题。请在页面上加，或用 ruanTools.open_project(object) 打开项目文件或旧的图谱文件。',
  },
  save: () => {
    const p = toRecord();
    return p ? { project: p } : null;
  },
  copy(c) {
    const ok = c.result.status === 'ok',
      odd = notes(),
      two = twins();
    return {
      text: [
        ...two.map((w) => Lo(w.detail)),
        ok ? L('Next: ', '下一步：') + Lo(c.full.next_step) : '',
        map.items.length ? '\n' + specText(map, lang, odd) + '\n\n' + askText(map, lang, odd) : '',
      ]
        .filter(Boolean)
        .join('\n'),
      data: ok
        ? {
            project: map.name || null,
            ...(two.length ? { warnings: two } : {}),
            decisions: c.result.decisions || null,
            ...(c.result.omitted ? { omitted: c.result.omitted } : {}),
          }
        : c.result,
    };
  },
  open(R) {
    const had = map.items.length;
    snap();
    setRecord(R);
    map = tidy(toOldMap(R));
    for (const k of Object.keys(held)) delete held[k];
    keep();
    ui.cur = 0;
    ui.only = '';
    ui.paste = false;
    go(map.items[0]?.id || '');
    redraw();
    const long = tooLong(map);
    return [
      map.items.length
        ? ''
        : L(
            'This project has no questions yet. Questions that you add here are saved into it.',
            '这个项目还没有问题。在这里加的问题会存进这个项目。',
          ),
      had ? L('Opened in place of the map that was here. Undo is at the top.', '已打开，替换了原来的图谱。上方可以撤销。') : '',
      long.length
        ? L(
            `${long.length} ${long.length === 1 ? 'text is' : 'texts are'} longer than usual, the first in question ${long[0].q}. All of it is kept.`,
            `有 ${long.length} 段文字特别长，第一段在第 ${long[0].q} 个问题里。全文都保留了。`,
          )
        : '',
    ]
      .filter(Boolean)
      .join(' ');
  },
});
function step3() {
  if (!map.items.length) return none();
  const kinds = [
    ['spec', L('Settled answers', '已定的答案')],
    ['ask', L('Open questions', '还没定的问题')],
    ['all', L('Full map', '整张图谱')],
  ];
  const left = [
    h(
      'div',
      { class: 'top3' },
      seg(
        'kd',
        ui.kind,
        kinds,
        (v) => {
          ui.kind = v;
        },
        L('Text', '文字'),
      ),
      ui.kind === 'all'
        ? null
        : seg(
            'ml',
            ui.lang,
            [
              ['en', 'English'],
              ['zh', '中文'],
            ],
            (v) => {
              ui.lang = v;
            },
            L('Language of the headings', '标题用的语言'),
          ),
    ),
    h(
      'div',
      { style: 'flex:1 1 0;min-height:0;padding:10px 0 4px' },
      h('textarea', { readonly: true, 'data-k': 'out', 'aria-label': L('Text', '文字'), value: text() }),
    ),
  ];
  const right = [
    h('h2', null, L('Copies', '导出')),
    field(
      L('Name of the map', '图谱名称'),
      textField(
        'name',
        map.name,
        (v) => {
          map.name = v;
          keep();
        },
        { class: 'w', 'aria-label': L('Name of the map', '图谱名称') },
      ),
    ),
    h(
      'div',
      { class: 'acts', style: 'display:grid;gap:14px;justify-items:start;padding-top:16px' },
      h('button', { type: 'button', class: 'btn ink', 'data-k': 'cp', onclick: () => copy(text()) }, L('Copy the text', '复制文字')),
      act('ai', L('Copy for AI', '复制给 AI'), copyForAI),
      act('sv', L('Save the project', '保存项目'), saveProject),
      act('op', L('Open a project', '打开项目'), pickProject),
      act('cs', L('Table, CSV', '表格 CSV'), () => download(file('.csv'), csv(table()), 'text/csv')),
      act('pr', L('Print or save as PDF', '打印或存成 PDF'), printAll),
      act('nw', L('Clear and start again', '清空重来'), () => {
        if (!sure(L('Clear the whole map? Save it first if you need it.', '清空整张图谱？需要的话请先保存。'))) return;
        change(() => {
          setRecord(null);
          map = blank();
          go('');
          ui.cur = 0;
        });
        toast(L('Cleared. Undo is at the top.', '已清空。上方可以撤销。'));
      }),
    ),
    h(
      'p',
      { class: 'small', style: 'padding-top:16px' },
      L(
        'The map is kept in this browser only. Save it as a file to move it or to share it.',
        '图谱只存在这个浏览器里。要换电脑或发给别人，请保存成文件。',
      ),
    ),
  ];
  return panels('c21', 'p3', [
    { tab: L('Text', '文字'), body: left },
    { tab: L('Copies', '导出'), body: right },
  ]);
}

/* ---------- frame ---------- */
import { setTab } from './common.mjs';
setTab2 = (i) => {
  if (narrow()) {
    setTab('pm', i);
    redraw();
  }
};
addEventListener('keydown', (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key === 'z' && !/^(INPUT|TEXTAREA)$/.test(e.target.tagName)) {
    e.preventDefault();
    undo();
  }
});
onRender(() => {
  fitFor([ui.cur, ui.q, ui.n, ui.only, ui.paste, map.items.length].join());
  const all = listed(),
    i = all.indexOf(item());
  const steps = [
    { name: L('Questions', '问题'), info: map.items.length || '' },
    { name: L('One question', '一个问题'), info: i < 0 ? '' : `${i + 1} / ${all.length}` },
    {
      name: L('Text and copies', '文字和导出'),
      info: map.items.length
        ? L(`${map.items.filter((x) => x.st === 'done').length} settled`, `已定 ${map.items.filter((x) => x.st === 'done').length}`)
        : '',
    },
  ];
  frame({
    title: L('Decision map', '对话图谱'),
    note: L(
      'The questions of a project, the answer to each, and who said what for and against it.',
      '一个项目里要定的问题、现在的答案，以及谁说过什么、支持还是反对。',
    ),
    steps,
    cur: ui.cur,
    go: (n) => {
      $('.toast')?.remove();
      ui.cur = n;
      ui.paste = false;
      prune();
      redraw();
    },
    body: [step1, step2, step3][ui.cur](),
    nav: [
      h('button', { type: 'button', class: 't', 'data-k': 'undo', disabled: !past.length, onclick: undo }, L('Undo', '撤销')),
      h(
        'button',
        {
          type: 'button',
          class: 't wide',
          'data-k': 'lic',
          onclick: () =>
            toast(
              L(
                'Program: MIT License, Ruan. Typeface: Geist (OFL 1.1). Texts and sources: github.com/sourcewithruan/china-part-cost-estimator',
                '程序：MIT 许可，Ruan。字体：Geist（OFL 1.1）。全文和来源：github.com/sourcewithruan/china-part-cost-estimator',
              ),
            ),
        },
        L('Licenses', '许可'),
      ),
    ],
  });
  layout();
  refresh();
});
addEventListener('resize', () => {
  ui.pan = null;
});
window.__map = () => map;
window.__ui = ui;
redraw();
