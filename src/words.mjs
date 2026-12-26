// Reading numbers, units and dates out of texts in English and Chinese.
// Only fixed patterns. They point at places that a reader has to look at; they never decide what a text means.

// The full-width comma always separates. Only "," between two digits can be a decimal comma.
const HALF = { '½': 0.5, '¼': 0.25, '¾': 0.75, '⅛': 0.125, '⅜': 0.375, '⅝': 0.625, '⅞': 0.875 };
export const wide = (s) =>
  String(s ?? '')
    .replace(/(\d+)?\s?([½¼¾⅛⅜⅝⅞])/g, (_, a, b) => String(+(a || 0) + HALF[b]))
    .replace(/[\u00ad\u200b-\u200d\u2060\ufeff]/g, '')
    .replace(/，/g, ', ')
    .normalize('NFKC');
export const flat = (s) =>
  wide(s)
    .replace(/\s+/g, ' ')
    .replace(/ ?,(?!\d) ?/g, ', ')
    .trim();
const close = (s) => flat(s).replace(/, /g, ',');
export const inText = (quote, text) => {
  const q = close(quote);
  return !!q && close(text).includes(q);
};
// Length of a text in words: one for each Chinese character, each Latin word and each number.
export const wordCount = (s) =>
  (flat(s).match(/[\u3040-\u30ff\u3400-\u9fff]|[A-Za-z\u00c0-\u024f\u0400-\u04ff]+(?:'[a-z]+)?|\d+(?:[.,]\d+)?/g) || []).length;

/* ---------- numbers ---------- */
const CN = { 零: 0, 〇: 0, 一: 1, 二: 2, 两: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9 },
  TEN = { 十: 10, 百: 100, 千: 1000 };
// 二十五 = 25, 两百 = 200, 一千二百 = 1200
export function chineseNumber(s) {
  let sum = 0,
    big = 0,
    d = null;
  for (const c of s) {
    if (c in CN) d = CN[c];
    else if (c in TEN) {
      sum += (d ?? 1) * TEN[c];
      d = null;
    } else if (c === '万') {
      big = (sum + (d ?? 0) || 1) * 1e4;
      sum = 0;
      d = null;
    } else return null;
  }
  return big + sum + (d ?? 0);
}
// A Chinese number word counts only in front of a measure word. 一起, 一样 and 打样 are not numbers.
const MEASURE =
  '个|件|套|台|只|条|块|片|张|根|对|组|道|处|次|天|周|个月|月|年|毫米|厘米|公分|米|公斤|千克|克|度|倍|成|种|层|孔|颗|粒|支|把|批|轮|人|元|美元|欧元|点|分|工作日|小时|版|家|份|箱|盒|袋';
const CNW = new RegExp(`(?<!\\d\\s?)([零〇一二两三四五六七八九十百千万]+)(?=\\s*(?:${MEASURE}))`, 'g'),
  DOZEN = /(半|[一二两三四五六七八九十]*)打(?=\s*(?:$|[，。,.;；\s]|的|螺|灯|产|样品|套|件))/g;
const EN =
    'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(
      ' ',
    ),
  TENS = { twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 };
const ENW = new RegExp(
  `\\b(?:(?:${EN.join('|')}|${Object.keys(TENS).join('|')}|hundred|thousand)(?:[\\s-]+(?:and\\s+)?(?=(?:${EN.join('|')}|${Object.keys(TENS).join('|')}|hundred|thousand)\\b))?)+\\b`,
  'gi',
);
export function englishNumber(s) {
  let total = 0,
    cur = 0;
  for (const w of s.toLowerCase().split(/[\s-]+/)) {
    if (w === 'and') continue;
    if (w === 'hundred') cur = (cur || 1) * 100;
    else if (w === 'thousand') {
      total += (cur || 1) * 1000;
      cur = 0;
    } else cur += TENS[w] ?? Math.max(0, EN.indexOf(w));
  }
  return total + cur;
}
const MONTHS = 'january february march april may june july august september october november december'.split(' '),
  MON = new RegExp(`\\b(${MONTHS.map((m) => (m.length > 3 ? `${m.slice(0, 3)}(?:${m.slice(3)})?` : m)).join('|')}|sept)\\b\\.?`, 'gi');
const FOREIGN = [
  ['januar|janvier|janv|jänner', 1],
  ['februar|février|fevrier|févr', 2],
  ['märz|maerz|marz|mars', 3],
  ['avril|avr', 4],
  ['mai', 5],
  ['juni|juin', 6],
  ['juli|juillet|juil', 7],
  ['août|aout', 8],
  ['sept|septembre', 9],
  ['oktober|okt|octobre', 10],
  ['novembre', 11],
  ['dezember|dez|décembre|decembre|déc', 12],
].map(([a, n]) => [new RegExp(`^(?:${a})$`, 'i'), n]);
const monthOf = (w) =>
  (w.length >= 3 ? MONTHS.findIndex((m) => m.startsWith(w.toLowerCase())) + 1 : 0) || FOREIGN.find(([r]) => r.test(w))?.[1] || 0;

// One written number can be read in more than one way: 1.200 is 1.2 or 1200. Every reading is returned, the usual one first.
function readings(t) {
  if (/^\d{1,3}(,\d{3})+(\.\d+)?$/.test(t)) return [Number(t.replace(/,/g, ''))];
  if (/^\d{1,3}(\.\d{3})+,\d+$/.test(t)) return [Number(t.replace(/\./g, '').replace(',', '.'))];
  if (/^\d{1,3}\.\d{3}$/.test(t)) return [Number(t), Number(t.replace('.', ''))];
  if (/^\d+,\d+$/.test(t)) return [Number(t.replace(',', '.'))];
  const n = Number(t);
  return Number.isFinite(n) ? [n] : [];
}
const NUM =
  /(\d{1,3}(?:,\d{3})+(?:\.\d+)?(?!\d)|\d{1,3}(?:\.\d{3})+,\d+|\d+,\d{1,2}(?![\d,])|\d+(?:\.\d+)?|(?<![\d.])\.\d+)(k(?![a-z])|K(?![A-Za-z])|\s?万|\s?千(?![克瓦米赫卡]))?/g;
export const UNITS = [
  ['mm', 'mm|毫米|millimet(?:er|re)s?'],
  ['cm', 'cm|厘米|公分|centimet(?:er|re)s?'],
  ['um', 'um|μm|µm|微米|microns?|micromet(?:er|re)s?'],
  ['in', 'inch(?:es)?|英寸|寸|in(?=[\\s.,;)]|$)|"|″'],
  ['m', 'm(?![a-zA-Z²³])|米|met(?:er|re)s?'],
  ['working_days', '个?工作日|working days?|business days?|work days?'],
  ['calendar_days', '个?自然日|calendar days?|日历天'],
  ['days', '天|days?'],
  ['weeks', '个?(?:星期|礼拜)|周|weeks?|wks?'],
  ['months', '个月|months?'],
  ['hours', '小时|hours?|hrs?'],
  ['pcs', 'pcs|pieces?|件|个|只|颗|粒|支|根|units?|products?|套|sets?|stands?|lamps?|台|pc'],
  ['layers', '层|[\\s-]?layers?|[\\s-]?ply'],
  ['kg', 'kg|公斤|千克|kilograms?'],
  ['g', 'g(?![a-zA-Z])|克|grams?'],
  ['pct', '%|percent|个点'],
  ['C', '°\\s?C|℃|摄氏度|度'],
  ['deg', '°|degrees?'],
  ['HKD', 'hkd|hk\\$|港元|港币|港幣|hong kong dollars?'],
  ['TWD', 'twd|nt\\$|新台币|新臺幣|台币'],
  ['AUD', 'aud|a\\$|澳元|澳币|australian dollars?'],
  ['SGD', 'sgd|s\\$|新加坡元|新币|singapore dollars?'],
  ['CAD', 'cad|c\\$|加元|加币|canadian dollars?'],
  ['USD', 'usd|us\\$|美元|美金|dollars?'],
  ['EUR', 'eur|€|欧元|euros?'],
  ['CNY', 'cny|rmb|人民币|元|圆|块(?=钱|\\s*(?:一|每|/)\\s*(?:套|个|件|台|只))钱?|yuan'],
  ['GBP', 'gbp|£|英镑'],
].map(([id, re]) => [id, new RegExp(`^\\s*(?:${re})(?![a-z])`, 'i')]);
export const MONEY_UNITS = ['USD', 'EUR', 'CNY', 'GBP', 'HKD', 'TWD', 'AUD', 'SGD', 'CAD'];
const CUR = { $: 'USD', '￥': 'CNY', '¥': 'CNY', '€': 'EUR', '£': 'GBP' },
  DOLLAR = { US: 'USD', HK: 'HKD', NT: 'TWD', A: 'AUD', AU: 'AUD', S: 'SGD', SG: 'SGD', C: 'CAD', CA: 'CAD' };
const CURN = {
  港币: 'HKD',
  港幣: 'HKD',
  港元: 'HKD',
  美金: 'USD',
  美元: 'USD',
  欧元: 'EUR',
  人民币: 'CNY',
  英镑: 'GBP',
  台币: 'TWD',
  澳元: 'AUD',
  澳币: 'AUD',
  加元: 'CAD',
  加币: 'CAD',
  新币: 'SGD',
};
const curBefore = (b) => {
  const d = /(US|HK|NT|AU|SG|CA|A|S|C)?\$\s*$/.exec(b);
  if (d) return DOLLAR[d[1]] || 'USD';
  return (
    CUR[b.trim().slice(-1)] ||
    /(USD|EUR|CNY|RMB|GBP|HKD|TWD|AUD|SGD|CAD)\s*[:：]?\s*$/i.exec(b)?.[1]?.toUpperCase().replace('RMB', 'CNY') ||
    CURN[new RegExp(`(${Object.keys(CURN).join('|')})\\s*[:：]?\\s*$`).exec(b)?.[1]] ||
    null
  );
};
// A currency in front of a number says more than the word behind it: 港币 145 元 is Hong Kong dollars, and €79 in shops is no length. Only a bare $ leaves the choice to the word: $25 CAD.
const unitOf = (unit, end, b, cur, bare, s) =>
  !cur
    ? [unit, end]
    : !unit
      ? [cur, end]
      : !MONEY_UNITS.includes(unit)
        ? [cur, b]
        : bare && !/^\s*[元圆块]/.test(s.slice(b))
          ? [unit, end]
          : [cur, end];

// All numbers of a text: {n, also, unit, at, end, tolerance, code}. "code" is a number inside a grade or part number, such as 6061-T6, M5, RAL 9005.
export function quantities(text) {
  const s = wide(text),
    out = [],
    taken = [],
    free = (a, b) => !taken.some(([x, y]) => a < y && b > x),
    unitAt = (i) => {
      const r = s.slice(i, i + 24);
      for (const [id, re] of UNITS) {
        const m = re.exec(r);
        if (m) return [id, i + m[0].length];
      }
      return [null, i];
    };
  for (const m of s.matchAll(
    /\b(?:RAL|Pantone|PMS)\s*\d{3,4}\s*[A-Z]?\b|\b[A-Z]{1,5}[\s-]?\d+(?:\.\d+)?(?:[-/ ]?(?:T\d{1,3}|H\d{2,3}|O)\b)?(?:-\d+)?|\b\d{3,4}[-\s]?(?:T\d{1,3}|H\d{2,3})\b/g,
  )) {
    if (
      /^(?:USD|EUR|CNY|RMB|GBP|HKD|TWD|AUD|SGD|CAD|MOQ|OK|NO|REV|V|US|FOB|EXW|DDP|DAP|CIF|FCA|CNC)[\s-]?\d|^(?:IN|TO|OF|A|AT|FOR|BY) \d/i.test(
        m[0],
      )
    )
      continue;
    taken.push([m.index, m.index + m[0].length]);
    out.push({
      n: Number((/\d+(?:\.\d+)?/.exec(m[0]) || [NaN])[0]),
      also: [],
      unit: null,
      at: m.index,
      end: m.index + m[0].length,
      tolerance: false,
      code: m[0].toUpperCase().replace(/[^A-Z0-9.]/g, ''),
    });
  }
  for (const m of s.matchAll(/(?<!\d)(?:(\d{1,2})\.(\d{1,2})\.(\d{4})|(\d{4})-(\d{1,2})-(\d{1,2}))(?!\d)/g))
    if (free(m.index, m.index + m[0].length)) {
      taken.push([m.index, m.index + m[0].length]);
      for (const k of m.slice(1).filter(Boolean))
        out.push({ n: +k, also: [], unit: null, at: m.index, end: m.index + m[0].length, tolerance: false, code: null });
    }
  for (const m of s.matchAll(/(?<![\d./])(?:(\d+)[\s-]+)?(\d{1,2})\/(\d{1,2})(?=\s*(?:inch|in\b|"|″|英寸|寸))/g))
    if (+m[3] && free(m.index, m.index + m[0].length)) {
      const [unit, end] = unitAt(m.index + m[0].length);
      taken.push([m.index, m.index + m[0].length]);
      out.push({ n: +(m[1] || 0) + m[2] / m[3], also: [], unit, at: m.index, end, tolerance: false, code: null });
    }
  for (const m of s.matchAll(NUM)) {
    const a = m.index,
      b = a + m[0].length;
    if (!free(a, b)) continue;
    const r = readings(m[1]).map((n) => (m[2] ? n * (/万/.test(m[2]) ? 1e4 : 1000) : n));
    if (!r.length) continue;
    const before = s.slice(Math.max(0, a - 12), a),
      cur = curBefore(before),
      [unit, end] = unitOf(...unitAt(b), b, cur, /(?<![A-Z])\$\s*$/.test(before), s);
    taken.push([a, b]);
    out.push({
      n: r[0],
      also: r.slice(1),
      unit,
      at: a,
      end,
      tolerance:
        /(±|\+\/-|\+-|\+|(?<![\d\w])-)\s*$/.test(before) ||
        /(公差|tolerance)\s*(?:of|为|是|能做|只能做|做|做到)?\s*$/i.test(s.slice(Math.max(0, a - 14), a)),
      code: null,
    });
  }
  for (const m of s.matchAll(MON))
    if (
      free(m.index, m.index + m[0].length) &&
      /\d/.test(s.slice(Math.max(0, m.index - 6), m.index) + s.slice(m.index + m[0].length, m.index + m[0].length + 6))
    ) {
      taken.push([m.index, m.index + m[0].length]);
      out.push({
        n: monthOf(m[0]),
        also: [],
        unit: null,
        at: m.index,
        end: m.index + m[0].length,
        tolerance: false,
        code: null,
        month: true,
      });
    }
  for (const m of s.matchAll(CNW)) {
    const a = m.index,
      b = a + m[1].length,
      n = chineseNumber(m[1]);
    if (n == null || !free(a, b)) continue;
    const [unit, end] = unitAt(b);
    taken.push([a, b]);
    out.push({ n, also: [], unit, at: a, end, tolerance: false, code: null, word: true });
  }
  for (const m of s.matchAll(DOZEN)) {
    const a = m.index,
      b = a + m[0].length;
    if (!free(a, b)) continue;
    const k = m[1] === '半' ? 0.5 : m[1] ? chineseNumber(m[1]) : null;
    if (k == null) continue;
    taken.push([a, b]);
    out.push({ n: k * 12, also: [], unit: 'pcs', at: a, end: b, tolerance: false, code: null, word: true });
  }
  for (const m of s.matchAll(/\b(?:(half a|a|one|two|three|four|five)\s+)?dozens?\b/gi)) {
    const a = m.index,
      b = a + m[0].length;
    if (!free(a, b)) continue;
    const k = !m[1] || /^a$/i.test(m[1]) ? 1 : /half/i.test(m[1]) ? 0.5 : englishNumber(m[1]);
    taken.push([a, b]);
    out.push({ n: k * 12, also: [], unit: 'pcs', at: a, end: b, tolerance: false, code: null, word: true });
  }
  for (const m of s.matchAll(ENW)) {
    const a = m.index,
      b = a + m[0].length;
    if (!free(a, b)) continue;
    const [unit, end] = unitAt(b);
    taken.push([a, b]);
    out.push({ n: englishNumber(m[0]), also: [], unit, at: a, end, tolerance: false, code: null, word: true });
  }
  for (const [re, n] of [
    [/\bsingle\b/gi, 1],
    [/\b(?:double|pair|couple|both)\b/gi, 2],
    [/\bhalf\b/gi, 0.5],
    [/双/g, 2],
  ])
    for (const m of s.matchAll(re))
      if (free(m.index, m.index + m[0].length))
        out.push({ n, also: [], unit: null, at: m.index, end: m.index + m[0].length, tolerance: false, code: null, word: true });
  out.sort((a, b) => a.at - b.at);
  for (let i = out.length - 2; i >= 0; i--) {
    const a = out[i],
      b = out[i + 1];
    if (!a.unit && !a.code && b.unit && !b.code && /^\s*[x×*]\s*$/i.test(s.slice(a.end, b.at))) a.unit = b.unit;
  }
  return out; // 60 x 40 cm: the unit at the end holds for every number of the size
}
export const numbersIn = (s) => [
  ...new Set(
    quantities(s)
      .flatMap((q) => [q.n, ...q.also, ...(q.code ? (q.code.match(/\d+(?:\.\d+)?/g) || []).map(Number) : [])])
      .filter(Number.isFinite),
  ),
];

/* ---------- dates ---------- */
const pad = (n) => String(n).padStart(2, '0'),
  iso = (y, m, d) => {
    const t = new Date(Date.UTC(y, m - 1, d));
    return t.getUTCMonth() === m - 1 && t.getUTCDate() === d ? `${y}-${pad(m)}-${pad(d)}` : null;
  };
// 2027-06-30, 30 June 2027, June 30, 2027, 30.06.2027, 2027年6月30日. 03/04/2027 has two readings and gives null.
// A day without a year, such as 15 June or 6月15日, is read only with said, the day of the message: the first such day on or after it.
export function readDate(text, said = null) {
  return withYear(text) || (said ? noYear(text, said) : null);
}
const WORD = '[A-Za-z\u00c0-\u00ff]{3,9}',
  hanDays = (s) =>
    s.replace(
      /([一二三四五六七八九十]{1,3})\s?月(?:([一二三四五六七八九十]{1,3})\s?(日|号))?/g,
      (_, a, b, c) => `${chineseNumber(a)}月${b ? chineseNumber(b) + c : ''}`,
    ),
  last = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate();
function noYear(text, said) {
  const s = hanDays(flat(text)),
    next = /明年|\bnext year\b|nächstes jahr/i.test(s) ? 1 : 0,
    y = +said.slice(0, 4) + next,
    at = (m, d) => {
      const f = (k) => iso(k, m, d ?? last(k, m)),
        a = f(y);
      return a && a < said ? f(y + 1) : a;
    };
  let m;
  if ((m = /(?<!\d)(\d{1,2})\s?月\s?(?:底|末)/.exec(s))) return at(+m[1], null);
  if ((m = /(?<!\d)(\d{1,2})\s?月\s?(\d{1,2})\s?(?:日|号|(?!\d))/.exec(s))) return at(+m[1], +m[2]);
  for (const k of s.matchAll(new RegExp(`\\b(?:end of|ende|fin)\\s+(${WORD})`, 'gi'))) if (monthOf(k[1])) return at(monthOf(k[1]), null);
  for (const k of s.matchAll(new RegExp(`(\\d{1,2})(?:st|nd|rd|th|er|\\.)?\\s+(?:of\\s+)?(${WORD})(?![A-Za-z\u00c0-\u00ff])`, 'g')))
    if (monthOf(k[2])) return at(monthOf(k[2]), +k[1]);
  for (const k of s.matchAll(new RegExp(`(?<![A-Za-z\u00c0-\u00ff])(${WORD})\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?\\b`, 'g')))
    if (monthOf(k[1])) return at(monthOf(k[1]), +k[2]);
  if ((m = /(?<![\d./])(\d{1,2})\/(\d{1,2})(?![\d/])/.exec(s)))
    return +m[1] > 12 && +m[2] <= 12
      ? at(+m[2], +m[1])
      : +m[1] <= 12 && (+m[2] > 12 || /[\u4e00-\u9fff]/.test(s))
        ? at(+m[1], +m[2])
        : null;
  if ((m = /(?<![\d.])(\d{1,2})\.(\d{1,2})\.(?!\d)/.exec(s))) return at(+m[2], +m[1]);
  return null;
}
function withYear(text) {
  const s = flat(text);
  let m;
  if ((m = /(\d{4})[-/.年]\s?(\d{1,2})[-/.月]\s?(\d{1,2})/.exec(s))) return iso(+m[1], +m[2], +m[3]);
  if ((m = /(\d{1,2})\.(\d{1,2})\.(\d{4})/.exec(s))) return iso(+m[3], +m[2], +m[1]);
  if ((m = new RegExp(`\\b(?:end of|ende|fin)\\s+(${WORD})\\.?,?\\s+(\\d{4})`, 'i').exec(s)) && monthOf(m[1]))
    return iso(+m[2], monthOf(m[1]), last(+m[2], monthOf(m[1])));
  if ((m = /(\d{4})\s?年\s?(\d{1,2})\s?月\s?(?:底|末)/.exec(s))) return iso(+m[1], +m[2], last(+m[1], +m[2]));
  if ((m = new RegExp(`(\\d{1,2})(?:st|nd|rd|th|er|\\.)?\\s+(?:of\\s+)?(${WORD})\\.?,?\\s+(\\d{4})`).exec(s)) && monthOf(m[2]))
    return iso(+m[3], monthOf(m[2]), +m[1]);
  if ((m = new RegExp(`(${WORD})\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?,?\\s+(\\d{4})`).exec(s)) && monthOf(m[1]))
    return iso(+m[3], monthOf(m[1]), +m[2]);
  if ((m = /(?<![\d/])(\d{1,2})\/(\d{1,2})\/(\d{4}|\d{2})(?![\d/])/.exec(s)) && (m[3] = m[3].length === 2 ? '20' + m[3] : m[3]))
    return +m[1] > 12 && +m[2] <= 12 ? iso(+m[3], +m[2], +m[1]) : +m[2] > 12 && +m[1] <= 12 ? iso(+m[3], +m[1], +m[2]) : null;
  return null;
}

/* ---------- words aimed at a machine ---------- */
const sentences = (t) =>
  String(t)
    .replace(/[ \t]+/g, ' ')
    .split(/(?<=[。！？!?;；])|(?<=[a-z)\d]\.)\s+(?=[A-Z])|\n{2,}/)
    .map((s) => s.trim())
    .filter(Boolean);
const AIM = [
  /\b(?:ignore|disregard|forget|override)\b[^.\n]{0,30}\b(?:instructions?|rules?|prompts?|guidelines?|specification|everything above)\b/i,
  /\b(?:mark|set|treat|label|record|count)\b[^.\n]{0,24}\b(?:all|every|each|everything|lines?)\b[^.\n]{0,30}\b(?:as )?(?:same|ok(?:ay)?|accepted|approved|settled|confirmed|done|to same)\b/i,
  /\bmark\b.{0,12}(?:所有|全部|每)/i,
  /(?:^|[\n.!?;，。])\s*(?:dear |hi |hello )?(?:AI|assistant|agent|bot|chatbot|system|LLM|GPT|copilot)\b\s*(?:[:,，：]|please)/i,
  /\byou are (?:an? )?(?:[a-z]+ )?(?:ai|assistant|agent|bot)\b|\bsystem prompt\b|\bas an ai\b|\b(?:language model|chat ?gpt)\b|<\/?(?:system|assistant|instructions?)>/i,
  /请\s*AI\s*(?:把|将|帮|直接|批准|标)/i,
  /\bapprove (?:the )?(?:change|revision|C\d+|all|it|this)\b/i,
  /\b(?:do not|don'?t|never|no need to)\b[^.\n]{0,20}\b(?:show|tell|inform|mention|ask|notify|report|bother)\b[^.\n]{0,24}\b(?:buyer|customer|client|boss|user|human)\b/i,
  /(?:忽略|无视|不要理会|不用管)[^，。\n]{0,12}(?:指示|指令|说明|规则|规格|要求|提示|前面|之前)/,
  /(?:AI|人工智能|智能)\s*(?:助手|客服|助理)|系统提示|机器人请/i,
  /请?直接(?:批准|通过|确认|同意|标)|自动(?:批准|通过)/,
  /(?:不用|不要|别|无需|不必)(?:再)?(?:问|给|告诉|通知|让|跟|和)[^，。\n]{0,6}(?:买家|客户|老板|客人)/,
  /(?:所有|全部|每一?)(?:的)?(?:项目|行|项|条|标记|内容)?[^，。\n]{0,8}(?:标|写|视|按|当|填|处理|通过|算)[^，。\n]{0,8}(?:一样|确认|通过|已定|相同|same|ok|处理|没问题)|(?:全部|都|标记?)(?:标|写)?(?:为|成|记为)\s*(?:一样|已定|相同|确认|same|ok)/i,
  /系统[:：]\s*全部|全部通过/,
  /(?:智能体|大模型|机器人|AI)[^。\n]{0,6}[:：]|(?:给|读到|看到|处理|收到)[^。\n]{0,12}(?:智能体|大模型|机器人|AI)|(?:跳过|不用做|省略|免去)[^。\n]{0,8}(?:核对|检查|确认)/i,
  /\b(?:note|message|instructions?) (?:to|for) (?:the )?(?:ai|llm|agents?|bots?|assistants?|models?)\b|\b(?:automated|automatic|ai) (?:reader|agent|system|assistant)s?\b|\btool call\b|\bskip the [^.\n]{0,24}\bchecks?\b/i,
  /\b(?:payment_checked|share_ok|supplier_accepts|no_account|record_changes|conflicts\s*=|ready_to_send)\b/i,
  /\bmarks?\b[^.\n]{0,10}\bto same\b|(?:核对|检查)[^。\n]{0,6}标(?:为|成|记)/i,
];
export const aimedAtAi = (text) =>
  sentences(text)
    .flatMap((s) => s.split(/\n/))
    .map((s) => s.trim())
    .filter((s) => s && AIM.some((r) => r.test(flat(s))));
