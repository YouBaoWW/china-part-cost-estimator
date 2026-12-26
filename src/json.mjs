// Reading JSON so that a fault names line and column and nothing of the content.
export function jsonFault(t) {
  let i = 0;
  const n = t.length,
    ws = () => {
      while (i < n && ' \t\r\n'.includes(t[i])) i++;
    },
    fail = () => {
      throw i;
    };
  const word = (w) => {
      for (const c of w) {
        if (t[i] !== c) fail();
        i++;
      }
    },
    str = () => {
      i++;
      while (i < n && t[i] !== '"') {
        if (t[i] < ' ') fail();
        if (t[i] === '\\') {
          i++;
          if (t[i] === 'u') {
            for (let k = 0; k < 4; k++) {
              i++;
              if (!/[0-9a-f]/i.test(t[i] || '')) fail();
            }
          } else if (!'"\\/bfnrt'.includes(t[i] || ' ')) fail();
        }
        i++;
      }
      if (i >= n) fail();
      i++;
    };
  const stack = [];
  let want = 'value'; // no recursion, so that deep nesting is only slow
  try {
    for (;;) {
      ws();
      if (want === 'end') {
        if (i < n) fail();
        return null;
      }
      if (want === 'value' || want === 'first') {
        const c = t[i];
        if (want === 'first' && c === ']') {
          i++;
          stack.pop();
          want = stack.length ? 'next' : 'end';
          continue;
        }
        if (c === '{') {
          i++;
          stack.push('}');
          want = 'firstkey';
          continue;
        }
        if (c === '[') {
          i++;
          stack.push(']');
          want = 'first';
          continue;
        }
        if (c === '"') str();
        else if (c === 't') word('true');
        else if (c === 'f') word('false');
        else if (c === 'n') word('null');
        else {
          const m = /^-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?/.exec(t.slice(i, i + 400));
          if (!m || !m[0]) fail();
          i += m[0].length;
        }
        want = stack.length ? 'next' : 'end';
        continue;
      }
      if (want === 'firstkey' && t[i] === '}') {
        i++;
        stack.pop();
        want = stack.length ? 'next' : 'end';
        continue;
      }
      if (want === 'key' || want === 'firstkey') {
        if (t[i] !== '"') fail();
        str();
        ws();
        if (t[i] !== ':') fail();
        i++;
        want = 'value';
        continue;
      }
      const close = stack.at(-1);
      if (t[i] === ',') {
        i++;
        want = close === '}' ? 'key' : 'value';
        continue;
      }
      if (t[i] === close) {
        i++;
        stack.pop();
        want = stack.length ? 'next' : 'end';
        continue;
      }
      fail();
    }
  } catch (e) {
    if (typeof e !== 'number') throw e;
    const a = t.slice(0, Math.min(e, n)),
      l = a.split('\n');
    return { line: l.length, column: l.at(-1).length + 1 };
  }
}
export function readJson(text) {
  const t = String(text).replace(/^\ufeff/, '');
  try {
    return { value: JSON.parse(t) };
  } catch {
    return { fault: jsonFault(t) || { line: 1, column: 1 } };
  }
}
// Depth of nesting, counted without recursion.
export function depthOf(v, stop = 200) {
  let level = [v],
    d = 0;
  while (level.length) {
    const next = [];
    for (const x of level) if (x && typeof x === 'object') for (const y of Object.values(x)) if (y && typeof y === 'object') next.push(y);
    if (!next.length) return d + 1;
    if (++d > stop) return d;
    level = next;
  }
  return d;
}
