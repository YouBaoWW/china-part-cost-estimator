// Starts the OpenCascade kernel in Node, once, when the first STEP file is read.
// The kernel bytes come from the end of the built one-file program, or from a file next to it, as in the skill packs, where it can be replaced.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import init from './vendor/opencascade.js';
import { analyseFile } from './geo-step.mjs';
import { ReadError } from './geo-flat.mjs';

const MARK = '/*KERNEL:';
function packed() {
  const me = fileURLToPath(import.meta.url);
  for (const near of [path.join(path.dirname(me), 'opencascade.wasm.gz'), path.join(path.dirname(me), 'vendor', 'opencascade.wasm.gz')])
    if (fs.existsSync(near)) return fs.readFileSync(near);
  const t = fs.readFileSync(me, 'latin1'),
    i = t.lastIndexOf('\n' + MARK);
  if (i < 0) throw new Error('kernel not found in ' + me);
  return Buffer.from(t.slice(i + 1 + MARK.length, t.indexOf('*/', i)), 'base64');
}
let ready = null;
const start = () =>
  new Promise((ok, fail) => {
    const wasm = zlib.gunzipSync(packed());
    init({
      instantiateWasm(imports, done) {
        WebAssembly.instantiate(wasm, imports).then((r) => done(r.instance), fail);
        return {};
      },
      print() {},
      printErr() {},
    }).then(ok, fail);
  });
export async function analyseSTEP(bytes, kf) {
  let oc;
  try {
    oc = await (ready ||= start());
  } catch (e) {
    ready = null;
    throw new ReadError('kernel', { why: String(e?.message || e) });
  }
  return analyseFile(oc, bytes, { kf, mesh: false });
}
