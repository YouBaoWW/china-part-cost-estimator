// Open points, the request text and the check of one received quote. Pure functions: the language is always an argument.
import { MATERIALS, PROCESSES, FINISHES, DESTS } from './cost-rates.mjs';
import { orderCost, finishesOf } from './cost-model.mjs';
import { ship } from './cost-ship.mjs';
import { num, trim, T, NM } from './text.mjs';

const strict = (p) => p.tol && p.tol !== 'standard';
export const partName = (p, l) => NM(l, p.auto) || p.name;

// What is still open before a factory can quote.
// code and part let a project record drop what it already states.
export function gapList(st) {
  const o = [];
  if (st.undecided?.length)
    o.push({
      code: 'order',
      part: null,
      en: `Not decided, the request holds placeholders: ${st.undecided.map((x) => x.en).join(', ')}`,
      zh: `还没定，询价里是暂填的：${st.undecided.map((x) => x.zh).join('、')}`,
    });
  const one = (code, p, f) => {
    const both = f('en'),
      zh = f('zh');
    o.push({ code, part: p, en: both[0], zh: zh[1] });
  };
  // Assembly with minutes is priced by its time.
  for (const i of st.items)
    if (!(i.unit > 0) && !(i.kind === 'assembly' && i.minutes > 0))
      one('item_price', i.id ?? null, (l) => [`${NM(l, i.name)}: no price yet`, `${NM(l, i.name)}：还没有价格`]);
  for (const p of st.parts) {
    const at = (code, f) =>
      one(code, p.id, (l) => {
        const n = partName(p, l);
        return f(n);
      });
    if (p.src.type === 'typed') at('drawing', (n) => [`${n}: drawing or CAD file`, `${n}：图纸或 CAD 文件`]);
    if (!p.ok) {
      at('outline', (n) => [`${n}: the outline is not closed. A corrected file is needed.`, `${n}：轮廓没闭合，需要改好的文件。`]);
      continue;
    }
    if (p.asks.material) at('material', (n) => [`${n}: material not decided`, `${n}：材料没定`]);
    if (p.asks.t) at('thickness', (n) => [`${n}: thickness not decided`, `${n}：板厚没定`]);
    if (p.src.type === 'dxf' && p.process === 'sheet' && (p.bends ?? p.geo.sheet.bends.length))
      at('bend_drawing', (n) => [`${n}: drawing with the bend directions and angles`, `${n}：标明折弯方向和角度的图纸`]);
    if ((p.issues || []).some((i) => i.code === 'open-cutout'))
      at('cutout', (n) => [`${n}: a cutout that is not closed in the file`, `${n}：文件里有开口没闭合`]);
    if (p.src.guessed) at('drawing_unit', (n) => [`${n}: unit of the drawing`, `${n}：图纸单位`]);
    if (p.src.closeGaps) at('outline_gap', (n) => [`${n}: gap in the outline to correct in the file`, `${n}：轮廓缺口要在原文件里改好`]);
    if (p.finish === 'powder') at('color', (n) => [`${n}: powder coat color (RAL) and gloss`, `${n}：喷粉颜色（RAL 色号）和光泽`]);
    if (p.finish === 'anodC') at('color', (n) => [`${n}: anodize color`, `${n}：阳极氧化颜色`]);
    if (p.taps) at('thread', (n) => [`${n}: thread size of ${p.taps} tapped holes`, `${n}：${p.taps} 个攻丝孔的规格`]);
    if (p.pems) at('insert', (n) => [`${n}: type of pressed hardware`, `${n}：压铆件型号`]);
    if (strict(p))
      at('tolerance_drawing', (n) => [
        `${n}: drawing that marks the dimensions with ±${p.tol} mm`,
        `${n}：标出哪些尺寸要 ±${p.tol} mm 的图纸`,
      ]);
  }
  one('cosmetic_faces', null, () => ['Parts and surfaces that must look clean', '哪些面是外观面']);
  one('inspection', null, () => ['How the batch is checked, and the reject limit', '批量怎么检验，不良率上限']);
  return o;
}
export const gaps = (st, l) => gapList(st).map((x) => x[l === 'zh' ? 'zh' : 'en']);

export function partLine(p, l) {
  const g = p.geo,
    s = g.sheet,
    a = [NM(l, PROCESSES[p.process]), NM(l, MATERIALS[p.material].n) + (p.asks.material ? T(l, ' (to be confirmed)', '（待确认）') : '')],
    pl = (n, en, zh) => (l === 'zh' ? `${n} ${zh}` : `${n} ${en}${n === 1 ? '' : 's'}`);
  if (p.process === 'sheet' || p.process === 'laser') {
    a.push(trim(p.t, 2) + ' mm' + (p.asks.t ? T(l, ' (to be confirmed)', '（待确认）') : ''));
    const b = p.process === 'laser' ? 0 : (p.bends ?? s.bends.length);
    a.push(T(l, 'flat size ', '展开 ') + `${trim(s.blank[0], 1)} × ${trim(s.blank[1], 1)} mm`);
    if (b) a.push(pl(b, 'bend', '道折弯'));
    if (s.inners.length > s.holes) a.push(pl(s.inners.length - s.holes, 'cutout', '个异形开口'));
  } else a.push(g.size.map((v) => trim(v, 1)).join(' × ') + ' mm');
  const nh = p.process === 'sheet' || p.process === 'laser' ? s.holes : p.process === 'print' ? 0 : g.solid?.holes.length || 0,
    inHoles = p.taps > 0 && p.taps <= nh;
  if (nh)
    a.push(
      pl(nh, 'hole', '个孔') +
        (inHoles ? T(l, `, ${p.taps === nh ? 'all' : p.taps + ' of them'} tapped`, `（其中 ${p.taps} 个攻丝）`) : ''),
    );
  if (p.taps && !inHoles) a.push(pl(p.taps, 'tapped hole', '个攻丝孔'));
  if (p.sinks) a.push(pl(p.sinks, 'countersink', '个沉孔'));
  if (p.pems) a.push(pl(p.pems, 'pressed insert', '个压铆件'));
  if (p.weld) a.push(T(l, `${p.weld} mm of weld`, `焊缝 ${p.weld} mm`));
  if (p.spots) a.push(pl(p.spots, 'spot weld', '个点焊'));
  if (strict(p)) a.push(T(l, `tightest tolerance ±${p.tol} mm, see drawing`, `最严公差 ±${p.tol} mm，见图纸`));
  a.push(
    p.finish === 'none'
      ? T(l, 'no surface finish', '不做表面处理')
      : finishesOf(p)
          .map((f) => NM(l, FINISHES[f].n).toLowerCase())
          .join(T(l, ', then ', '，再做')),
  );
  return a.join(T(l, ', ', '，'));
}

// The request to factories. It never holds an estimate.
export function request(st, l) {
  const q = st.qty.map((v) => num(v)),
    t = [],
    P = st.parts.filter((p) => p.ok),
    name = NM(l, st.name) || T(l, 'custom product', '定制产品'),
    file = (p) => (p.src.name ? ` (${p.src.name})` : '');
  t.push(
    T(l, `Request for quotation: ${name}, ${q.join(' / ')} sets`, `询价：${name}，${q.join(' / ')} 套`),
    '',
    T(l, 'Hello,', '您好：'),
    '',
    T(l, `Please quote the items below at ${q[0]}, ${q[1]} and ${q[2]} sets.`, `请按 ${q.join('、')} 套分别报价，内容如下。`),
    '',
  );
  P.forEach((p, i) =>
    t.push(`${i + 1}. ${partName(p, l)}${file(p)}, ${T(l, `${p.per} per set`, `每套 ${p.per} 件`)}`, `   ${partLine(p, l)}`),
  );
  st.items.forEach((it, i) => t.push(`${P.length + i + 1}. ${NM(l, it.name)}, ${T(l, `${it.per} per set`, `每套 ${it.per}`)}`));
  t.push(
    '',
    T(l, 'Please list these separately:', '请分开列出：'),
    ...(l === 'zh'
      ? [
          '每种零件的单价，和一次性的开机、编程、治具费',
          '贸易条款（EXW、FOB 或 DDP），价格是否含增值税',
          '表面处理和包装',
          '打样交期和批量交期',
          '付款方式',
          `到${st.dest ? NM(l, DESTS[st.dest].n) : '目的地'}的运费，以及谁做进口商、谁付关税`,
        ]
      : [
          'Unit price of each part, and one-time setup, programming and fixture cost',
          'Trade term (EXW, FOB or DDP), and if the price includes Chinese VAT',
          'Finish and packing',
          'Lead time for the prototype and for the batch',
          'Payment terms',
          `Freight to ${!st.dest || st.dest === 'XX' ? 'the destination' : (st.dest === 'US' || st.dest === 'GB' || st.dest === 'NL' ? 'the ' : '') + DESTS[st.dest].n.en}, who acts as importer, and who pays the duty`,
        ]
    ).map((x) => '- ' + x),
  );
  t.push(
    '',
    T(
      l,
      'Please also tell us what in the design raises the price, and what you would change.',
      '也请说明设计里哪些地方抬高了价格，您建议怎么改。',
    ),
    '',
    T(l, 'Still open on our side:', '我们这边还没定的：'),
    ...gaps(st, l).map((x) => '- ' + x),
    '',
    T(l, 'Thank you.', '谢谢。'),
  );
  return t.join('\n');
}

// Names typed in Chinese are not translated. The caller says so when the request is in English.
export const untranslated = (st) => [
  ...new Set(
    [st.name, ...st.parts.map((p) => p.auto || p.name), ...st.items.map((i) => i.name)].filter(
      (x) => typeof x === 'string' && /[\u3400-\u9fff]/.test(x),
    ),
  ),
];

// One received price for one product against an estimate result { mid, lo, hi } in CNY.
export function compareQuote(quoteUSD, est, n, fx) {
  const e = est.mid.total / fx / n,
    lo = Math.max(0, est.lo) / fx / n,
    hi = est.hi / fx / n;
  return {
    estimate: e,
    low: lo,
    high: hi,
    percent: Math.round((quoteUSD / e - 1) * 100),
    place: quoteUSD < lo ? 'below' : quoteUSD > hi ? 'above' : 'inside',
  };
}

// The freight mode that is at least 5% cheaper than the chosen one, if any: [mode, price for one product].
export function cheaperMode(s, q, rate) {
  if (s.mode === 'none' || s.freightOwn != null) return null;
  const t = (m) => orderCost({ ...s, mode: m }, q, rate, ship).total;
  const best = ['courier', 'air', 'sea']
    .filter((m) => m !== s.mode)
    .map((m) => [m, t(m) / q])
    .sort((a, b) => a[1] - b[1])[0];
  return best[1] * q < t(s.mode) * 0.95 ? best : null;
}
