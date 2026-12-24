import { BAYER, clamp, noise } from './noise';
import { M, px, SNOW } from './ramps';
import type { Ball, Man, Shelf, Snow } from './snow';

type Put = (x: number, y: number, v: number) => void;
type View = Snow['view'];
const TONES = [SNOW.deep, SNOW.shade, SNOW.body, SNOW.lit];

/** One shelf of snow: lit where it faces the light, dithered down to its shaded foot. */
function lay(put: Put, { scene: { W, H }, land, t }: View, cam: number, s: Shelf) {
  for (let x = 0; x < W; x++) {
    const g = s.ground[x];
    if (Number.isNaN(g) || s.snow[x] < 0.35) continue;
    const y0 = Math.round(g - s.snow[x]) - cam;
    const y1 = Math.round(g) - cam + (s === land ? 2 : 0);
    if (y1 < 0 || y0 > H) continue;
    const l = Math.max(0, x - 2);
    const r = Math.min(W - 1, x + 2);
    const hl = Number.isNaN(s.ground[l]) ? g - s.snow[x] : s.ground[l] - s.snow[l];
    const hr = Number.isNaN(s.ground[r]) ? g - s.snow[x] : s.ground[r] - s.snow[r];
    // The moon and the sun are on the right.
    const lit = clamp((hr - hl) * 0.22, -1, 1);
    for (let y = y0; y <= y1; y++) {
      const k = y - y0;
      const tone = (s === land ? 3.1 : 2.75) + lit * 0.9 - (s === land ? Math.min(k * 0.27, (k / Math.max(6, y1 - y0)) * 3) : k * 0.4) + (BAYER[(((y + cam) & 3) << 2) | (x & 3)] - 0.5) * 0.8;
      put(x, y, TONES[clamp(Math.round(tone), k < 1 ? 2 : 0, 3)]);
    }
    if (noise(x * 13, (g | 0) * 3) > 0.7 && Math.sin(t * 1.6 + x * 1.3) > 0.93) put(x, y0, SNOW.glint);
  }
}
function disc(put: Put, { scene: { H } }: View, cam: number, b: Ball) {
  const sy = b.y - cam;
  if (sy < -14 || sy > H + 14) return;
  const wide = 1 + b.squash * 0.14;
  const R = Math.ceil(b.r * 1.2) + 1;
  const cx = Math.round(b.x);
  const cy = Math.round(sy + b.squash * b.r * 0.1);
  for (let j = -R; j <= R; j++)
    for (let i = -R; i <= R; i++) {
      const nx = i / (b.r * wide);
      const ny = (j * wide) / b.r;
      const d = Math.hypot(nx, ny);
      const a = Math.atan2(ny, nx) - b.rot;
      const edge = 1 + (Math.sin(a * 2) * 0.05 + Math.sin(a * 3 + 1) * 0.035) * Math.min(1, b.r / 5);
      if (d > edge) continue;
      let tone = 2.35 + nx * 0.75 - ny * 1.15 - d * d * 0.35 + (BAYER[((j & 3) << 2) | (i & 3)] - 0.5) * 0.75;
      // Dents that turn with it, so rolling reads as rolling.
      if (b.r > 3.4) for (const [da, dr] of [[0.4, 0.55], [2.3, 0.7], [4.2, 0.45], [5.3, 0.78]]) if (Math.hypot(nx - Math.cos(b.rot + da) * dr, ny - Math.sin(b.rot + da) * dr) < 0.15) tone -= 1.1;
      put(cx + i, cy + j, TONES[clamp(Math.round(tone), 0, 3)]);
    }
}
const line = (put: Put, x0: number, y0: number, x1: number, y1: number, v: number) => {
  const n = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))));
  for (let i = 0; i <= n; i++) put(Math.round(x0 + ((x1 - x0) * i) / n), Math.round(y0 + ((y1 - y0) * i) / n), v);
};
/** Face, twigs, buttons and scarf. */
function dress(put: Put, { t, wind, ptr }: View, cam: number, m: Man) {
  const n = m.balls.length;
  const head = m.balls[n - 1];
  const body = m.balls[Math.max(0, n - 2)];
  const age = t - m.born;
  const hx = Math.round(head.x);
  const hy = Math.round(head.y - cam);
  // Twigs grow out, wave when happy or when the pointer is close.
  const grow = clamp(age * 4 - 0.4, 0, 1) || (n > 2 ? 1 : 0);
  const close = Math.hypot(ptr.x - head.x, ptr.y - head.y) < 34;
  for (const side of [-1, 1]) {
    const wave = m.joy > 0 || (close && side === Math.sign(ptr.x - head.x)) ? Math.sin(t * 11) * 3 - 6 : -2 + Math.sin(t * 1.3 + side) * 0.7;
    const ax = body.x + side * body.r * 0.86;
    const ay = body.y - cam - 1;
    const bx = ax + side * 7 * grow;
    const by = ay + wave * grow;
    line(put, ax, ay, bx, by, SNOW.twig);
    if (grow > 0.8) {
      line(put, ax + side * 4, ay + wave * 0.6, ax + side * 5.5, ay + wave * 0.6 - 3, SNOW.twig);
      line(put, bx, by, bx + side * 2, by + 1, SNOW.twig);
    }
  }
  if (n > 2) for (const k of [-0.25, 0.3]) put(body.x + m.gx, body.y - cam + body.r * k + 2, SNOW.coal);
  if (age > 0.12) {
    const ex = hx + m.gx * head.r * 0.38;
    const ey = hy + m.gy * head.r * 0.3 - head.r * 0.18;
    const gap = Math.max(1.6, head.r * 0.34);
    const blink = t % 4.3 > 4.15;
    for (const s of [-1, 1]) {
      put(Math.round(ex + s * gap), Math.round(ey), SNOW.coal);
      if (!blink) put(Math.round(ex + s * gap), Math.round(ey) - 1, SNOW.coal);
    }
    const nx = ex + m.gx * 0.6;
    const ny = ey + 2;
    const len = head.r * 0.95 * Math.max(0.12, Math.hypot(m.gx, m.gy)) * clamp(age * 5, 0, 1);
    const g = Math.hypot(m.gx, m.gy) || 1;
    line(put, nx, ny + 1, nx + (m.gx / g) * len * 0.55, ny + 1 + (m.gy / g) * len * 0.6, SNOW.carrotDark);
    line(put, nx, ny, nx + (m.gx / g) * len, ny + (m.gy / g) * len * 0.8, SNOW.carrot);
    put(nx + 1, ny, SNOW.carrot);
    if (m.hat || m.joy > 0) for (const [i, j] of [[-2, 0], [-1, 1], [0, 1], [1, 1], [2, 0]]) put(Math.round(ex + i), Math.round(ey + 4 + j), SNOW.coal);
  }
  if (n > 2) {
    const ny = Math.round(head.y - cam + head.r * 0.82);
    const w = Math.round(head.r * 0.9);
    for (let j = 0; j < 3; j++) for (let i = -w - (j === 1 ? 1 : 0); i <= w + (j === 1 ? 1 : 0); i++) put(hx + i, ny + j, j === 2 ? SNOW.scarfDark : (i & 3) === 1 ? SNOW.scarfLit : SNOW.scarf);
    const long = Math.round(clamp(age * 14, 2, 8));
    for (let j = 0; j < long; j++) for (let i = 0; i < 3; i++) put(hx + Math.round(w * 0.35) + i + Math.round(Math.sin(t * 2.2 + j * 0.45) * j * 0.05 * (1 + Math.abs(wind) * 0.12) + wind * j * 0.006), ny + 3 + j, j === long - 2 ? SNOW.scarfLit : i === 2 ? SNOW.scarfDark : SNOW.scarf);
  }
}
/** A red hat with a white brim; the tip flops with the wind. */
function santaHat(put: Put, { t, wind, hat }: View, cam: number) {
  const x = Math.round(hat.x);
  const y = Math.round(hat.y - cam);
  const flop = clamp(wind * 0.05 + Math.sin(t * 1.7) * 0.4 + 1.6, -4, 4);
  for (let j = 2; j < 9; j++) {
    const w = 4.4 * (1 - (j - 2) / 8);
    const c = flop * ((j - 2) / 7) ** 2;
    for (let i = -Math.round(w); i <= Math.round(w); i++) put(x + Math.round(c) + i, y - j, i < -w * 0.4 ? SNOW.scarfDark : i > w * 0.35 ? SNOW.scarfLit : SNOW.scarf);
  }
  for (let i = -5; i <= 5; i++) for (const j of [0, 1]) if (Math.abs(i) < 5 || j === 0) put(x + i, y - j, j ? SNOW.lit : SNOW.body);
  for (const [i, j] of [[0, 0], [1, 0], [0, 1], [1, 1]]) put(x + Math.round(flop) + i, y - 9 - j, SNOW.lit);
}

/** Snow on the ground and everything made of it. Call after the scenery. */
export function drawBack(put: Put, v: View, cam: number) {
  const { scene, shelves, balls, men, bits, cracks, hat, moon } = v;
  const { H, orb } = scene;
  if (cam < H * 1.6) {
    if (cracks.length) for (const c of cracks) put(c.x, c.y - cam, px(M.water, 3));
    if (!hat.on && !hat.held && !hat.air) santaHat(put, v, cam);
    for (const s of shelves) lay(put, v, cam, s);
    if (moon > 0) {
      const mx = Math.round(orb.x);
      const my = Math.round(orb.y - cam * 0.55);
      const q = Math.round(orb.r * 0.3);
      for (const s of [-1, 1]) for (let j = -3; j < 4; j++) for (let i = -2; i < 3; i++) if (Math.abs(i) + Math.abs(j) < 5) put(mx + s * q + i, my - 5 + j, SNOW.coal);
      for (let j = -4; j < 5; j++) for (let i = -4; i < 5; i++) if (i * i + j * j < 17) put(mx + i, my + Math.round(q * 0.9) + j, SNOW.coal);
    }
  }
  for (const b of balls) if (b.state !== 'held' && b.state !== 'stack') disc(put, v, cam, b);
  for (const m of men) {
    for (const b of m.balls) disc(put, v, cam, b);
    dress(put, v, cam, m);
  }
  if (hat.on || hat.air) santaHat(put, v, cam);
  for (const b of bits) put(b.x, b.y - cam, b.v);
}
/** What is in front of the cat: its snow, falling flakes, the ball in your hand and hits on the glass. */
export function drawFront(put: Put, v: View, cam: number) {
  const { scene, splats, flakes, falling, hat, held, cat, catSnow } = v;
  const { W, H, pool, cliff } = scene;
  if (cat.pose === 'sit' && cam < H) {
    const cx = Math.round(cat.x);
    const cy = Math.round(cat.y);
    if (catSnow > 0.3) for (let i = 3; i < 7; i++) put(cx + i, cy + 1, SNOW.body);
    if (catSnow > 0.5) for (let i = 8; i < 12; i++) put(cx + i, cy + 6, SNOW.body);
    if (catSnow > 0.8) for (const i of [4, 5]) put(cx + i, cy, SNOW.lit);
    // Its winter scarf.
    for (let i = 2; i < 8; i++) put(cx + i, cy + 7, i === 4 ? SNOW.scarfLit : SNOW.scarf);
    put(cx + 7, cy + 8, SNOW.scarfDark);
    put(cx + 7, cy + 9, SNOW.scarf);
    if (hat.on === 'cat') santaHat(put, v, cam);
  }
  for (let i = 0; i < falling; i++) {
    const f = flakes[i];
    const y = f.y + cam;
    if (y > pool - 2) continue;
    const x = Math.round(f.x);
    const over = y > cliff[clamp(x, 0, W - 1)];
    if (over && f.z < 0.6) continue;
    put(x, f.y, f.z > 0.75 ? SNOW.lit : f.z > 0.35 ? SNOW.body : SNOW.shade);
    if (f.z > 0.93) put(x + 1, f.y, SNOW.body);
    if (f.z > 0.93) put(x, f.y + 1, SNOW.body);
  }
  if (held?.kind === 'ball') disc(put, v, cam, held.ball);
  if (hat.held) santaHat(put, v, cam);
  for (const s of splats) {
    const fade = clamp((s.age - 2) / 1.4, 0, 1);
    const R = s.r * Math.min(1, 0.55 + s.age * 9);
    const show = (i: number, j: number, v: number) => {
      const X = Math.round(s.x + i);
      const Y = Math.round(s.y + j);
      if (BAYER[((Y & 3) << 2) | (X & 3)] >= fade) put(X, Y, v);
    };
    const n = Math.ceil(R * 1.8);
    for (let j = -n; j <= n; j++)
      for (let i = -n; i <= n; i++) {
        const a = Math.atan2(j, i) + Math.PI;
        // Lobes that close on themselves at the seam.
        const arm = R * (1 + 0.1 * Math.sin(a * 3 + s.seed) + 0.12 * Math.sin(a * 7 + s.seed * 2.3) + 0.09 * Math.sin(a * 11 + s.seed));
        const k = Math.hypot(i, j) / arm;
        if (k < 1) show(i, j, k > 0.84 ? SNOW.shade : (i - j) / arm > 0.25 ? SNOW.lit : SNOW.body);
      }
    for (let k = 0; k < 14; k++) {
      const a = k * 0.45 + s.seed;
      const far = R * (1.45 + 0.4 * Math.sin(k * 2.1 + s.seed));
      show(Math.cos(a) * far, Math.sin(a) * far, SNOW.lit);
      if (k & 1) show(Math.cos(a) * far + 1, Math.sin(a) * far, SNOW.body);
    }
    for (let k = 0; k < 3; k++) {
      const x = R * (-0.5 + k * 0.5);
      const long = Math.min(5 + k * 4, s.age * (3 + k * 2.4));
      for (let j = 0; j < long; j++) show(x, R * 0.8 + j, j > long - 2 ? SNOW.lit : SNOW.body);
    }
  }
}
