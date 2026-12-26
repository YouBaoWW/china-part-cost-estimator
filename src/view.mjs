// Drawings of parts: flat pattern as SVG, solid as shaded WebGL with edge lines.
import { h } from './common.mjs';

export function flatSVG(part, { gaps = [], w = 520, hgt = 300 } = {}) {
  let a = Infinity,
    b = Infinity,
    c = -Infinity,
    d = -Infinity;
  const loops = part ? [part.outer, ...part.inners] : [],
    all = loops.map((l) => l.pts).concat(gaps.map((g) => g.pts));
  for (const l of all)
    for (const p of l) {
      a = Math.min(a, p[0]);
      b = Math.min(b, p[1]);
      c = Math.max(c, p[0]);
      d = Math.max(d, p[1]);
    }
  const W = c - a || 1,
    H = d - b || 1,
    k = Math.min((w - 20) / W, (hgt - 20) / H),
    ox = (w - W * k) / 2,
    oy = (hgt - H * k) / 2;
  const X = (p) => `${(ox + (p[0] - a) * k).toFixed(2)} ${(hgt - oy - (p[1] - b) * k).toFixed(2)}`,
    path = (pts, z) => 'M' + pts.map(X).join('L') + (z ? 'Z' : '');
  const kids = [];
  if (part) {
    kids.push(
      h('svg:path', {
        d: loops.map((l) => path(l.pts, true)).join(''),
        fill: '#f1f2f4',
        'fill-rule': 'evenodd',
        stroke: '#14181d',
        'stroke-width': 1.2,
        'stroke-linejoin': 'round',
      }),
    );
    for (const s of part.bendSegs || [])
      kids.push(h('svg:path', { d: path([s.p, s.q]), stroke: '#144bff', 'stroke-width': 1.2, fill: 'none', 'stroke-dasharray': '7 4' }));
  }
  for (const g of gaps) {
    kids.push(h('svg:path', { d: path(g.pts), fill: 'none', stroke: '#14181d', 'stroke-width': 1.2 }));
    if (g.gap > 0)
      for (const p of [g.pts[0], g.pts[g.pts.length - 1]]) {
        const [x, y] = X(p).split(' ');
        kids.push(h('svg:circle', { cx: x, cy: y, r: 5, fill: 'none', stroke: '#144bff', 'stroke-width': 1.6 }));
      }
  }
  return h('svg:svg', { viewBox: `0 0 ${w} ${hgt}`, style: 'width:100%;height:100%;display:block', role: 'img' }, kids);
}

const VS =
  'attribute vec3 p,n;uniform mat4 m;uniform mat3 r;varying float s;void main(){vec3 q=normalize(r*n);s=.80+.13*q.y+.07*q.x+.05*abs(q.z);gl_Position=m*vec4(p,1.);}';
const FS = 'precision mediump float;uniform vec4 c;varying float s;void main(){gl_FragColor=vec4(c.rgb*mix(1.,s,c.a),1.);}';
let ctx = null;
function setup() {
  const cv = document.createElement('canvas'),
    g = cv.getContext('webgl', { antialias: true, preserveDrawingBuffer: true });
  if (!g) return null;
  const sh = (t, s) => {
      const o = g.createShader(t);
      g.shaderSource(o, s);
      g.compileShader(o);
      return o;
    },
    pr = g.createProgram();
  g.attachShader(pr, sh(g.VERTEX_SHADER, VS));
  g.attachShader(pr, sh(g.FRAGMENT_SHADER, FS));
  g.linkProgram(pr);
  g.useProgram(pr);
  const u = (n) => g.getUniformLocation(pr, n),
    at = (n) => g.getAttribLocation(pr, n);
  return { cv, g, m: u('m'), r: u('r'), c: u('c'), p: at('p'), n: at('n'), buf: () => g.createBuffer() };
}
const cam = new WeakMap();
export function solidView(mesh, label) {
  ctx ||= setup();
  if (!ctx) return h('p', { class: 'small' }, label);
  const { cv, g } = ctx;
  let v = cam.get(mesh);
  if (!v) {
    let lo = [1e9, 1e9, 1e9],
      hi = [-1e9, -1e9, -1e9];
    for (let i = 0; i < mesh.pos.length; i += 3)
      for (let k = 0; k < 3; k++) {
        lo[k] = Math.min(lo[k], mesh.pos[i + k]);
        hi[k] = Math.max(hi[k], mesh.pos[i + k]);
      }
    const mk = (d) => {
      const b = g.createBuffer();
      g.bindBuffer(g.ARRAY_BUFFER, b);
      g.bufferData(g.ARRAY_BUFFER, d, g.STATIC_DRAW);
      return b;
    };
    v = {
      a: -0.65,
      e: 0.6,
      c: lo.map((x, i) => (x + hi[i]) / 2),
      R: Math.hypot(...hi.map((x, i) => x - lo[i])) / 2 || 1,
      pos: mk(mesh.pos),
      nor: mk(mesh.nor),
      lin: mk(mesh.lines),
      nT: mesh.pos.length / 3,
      nL: mesh.lines.length / 3,
    };
    cam.set(mesh, v);
  }
  const box = h('div', {
    style: 'position:relative;width:100%;height:100%;min-height:0;touch-action:none;cursor:grab',
    role: 'img',
    'aria-label': label,
  });
  box.append(cv);
  cv.style.cssText = 'position:absolute;inset:0;width:100%;height:100%';
  const draw = () => {
    const w = box.clientWidth,
      hh = box.clientHeight,
      dpr = Math.min(2, devicePixelRatio || 1);
    if (!w || !hh) return;
    cv.width = w * dpr;
    cv.height = hh * dpr;
    g.viewport(0, 0, cv.width, cv.height);
    g.clearColor(1, 1, 1, 1);
    g.enable(g.DEPTH_TEST);
    g.clear(g.COLOR_BUFFER_BIT | g.DEPTH_BUFFER_BIT);
    const ca = Math.cos(v.a),
      sa = Math.sin(v.a),
      ce = Math.cos(v.e),
      se = Math.sin(v.e),
      X = [ca, sa, 0],
      Y = [-sa * se, ca * se, ce],
      Z = [sa * ce, -ca * ce, se];
    const k = 0.92 / v.R,
      kx = w > hh ? (k * hh) / w : k,
      ky = w > hh ? k : (k * w) / hh,
      kz = -0.5 / v.R,
      dd = (q, s) => -s * (q[0] * v.c[0] + q[1] * v.c[1] + q[2] * v.c[2]);
    g.uniformMatrix4fv(ctx.m, false, [
      X[0] * kx,
      Y[0] * ky,
      Z[0] * kz,
      0,
      X[1] * kx,
      Y[1] * ky,
      Z[1] * kz,
      0,
      X[2] * kx,
      Y[2] * ky,
      Z[2] * kz,
      0,
      dd(X, kx),
      dd(Y, ky),
      dd(Z, kz),
      1,
    ]);
    g.uniformMatrix3fv(ctx.r, false, [X[0], Y[0], Z[0], X[1], Y[1], Z[1], X[2], Y[2], Z[2]]);
    const bind = (b, l) => {
      g.bindBuffer(g.ARRAY_BUFFER, b);
      g.enableVertexAttribArray(l);
      g.vertexAttribPointer(l, 3, g.FLOAT, false, 0, 0);
    };
    g.enable(g.POLYGON_OFFSET_FILL);
    g.polygonOffset(1, 1);
    bind(v.pos, ctx.p);
    bind(v.nor, ctx.n);
    g.uniform4f(ctx.c, 1, 1, 1, 1);
    g.drawArrays(g.TRIANGLES, 0, v.nT);
    g.disable(g.POLYGON_OFFSET_FILL);
    g.disableVertexAttribArray(ctx.n);
    g.vertexAttrib3f(ctx.n, 0, 0, 1);
    bind(v.lin, ctx.p);
    g.uniform4f(ctx.c, 0.078, 0.094, 0.114, 0);
    g.drawArrays(g.LINES, 0, v.nL);
  };
  let from = null;
  box.addEventListener('pointerdown', (e) => {
    from = [e.clientX, e.clientY, v.a, v.e];
    box.setPointerCapture(e.pointerId);
  });
  box.addEventListener('pointermove', (e) => {
    if (!from) return;
    v.a = from[2] - (e.clientX - from[0]) * 0.01;
    v.e = Math.max(-1.5, Math.min(1.5, from[3] + (e.clientY - from[1]) * 0.01));
    draw();
  });
  box.addEventListener('pointerup', () => {
    from = null;
  });
  requestAnimationFrame(draw);
  return box;
}
