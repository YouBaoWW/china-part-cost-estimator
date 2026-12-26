// Data of the decision map. Method: issue-based notes, where a question holds ideas and each idea holds points for and against.
export const KIND = {
  i: { en: 'Idea', zh: '想法' },
  p: { en: 'Point for', zh: '支持' },
  c: { en: 'Point against', zh: '反对' },
  q: { en: 'Question', zh: '问题' },
};
export const SIGN = { q: '?', i: '!', p: '+', c: '−' };
export const STATE = {
  done: {
    en: 'Settled',
    zh: '已定',
    den: 'Agreed, and written where the project keeps its decisions',
    dzh: '说好了，也写进了项目正式的记录',
  },
  hold: { en: 'On hold', zh: '先放着', den: 'Left for later on purpose', dzh: '有意留到以后再定' },
  said: { en: 'Said, not settled', zh: '说过，没定', den: 'Someone gave an answer, nobody confirmed it', dzh: '有人说过答案，还没人确认' },
  open: { en: 'Open', zh: '未定', den: 'Asked, with no answer', dzh: '问了，还没有答案' },
};
const PICKED = {
  '': { en: 'None', zh: '没有' },
  sel: { en: 'In the answer', zh: '用进了答案' },
  old: { en: 'Changed later', zh: '后来改了' },
  no: { en: 'Not chosen', zh: '没选' },
};
export const MARK = { i: PICKED, q: { '': { en: 'Open', zh: '没答' }, done: { en: 'Answered', zh: '答了' } } };

let c = 0;
const id = () => 'n' + (++c).toString(36) + Math.random().toString(36).slice(2, 6);
export const blank = () => ({ name: '', items: [] });
export const node = (k, t = '') => ({ id: id(), k, t, x: '', who: '', when: '', m: '', n: '', kids: [] });
// Longest text of each field. A longer text is refused with a message, never cut.
export const LIM = { q: 2000, a: 4000, x: 20000, n: 2000, s: 300 };
const str = (v) => (typeof v === 'string' ? v : typeof v === 'number' ? String(v) : ''),
  rest = (o, known) => Object.fromEntries(Object.entries(o).filter(([k]) => !known.includes(k)));

// Takes any object and returns a sound map, or null when it holds none. Ids, texts and fields that are not known here stay as they are.
export function tidy(j) {
  if (!j || typeof j !== 'object' || !Array.isArray(j.items)) return null;
  const used = new Set(),
    key = (v) => {
      let k = typeof v === 'string' && v ? v : id();
      while (used.has(k)) k = id();
      used.add(k);
      return k;
    };
  const kids = (a) =>
    (Array.isArray(a) ? a : [])
      .filter((n) => n && typeof n === 'object')
      .map((n) => {
        const k = KIND[n.k] ? n.k : 'i';
        return {
          ...rest(n, ['id', 'k', 't', 'x', 'who', 'when', 'm', 'n', 'kids']),
          id: key(n.id),
          k,
          t: str(n.t),
          x: str(n.x),
          who: str(n.who),
          when: str(n.when),
          m: MARK[k]?.[n.m] ? n.m : '',
          n: str(n.n),
          kids: kids(n.kids),
        };
      });
  return {
    ...rest(j, ['name', 'items']),
    name: str(j.name),
    items: j.items
      .filter((x) => x && typeof x === 'object' && (str(x.q).trim() || str(x.a).trim() || x.kids?.length))
      .map((x) => ({
        ...rest(x, ['id', 'g', 'q', 'a', 'st', 'ref', 'date', 'kids']),
        id: key(x.id),
        g: str(x.g),
        q: str(x.q),
        a: str(x.a),
        st: STATE[x.st] ? x.st : 'open',
        ref: str(x.ref),
        date: str(x.date),
        kids: kids(x.kids),
      })),
  };
}
// What is longer than the page can hold: [{ q: number of the question, field, length, limit }]
export function tooLong(map) {
  const o = [],
    see = (q, f, v, n) => {
      if (v.length > n) o.push({ q, field: f, length: v.length, limit: n });
    };
  let all = 0;
  map.items.forEach((x, i) => {
    see(i + 1, 'question', x.q, LIM.q);
    see(i + 1, 'answer', x.a, LIM.a);
    for (const k of ['g', 'ref', 'date']) see(i + 1, k, x[k], LIM.s);
    walk(x.kids, (n) => {
      all++;
      see(i + 1, 'text', n.t, LIM.q);
      see(i + 1, 'exact words', n.x, LIM.x);
      see(i + 1, 'note', n.n, LIM.n);
      for (const k of ['who', 'when']) see(i + 1, k, n[k], LIM.s);
    });
  });
  if (map.items.length > 1000) o.push({ q: 0, field: 'questions', length: map.items.length, limit: 1000 });
  if (all > 6000) o.push({ q: 0, field: 'entries', length: all, limit: 6000 });
  return o;
}
export function walk(list, fn) {
  for (const n of [...list]) {
    walk(n.kids, fn);
    fn(n, list);
  }
}
export function find(it, want) {
  let r = null;
  walk(it.kids, (n) => {
    if (n.id === want) r = n;
  });
  return r;
}

/* plain lines, in and out */
const ST = {
  settled: 'done',
  'on hold': 'hold',
  'said, not settled': 'said',
  open: 'open',
  已定: 'done',
  先放着: 'hold',
  '说过，没定': 'said',
  未定: 'open',
};
const MK = {
    'in the answer': 'sel',
    'changed later': 'old',
    'not chosen': 'no',
    answered: 'done',
    用进了答案: 'sel',
    后来改了: 'old',
    没选: 'no',
    答了: 'done',
  },
  MO = { sel: 'in the answer', old: 'changed later', no: 'not chosen', done: 'answered' };
const two = (s) => {
  const i = s.indexOf('|') >= 0 ? s.indexOf('|') : s.search(/[,，]/);
  return i < 0 ? [s.trim(), ''] : [s.slice(0, i).trim(), s.slice(i + 1).trim()];
};
// Returns the questions. items.lost counts the lines that had no place, items.long names the lines with a text that is too long. Nothing is cut.
export function parseLines(text) {
  const items = [],
    up = [],
    lines = String(text).replace(/\t/g, '  ').split(/\r?\n/);
  let g = '',
    signed = false,
    idea = null;
  items.lost = 0;
  items.long = [];
  let at = 0;
  const FULL = { '？': '?', '！': '!', '−': '-', '－': '-', '＝': '=', '＋': '+', '＞': '>', '～': '~', '＠': '@', '＃': '#' },
    fit = (t, n) => {
      if (t.length > n && items.long.at(-1) !== at) items.long.push(at);
      return t;
    };
  // Ordinary notes use no sign except bullets. There a bullet is a list mark, not a point against.
  const plain = !lines.some((l) => /^\s*[?？=＝!！+＋>＞@＠~～](?![\d.])/.test(l));
  for (const raw of lines) {
    at++;
    if (!raw.trim()) continue;
    const ind = raw.match(/^[ \u3000]*/)[0].replace(/\u3000/g, '  ').length,
      s = raw.trim();
    if (/^[#＃]/.test(s)) {
      g = fit(s.replace(/^[#＃]+\s*/, ''), LIM.s);
      up.length = 0;
      continue;
    }
    const m = s.match(/^([?？=＝!！@＠]|[+＋\-−－>＞~～](?![\d.]))\s*(.*)$/);
    let sign = m ? FULL[m[1]] || m[1] : '',
      body = (m ? m[2] : s).trim();
    if (!sign || (plain && sign === '-')) {
      sign = '';
      body = body.replace(/^(?:[*•·–—]\s*|[(（]?\d{1,2}[)）、]\s*|\d{1,2}\.\s+|[-−－]\s+)/, '');
    }
    while (up.length && up.at(-1).ind >= ind) {
      if (/[=>@~]/.test(sign) && up.at(-1).ind === ind) break;
      up.pop();
    }
    let top = up.at(-1);
    const it = items.at(-1);
    // Signed lines without indent belong to the question above, when that question was written with its sign.
    if (!top && it && signed && /[!+\-=>@~]/.test(sign)) top = { ind, n: /[!=]/.test(sign) ? it : idea || it };
    if (sign === '=') {
      if (!it) {
        items.lost++;
        continue;
      }
      const e = body.match(/^(.*?)\s*\[([^\]]+)\]$/),
        st = e && ST[e[2].toLowerCase()];
      it.a = fit((it.a ? it.a + ' ' : '') + (st ? e[1] : body), LIM.a);
      it.st = st || 'said';
      continue;
    }
    if (sign === '>') {
      if (!top) {
        items.lost++;
        continue;
      }
      const x = body.replace(/^["“「](.*)["”」]$/, '$1');
      if (top.n.k) top.n.x = fit((top.n.x ? top.n.x + '\n' : '') + x, LIM.x);
      else {
        const n = node('i', x.length > 60 ? x.slice(0, 57) + '…' : x);
        n.x = fit(x, LIM.x);
        top.n.kids.push(n);
        idea = n;
        up.push({ ind, n });
      }
      continue;
    }
    if (sign === '@') {
      if (!top) {
        items.lost++;
        continue;
      }
      const [w, r] = two(body),
        o = top.n;
      o[o.k ? 'who' : 'ref'] = fit(w, LIM.s);
      o[o.k ? 'when' : 'date'] = fit(r, LIM.s);
      continue;
    }
    if (sign === '~') {
      if (!top?.n.k) {
        items.lost++;
        continue;
      }
      top.n.n = fit((top.n.n ? top.n.n + ' ' : '') + body, LIM.n);
      continue;
    }
    if (!body) continue;
    if (!top) {
      const q = { id: id(), g, q: fit(body, LIM.q), a: '', st: 'open', ref: '', date: '', kids: [] };
      items.push(q);
      signed = sign === '?';
      idea = null;
      up.push({ ind, n: q });
      continue;
    }
    const n = node({ '?': 'q', '+': 'p', '-': 'c' }[sign] || 'i', fit(body, LIM.q)),
      e = body.match(/^(.*?)\s*\[([^\]]+)\]$/),
      mk = e && MK[e[2].toLowerCase()];
    if (mk && MARK[n.k]?.[mk]) {
      n.t = fit(e[1], LIM.q);
      n.m = mk;
    }
    top.n.kids.push(n);
    if (n.k === 'i') idea = n;
    up.push({ ind, n });
  }
  return items;
}
const pair = (a, b) => (b ? `${a} | ${b}`.trim() : a.includes(',') || a.includes('，') ? a + ' |' : a);
export function toLines(map) {
  const o = [];
  let g = '';
  const one = (s) => s.replace(/\s*\n\s*/g, ' '),
    en = { done: 'settled', hold: 'on hold', said: 'said, not settled', open: 'open' };
  const f = (list, p) =>
    list.forEach((n) => {
      o.push(p + { q: '?', i: '!', p: '+', c: '-' }[n.k] + ' ' + one(n.t) + (n.m ? ` [${MO[n.m]}]` : ''));
      const q = p + '  ';
      if (n.x) for (const l of n.x.split('\n')) if (l.trim()) o.push(q + '> ' + l.trim());
      if (n.who || n.when) o.push(q + '@ ' + pair(n.who, n.when));
      if (n.n) o.push(q + '~ ' + one(n.n));
      f(n.kids, q);
    });
  for (const x of grouped(map)) {
    if (x.g !== g) {
      g = x.g;
      o.push('', '# ' + g);
    }
    o.push('? ' + one(x.q));
    if (x.a || x.st !== 'open') o.push(`  = ${one(x.a)} [${en[x.st]}]`);
    if (x.ref || x.date) o.push('  @ ' + pair(x.ref, x.date));
    f(x.kids, '  ');
  }
  return o.join('\n').trim() + '\n';
}
const grouped = (map) => [...new Set(map.items.map((x) => x.g))].flatMap((g) => map.items.filter((x) => x.g === g));
const block = (list, row, z) => {
  const o = [];
  let g = null;
  for (const x of list) {
    if (x.g !== g) {
      g = x.g;
      o.push('', g || (z ? '其他' : 'Other'));
    }
    o.push(...[].concat(row(x)));
  }
  return o;
};
// notes: sentences beside a question, by its id. The text for an AI holds them. The copies that go to a factory do not.
const beside = (notes, x, z) => (notes?.[x.id] || []).map((t) => `  ${z ? '请核对：' : 'Check: '}${z ? t.zh : t.en}`);
export function specText(map, l, notes = null) {
  const z = l === 'zh',
    all = grouped(map),
    done = all.filter((x) => x.st === 'done'),
    rest = all.length - done.length;
  const o = [
    map.name || (z ? '规格' : 'Specification'),
    ...(rest && done.length
      ? [
          z
            ? `另有 ${rest} 个问题还没定，没有列在这里。`
            : `${rest} more ${rest === 1 ? 'question is' : 'questions are'} still open and not listed here.`,
        ]
      : []),
  ];
  if (!done.length) o.push('', z ? '还没有已定的答案。' : 'No settled answers yet.');
  o.push(
    ...block(
      done,
      (x) => [
        `- ${x.q} ${x.a || (z ? '（答案是空的）' : '(answer is empty)')}${x.ref ? (z ? `（${x.ref}）` : ` (${x.ref})`) : ''}`,
        ...(x.a ? beside(notes, x, z) : []),
      ],
      z,
    ),
  );
  return o.join('\n');
}
export function askText(map, l, notes = null) {
  const z = l === 'zh',
    list = grouped(map).filter((x) => x.st !== 'done'),
    o = [(map.name ? map.name + (z ? '：' : ': ') : '') + (z ? '还没定的问题' : 'open questions')],
    sub = (x) => {
      const r = [];
      walk(x.kids, (n) => {
        if (n.k === 'q' && n.m !== 'done' && n.t) r.push(`  - ${n.t}`);
      });
      return r;
    };
  if (!list.length) o.push('', z ? '没有了。' : 'None.');
  o.push(
    ...block(
      list,
      (x) => [
        `- ${x.q}`,
        ...(x.a ? [z ? `  目前的说法：${x.a}（${STATE[x.st].zh}）` : `  Answer so far: ${x.a} (${STATE[x.st].en.toLowerCase()})`] : []),
        ...beside(notes, x, z),
        ...sub(x),
      ],
      z,
    ),
  );
  const more = grouped(map)
    .filter((x) => x.st === 'done')
    .flatMap((x) => sub(x).map((s) => [x, s]));
  if (more.length)
    o.push('', z ? '已定的问题下面还没答的' : 'Open points under settled questions', ...more.map(([x, s]) => `${s.slice(2)} (${x.q})`));
  return o.join('\n');
}

const q = (en, zh) => ({ en, zh });
export const COMMON = [
  [
    q('Product', '产品'),
    [
      q('What does the product have to do, and where is it used?', '产品要做什么，用在哪里？'),
      q('Which size and weight limits apply?', '尺寸和重量有什么限制？'),
      q('What must a prototype show before the batch is ordered?', '样品要证明什么，才下批量单？'),
    ],
  ],
  [
    q('Parts', '零件'),
    [
      q('Which material for each part?', '每个零件用什么材料？'),
      q('Which finish and color, and against which reference?', '表面和颜色怎么做，以什么为准？'),
      q('Which dimensions are critical, and how are they measured?', '哪些尺寸是关键的，怎么量？'),
      q('Which bought parts are fixed, and which may be replaced?', '哪些外购件不能换，哪些可以换？'),
    ],
  ],
  [
    q('Order', '订单'),
    [
      q('How many products, in how many batches?', '一共多少套，分几批？'),
      q('Which date must the goods arrive, and where?', '货要在哪天到，到哪里？'),
      q('Who pays freight, duty and tax?', '运费、关税和税由谁付？'),
      q('Which payment steps, and what releases each one?', '分几次付款，每次凭什么付？'),
    ],
  ],
  [
    q('Acceptance', '验收'),
    [
      q('Which tests or certificates does the market require?', '目标市场要求哪些测试或证书？'),
      q('What is checked before shipment, on how many pieces?', '出货前检查什么，抽查几件？'),
      q('What happens when a part fails the check?', '检查不合格怎么办？'),
    ],
  ],
];

const n = (k, t, o = {}, kids = []) => ({ k, t, ...o, kids });
export const EXAMPLE = {
  en: {
    name: 'Sensor housing, invented example',
    items: [
      {
        g: 'Parts',
        q: 'Which finish on the housing?',
        a: 'Powder coat, matt black, masked around the ground screw',
        st: 'done',
        ref: 'Drawing A, note 4',
        date: '2027-01-14',
        kids: [
          n(
            'i',
            'Powder coat',
            { m: 'sel', who: 'Buyer', when: '2027-01-12, call', x: 'It lives in a workshop, so it has to take knocks. Black, not shiny.' },
            [
              n('p', 'Hides small marks from bending', { who: 'Factory', when: '2027-01-12, call' }),
              n('c', 'The coat is an insulator, the ground screw needs bare metal', { who: 'Engineer', when: '2027-01-13, e-mail' }, [
                n('i', 'Mask a 12 mm circle around the screw', { m: 'sel', who: 'Factory', when: '2027-01-14, e-mail' }),
              ]),
            ],
          ),
          n('i', 'Bare stainless steel', { m: 'no', who: 'Engineer', when: '2027-01-12, call' }, [
            n('c', 'Shows fingerprints', { who: 'Buyer', when: '2027-01-12, call' }),
          ]),
        ],
      },
      {
        g: 'Parts',
        q: 'Which dimensions are critical?',
        a: 'The four sensor holes, ±0.1 mm to each other',
        st: 'said',
        date: '2027-01-13',
        kids: [
          n(
            'i',
            'Only the four sensor holes',
            {
              who: 'Engineer',
              when: '2027-01-13, e-mail',
              x: 'The four holes have to line up with the board. Nothing else really matters.',
            },
            [n('q', 'How does the factory measure them after coating?', { who: 'Buyer', when: '2027-01-13, e-mail' })],
          ),
        ],
      },
      {
        g: 'Order',
        q: 'How many in the first batch?',
        a: '',
        st: 'open',
        kids: [
          n('i', '20, then 80', { who: 'Buyer', when: '2027-01-12, call' }, [
            n('p', 'A fault in the first 20 costs less'),
            n('c', 'Setup is paid twice'),
          ]),
          n('i', '100 at once', { who: 'Factory', when: '2027-01-12, call' }, [n('p', 'Lower price for each')]),
        ],
      },
      { g: 'Order', q: 'Who pays the duty?', a: 'Decided when the freight offer is in', st: 'hold', kids: [] },
    ],
  },
  zh: {
    name: '传感器外壳，虚构的例子',
    items: [
      {
        g: '零件',
        q: '外壳表面怎么处理？',
        a: '喷粉，哑光黑，接地螺丝周围遮住不喷',
        st: 'done',
        ref: '图纸 A，注 4',
        date: '2027-01-14',
        kids: [
          n('i', '喷粉', { m: 'sel', who: '买家', when: '2027-01-12，电话', x: '是放在车间里用的，要经得起磕碰。黑的，不要亮。' }, [
            n('p', '折弯留下的小痕迹看不出来', { who: '工厂', when: '2027-01-12，电话' }),
            n('c', '粉层不导电，接地螺丝要露出金属', { who: '工程师', when: '2027-01-13，邮件' }, [
              n('i', '螺丝周围遮一圈 12 毫米', { m: 'sel', who: '工厂', when: '2027-01-14，邮件' }),
            ]),
          ]),
          n('i', '不锈钢不处理', { m: 'no', who: '工程师', when: '2027-01-12，电话' }, [
            n('c', '容易留指纹', { who: '买家', when: '2027-01-12，电话' }),
          ]),
        ],
      },
      {
        g: '零件',
        q: '哪些尺寸是关键的？',
        a: '四个传感器孔，相互 ±0.1 毫米',
        st: 'said',
        date: '2027-01-13',
        kids: [
          n('i', '只有四个传感器孔', { who: '工程师', when: '2027-01-13，邮件', x: '四个孔要和板子对上，别的其实都无所谓。' }, [
            n('q', '喷完粉以后工厂怎么量？', { who: '买家', when: '2027-01-13，邮件' }),
          ]),
        ],
      },
      {
        g: '订单',
        q: '第一批做多少？',
        a: '',
        st: 'open',
        kids: [
          n('i', '先 20，再 80', { who: '买家', when: '2027-01-12，电话' }, [n('p', '前 20 套出了问题，损失小'), n('c', '开机费要付两次')]),
          n('i', '一次做 100', { who: '工厂', when: '2027-01-12，电话' }, [n('p', '单价更低')]),
        ],
      },
      { g: '订单', q: '关税谁付？', a: '等运费报价来了再定', st: 'hold', kids: [] },
    ],
  },
};
