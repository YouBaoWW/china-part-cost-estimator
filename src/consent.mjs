// Does a decision that stands in the project record have the words of the buyer behind it? plan_schedule asks this about the accepted prototype.
// The program checks facts only: who wrote the words, on which day, and which change or line they name.
import { N } from './text.mjs';
import { flat, inText, wordCount } from './words.mjs';

const roleOf = (P, pid) => P.parties.find((p) => p.id === pid)?.role || null;
export const isBuyer = (P, sid) => {
  const s = P.sources.find((x) => x.id === sid);
  return !!s && s.kind === 'buyer_message' && !!(s.text || '').trim() && roleOf(P, s.party) === 'buyer';
};
const why = (P, s) =>
  !s
    ? N('it is not in the record', '记录里没有这条消息')
    : s.kind !== 'buyer_message'
      ? N('it is not a message of the buyer', '这不是买家的消息')
      : !(s.text || '').trim()
        ? N('it holds no text', '这条消息没有存原文')
        : N(
            `its party "${s.party ?? ''}" is ${roleOf(P, s.party) ? 'recorded as ' + roleOf(P, s.party) : 'not in the list of parties'}, not as buyer`,
            `发消息的“${s.party ?? ''}”在记录里${roleOf(P, s.party) ? `是 ${roleOf(P, s.party)}` : '没有登记'}，不是买家`,
          );
// Words that stand in a message of a supplier are not the words of the buyer. "OK" stands in nearly every message, so a few words only give a reminder.
const trimEnds = (t) => flat(t).replace(/^[\s"'“”‘’「」.,;:!?。；：！？、]+|[\s"'“”‘’「」.,;:!?。；：！？、]+$/g, '');
// Capitals, blanks, commas, a name in front and a word of thanks change nothing. One sentence of a supplier inside a longer message only reminds: the buyer may repeat it.
const plainText = (t) =>
    trimEnds(t)
      .toLowerCase()
      .replace(/[.。](?=\s|$)/g, ' ')
      .replace(/[\s"'“”‘’「」,;:!?，；：！？、]+/g, ' ')
      .trim(),
  noName = (t) =>
    trimEnds(
      t
        .replace(/^\s*[\p{L}][\p{L} .'-]{0,30}[:：]\s*/u, '')
        .replace(/^(?:hi|hello|dear)\b[^,，\n]{0,30}[,，]\s*/i, '')
        .replace(/(?:\s|^)(?:thanks?|thank you|many thanks|谢谢|多谢)(?: a lot| you)?[\s!.。！]*$/i, ''),
    );
function fromSupplier(P, text) {
  const t = trimEnds(text),
    n = wordCount(t);
  if (!t || !n) return null;
  const M = P.sources.filter((x) => x.kind === 'supplier_message' && x.text),
    k = plainText(noName(t)),
    sure = (w) => wordCount(w) >= 6 || (wordCount(w) >= 3 && /\d/.test(w)),
    s =
      M.find((x) => inText(t, x.text)) || (k && M.find((x) => (' ' + plainText(x.text) + ' ').includes(/[a-z0-9]/.test(k) ? ` ${k} ` : k)));
  if (s) return { id: s.id, sure: sure(noName(t)) };
  for (const c of flat(text)
    .split(/(?<=[.!?。！？;；])\s*/)
    .map(noName)
    .filter(sure)) {
    const y = M.find((x) => plainText(x.text).includes(plainText(c)));
    if (y) return { id: y.id, sure: false };
  }
  return null;
}

const named = (P, text) => {
  const t = flat(text),
    at = (id) => /\d/.test(id) && new RegExp(`(^|[^A-Za-z0-9])${id.replace(/[^\w]/g, '\\$&')}(?![A-Za-z0-9])`, 'i').test(t),
    pick = (l) => l.map((x) => x.id).filter(at);
  return [
    ...new Set([
      ...pick(P.changes),
      ...pick(P.lines),
      ...pick(P.inspections),
      ...pick(P.replies),
      ...[...t.matchAll(/(?:\bchange|更改|变更)\s*#?\s*([A-Z]{1,3}\d+)\b/gi)].map((m) => m[1].toUpperCase()),
    ]),
  ];
};
// own: ids of the thing that is decided. The words may name none, or at least one of them.
function namesOther(P, text, own) {
  const o = new Set(own.filter(Boolean).map((k) => k.toUpperCase())),
    n = named(P, text);
  return n.length && !n.some((k) => o.has(k.toUpperCase())) ? n : null;
}

const eventDay = (P, action, id) =>
    P.events
      .find(
        (e) =>
          e.action === action &&
          String(e.ref || '')
            .split(' ')
            .includes(id),
      )
      ?.at?.slice(0, 10) || null,
  dayOf = (P, sid) => P.sources.find((s) => s.id === sid)?.received || null;
const releaseDay = (P, rev) => {
  const r = P.project.releases.find((x) => x.rev === rev);
  return r ? r.date || dayOf(P, r.src) : null;
};
export const inspectionDay = (P, i) =>
  i.date ||
  eventDay(P, 'inspection_checked', i.id) ||
  i.readings
    .map((r) => r.at)
    .filter(Boolean)
    .sort()
    .at(-1) ||
  (i.rev ? releaseDay(P, i.rev) : null);

// Gives a fault or null: no message of the buyer, words of a supplier, words that are older than the thing, words that name something else.
export function decisionFault(P, sid, { after = null, what, yes = true, words = null, ids = [] } = {}) {
  if (!isBuyer(P, sid)) {
    const y = why(
      P,
      P.sources.find((x) => x.id === sid),
    );
    return N(
      `${what} has no message of the buyer behind it${sid ? ` (${sid}: ${y.en})` : ''}.`,
      `${what} 没有买家本人的消息做依据${sid ? `（${sid}：${y.zh}）` : ''}。`,
    );
  }
  const s = P.sources.find((x) => x.id === sid),
    t = words || s.text,
    f = fromSupplier(P, t);
  if (f?.sure)
    return N(
      `${what}: the words of ${sid} stand in ${f.id}, a message of the supplier.`,
      `${what}：${sid} 的话在 ${f.id} 里，是供应商写的。`,
    );
  if (words && !inText(words, s.text))
    return N(`${what}: the stored words are not in the message ${sid}.`, `${what}：消息 ${sid} 里没有存下的这句话。`);
  if (!yes) return null;
  const other = ids.length ? namesOther(P, t, ids) : null;
  if (other) return N(`${what}: the words of ${sid} name ${other.join(', ')}.`, `${what}：${sid} 里说的是 ${other.join('、')}。`);
  if (after && !s.received)
    return N(
      `${what}: the message ${sid} has no day. Nobody can see whether it came after ${after}, the day of the thing it decides.`,
      `${what}：消息 ${sid} 没写日期，看不出是不是在 ${after} 之后说的。`,
    );
  if (after && s.received < after)
    return N(
      `${what}: the message ${sid} of ${s.received} is older than ${after}, the day of the thing it decides.`,
      `${what}：消息 ${sid} 是 ${s.received} 的，早于它要决定的事（${after}）。`,
    );
  return null;
}
