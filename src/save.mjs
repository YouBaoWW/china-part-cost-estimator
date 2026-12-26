// Writes the project record. Only to a new file or to a file that already is a project record, one program at a time, and never over content that would be lost.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { readJson } from './json.mjs';
import { isRecord } from './project.mjs';
import { N } from './text.mjs';

export class SaveError extends Error {
  constructor(code, file, en, zh) {
    super(en);
    this.entry = { code, pointer: '--save', got: file, allowed: null, did_you_mean: null, detail: N(en, zh) };
  }
}
const wait = (ms) => new Promise((r) => setTimeout(r, ms)),
  hash = (f) => {
    try {
      return crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
    } catch {
      return null;
    }
  };
export const sameFile = (a, b) => {
  const n = (p) => {
    let q = path.resolve(p);
    try {
      q = fs.realpathSync.native(q);
    } catch {
      /* new file */
    }
    return process.platform === 'win32' ? q.toLowerCase() : q;
  };
  return n(a) === n(b);
};
export const recordIn = (f) => {
  let s;
  try {
    s = fs.statSync(f);
  } catch {
    return { free: true };
  }
  if (!s.isFile()) return { other: 'folder' };
  if (s.size > 60e6) return { other: 'file' };
  const r = readJson(fs.readFileSync(f, 'utf8'));
  return !r.fault && isRecord(r.value) ? { record: r.value } : { other: 'file' };
};
export function checkTarget(to) {
  const t = recordIn(to);
  if (t.other === 'folder')
    throw new SaveError('NOT_SAVED', to, `Nothing was saved: ${to} is a folder. Name a file.`, `没有保存：${to} 是文件夹，请写文件名。`);
  if (t.other)
    throw new SaveError(
      'NOT_SAVED',
      to,
      `Nothing was saved: ${to} exists and is not a project record. Choose a new file name.`,
      `没有保存：${to} 已经存在，而且不是项目记录。请换一个新文件名。`,
    );
  if (!fs.existsSync(path.dirname(to)))
    throw new SaveError(
      'NOT_SAVED',
      to,
      `Nothing was saved: the folder ${path.dirname(to)} does not exist.`,
      `没有保存：文件夹 ${path.dirname(to)} 不存在。`,
    );
  return t;
}
const alive = (pid) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch (e) {
    return e.code === 'EPERM';
  }
};
// A lock file next to the record. A lock whose program has ended is taken over.
export async function lock(to, seconds = 90) {
  const f = to + '.lock',
    me = `${process.pid} ${crypto.randomUUID()}`,
    until = Date.now() + seconds * 1000;
  for (;;) {
    try {
      fs.writeFileSync(f, me, { flag: 'wx' });
      return () => {
        try {
          if (fs.readFileSync(f, 'utf8') === me) fs.unlinkSync(f);
        } catch {
          /* gone */
        }
      };
    } catch (e) {
      if (!['EEXIST', 'EPERM', 'EBUSY', 'EACCES'].includes(e.code))
        throw new SaveError(
          'NOT_SAVED',
          to,
          `Nothing was saved: ${path.dirname(to)} cannot be written (${e.code}).`,
          `没有保存：${path.dirname(to)} 不能写入（${e.code}）。`,
        );
      if (e.code !== 'EEXIST' && !fs.existsSync(f)) {
        try {
          fs.accessSync(path.dirname(to), fs.constants.W_OK);
        } catch {
          throw new SaveError(
            'NOT_SAVED',
            to,
            `Nothing was saved: ${path.dirname(to)} cannot be written (${e.code}).`,
            `没有保存：${path.dirname(to)} 不能写入（${e.code}）。`,
          );
        }
      }
    }
    let held = null;
    try {
      held = fs.readFileSync(f, 'utf8');
    } catch {
      /* just released */
    }
    if (held && !alive(+held.split(' ')[0])) {
      const old = `${f}.${process.pid}`;
      try {
        fs.renameSync(f, old);
        if (fs.readFileSync(old, 'utf8') !== held) fs.renameSync(old, f);
        else fs.unlinkSync(old);
      } catch {
        /* another program was faster */
      }
      continue;
    }
    if (Date.now() > until)
      throw new SaveError(
        'NOT_SAVED',
        to,
        `Nothing was saved: another program has held ${f} for ${seconds} seconds.`,
        `没有保存：另一个程序占用 ${f} 已经 ${seconds} 秒。`,
      );
    await wait(30 + Math.random() * 60);
  }
}
const keyed = (r) =>
  Object.entries(r)
    .filter(([, l]) => Array.isArray(l))
    .map(([k, l]) => [k, l.map((x) => (x && typeof x === 'object' ? (x.id ?? null) : null)), l.length]);
// What the file holds and the new record does not.
export function wouldLose(old, now) {
  const r = old.record?.schema ? old.record : old,
    out = [];
  for (const [k, ids, n] of keyed(r)) {
    const b = Array.isArray(now[k]) ? now[k] : [],
      have = new Set(b.map((x) => x?.id));
    for (const id of ids) if (id != null && !have.has(id)) out.push(`${k} ${id}`);
    if (ids.every((x) => x == null) && b.length < n) out.push(`${k} (${n - b.length})`);
  }
  return out;
}
// Two records belong to different projects when an id or a title that both state differs.
const PROJECT_IS = ['id', 'title_en', 'title_zh'],
  otherProject = (a, b) => {
    const A = (a.record?.schema ? a.record : a).project || {},
      B = b.project || {};
    return PROJECT_IS.some((k) => A[k] && B[k] && A[k] !== B[k]) ? A.title_en || A.title_zh || A.id : null;
  };
export async function writeRecord(to, record, { before = null, source = null } = {}) {
  if (source && before && hash(source) !== before)
    throw new SaveError(
      'NOT_SAVED',
      to,
      `Nothing was saved: ${source} was changed by another program meanwhile. Run the same command again.`,
      `没有保存：${source} 刚被另一个程序改过。请把同一条命令再运行一次。`,
    );
  const t = checkTarget(to);
  if (t.record && !(source && sameFile(source, to))) {
    const p = otherProject(t.record, record);
    if (p)
      throw new SaveError(
        'NOT_SAVED',
        to,
        `Nothing was saved: ${to} is the record of another project (${p}). Choose another file name.`,
        `没有保存：${to} 是另一个项目的记录（${p}）。请换一个文件名。`,
      );
    const l = wouldLose(t.record, record);
    if (l.length)
      throw new SaveError(
        'NOT_SAVED',
        to,
        `Nothing was saved: ${to} is another project record and holds entries that would be lost (${l.slice(0, 5).join(', ')}${l.length > 5 ? ` and ${l.length - 5} more` : ''}). Name that file as "project" in the request, or choose a new file name.`,
        `没有保存：${to} 是另一份项目记录，里面有会被盖掉的内容（${l.slice(0, 5).join('、')}${l.length > 5 ? `，另外 ${l.length - 5} 项` : ''}）。请在请求的 project 里写这个文件，或换一个新文件名。`,
      );
  }
  const tmp = `${to}.${process.pid}.${crypto.randomBytes(3).toString('hex')}.tmp`;
  let why = null;
  try {
    fs.writeFileSync(tmp, JSON.stringify(record, null, 2) + '\n', { flag: 'wx' });
    for (let i = 0; ; i++) {
      try {
        fs.renameSync(tmp, to);
        return;
      } catch (e) {
        if (i >= 20 || !['EPERM', 'EBUSY', 'EACCES'].includes(e.code)) throw e;
        await wait(50);
      }
    }
  } catch (e) {
    why = e;
  } finally {
    try {
      fs.unlinkSync(tmp);
    } catch {
      /* renamed */
    }
  }
  if (why)
    throw new SaveError(
      'NOT_SAVED',
      to,
      `Nothing was saved: ${to} cannot be written (${why.code || why.message}).`,
      `没有保存：${to} 不能写入（${why.code || why.message}）。`,
    );
}
export const fileHash = hash;
