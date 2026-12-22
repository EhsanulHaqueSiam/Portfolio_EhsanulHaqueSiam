/** Small math shared by the world: seeded random, tiling noise and the ordered dither. */

export const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export const smooth = (a: number, b: number, v: number) => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

export const seeded = (seed: number) => () => {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return seed / 4294967296;
};

/** 4x4 ordered dither thresholds in 0..1. Index with `((y & 3) << 2) | (x & 3)`. */
export const BAYER = Float32Array.from([0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5], (v) => (v + 0.5) / 16);
export const dither = (x: number, y: number) => BAYER[((y & 3) << 2) | (x & 3)];

let field: Float32Array | null = null;
/** 256x256 tiling value noise, three octaves, made on first use so importing this costs nothing. */
function build() {
  const out = new Float32Array(65536);
  for (const [f, amp] of [
    [16, 0.55],
    [32, 0.3],
    [64, 0.15],
  ]) {
    const r = seeded(f * 7 + 3);
    const g = Float32Array.from({ length: f * f }, r);
    const k = 256 / f;
    for (let y = 0; y < 256; y++) {
      const y0 = (y / k) | 0;
      const v = y / k - y0;
      const t = v * v * (3 - 2 * v);
      const row = y0 * f;
      const next = ((y0 + 1) % f) * f;
      for (let x = 0; x < 256; x++) {
        const x0 = (x / k) | 0;
        const u = x / k - x0;
        const s = u * u * (3 - 2 * u);
        const x1 = (x0 + 1) % f;
        const a = g[row + x0];
        const b = g[row + x1];
        const c = g[next + x0];
        out[(y << 8) | x] += amp * (a + (b - a) * s + (c - a) * t + (a - b - c + g[next + x1]) * s * t);
      }
    }
  }
  return out;
}

/** 2D noise in 0..1 at whole-pixel coordinates (fractions are dropped). */
export function noise(x: number, y: number) {
  field ??= build();
  return field[((y & 255) << 8) | (x & 255)];
}

/** Smooth 1D noise in 0..1. */
export function noise1(x: number) {
  const i = Math.floor(x);
  const f = x - i;
  const s = f * f * (3 - 2 * f);
  return noise(i * 13, 7) * (1 - s) + noise(i * 13 + 13, 7) * s;
}
