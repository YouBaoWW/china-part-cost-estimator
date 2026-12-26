// What stands out of an even sheet or is sunk into it, and whether two solids are the same part, the mirror image, or neither.
// S is the record of readSolid in geo-step.mjs, sh the skin that trySheet found. All lengths in millimetres.
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  norm = (a) => Math.hypot(a[0], a[1], a[2]),
  unit = (a) => {
    const l = norm(a) || 1;
    return [a[0] / l, a[1] / l, a[2] / l];
  };
export const SMALL_STUD = 14; // mm. A solid feature on a sheet up to this width can be a pressed stud, a nut or a half-shear pin (a guess). A wider one is cut from a block.
export const BROKEN = 0.8; // mm. A slope up to this width, an edge of about 0.5 × 45° or R0.5, is a broken edge that every shop makes, and no step (a guess).
const EPS = 0.03,
  GRID = 14;

const frame = (f) => {
  const x = unit(Math.abs(f.n[0]) < 0.9 ? cross(f.n, [1, 0, 0]) : cross(f.n, [0, 1, 0]));
  return [x, cross(f.n, x)];
};
// The skin as slabs: for a point the height above the skin, or null when the point does not lie over this face.
function slabs(S, sh) {
  const t = sh.t;
  return sh.ids.map((i) => {
    const f = S.faces[i],
      pts = f.edges.flatMap((j) => S.edges[j].pts || []);
    if (f.type === 'Plane') {
      const [x, y] = frame(f),
        b = [Infinity, Infinity, -Infinity, -Infinity];
      for (const p of pts) {
        const d = sub(p, f.p),
          u = dot(d, x),
          v = dot(d, y);
        b[0] = Math.min(b[0], u);
        b[1] = Math.min(b[1], v);
        b[2] = Math.max(b[2], u);
        b[3] = Math.max(b[3], v);
      }
      return {
        f,
        x,
        y,
        b,
        at: (p, m = t) => {
          const d = sub(p, f.p),
            u = dot(d, x),
            v = dot(d, y);
          return u < b[0] - m || v < b[1] - m || u > b[2] + m || v > b[3] + m ? null : dot(d, f.n);
        },
      };
    }
    const mid = (() => {
      const d = sub(f.p, f.o);
      return unit(
        sub(
          d,
          f.a.map((v) => v * dot(d, f.a)),
        ),
      );
    })();
    let lo = Infinity,
      hi = -Infinity;
    for (const p of pts) {
      const h = dot(sub(p, f.o), f.a);
      lo = Math.min(lo, h);
      hi = Math.max(hi, h);
    }
    return {
      f,
      at: (p) => {
        const d = sub(p, f.o),
          h = dot(d, f.a),
          q = sub(
            d,
            f.a.map((v) => v * h),
          ),
          r = norm(q);
        if (h < lo - t || h > hi + t || (r > 1e-6 && dot(unit(q), mid) < Math.cos(Math.min(Math.PI, f.sweep / 2 + 0.02)))) return null;
        // The outside of a bend that is drawn with a sharp corner: the metal reaches to where the two outer sides meet.
        if (f.concave && r > f.r + t) {
          const turn = Math.acos(Math.max(-1, Math.min(1, dot(unit(q), mid)))),
            meet = (f.r + t) / Math.max(0.2, Math.cos(Math.max(0, f.sweep / 2 - turn)));
          if (r < meet + EPS) return -t;
        }
        return f.concave ? f.r - r : r - f.r;
      },
    };
  });
}

// Groups of faces that are neither skin nor cut edge. kind: raised, step (a floor inside the sheet), edge (chamfers and rounded edges).
export function relief(S, sh, sunk = new Set()) {
  const t = sh.t,
    L = slabs(S, sh),
    flat = L.filter((k) => k.x),
    skin = new Set(sh.ids),
    info = new Map(),
    box = (f) => {
      const e = f.edges.flatMap((j) => S.edges[j].pts || []);
      return f.type === 'Plane' ? e : e.concat([f.p]);
    };
  // Height of a point: over the face where it lies deepest inside the sheet, or nearest to it.
  const height = (p) => {
    let best = null;
    for (const k of L) {
      const h = k.at(p);
      if (h == null) continue;
      const out = h > EPS ? h : h < -t - EPS ? -t - h : 0;
      if (!out) return { k, h, out: 0 };
      if (!best || out < best.out) best = { k, h, out };
    }
    return best;
  };
  // The other side of a bend turns around the same axis, one thickness further in or out.
  // The same for a bend that is sharp on this side only: the round joins the two sides that lie one thickness behind the sharp corner.
  const beyond = (f, i) =>
      f.edges.some((j) =>
        S.edges[j].faces.some((q) => {
          const h = S.faces[q],
            g = S.faces[i];
          return h.type === 'Plane' && dot(h.n, g.n) < -0.9999 && Math.abs(dot(sub(g.p, h.p), g.n) - t) < EPS;
        }),
      ),
    filled = (f) =>
      sh.links.some(
        (l) =>
          l.corner &&
          beyond(f, l.a) &&
          beyond(f, l.b) &&
          Math.abs(dot(unit(sub(S.edges[l.e].pts.at(-1), S.edges[l.e].pts[0])), f.a)) > 0.9999,
      );
  const behind = (f) =>
    (f.type === 'Cylinder' && filled(f)) ||
    (f.type === 'Cylinder' &&
      sh.ids.some((i) => {
        const g = S.faces[i];
        return (
          g.type === 'Cylinder' &&
          g.concave !== f.concave &&
          Math.abs(Math.abs(g.r - f.r) - t) < EPS &&
          Math.abs(dot(g.a, f.a)) > 0.9999 &&
          norm(cross(sub(g.o, f.o), f.a)) < EPS
        );
      }));
  // A face from one skin to the other is a cut edge, also where it runs over a bend.
  const back = new Set(
      S.faces
        .filter(
          (f) =>
            !skin.has(f.i) &&
            (behind(f) ||
              (f.type === 'Plane' && flat.some((k) => dot(k.f.n, f.n) < -0.9999 && Math.abs(dot(sub(k.f.p, f.p), k.f.n) - t) < EPS))),
        )
        .map((f) => f.i),
    ),
    across = (f) => {
      const o = f.edges.flatMap((j) => S.edges[j].faces);
      return o.some((i) => skin.has(i)) && o.some((i) => back.has(i));
    };
  for (const f of S.faces) {
    if (skin.has(f.i) || sunk.has(f.i) || behind(f)) continue;
    const H = box(f).map(height);
    if (H.some((h) => !h)) {
      info.set(f.i, { far: true, raised: true });
      continue;
    }
    const top = Math.max(0, ...H.map((h) => (h.h > 0 ? h.out : 0))),
      low = Math.max(0, ...H.map((h) => (h.h < 0 ? h.out : 0))),
      raised = top > EPS || low > EPS;
    if (raised) {
      if (!across(f)) info.set(f.i, { raised, top, low, host: H.at(-1).k });
      continue;
    }
    // The flat part of the sheet that holds the whole face, best one that is parallel to it. A face that runs over a bend is a cut edge.
    const P = box(f),
      over = flat
        .map((k) => ({ k, hs: P.map((p) => k.at(p)) }))
        .filter((o) => o.hs.every((h) => h != null && h < EPS && h > -t - EPS))
        .map((o) => ({ ...o, n: f.n ? Math.abs(dot(f.n, o.k.f.n)) : null }));
    if (!over.length) continue;
    const pick =
        over.find((o) => f.type === 'Plane' && o.n > 0.999) ||
        over.find((o) => (f.type === 'Plane' ? o.n < 0.05 : f.type === 'Cylinder' && Math.abs(dot(f.a, o.k.f.n)) > 0.999)) ||
        over[0],
      host = pick.k,
      n = pick.n,
      hi = Math.max(...pick.hs),
      lo = Math.min(...pick.hs);
    if (f.type === 'Plane' && n > 0.999) {
      if (hi < -EPS && lo > -t + EPS) info.set(f.i, { floor: true, host });
      continue;
    } // the other skin lies at the full depth
    const upright = f.type === 'Plane' ? n < 0.05 : f.type === 'Cylinder' ? Math.abs(dot(f.a, host.f.n)) > 0.999 : null;
    // Openings that run through the sheet at an angle are cut edges: a countersink as deep as the sheet, a hole drilled square to the other flange of a bend.
    if (!upright && across(f) && (f.type !== 'Plane' || n < 0.6)) continue;
    if (upright === null || upright === false) {
      if (f.type === 'Cylinder' || f.type === 'Plane' || f.type === 'Cone' || f.type === 'Torus') {
        if (f.area > BROKEN * Math.max(...f.edges.map((j) => S.edges[j].len), 1e-9)) info.set(f.i, { slope: true, host });
      }
      continue;
    }
    if (hi < -EPS || lo > -t + EPS) info.set(f.i, { wall: true, host }); // a wall that ends inside the sheet belongs to a step
  }
  // Faces that touch are one feature.
  const seen = new Set(),
    groups = [];
  for (const i of info.keys()) {
    if (seen.has(i)) continue;
    const g = [],
      q = [i];
    seen.add(i);
    while (q.length) {
      const k = q.pop();
      g.push(k);
      for (const j of S.faces[k].edges)
        for (const o of S.edges[j].faces)
          if (info.has(o) && !seen.has(o)) {
            seen.add(o);
            q.push(o);
          }
    }
    if (g.some((k) => !info.get(k).wall)) groups.push(g);
  } // walls alone are the rest of a countersunk hole
  const mesh = S.cloud,
    feats = groups.map((ids) => {
      const I = ids.map((i) => info.get(i)),
        far = I.some((x) => x.far),
        votes = new Map();
      for (const x of I) if (x.host?.x) votes.set(x.host, (votes.get(x.host) || 0) + 1);
      const near = ids
          .flatMap((i) => S.faces[i].edges.flatMap((j) => S.edges[j].faces))
          .map((o) => flat.find((k) => k.f.i === o))
          .filter(Boolean),
        host = near[0] || [...votes.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] || flat[0],
        b = [Infinity, Infinity, -Infinity, -Infinity];
      let up = 0,
        down = 0;
      for (const i of ids)
        for (const p of box(S.faces[i])) {
          const d = sub(p, host.f.p),
            u = dot(d, host.x),
            v = dot(d, host.y),
            h = dot(d, host.f.n);
          b[0] = Math.min(b[0], u);
          b[1] = Math.min(b[1], v);
          b[2] = Math.max(b[2], u);
          b[3] = Math.max(b[3], v);
          up = Math.max(up, h);
          down = Math.max(down, -t - h);
        }
      return {
        ids,
        host,
        b,
        up,
        down,
        far,
        raised: I.some((x) => x.raised),
        floor: I.some((x) => x.floor),
        area: ids.reduce((s, i) => s + S.faces[i].area, 0),
      };
    });
  // The upper and the lower side of one formed feature do not touch each other: they lie over the same place.
  for (let i = 0; i < feats.length; i++)
    for (let k = feats.length - 1; k > i; k--) {
      const a = feats[i],
        c = feats[k];
      if (a.host !== c.host || a.b[0] >= c.b[2] || c.b[0] >= a.b[2] || a.b[1] >= c.b[3] || c.b[1] >= a.b[3]) continue;
      const w = (q) => (q.b[2] - q.b[0]) * (q.b[3] - q.b[1]),
        over = (Math.min(a.b[2], c.b[2]) - Math.max(a.b[0], c.b[0])) * (Math.min(a.b[3], c.b[3]) - Math.max(a.b[1], c.b[1]));
      if (over < 0.5 * Math.min(w(a), w(c)) || !(a.raised || c.raised) || Math.max(w(a), w(c)) > 6 * Math.min(w(a), w(c))) continue;
      Object.assign(a, {
        ids: [...a.ids, ...c.ids],
        b: [Math.min(a.b[0], c.b[0]), Math.min(a.b[1], c.b[1]), Math.max(a.b[2], c.b[2]), Math.max(a.b[3], c.b[3])],
        up: Math.max(a.up, c.up),
        down: Math.max(a.down, c.down),
        far: a.far || c.far,
        raised: true,
        floor: a.floor || c.floor,
        area: a.area + c.area,
      });
      feats.splice(k, 1);
      k = Math.min(k, feats.length);
    }
  for (const g of feats)
    Object.assign(g, {
      w: Math.max(g.b[2] - g.b[0], g.b[3] - g.b[1]),
      h: Math.min(g.b[2] - g.b[0], g.b[3] - g.b[1]),
      kind: g.raised ? 'raised' : g.floor ? 'step' : 'edge',
      ...section(mesh, g, t),
      rims: rimsOf(S, g, skin, box, t),
    });
  return feats;
}

// Width of a wall around an opening, from its area on top and the outer size of the collar, round or oblong.
const wallOf = (W, H, a) => {
  const p = 2 * Math.abs(W - H) + Math.PI * Math.min(W, H),
    d = p * p - 4 * Math.PI * a;
  return (p - Math.sqrt(Math.max(0, d))) / (2 * Math.PI);
};
// Rays along the sheet normal through a grid over the feature. hollow: both sides moved together, as under a press tool. solid: only one side stands out. open: a hole.
function section(mesh, g, t) {
  const { f, x, y } = g.host,
    [a, b, c, d] = g.b,
    W = c - a,
    H = d - b,
    T = [],
    reach = Math.max(g.up, g.down + t) + 1;
  if (!mesh?.length || !(W > 0) || !(H > 0)) return { closed: false, solid: 0, hollow: 0, open: 0, heap: 0, wall: 0, hits: null };
  const loc = (i) => {
    const p = [mesh[i], mesh[i + 1], mesh[i + 2]],
      q = sub(p, f.p);
    return [dot(q, x), dot(q, y), dot(q, f.n)];
  };
  for (let i = 0; i + 8 < mesh.length; i += 9) {
    const p = loc(i),
      q = loc(i + 3),
      r = loc(i + 6);
    if (
      Math.max(p[0], q[0], r[0]) < a ||
      Math.min(p[0], q[0], r[0]) > c ||
      Math.max(p[1], q[1], r[1]) < b ||
      Math.min(p[1], q[1], r[1]) > d ||
      Math.max(p[2], q[2], r[2]) < -reach ||
      Math.min(p[2], q[2], r[2]) > reach
    )
      continue;
    T.push([p, q, r]);
  }
  const hits = (u, v) => {
    const o = [];
    for (const [p, q, r] of T) {
      const D = (q[1] - r[1]) * (p[0] - r[0]) + (r[0] - q[0]) * (p[1] - r[1]);
      if (Math.abs(D) < 1e-12) continue;
      const k = ((q[1] - r[1]) * (u - r[0]) + (r[0] - q[0]) * (v - r[1])) / D,
        m = ((r[1] - p[1]) * (u - r[0]) + (p[0] - r[0]) * (v - r[1])) / D;
      if (k >= 0 && m >= 0 && k + m <= 1) {
        const z = k * p[2] + m * q[2] + (1 - k - m) * r[2];
        if (Math.abs(z) <= reach) o.push(z);
      }
    }
    o.sort((m, n) => n - m);
    const z = o.filter((v, i) => !i || o[i - 1] - v > 1e-4);
    return { n: z.length, top: z[0], low: z.at(-1) };
  };
  let solid = 0,
    hollow = 0,
    open = 0,
    all = 0,
    heap = 0,
    tall = 0;
  const crest = 0.75 * Math.max(g.up, g.down);
  for (let i = 0; i < GRID; i++)
    for (let k = 0; k < GRID; k++) {
      const r = hits(a + (W * (i + 0.503)) / GRID, b + (H * (k + 0.497)) / GRID);
      all++;
      if (!r.n) open++;
      else {
        const u = Math.max(0, r.top),
          w = Math.max(0, -t - r.low),
          rise = Math.max(u, w);
        if (rise > EPS) (u >= w ? r.low + t : -r.top) > 0.4 * rise ? hollow++ : (solid++, (heap += rise));
        if (rise > crest) tall++;
      }
    }
  const mid = hits(a + W * 0.5003, b + H * 0.4997),
    cell = (W * H) / all;
  return {
    closed: mid.n > 0,
    through: !mid.n,
    solid: solid * cell,
    hollow: hollow * cell,
    open: open * cell,
    heap: heap * cell,
    wall: wallOf(W, H, tall * cell),
    hits,
  };
}
// Edges that lie within the feature. On the skin they are the rim of the feature, not a cut.
function rimsOf(S, g, skin, box, t) {
  if (g.far) return g.ids.flatMap((i) => S.faces[i].edges);
  const { f, x, y } = g.host,
    e = 0.02,
    inside = (p) => {
      const d = sub(p, f.p),
        u = dot(d, x),
        v = dot(d, y),
        h = dot(d, f.n);
      return u > g.b[0] - e && v > g.b[1] - e && u < g.b[2] + e && v < g.b[3] + e && h < g.up + e && h > -t - g.down - e;
    };
  return [
    ...new Set(
      [...g.ids, ...S.faces.filter((q) => !skin.has(q.i) && box(q).every(inside)).map((q) => q.i)].flatMap((i) => S.faces[i].edges),
    ),
  ];
}
// Openings that go right through a feature, as lists of edges. Of the rims of one hole the smallest counts.
export function openings(S, g, buildLoops) {
  if (g.far || !g.hits) return [];
  const { f, x, y } = g.host,
    levels = new Map(),
    to = (p) => {
      const d = sub(p, f.p);
      return [dot(d, x), dot(d, y), dot(d, f.n)];
    };
  for (const j of g.rims) {
    const e = S.edges[j];
    if (e.seam || e.degenerate || !e.pts) continue;
    const P = e.pts.map(to),
      hs = P.map((p) => p[2]);
    if (Math.max(...hs) - Math.min(...hs) > 1e-3) continue;
    const k = Math.round(hs[0] * 100);
    (levels.get(k) || levels.set(k, []).get(k)).push({ j, pts: P.map((p) => [p[0], p[1]]), len: e.len, circle: null });
  }
  const found = [];
  for (const l of levels.values())
    for (const loop of buildLoops(l, 0.02).loops) {
      const P = loop.pts,
        c = [0, 1].map((k) => (Math.min(...P.map((p) => p[k])) + Math.max(...P.map((p) => p[k]))) / 2),
        inside = (q) => {
          let r = false;
          for (let i = 0, k = P.length - 1; i < P.length; k = i++)
            if (P[i][1] > q[1] !== P[k][1] > q[1] && q[0] < ((P[k][0] - P[i][0]) * (q[1] - P[i][1])) / (P[k][1] - P[i][1]) + P[i][0])
              r = !r;
          return r;
        };
      const T = [
        c,
        ...P.filter((_, i) => i % Math.max(1, P.length >> 3) === 0).map((p) => [c[0] + 0.93 * (p[0] - c[0]), c[1] + 0.93 * (p[1] - c[1])]),
      ].filter(inside);
      if (!T.length || T.some((q) => g.hits(q[0] + 1e-4, q[1] + 1.3e-4).n)) continue;
      let area = 0;
      for (let i = 0, k = P.length - 1; i < P.length; k = i++) area += (P[k][0] * P[i][1] - P[i][0] * P[k][1]) / 2;
      found.push({
        c,
        area: Math.abs(area),
        inside,
        edges: l
          .filter(
            (s) =>
              s.pts.some((p) => P.some((q) => Math.hypot(p[0] - q[0], p[1] - q[1]) < 1e-6)) &&
              s.pts.every((p) => P.some((q) => Math.hypot(p[0] - q[0], p[1] - q[1]) < 0.03)),
          )
          .map((s) => s.j),
      });
    }
  const out = [];
  for (const h of found.sort((a, b) => a.area - b.area))
    if (h.edges.length && !out.some((o) => h.inside(o.c) || o.inside(h.c))) out.push(h);
  return out.map((h) => h.edges);
}

// Made by a press tool: both sides moved together, or a collar around a hole. The metal of a collar comes out of the hole, so it cannot hold more than the sheet had there, and its wall is no wider than the sheet or its own height (guesses with 20 to 35% to spare).
export const bulge = (g) => !g.far && g.hollow > 0 && g.hollow >= g.solid && (g.closed || g.hollow > 0.25 * (g.solid + g.hollow + g.open));
// Locating pins sheared halfway through the sheet, drawn without the dent on the other side: low, small and round (guesses).
const halfShear = (g, t) => t <= 2.5 && g.closed && Math.abs(g.w - g.h) < 0.02 && g.w <= 3 * t && Math.max(g.up, g.down) <= 0.6 * t;
// A collar drawn without a rounded entry looks the same as a spacer on a machined plate. On a bent part and on sheet up to 1.5 mm it is taken as pressed, up to 2 mm when the hole is at least 3 times as wide as the sheet is thick (guesses). Above that the caller decides.
const plainCollar = (g, t, folded) =>
  folded || g.hollow > 0.02 * (g.solid + g.hollow + g.open) || t <= 1.55 || (t <= 2.05 && g.h - 2 * g.wall >= 3 * t);
export function pressed(g, t, folded) {
  if (g.far) return false;
  if (bulge(g) || halfShear(g, t)) return true;
  if (!plainCollar(g, t, folded)) return false;
  const rise = Math.max(g.up, g.down),
    round = 2 * (g.w + g.h),
    body = g.solid + g.hollow + g.open;
  return (
    g.hollow + g.open > 0.3 * body &&
    g.solid < 1.7 * round * t &&
    g.solid < 0.75 * body &&
    g.heap < 1.35 * t * body &&
    g.wall < 1.2 * t &&
    g.wall < 1.2 * rise
  );
}
// A wall as thin as the sheet along a whole side: a fold drawn with sharp corners. A flat price would be wrong for it.
export const sideWall = (g, t) => {
  if (g.far || Math.max(g.up, g.down) < 3 * t) return false;
  const k = g.b[2] - g.b[0] < g.b[3] - g.b[1] ? 0 : 1,
    H = g.host.b,
    thick = g.b[k + 2] - g.b[k],
    long = g.b[3 - k] - g.b[1 - k];
  return thick < 1.6 * t && long > 0.8 * (H[3 - k] - H[1 - k]) && (g.b[k] - H[k] < 1.6 * t || H[k + 2] - g.b[k + 2] < 1.6 * t);
};
// A small solid pin or boss: a pressed stud or nut on a sheet, or a boss on a machined plate. The shape alone does not tell.
export const stud = (g, t) => !g.far && g.w <= SMALL_STUD && (g.w < 1.3 * g.h || Math.max(g.up, g.down) <= t);

/* ---------- the same part, or the other hand ---------- */
export const signature = (S) => {
  const w = S.faces.reduce((s, f) => s + f.area, 0) || 1,
    c = [0, 1, 2].map((k) => S.faces.reduce((s, f) => s + f.area * f.cg[k], 0) / w);
  return S.faces.map((f) => [f.area, ...sub(f.cg, c)]).sort((a, b) => b[0] - a[0]);
};
// same: one turns into the other. mirror: only its mirror image does. unsure: the faces are divided in another way. null: neither.
export function match(A, B, size) {
  if (A.length !== B.length) return 'unsure';
  const e = Math.max(0.005, 2e-5 * size),
    near = (a, b) => Math.abs(a[0] - b[0]) <= 1e-4 * Math.max(1, a[0]),
    v = (a) => [a[1], a[2], a[3]],
    len = (a) => norm(v(a));
  const far = A.filter((a) => len(a) > 50 * e)
    .sort(
      (a, b) =>
        B.filter((q) => near(a, q) && Math.abs(len(a) - len(q)) < e).length -
          B.filter((q) => near(b, q) && Math.abs(len(b) - len(q)) < e).length || len(b) - len(a),
    )
    .slice(0, 40);
  if (!far.length) return A.every((a, i) => near(a, B[i])) ? 'same' : null;
  const a1 = far[0],
    a2 = far.find((a) => norm(cross(unit(v(a1)), unit(v(a)))) > 0.05);
  if (!a2) return A.every((a, i) => near(a, B[i])) ? 'same' : null;
  const basis = (p, q) => {
      const x = unit(p),
        z = unit(cross(p, q));
      return [x, cross(z, x), z];
    },
    F = basis(v(a1), v(a2)),
    co = (E, p, m = 1) => [dot(p, E[0]), dot(p, E[1]), m * dot(p, E[2])],
    P = A.map((a) => [a[0], ...co(F, v(a))]);
  const fits = (E, m) => {
    const Q = B.map((b) => [b[0], ...co(E, v(b), m)]),
      used = new Uint8Array(Q.length);
    return P.every((p) => {
      const i = Q.findIndex(
        (q, k) => !used[k] && near(p, q) && Math.abs(p[1] - q[1]) < 3 * e && Math.abs(p[2] - q[2]) < 3 * e && Math.abs(p[3] - q[3]) < 3 * e,
      );
      if (i < 0) return false;
      used[i] = 1;
      return true;
    });
  };
  const gap = norm(sub(v(a1), v(a2)));
  let mirror = false,
    tries = 0;
  for (const b1 of B)
    if (near(a1, b1) && Math.abs(len(a1) - len(b1)) < e)
      for (const b2 of B)
        if (b2 !== b1 && near(a2, b2) && Math.abs(len(a2) - len(b2)) < e && Math.abs(norm(sub(v(b1), v(b2))) - gap) < 2 * e) {
          if (++tries > 4000) return mirror ? 'mirror' : null;
          const E = basis(v(b1), v(b2));
          if (fits(E, 1)) return 'same';
          mirror ||= fits(E, -1);
        }
  return mirror ? 'mirror' : null;
}
