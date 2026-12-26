// Stands between standard input and output and the MCP package, and answers what the package would leave without an answer: a batch, broken JSON, a line that is too long.
import { Transform } from 'node:stream';

export const MAX_LINE = 20e6; // bytes for one message, own limit
export function lineFilter(target, max = MAX_LINE) {
  let held = [],
    size = 0,
    skip = false;
  const batches = new Map(),
    send = (o) => target.write(JSON.stringify(o) + '\n'),
    fault = (code, message) => ({ jsonrpc: '2.0', id: null, error: { code, message } });
  const line = (b, out) => {
    const t = b.toString('utf8').trim();
    if (!t) return;
    let j;
    try {
      j = JSON.parse(t);
    } catch {
      return send(fault(-32700, 'Parse error: this line is not one JSON message.'));
    }
    if (!Array.isArray(j)) {
      if (!j || typeof j !== 'object') return send(fault(-32600, 'Invalid Request: a JSON object is expected.'));
      return out(t + '\n');
    }
    const good = j.filter((x) => x && typeof x === 'object' && !Array.isArray(x)),
      box = {
        open: new Set(good.filter((x) => x.method && x.id !== undefined).map((x) => JSON.stringify(x.id))),
        replies: j.filter((x) => !good.includes(x)).map(() => fault(-32600, 'Invalid Request: a JSON object is expected.')),
      };
    if (!j.length) return send(fault(-32600, 'Invalid Request: the batch is empty.'));
    for (const id of box.open) batches.set(id, box);
    if (!box.open.size && box.replies.length) send(box.replies);
    for (const x of good) out(JSON.stringify(x) + '\n');
  };
  const input = new Transform({
    transform(chunk, _, done) {
      let i = 0;
      const out = (x) => this.push(x);
      for (;;) {
        const n = chunk.indexOf(10, i),
          part = chunk.subarray(i, n < 0 ? chunk.length : n);
        if (!skip) {
          size += part.length;
          if (size > max) {
            skip = true;
            held = [];
            send(
              fault(
                -32600,
                `Invalid Request: the message is longer than ${(max / 1e6).toFixed(0)} MB. Give the path of the file in place of its content.`,
              ),
            );
          } else held.push(part);
        }
        if (n < 0) break;
        if (!skip) line(Buffer.concat(held), out);
        held = [];
        size = 0;
        skip = false;
        i = n + 1;
      }
      done();
    },
    flush(done) {
      if (!skip && size) line(Buffer.concat(held), (x) => this.push(x));
      done();
    },
  });
  // Answers to one batch leave together, as one list.
  const output = new Transform({
    transform(chunk, _, done) {
      for (const t of chunk.toString('utf8').split('\n')) {
        if (!t) continue;
        let j = null;
        if (batches.size) {
          try {
            j = JSON.parse(t);
          } catch {
            /* passed on */
          }
        }
        const k = j && !j.method && j.id !== undefined ? JSON.stringify(j.id) : null,
          box = k && batches.get(k);
        if (!box) {
          this.push(t + '\n');
          continue;
        }
        batches.delete(k);
        box.open.delete(k);
        box.replies.push(j);
        if (!box.open.size) this.push(JSON.stringify(box.replies) + '\n');
      }
      done();
    },
  });
  output.pipe(target);
  return { input, output };
}
