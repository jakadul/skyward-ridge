// Seeded randomness and smooth 2D noise for the island: mulberry32 for picks, value noise with
// fractal and ridged sums for the terrain, all deterministic from one seed.

export function makeRandom(seed) {
  let a = seed >>> 0;
  return function random() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function makeNoise(seed) {
  const random = makeRandom(seed);
  const perm = new Uint8Array(512);
  const values = new Float32Array(256);
  for (let i = 0; i < 256; i += 1) { perm[i] = i; values[i] = random(); }
  for (let i = 255; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    const t = perm[i]; perm[i] = perm[j]; perm[j] = t;
  }
  for (let i = 0; i < 256; i += 1) perm[i + 256] = perm[i];

  const fade = (t) => t * t * (3 - 2 * t);
  function value(x, y) {
    const xi = Math.floor(x), yi = Math.floor(y);
    const xf = x - xi, yf = y - yi;
    const X = xi & 255, Y = yi & 255;
    const v00 = values[perm[X + perm[Y]]];
    const v10 = values[perm[X + 1 + perm[Y]]];
    const v01 = values[perm[X + perm[Y + 1]]];
    const v11 = values[perm[X + 1 + perm[Y + 1]]];
    const u = fade(xf), v = fade(yf);
    return (v00 * (1 - u) + v10 * u) * (1 - v) + (v01 * (1 - u) + v11 * u) * v;
  }
  function fbm(x, y, octaves = 5) {
    let sum = 0, amp = 0.5, freq = 1, norm = 0;
    for (let o = 0; o < octaves; o += 1) {
      sum += value(x * freq, y * freq) * amp;
      norm += amp; amp *= 0.5; freq *= 2.03;
    }
    return sum / norm;
  }
  function ridged(x, y, octaves = 4) {
    let sum = 0, amp = 0.55, freq = 1, norm = 0;
    for (let o = 0; o < octaves; o += 1) {
      const n = 1 - Math.abs(value(x * freq, y * freq) * 2 - 1);
      sum += n * n * amp;
      norm += amp; amp *= 0.5; freq *= 2.1;
    }
    return sum / norm;
  }
  return { value, fbm, ridged };
}

export const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export function smoothstep(e0, e1, x) {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
}
