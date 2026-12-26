// SHA-256 of a text, and one fixed way to write an object as text, so that the same content always has the same checksum. Pure.
const K = (() => {
  const o = [],
    isP = (n) => {
      for (let i = 2; i * i <= n; i++) if (n % i === 0) return false;
      return true;
    };
  for (let n = 2; o.length < 64; n++) if (isP(n)) o.push(Math.floor((Math.cbrt(n) % 1) * 2 ** 32) >>> 0);
  return o;
})();
export function sha256(text) {
  const d = typeof text === 'string' ? new TextEncoder().encode(text) : text,
    n = d.length,
    m = new Uint8Array(((n + 72) >> 6) << 6),
    v = new DataView(m.buffer),
    H = new Uint32Array([0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19]),
    W = new Uint32Array(64),
    R = (x, k) => (x >>> k) | (x << (32 - k));
  m.set(d);
  m[n] = 128;
  v.setUint32(m.length - 8, Math.floor(n / 2 ** 29));
  v.setUint32(m.length - 4, (n << 3) >>> 0);
  for (let p = 0; p < m.length; p += 64) {
    for (let i = 0; i < 64; i++)
      W[i] =
        i < 16
          ? v.getUint32(p + i * 4)
          : (W[i - 16] +
              (R(W[i - 15], 7) ^ R(W[i - 15], 18) ^ (W[i - 15] >>> 3)) +
              W[i - 7] +
              (R(W[i - 2], 17) ^ R(W[i - 2], 19) ^ (W[i - 2] >>> 10))) >>>
            0;
    let [a, b, c, e, f, g, h, j] = H;
    for (let i = 0; i < 64; i++) {
      const x = (j + (R(f, 6) ^ R(f, 11) ^ R(f, 25)) + ((f & g) ^ (~f & h)) + K[i] + W[i]) >>> 0,
        y = ((R(a, 2) ^ R(a, 13) ^ R(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) >>> 0;
      j = h;
      h = g;
      g = f;
      f = (e + x) >>> 0;
      e = c;
      c = b;
      b = a;
      a = (x + y) >>> 0;
    }
    [a, b, c, e, f, g, h, j].forEach((x, i) => {
      H[i] = (H[i] + x) >>> 0;
    });
  }
  return [...H].map((x) => x.toString(16).padStart(8, '0')).join('');
}
// Keys in order, no spaces, empty values left out.
export const canonical = (o) =>
  Array.isArray(o)
    ? `[${o.map(canonical).join(',')}]`
    : o && typeof o === 'object'
      ? `{${Object.keys(o)
          .filter((k) => o[k] !== undefined && o[k] !== null)
          .sort()
          .map((k) => JSON.stringify(k) + ':' + canonical(o[k]))
          .join(',')}}`
      : JSON.stringify(o ?? null);
export const digest = (o) => sha256(canonical(o));
