// Text form of the map, out and back in. Run: node test/map.test.mjs
import assert from 'node:assert/strict';
import { fromOldMap, toOldMap, readProject } from '../project.mjs';
import { Checker } from '../check.mjs';
import { tooLong, parseLines, toLines, tidy, EXAMPLE, COMMON, specText, askText, walk } from '../map-model.mjs';
const strip = (m) =>
  m.items.map(function f(x) {
    const { id, kids, ...r } = x;
    return { ...r, kids: kids.map(f) };
  });
for (const l of ['en', 'zh']) {
  const a = tidy(EXAMPLE[l]),
    t = toLines(a),
    b = { items: parseLines(t) };
  if (l === 'en') console.log(t);
  assert.deepEqual(
    strip(b),
    strip(a).map(function g(x) {
      return x;
    }),
  );
  console.log(l, 'round trip ok');
}
// odd input
assert.equal(parseLines('').length, 0);
assert.equal(parseLines('+ nothing above\n- also').length, 2);
assert.equal(parseLines('How many?\nWhich color?\n').length, 2);
const z = parseLines('？颜色？\n　= 黑色 [已定]\n　！喷粉\n　　+ 耐磨');
assert.equal(z[0].a, '黑色');
assert.equal(z[0].st, 'done');
assert.equal(z[0].kids[0].kids[0].k, 'p');
assert.equal(tidy(null), null);
assert.equal(tidy({ items: 3 }), null);
assert.equal(tidy([]), null);
const w = tidy({ items: [{ q: 'a', st: 'zz', kids: [{ k: 'bad', t: 5, kids: 'x' }, null] }, { q: '' }, 7] });
assert.equal(w.items.length, 1);
assert.equal(w.items[0].st, 'open');
assert.equal(w.items[0].kids[0].k, 'i');
let deep = { q: 'd', kids: [] },
  c = deep;
for (let i = 0; i < 40; i++) {
  const k = { k: 'i', t: 'x' + i, kids: [] };
  c.kids.push(k);
  c = k;
}
let cnt = 0;
walk(tidy({ items: [deep] }).items[0].kids, () => cnt++);
console.log('depth kept', cnt);
// cases from the review
{
  const a = parseLines('? Temperature?\n  ! Outdoor use\n    -20 C is the minimum\n    - Needs a heater');
  assert.deepEqual(
    a[0].kids[0].kids.map((x) => [x.k, x.t]),
    [
      ['i', '-20 C is the minimum'],
      ['c', 'Needs a heater'],
    ],
  );
}
{
  const a = parseLines('? Finish?\n! Powder coat\n+ Hides dust\n- Thick\n> "Not shiny"\n~ Ask again\n@ Buyer | May 3\n! Anodize');
  assert.equal(a.length, 1);
  assert.deepEqual(
    a[0].kids.map((x) => x.t),
    ['Powder coat', 'Anodize'],
  );
  const p = a[0].kids[0].kids;
  assert.deepEqual(
    p.map((x) => x.k),
    ['p', 'c'],
  );
  assert.deepEqual([p[1].x, p[1].n, p[1].who, p[1].when], ['Not shiny', 'Ask again', 'Buyer', 'May 3']);
  assert.equal(a.lost, 0);
}
{
  const a = parseLines('? Finish?\n  > It has to take knocks.\n  > Black.\n  ! Paint');
  assert.equal(a[0].kids[0].x, 'It has to take knocks.\nBlack.');
  assert.equal(a[0].kids[1].t, 'Paint');
  assert.equal(parseLines('? Finish?\n~ note').lost, 1);
  assert.equal(parseLines('> alone').lost, 1);
}
{
  const a = parseLines('1. How many?\n2) Which color?\n• Who pays?\n- Which port?\n  - Rotterdam\n2.5 mm or 3 mm?\n3、交期？');
  assert.deepEqual(
    a.map((x) => x.q),
    ['How many?', 'Which color?', 'Who pays?', 'Which port?', '2.5 mm or 3 mm?', '交期？'],
  );
  assert.equal(a[3].kids[0].k, 'i');
  assert.equal(a[3].kids[0].t, 'Rotterdam');
}
{
  const a = parseLines('？颜色？\n＝黑色\n！喷粉\n＋耐磨\n－厚');
  assert.equal(a[0].a, '黑色');
  assert.deepEqual(
    a[0].kids[0].kids.map((x) => x.k),
    ['p', 'c'],
  );
}
{
  const long = 'x'.repeat(9000),
    a = parseLines('? q\n  ! i\n    > ' + long);
  assert.equal(a[0].kids[0].x.length, 9000);
  assert.deepEqual(a.long, []);
  const b = parseLines('? short\n' + 'y'.repeat(3000));
  assert.deepEqual(b.long, [2]);
  assert.equal(b[1].q.length, 3000);
}
console.log(specText(tidy(EXAMPLE.en), 'en'));
console.log(askText(tidy(EXAMPLE.en), 'en'));
console.log(askText(tidy(EXAMPLE.zh), 'zh'));
// an old file: into the project record, into the page, back again. Ids, words, unknown fields and long texts stay.
{
  const old = {
    name: 'Lamp',
    made_by: 'X',
    items: [
      {
        id: 'q-7 "a"',
        g: 'Parts',
        q: 'Finish?',
        a: 'Black',
        st: 'done',
        ref: 'Drawing A',
        date: '2027-01-14',
        color: 'red',
        kids: [
          {
            id: 'k1',
            k: 'i',
            t: 'Black',
            x: 'Make it  black.\n\nNot shiny. ' + 'z'.repeat(25000),
            who: 'Buyer',
            when: 'call',
            m: 'sel',
            n: '',
            extra: 5,
            kids: [{ id: 'k2', k: 'q', t: 'Which black?', x: '', who: '', when: '', m: '', n: 'ask', kids: [] }],
          },
          { id: 'k3', k: 'i', t: 'Grey', x: '', who: '', when: '', m: 'old', n: '', kids: [] },
        ],
      },
      { id: 'k1', q: 'Same id twice', kids: [] },
    ],
  };
  const m = tidy(old);
  assert.equal(m.items[0].id, 'q-7 "a"');
  assert.equal(m.items[0].kids[0].x, old.items[0].kids[0].x);
  assert.equal(m.made_by, 'X');
  assert.equal(m.items[0].color, 'red');
  assert.equal(m.items[0].kids[0].extra, 5);
  assert.notEqual(m.items[1].id, 'k1');
  assert.deepEqual(
    tooLong(m).map((x) => [x.q, x.field]),
    [[1, 'exact words']],
  );
  assert.deepEqual(tidy(JSON.parse(JSON.stringify(m))), m);
  const ck = new Checker(),
    P = await readProject(JSON.parse(JSON.stringify(old)), ck, {});
  assert.deepEqual(ck.errors, []);
  P.decisions[0].line_ids = ['L1'];
  P.decisions[0].ask = 'buyer';
  const page = tidy(toOldMap(P)),
    again = fromOldMap(page);
  assert.deepEqual(JSON.parse(JSON.stringify(again.decisions)), JSON.parse(JSON.stringify(P.decisions)));
  assert.deepEqual(
    again.decisions[0].history.map((x) => x.answer),
    ['Grey'],
  );
  assert.equal(again.decisions[0].discussion[0].exact_words, old.items[0].kids[0].x);
  console.log('old file, project record and page: nothing lost');
}
console.log('ALL PASS', COMMON.flatMap((x) => x[1]).length, 'usual questions');
