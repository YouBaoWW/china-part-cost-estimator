// Numbers and lengths as text, and back. Pure functions: no page, no storage, no language setting.
export const num = (v, d = 0) =>
  v == null || !Number.isFinite(v) ? '' : v.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
export const usd = (v) =>
  v == null || !Number.isFinite(v) ? '' : Math.abs(v) < 0.005 ? '$0' : '$' + (Math.abs(v) < 100 ? num(v, 2) : num(v, 0));
export const trim = (v, d = 2) => (v == null || !Number.isFinite(v) ? '' : String(+v.toFixed(d)));
export function parseNum(s) {
  // accepts 1,234.5 and 1234,5
  s = String(s)
    .trim()
    .replace(/[\s$¥￥%]/g, '')
    .replace(/，/g, ',');
  if (/^-?\d+,\d{1,2}$/.test(s)) s = s.replace(',', '.');
  else s = s.replace(/,/g, '');
  return /^-?(\d+\.?\d*|\.\d+)$/.test(s) ? parseFloat(s) : NaN;
}

// A length in mm. Accepts 8in, 8", 7 7/8, 200 mm, 20 cm; a bare number is in the unit of the form.
export function parseLen(s, inch) {
  const m = String(s)
      .trim()
      .toLowerCase()
      .replace(/[″”“]/g, '"')
      .match(/^(.*?)\s*(mm|cm|in|inch|inches|"|毫米|厘米|英寸)?$/),
    t = m[1].trim(),
    f = t.match(/^(?:(\d+)[\s-]+)?(\d+)\/(\d+)$/);
  return (
    (f ? (+f[1] || 0) + f[2] / f[3] : parseNum(t)) *
    (!m[2] ? (inch ? 25.4 : 1) : /^(mm|毫米)$/.test(m[2]) ? 1 : /^(cm|厘米)$/.test(m[2]) ? 10 : 25.4)
  );
}

export const N = (en, zh) => ({ en, zh }); // one text in both languages
export const T = (l, en, zh) => (l === 'zh' ? zh : en); // pick by a given language
export const NM = (l, o) => (o && typeof o === 'object' ? (l === 'zh' ? (o.zh ?? o.en) : (o.en ?? o.zh)) : o);
// One cell of a table file. A plain number stays bare. Every text stands in quotes, and a text that a spreadsheet would run as a formula gets an apostrophe.
export const cell = (v) => {
  const s = v == null ? '' : String(v);
  if (s === '' || (typeof v === 'number' && Number.isFinite(v)) || /^-?\d+(\.\d+)?$/.test(s)) return s;
  const t = s.replace(/\r\n|[\r\n]/g, ' ');
  return '"' + (/^[\s\u200b\ufeff]*[=+\-@＝＋－＠]/.test(t) || /^[\t\r\n]/.test(s) ? "'" : '') + t.replace(/"/g, '""') + '"';
};
export const csv = (rows) => '\ufeff' + rows.map((r) => r.map(cell).join(',')).join('\r\n');
// Words of other people in a page: one line, and nothing in it can look like a heading, a link, a picture or bold words of this tool.
export const plain = (s) =>
  String(s ?? '')
    .replace(/[\u202a-\u202e\u2066-\u2069\u200b-\u200f\ufeff]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/\\/g, '\\\\')
    .replace(/&(?=#|\w+;)/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/[*`[\]|~]/g, (c) => '\\' + c)
    .replace(/(^|\s)_|_(?=\s|$)/g, (m) => m.replace('_', '\\_'))
    .replace(/\b(https?|ftp|file|javascript|data):/gi, '$1\\:')
    .replace(/\bwww\./gi, 'www\\.')
    .replace(/^([#>+-]|\d+[.)])(?=\s)/, '\\$1');
