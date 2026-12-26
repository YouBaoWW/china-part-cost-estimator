// Starts the OpenCascade kernel stored inside this page, once, when the first STEP file is opened.
import init from './vendor/opencascade.js';
import { analyseFile } from './geo-step.mjs';
import { ReadError } from './geo-flat.mjs';

// Waits until the page has arrived. When nothing more has come for STILL half seconds, the download has broken off.
const STILL = 40;
async function whole() {
  let size = -1,
    still = 0;
  while (document.readyState === 'loading') {
    const k = document.getElementById('kernel'),
      n = k ? k.childNodes.length * 1e6 + (k.lastChild?.length || 0) : document.all.length;
    still = n === size ? still + 1 : 0;
    size = n;
    if (still >= STILL) throw new ReadError('half-page');
    await new Promise((ok) => {
      const t = setTimeout(ok, 500);
      document.addEventListener(
        'DOMContentLoaded',
        () => {
          clearTimeout(t);
          ok();
        },
        { once: true },
      );
    });
  }
}

let ready = null;
async function start() {
  await whole(); // the reader stands at the end of the file, and while the page loads its text can be there in part
  const bin = atob(document.getElementById('kernel').textContent.trim()),
    b = new Uint8Array(bin.length);
  for (let i = 0; i < b.length; i++) b[i] = bin.charCodeAt(i);
  const wasm = await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  return new Promise((ok, fail) =>
    init({
      instantiateWasm(imports, done) {
        WebAssembly.instantiate(wasm, imports).then((r) => done(r.instance), fail);
        return {};
      },
      print() {},
      printErr() {},
    }).then(ok, fail),
  );
}
export async function analyseSTEP(bytes, kf) {
  let oc;
  try {
    oc = await (ready ||= start());
  } catch (e) {
    ready = null;
    console.error(e);
    throw e instanceof ReadError ? e : new ReadError('kernel');
  }
  return analyseFile(oc, bytes, { kf });
}
