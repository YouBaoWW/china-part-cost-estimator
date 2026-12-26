// Reads STEP and DXF files in a thread of its own, so that a damaged file can be stopped and never holds up the program. Used by env-node.mjs.
import { isMainThread, parentPort, workerData } from 'node:worker_threads';
import { readPartFile, ReadError } from './cost-parts.mjs';
import { analyseSTEP } from './kernel-node.mjs';

export const IS_READER = !isMainThread && workerData?.ruan === 'reader';
if (IS_READER)
  parentPort.on('message', async ({ job }) => {
    try {
      parentPort.postMessage({ list: await readPartFile(job, analyseSTEP) });
    } catch (e) {
      parentPort.postMessage(e instanceof ReadError ? { error: { code: e.code, data: e.data } } : { fault: String(e?.message || e) });
    }
  });
