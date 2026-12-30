import { clamp, dither, mix, noise, seeded } from './noise';

/**
 * The ink that brings the other theme, black for night and white for day: it bursts out of the theme
 * button in long arms, thickens until it covers the page, and tears scraps off on its way. All of
 * it is one map of when each world pixel gets wet, so a frame is a comparison per pixel.
 * Times run from 0 to 1 over the whole switch; positions are world pixels.
 */
export type Ink = {
  W: number;
  H: number;
  from: Point;
  /** When each pixel gets wet. */
  wet: Float32Array;
  /** When the last pixel of each 2x2 block gets wet. The page under the ink changes by the block. */
  block: Float32Array;
  /** Pixels that shine while the ink is fresh. */
  shine: Uint8Array;
  scraps: Scrap[];
};
type Point = { x: number; y: number };
/** A piece of the old page, torn off at `at` and pulled into the button. */
export type Scrap = { x: number; y: number; w: number; h: number; at: number; dur: number; bend: number; /** Pixels missing at the left and right of each row. */ torn: Array<[number, number]> };

/** Fresh ink is solid. The new page shows through a block this long after it got wet. */
const DRY = 0.18;
/** How long the change from ink to the new page takes, dithered. */
const DRYING = 0.08;
/** The last pixel is wet by then, which leaves it time to dry. */
const LAST = 0.8;
const PER_BUCKET = 4;

export function createInk(W: number, H: number, from: Point): Ink {
  const rnd = seeded(7);
  const time = new Float32Array(W * H).fill(Number.POSITIVE_INFINITY);
  const shine = new Uint8Array(W * H);
  const buckets: Array<number[] | undefined> = [];
  const reach = (i: number, t: number) => {
    if (t >= time[i]) return;
    time[i] = t;
    const bucket = buckets[Math.floor(t * PER_BUCKET)];
    if (bucket) bucket.push(i);
    else buckets[Math.floor(t * PER_BUCKET)] = [i];
  };
  const plant = (x: number, y: number, t: number, lit = false) => {
    if (x < 0 || y < 0 || x >= W || y >= H) return;
    const i = Math.floor(y) * W + Math.floor(x);
    reach(i, t);
    if (lit) shine[i] = 1;
  };
  /** An arm that wanders, forks and grows short barbs. `slow` is the time it takes per pixel. */
  const grow = (x: number, y: number, angle: number, t: number, length: number, slow: number, depth: number) => {
    let half = depth ? 0.8 : 2.4;
    for (let i = 0; i < length; i++) {
      angle += (rnd() - 0.5) * 0.42;
      x += Math.cos(angle);
      y += Math.sin(angle);
      t += slow;
      for (let k = -half; k <= half; k++) plant(x - Math.sin(angle) * k, y + Math.cos(angle) * k, t + Math.abs(k) * 0.7, k === -half);
      half *= 0.994;
      if (depth < 3 && rnd() < 0.055) grow(x, y, angle + (rnd() < 0.5 ? -1 : 1) * (0.5 + rnd() * 0.8), t, (18 + rnd() * 34) / (depth + 1), slow * 1.25, depth + 1);
      if (rnd() < 0.09) {
        const side = angle + (rnd() < 0.5 ? 1.2 : -1.2);
        const barb = 5 + rnd() * 5;
        for (let b = 0; b < barb; b++) plant(x + Math.cos(side) * b, y + Math.sin(side) * b, t + b * 1.1);
      }
    }
  };

  const size = Math.max(W, H) / 320;
  plant(clamp(from.x, 0, W - 1), clamp(from.y, 0, H - 1), 0);
  for (let i = 0; i < 26; i++) plant(from.x + (rnd() - 0.5) * 8, from.y + (rnd() - 0.5) * 8, 0);
  // From straight down round to the left, since the button is at the top right. Every third arm is quick.
  for (let i = 0; i < 15; i++) {
    const quick = i % 3 === 1;
    grow(from.x, from.y, 1.25 + (i / 14) * 1.98 + (rnd() - 0.5) * 0.12, quick ? rnd() * 5 : 14 + rnd() * 60, (120 + rnd() * 210) * size, quick ? 0.13 + rnd() * 0.06 : 0.34 + rnd() * 0.3, 0);
  }
  for (let i = 0; i < 5; i++) grow(from.x, from.y, 0.1 + i * 0.28, rnd() * 8, (22 + rnd() * 60) * size, 0.45, 1);

  // The arms thicken: ink spreads from pixel to pixel, slower over rough patches, soonest first.
  const cost = new Float32Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) cost[y * W + x] = 3.2 + noise(x * 3.2, y * 3.2) ** 3 * 60;
  const done = new Uint8Array(W * H);
  for (let b = 0; b < buckets.length; b++) {
    for (const i of buckets[b] ?? []) {
      if (done[i]) continue;
      done[i] = 1;
      const x = i % W;
      const y = (i - x) / W;
      for (let ny = Math.max(0, y - 1); ny <= Math.min(H - 1, y + 1); ny++)
        for (let nx = Math.max(0, x - 1); nx <= Math.min(W - 1, x + 1); nx++) {
          const j = ny * W + nx;
          if (!done[j]) reach(j, time[i] + cost[j] * (nx !== x && ny !== y ? 1.41 : 1));
        }
    }
  }

  const wet = pace(time);
  const BW = Math.ceil(W / 2);
  const block = new Float32Array(BW * Math.ceil(H / 2));
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) block[(y >> 1) * BW + (x >> 1)] = Math.max(block[(y >> 1) * BW + (x >> 1)], wet[y * W + x]);

  const scraps = Array.from({ length: Math.round((W * H) / 2600) }, (): Scrap => {
    const w = 8 + Math.floor(rnd() * 24);
    const h = 5 + Math.floor(rnd() * 11);
    const x = Math.floor(rnd() * (W - w));
    const y = Math.floor(rnd() * (H - h));
    return {
      x,
      y,
      w,
      h,
      at: wet[(y + (h >> 1)) * W + x + (w >> 1)] + 0.02,
      dur: 0.2 + rnd() * 0.12,
      bend: (rnd() - 0.5) * 50,
      torn: Array.from({ length: h }, () => [Math.round(rnd() * 3), Math.round(rnd() * 3)]),
    };
  });
  return { W, H, from, wet, block, shine, scraps };
}

/** Respaces the times so the page fills at a set pace whatever its shape: a tenth in the first quarter, then faster. */
function pace(time: Float32Array) {
  const BINS = 4096;
  let last = 0;
  for (const t of time) last = Math.max(last, t);
  const bin = (t: number) => Math.min(BINS - 1, Math.floor((t / last) * BINS));
  const before = new Float32Array(BINS + 1);
  for (const t of time) before[bin(t) + 1]++;
  for (let i = 0; i < BINS; i++) before[i + 1] += before[i];
  const at = before.map((n) => (n / time.length) ** 0.56 * LAST);
  return time.map((t) => at[bin(t)]);
}

const abgr = (r: number, g: number, b: number) => (0xff000000 | (b << 16) | (g << 8) | r) >>> 0;
const BLACK_INK = { body: abgr(0, 0, 0), rim: abgr(10, 28, 38), sheen: abgr(44, 85, 102), glint: abgr(143, 196, 210) };
const WHITE_INK = { body: abgr(255, 255, 255), rim: abgr(214, 228, 236), sheen: abgr(176, 204, 218), glint: abgr(112, 158, 180) };

/** One frame of the ink itself; dry and untouched pixels are left clear. */
export function drawInk(px: Uint32Array, { W, H, wet, block, shine }: Ink, now: number, toNight: boolean) {
  const { body, rim, sheen, glint } = toNight ? BLACK_INK : WHITE_INK;
  px.fill(0);
  const BW = Math.ceil(W / 2);
  for (let y = 0, i = 0; y < H; y++)
    for (let x = 0; x < W; x++, i++) {
      if (wet[i] > now) continue;
      const age = now - block[(y >> 1) * BW + (x >> 1)];
      const edge = (x > 0 && wet[i - 1] > now) || (x < W - 1 && wet[i + 1] > now) || (y > 0 && wet[i - W] > now) || (y < H - 1 && wet[i + W] > now);
      if (edge) px[i] = rim;
      else if (age < DRY && (age - DRY + DRYING) / DRYING < dither(x, y)) {
        const gloss = shine[i] ? noise(x * 2.3, y * 2.3) : 0;
        px[i] = gloss > 0.62 ? glint : gloss > 0.42 ? sheen : body;
      }
    }
}

/** How many steps the page under the ink changes in. Each is shorter than ink stays solid. */
export const STEPS = 24;

/**
 * The part of the page that is the new theme during step `step`, as an SVG path in CSS pixels. Its
 * edge is always under solid ink, so it can lag behind the drawing without showing.
 */
export function dryPath({ W, H, block }: Ink, step: number, P: number, origin: Point) {
  const now = step / STEPS - 0.02;
  const BW = Math.ceil(W / 2);
  const BH = Math.ceil(H / 2);
  const S = P * 2;
  let path = 'M0 0';
  // Dry runs in each row, joined with the same run in the row above.
  let open = new Map<number, number>();
  for (let y = 0; y <= BH; y++) {
    const next = new Map<number, number>();
    for (let x = 0; y < BH && x < BW; x++) {
      if (block[y * BW + x] > now) continue;
      const start = x;
      while (x < BW && block[y * BW + x] <= now) x++;
      const run = start * BW * 2 + x;
      next.set(run, open.get(run) ?? y);
    }
    for (const [run, top] of open) {
      if (next.get(run) === top) continue;
      const x1 = run % (BW * 2);
      const x0 = (run - x1) / (BW * 2);
      path += `M${x0 * S + origin.x} ${top * S + origin.y}h${(x1 - x0) * S}v${(y - top) * S}h${(x0 - x1) * S}z`;
    }
    open = next;
  }
  return path;
}

/** Copies the scraps in the air from `page`, a picture of the old page, onto `g`. Both are in CSS pixels. */
export function drawScraps(g: CanvasRenderingContext2D, page: CanvasImageSource, { scraps, from }: Ink, now: number, P: number) {
  for (const s of scraps) {
    const q = (now - s.at) / s.dur;
    if (q <= 0 || q >= 1) continue;
    const pull = q * q * (0.6 + 0.4 * q);
    const size = 1 - pull * 0.75;
    const lift = Math.sin(q * Math.PI) * s.bend;
    const x = Math.round(mix(s.x, from.x, pull) + lift * 0.3);
    const y = Math.round(mix(s.y, from.y, pull) + lift * 0.4);
    s.torn.forEach(([left, right], row) => {
      const w = s.w - left - right;
      const wave = Math.round(Math.sin(row / 3 + q * 9) * 2 * q);
      g.drawImage(page, (s.x + left) * P, (s.y + row) * P, w * P, P, (x + Math.round(left * size) + wave) * P, (y + Math.round(row * size)) * P, Math.max(1, Math.round(w * size)) * P, P);
    });
  }
}
