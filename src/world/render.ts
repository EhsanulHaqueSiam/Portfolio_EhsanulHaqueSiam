import { BAYER, clamp, noise, noise1, seeded, smooth } from './noise';
import { colorTable, M, type Material, px, SNOW, type Theme } from './ramps';
import { CHUNK_ROWS, moonPhase, type Scene } from './scene';
import type { Snow } from './snow';
import { drawBack, drawFront } from './snowart';
import { CAT, CAT_ASLEEP, CAT_BLINK, CAT_FLICK, CRAB, JELLY, type Sprite, TURTLE } from './sprites';

export type Light = { x: number; y: number; on: boolean };
export type CatPose = 'sit' | 'barrel' | 'bubble' | 'sleep';
type Spark = { x: number; y: number; vx: number; vy: number; age: number; wet: boolean };

/** Colors of the moving things. Night glows on black; day is painted on pale. */
const PAINT = {
  night: { far: 2, mid: 1, haze: [0, 4, 3, 3], fishTop: 8, fishLow: 6, jelly: 6, jellyLit: 7, kelp: px(M.water, 3), kelpLeaf: px(M.water, 4), stalk: px(M.water, 5), bulb: px(M.water, 8), bulbOff: px(M.water, 7), spark: px(M.water, 9), whale: px(M.water, 3), belly: px(M.water, 4), bubble: px(M.water, 8), turtle: M.water, crab: M.fish },
  day: { far: 6, mid: 4, haze: [0, 9, 8, 7], fishTop: 5, fishLow: 7, jelly: 7, jellyLit: 5, kelp: px(M.moss, 3), kelpLeaf: px(M.moss, 5), stalk: px(M.moss, 4), bulb: px(M.fish, 5), bulbOff: px(M.fish, 7), spark: px(M.fire, 7), whale: px(M.water, 3), belly: px(M.water, 5), bubble: px(M.water, 9), turtle: M.pine, crab: M.fish },
} as const;

/**
 * Draws one screen of the world at a time into a small canvas. Everything here is plain
 * arithmetic on byte buffers, about 2ms a frame on a laptop, so it can idle at 15fps.
 */
export function createRenderer(scene: Scene, { now = Date.now(), time = 0 }: { now?: number; time?: number } = {}) {
  const { W, H, pool, bed, floor, lip, fall, fire, orb, cliff, cave, depth, narrow, winter } = scene;
  const fb = new Uint8Array(W * H);
  const tables = { night: colorTable('night', winter), day: colorTable('day', winter) };
  const r = seeded(7);
  const flies = Array.from({ length: narrow ? 12 : 26 }, () => ({ x: r() * W, y: H * 0.5 + r() * (pool - H * 0.5), p: r() * 6.28, s: 0.5 + r() }));
  const fish = Array.from({ length: narrow ? 16 : 38 }, (_, i) => ({ x: r() * W, y: pool + 26 + r() * depth * 0.5, v: (i % 3 ? 1 : -1) * (0.25 + r() * 0.35), p: r() * 6.28, dy: 0 }));
  const snow = Array.from({ length: narrow ? 46 : 130 }, () => ({ x: r() * W, y: r() * H, s: r(), p: r() * 6.28 }));
  const birds = Array.from({ length: narrow ? 3 : 6 }, (_, i) => ({ x: r() * W, y: H * (0.16 + r() * 0.3), v: 5 + r() * 4, p: i * 1.7 }));
  const sparks: Spark[] = [];
  const cat = { x: 0, y: 0, pose: 'sit' as CatPose, placed: false };
  // Rows for the large swimmers, picked once per layout.
  const lanes = { whale: scene.lane(0.3, narrow ? 14 : 24), turtle: scene.lane(0.12, 12), jellies: [0.36, 0.46, 0.56, 0.66, 0.76, 0.86].map((k) => scene.lane(k, 24)) };
  let whale = W * 0.4;
  let turtle = W * 0.7;
  let t = time;
  let cam = 0;
  /** The snow a visitor plays with, when the page has it. */
  let drift: Snow | null = null;
  /** The row the falls are frozen down to. Without playable snow they stay frozen all winter. */
  let ice = -1;

  // Tonight's moon: phase from the date, seas from noise.
  const moon = new Uint8Array((2 * orb.r + 1) ** 2);
  const age = moonPhase(now);
  for (let y = -orb.r; y <= orb.r; y++) {
    const half = Math.sqrt(orb.r * orb.r - y * y);
    for (let x = -orb.r; x <= orb.r; x++) {
      if (x * x + y * y > orb.r * orb.r) continue;
      const edge = Math.cos(age * 2 * Math.PI) * half;
      const lit = age < 0.5 ? x > edge - 1 : x < -edge + 1;
      const sea = noise((x / orb.r) * 34 + 60, (y / orb.r) * 34 + 150);
      const pock = noise((x / orb.r) * 80 + 20, (y / orb.r) * 80 + 30);
      const limb = Math.hypot(x, y) > orb.r - 2 ? 1 : 0;
      moon[(y + orb.r) * (2 * orb.r + 1) + x + orb.r] = lit ? px(M.ice, clamp(Math.floor(8.4 - (sea > 0.53 ? 1.7 : 0) - (sea > 0.6 ? 0.9 : 0) - (pock > 0.62 ? 0.8 : 0) - limb), 3, 9)) : px(M.water, 4);
    }
  }

  /** How far into a hollow a creature may stray before it is hidden (0 to 255). */
  let shy = 90;
  const hidden = (x: number, y: number) => scene.hollowAt(x, y + cam) > shy;
  /** Set a pixel unless text sits there. */
  const put = (x: number, y: number, v: number) => {
    x |= 0;
    y |= 0;
    if (x >= 0 && x < W && y >= 0 && y < H && !hidden(x, y)) fb[y * W + x] = v;
  };
  const lift = (x: number, y: number, by: number, m?: Material) => {
    if (x < 0 || x >= W || y < 0 || y >= H || hidden(x, y)) return;
    const p = y * W + x;
    const v = fb[p];
    fb[p] = ((m ?? v >> 4) << 4) | clamp((v & 15) + by, 0, 9);
  };
  const glow = (x: number, y: number, rad: number, by: number, m?: Material) => {
    x |= 0;
    y |= 0;
    for (let j = -rad; j <= rad; j++) for (let i = -rad; i <= rad; i++) if (1 - Math.hypot(i, j) / rad > BAYER[(((y + j) & 3) << 2) | ((x + i) & 3)] * 0.9) lift(x + i, y + j, by, m);
  };
  const sprite = (s: Sprite, x: number, y: number, body: number, detail = body, flip = false) => {
    for (let j = 0; j < s.length; j++) {
      const row = s[j];
      for (let i = 0; i < row.length; i++) {
        const c = row[flip ? row.length - 1 - i : i];
        if (c !== '.') put(x + i, y + j, c === 'x' ? body : detail);
      }
    }
  };

  /** Moves the living things on by `dt` seconds. */
  function step(dt: number, light: Light) {
    t += dt;
    whale += dt * 5;
    if (whale > W + 130) whale = -90;
    turtle -= dt * 7;
    if (turtle < -30) turtle = W + 20;
    for (const b of birds) {
      b.x += b.v * dt;
      if (b.x > W + 10) b.x = -10;
    }
    for (const f of fish) {
      f.x += f.v * dt * 22;
      if (f.x > W + 6) f.x = -6;
      if (f.x < -6) f.x = W + 6;
      const dx = f.x - light.x;
      const dy = f.y + f.dy - cam - light.y;
      const d = Math.hypot(dx, dy) || 1;
      if (light.on && d < 26) {
        f.x += (dx / d) * dt * 60;
        f.dy += (dy / d) * dt * 60;
      }
      f.dy *= 0.97;
    }
    if (light.on) {
      for (const f of flies) {
        const dx = light.x - f.x;
        const dy = light.y + cam - f.y;
        const d = Math.hypot(dx, dy);
        if (d < 60 && d > 9) {
          f.x += (dx / d) * dt * 16;
          f.y += (dy / d) * dt * 16;
        }
      }
    }
    for (let i = sparks.length - 1; i >= 0; i--) {
      const s = sparks[i];
      s.age += dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      if (s.wet) s.vx *= 0.96;
      else s.vy += 90 * dt;
      if (s.age > (s.wet ? 1.6 : 0.8)) sparks.splice(i, 1);
    }
  }

  /** A click: bubbles under water, droplets above it. */
  function burst(x: number, y: number) {
    const wet = y + cam > pool && y + cam < bed;
    for (let i = 0; i < 14; i++) {
      const a = Math.random() * 6.28;
      const v = 8 + Math.random() * (wet ? 14 : 46);
      sparks.push({ x, y: y + cam, vx: Math.cos(a) * v, vy: wet ? -18 - Math.random() * 26 : Math.sin(a) * v - 26, age: 0, wet });
    }
  }

  function backdrop(day: boolean, appear: number) {
    const skyFade = cam * 0.25;
    const halo = orb.r * (day ? 2.6 : 2.3);
    const oy = orb.y - cam * 0.55;
    const orbR = day ? orb.r * 0.62 : orb.r;
    const size = 2 * orb.r + 1;
    const ridgeA = H * 0.6 - cam * 0.42;
    const ridgeB = H * 0.68 - cam * 0.6;
    const peaks = new Float32Array(W);
    const hills = new Float32Array(W);
    if (cam < H) {
      for (let x = 0; x < W; x++) {
        const n = 1 - Math.abs(2 * noise1(x * (narrow ? 0.05 : 0.024) + 3) - 1);
        peaks[x] = ridgeA - (n * n * H * 0.25 + noise1(x * 0.16) * 7) * smooth(0.06, 0.3, Math.abs(x - orb.x) / W);
        hills[x] = ridgeB - noise1(x * 0.03 + 40) * H * 0.12 - noise1(x * 0.3) * 4 - (noise(x * 7, 4) > 0.56 ? 3 : 0);
        // Both ridges dip where the moon or sun rises, so most of it always shows.
        const near = 1 - smooth(orb.r * 0.9, orb.r * 2.4, Math.abs(x - orb.x));
        peaks[x] += near * Math.max(0, orb.y + orb.r * 0.6 - cam * 0.42 - peaks[x]);
        hills[x] += near * Math.max(0, orb.y + orb.r * 0.72 - cam * 0.6 - hills[x]);
      }
    }
    for (let sy = 0; sy < H; sy++) {
      const y = sy + cam;
      const c = scene.chunk(y);
      const row = (y % CHUNK_ROWS) * W;
      const q = y - pool;
      const d = q / depth;
      const falling = y >= lip && y <= pool;
      const k = (y - lip) / (pool - lip);
      const half = falling ? fall.w * (0.86 + 0.24 * Math.sqrt(k)) + (noise(3, y >> 1) - 0.5) * 5 : 0;
      for (let x = 0; x < W; x++) {
        const bay = BAYER[((y & 3) << 2) | (x & 3)];
        let v = c.solid[row + x];
        if (winter && v && q <= 0) {
          // Snow on every upward edge: pine tiers and ledges.
          const m = v >> 4;
          const over = y % CHUNK_ROWS ? c.solid[row + x - W] : scene.solidAt(x, y - 1);
          if (m === M.pine && !over && noise(x * 7, y * 3) > (day ? 0.34 : 0.5)) v = day ? (noise(x * 5, y) > 0.55 ? SNOW.lit : SNOW.body) : noise(x * 5, y) > 0.6 ? SNOW.shade : SNOW.deep;
          else if (m === M.pine && day && over >> 4 === M.pine && !(y > 1 && scene.solidAt(x, y - 2)) && bay > 0.45) v = SNOW.shade;
          else if (m === M.moss && (v & 15) === 7 && y > cliff[x] + 8) v = SNOW.lit;
        }

        if (q <= 0) {
          if (falling) {
            const dx = Math.abs(x - fall.x);
            const side = Math.abs(x - (fall.x + fall.w * 1.75) - Math.sin(y * 0.03) * 2);
            const thin = side < fall.w * 0.13 + k * 2 && y > cliff[clamp(x, 0, W - 1)] + 12;
            if (y < ice && (dx < half + 1 || thin)) {
              // A frozen curtain: fused columns, bright on their right edge, dark seams between.
              const col = noise1(x * 0.33 + Math.sin(y * 0.045) * 0.5 + 9);
              const next = noise1((x + 1) * 0.33 + Math.sin(y * 0.045) * 0.5 + 9);
              let level = 3.2 + col * 5.4 + (next < col ? 1.7 : -0.9) + (noise(x * 3, y >> 2) - 0.5) * 2;
              if (Math.abs(col * 7 - Math.round(col * 7)) < 0.09) level -= 2.4;
              if (y - lip < 9 + col * 9) level += 2.6;
              if (noise(x * 9, y * 5) > 0.74 && Math.sin(t * 1.3 + x * 2.1 + y) > 0.9) level = 9;
              v = px(M.ice, clamp(Math.floor(level + bay * 0.8), 1, 9));
            } else if (dx < half || thin) {
              const s = noise(x * 5, (y - t * 74) * 0.32) * 0.62 + noise(x * 11 + 40, (y - t * 118) * 0.55) * 0.38;
              let level = 2.6 + s * 8.4 - (thin ? 0.6 : 0);
              const edge = half - dx;
              if (!thin && edge < 3) level -= 2.4 - edge * 0.7;
              if (y - lip < 7) level += (7 - y + lip) * 0.4;
              if (noise(x >> 1, 12) > 0.6 && edge > 4) level -= 1.6;
              if (day) level += 1.2;
              v = px(M.ice, clamp(Math.floor(level + bay * 0.6), 1, 9));
            }
          }
          if (!v) {
            // Sky, back to front: gradient or aurora, stepped halo, orb, then two ridges.
            const sc = sy + skyFade;
            const fromOrb = Math.hypot(x - orb.x, sy - oy);
            if (day) {
              let level = 1.4 + 6.4 * (sc / (H * 0.78));
              if (fromOrb < halo) level = Math.max(level, 9.4 - (fromOrb / halo) * 4.4);
              v = px(M.sky, clamp(Math.floor(level + bay * 0.95), 1, 9));
              if (fromOrb < orbR * 1.42) v = px(M.fire, fromOrb < orbR ? (fromOrb < orbR * 0.8 ? 9 : 8) : fromOrb < orbR * 1.18 ? 8 : bay > 0.5 ? 8 : 9);
            } else {
              const band = H * 0.2 + Math.sin(x * 0.021 + t * 0.12) * H * 0.07 + Math.sin(x * 0.047 - t * 0.09) * H * 0.03 - x * 0.09 + W * 0.06;
              const in_ = sc - band;
              let level = 0;
              if (in_ > -4 && in_ < H * 0.2) level = Math.max(0, in_ < 0 ? 1 + in_ / 4 : 1 - in_ / (H * 0.2)) * (1.4 + noise(x * 1.4 + t * 2.4, 60) * 6.2) * (0.35 + 0.65 * smooth(0.05, 0.5, x / W));
              v = px(M.water, clamp(Math.floor(level + bay * 0.95), 0, 9));
              if (fromOrb < halo) {
                const g = 1 - (fromOrb - orb.r) / (halo - orb.r);
                v = Math.max(v, px(M.water, g > 0.72 ? 4 : g > 0.42 ? 3 : 2));
              }
              if (fromOrb <= orb.r) v = moon[Math.round(sy - oy + orb.r) * size + Math.round(x - orb.x + orb.r)] || v;
            }
            if (sy > peaks[x]) {
              const f = sy - peaks[x];
              // Facets run diagonally down from the peaks; snow keeps to the top.
              const face = noise1((x + f * 0.55) * 0.11) > 0.5 ? 0.9 : -0.3;
              const snowline = 7 + noise1((x + f * 0.4) * 0.3) * 13;
              v = px(M.haze, clamp(Math.floor((day ? (f < snowline ? 8 : 4.4) : f < snowline * 0.5 ? 5.2 : 3) + face + (f / H) * (day ? 6 : -4) + bay * 0.8), 1, 9));
            }
            if (sy > hills[x]) v = px(day ? M.pine : M.haze, clamp(Math.floor((day ? 5.2 : 2.6) + ((sy - hills[x]) / H) * (day ? 7 : 2) + bay * 0.8), 1, 9));
          }
          if (q > -34 && ice < pool) {
            const m = (1 + q / 34) * (1.25 - Math.abs(x - fall.x) / (fall.w * 1.8)) + (noise(x + t * 9, y + t * 14) - 0.5) * 1.1;
            if (m > bay * 1.05) v = px(M.ice, clamp(Math.floor(4 + m * 4.5), 3, 9));
          }
        } else if (!v && y < bed + 40) {
          let level = day ? 4 + 4.3 * Math.max(0, 1 - d * 1.05) ** 1.5 : 6.6 * Math.max(0, 1 - d * 2.5) ** 1.25;
          const shaft = noise1((x - q * 0.42 + 300) * 0.075 + t * 0.05);
          if (shaft > 0.52) level += (shaft - 0.52) * (day ? 7 : 11) * Math.max(0, 1 - d * (day ? 2 : 3.4));
          const plume = Math.abs(x - fall.x) / (fall.w * (1.25 - Math.min(0.75, q / 160)));
          if (plume < 1 && q < 120 && ice < pool) level += (1 - plume) * (1 - q / 120) * (noise(x * 4, (q - t * 26) * 0.9) > 0.5 ? 6 : 2.5);
          if (y > scene.spires[1][x]) level = day ? level - 1.5 : 1.5 + (y - scene.spires[1][x] < 3 ? 1.3 : 0);
          else if (y > scene.spires[0][x]) level = day ? level - 0.8 : 0.75 + (y - scene.spires[0][x] < 3 ? 1.1 : 0);
          v = px(M.water, clamp(Math.floor(level + bay * 0.9), day ? 2 : 0, 9));
        } else if (!v) {
          // Inside the cave: warm air by day, firelight by night.
          const away = Math.hypot(x - fire.x, (y - floor) * 1.15);
          if (day) {
            const beam = Math.abs(x - (fire.x - 26 + (floor - y) * 0.55)) < 15 + (floor - y) * 0.07 ? 1.7 : 0;
            v = px(M.earth, clamp(Math.floor(5.6 + ((floor - y) / cave.h) * 1.4 + beam + bay * 0.9), 3, 9));
          } else {
            const reach = narrow ? 62 : 122;
            const g = Math.max(0, 1 - away / (reach + Math.sin(t * 9) * 1.5 + Math.sin(t * 5.3) * 2));
            v = px(M.fire, clamp(Math.floor(g * g * 4.6 + g * 0.8 + bay * 0.95), 0, 6));
          }
        }
        if (q >= 0 && q < 9 && !(c.solid[row + x] && q > 2)) {
          const s = Math.sin(x * 0.11 * (1 + q * 0.12) + t * 2.2 + q * 2) + Math.sin(x * 0.043 - t * 1.3 + q);
          const sheet = winter && noise1(x * 0.06 + 3) > 0.24 && !drift?.holes.some((h) => Math.abs(h.x - x) < h.w);
          if (sheet && q < 5) v = q < 1 ? SNOW.lit : q < 2 ? SNOW.body : px(M.ice, clamp(8 - q - (noise(x * 3, q * 40) > 0.6 ? 2 : 0), 2, 9));
          else if (q === 0) v = px(M.ice, 9);
          else if (s > 0.75) v = px(M.ice, clamp(8 - (q >> 1), 4, 9));
        }

        // Page color behind text, and while the world fades in.
        const h = c.hollow[row + x];
        const out = appear < 1 ? Math.max(h, 255 * (1 - appear)) : h;
        if (out) {
          const by = Math.floor((out / 255) * 9.4 + bay * 0.8);
          // Level 0 is page color in every material: black at night, white by day.
          const was = Math.min(9, v & 15);
          const level = day ? (by >= 9 ? 0 : Math.min(9, was + by)) : Math.max(0, was - by);
          if (by) v = level ? (v & 0xf0) | level : 0;
        }
        fb[sy * W + x] = v;
      }
    }
  }

  function sky(day: boolean) {
    if (cam < H) {
      if (!day) {
        for (const s of scene.stars) {
          const y = (s.y - cam * 0.25) | 0;
          if (y < 0 || y >= H || fb[y * W + s.x] !== px(M.water, 0)) continue;
          const on = Math.sin(t * (0.6 + s.size) + s.phase);
          put(s.x, y, px(M.water, s.size > 0.85 ? 9 : on > 0 ? 7 : 5));
          if (s.size > 0.965) for (let k = 1; k <= (on > -0.2 ? 2 : 1); k++) for (const [i, j] of [[k, 0], [-k, 0], [0, k], [0, -k]]) put(s.x + i, y + j, px(M.water, 5));
        }
      }
      const shade = PAINT[day ? 'day' : 'night'].haze;
      const m = day ? M.sky : M.haze;
      for (const c of scene.clouds) {
        const cx = Math.floor(((c.x + t * c.speed) % (W + c.w)) - c.w);
        const cy = Math.floor(c.y - cam * c.depth);
        for (let j = 0; j < c.h; j++) {
          const y = cy + j;
          if (y < 0 || y >= H) continue;
          for (let i = 0; i < c.w; i++) {
            const v = c.px[j * c.w + i];
            const x = cx + i;
            if (!v || x < 0 || x >= W) continue;
            const under = fb[y * W + x] >> 4;
            // Clouds pass behind land, the moon and the sun.
            if (under !== M.sky && under !== M.water) continue;
            if (scene.solidAt(x, y + cam) || (y + cam >= lip && Math.abs(x - fall.x) < fall.w * 1.2)) continue;
                        put(x, y, px(m, shade[v]));
          }
        }
      }
      if (day) {
        for (const b of birds) {
          const y = b.y - cam * 0.3 + Math.sin(t * 0.8 + b.p) * 3;
          const up = Math.sin(t * 9 + b.p) > 0 ? 1 : -1;
          for (const [i, j] of [[0, 0], [-1, -up], [1, -up], [-2, -up], [2, -up]]) put(b.x + i, y + j, px(M.ink, 6));
        }
      }
    }
    if (cam < H * 1.6) {
      // Pines closest to the camera, moving faster than the page.
      const near = narrow ? [[-2, 1.13, 0.3], [W + 1, 1.16, 0.34]] : [[2, 1.12, 1.12 - scene.shoulder / H], [21, 1.16, 1.06 - scene.shoulder / H], [40, 1.2, 1.02 - scene.shoulder / H], [W - 6, 1.14, 0.6], [W - 27, 1.2, 0.4]];
      const dark = PAINT[day ? 'day' : 'night'].far === 2 ? 2 : 1;
      for (const [x, base, tall] of near) {
        const bottom = H * base - cam * 1.3;
        const h = H * tall;
        for (let i = 0; i < h; i++) {
          const half = h * 0.27 * (i / h) * (0.5 + 0.6 * ((i % 9) / 9)) + (i % 9 === 8 ? 2 : 0);
          for (let k = -half; k <= half; k++) put(x + k, bottom - h + i, winter && i % 9 < 2 && Math.abs(k) > half * 0.5 && noise((x + k) * 9, i * 5) > 0.42 ? (day ? SNOW.body : SNOW.deep) : px(M.pine, dark + (day && k > half * 0.25 && i % 9 < 4 ? 1 : 0)));
        }
      }
    }
    if (!winter) for (const f of flies) {
      const y = f.y - cam + Math.cos(t * 0.7 * f.s + f.p) * 4;
      if (y < -4 || y > H + 4) continue;
      const x = f.x + Math.sin(t * 0.5 * f.s + f.p) * 7;
      if (day) {
        // Butterflies
        const open = Math.sin(t * 11 * f.s + f.p) > 0;
        const c = f.p > 3.6 ? px(M.fish, 5) : px(M.fire, 6);
        put(x, y, px(M.ink, 8));
        put(x - 1, y - (open ? 1 : 0), c);
        put(x + 1, y - (open ? 1 : 0), c);
        if (open) {
          put(x - 2, y - 1, c);
          put(x + 2, y - 1, c);
        }
        continue;
      }
      const on = Math.sin(t * 1.5 * f.s + f.p * 3);
      if (on < -0.4) continue;
      if (on > 0.3) glow(x, y, 4, 2);
      put(x, y, px(M.water, 8));
      put(x + 1, y, px(M.water, 8));
      put(x, y + 1, px(M.water, 8));
      put(x + 1, y + 1, px(M.water, 9));
    }
    if (!winter && day && pool - cam > -10 && pool - cam < H + 60) {
      // A rainbow where the falls meet the pool
      const bands = [px(M.fish, 5), px(M.fire, 6), px(M.fire, 8), px(M.pipe, 6), px(M.water, 5), px(M.sky, 1)];
      const R = narrow ? 30 : 54;
      for (let a = 0; a < Math.PI; a += 0.008) {
        bands.forEach((c, i) => {
          const x = Math.round(fall.x - fall.w * 0.4 - Math.cos(a) * (R - i * 1.5));
          const y = Math.round(pool - cam - Math.sin(a) * (R - i * 1.5));
          if (y >= 0 && y < H && BAYER[((y & 3) << 2) | (x & 3)] < 0.42 * Math.sin(a)) put(x, y, c);
        });
      }
    }
  }

  function sea(day: boolean) {
    const P = PAINT[day ? 'day' : 'night'];
    if (cam + H < pool || cam > bed + 40) return;
    const wy = lanes.whale - cam;
    if (wy > -60 && wy < H + 60) {
      const s = narrow ? 0.6 : 1;
      for (let i = -61; i < 62; i++) {
        const body = i < 46 ? 15 * Math.max(0, 1 - ((i + 8) / 54) ** 2) ** 0.62 : 0;
        const tail = i > 30 ? (i - 30) * 0.42 : 0;
        const by = Math.sin(t * 0.6 + i * 0.045) * (2 + Math.max(0, i) * 0.07);
        const low = Math.max(body, tail * 0.7);
        for (let j = -Math.max(body * 0.8, tail); j <= low; j++) {
          if (i > 52 && Math.abs(j) < (i - 52) * 1.1) continue;
          const x = (whale - i * s) | 0;
          const y = (wy + by + j * s) | 0;
          if (x < 0 || x >= W || y < 0 || y >= H || fb[y * W + x] >> 4 !== M.water) continue;
          put(x, y, j > low * 0.35 && i < 10 && ((x + j) & 3) !== 0 ? P.belly : P.whale);
        }
        if (i === -44) put(whale - i * s, wy + by + 1, day ? px(M.ink, 1) : px(M.water, 8));
      }
    }
    const ty = lanes.turtle - cam + Math.sin(t * 0.7) * 5;
    sprite(TURTLE, turtle, ty, px(P.turtle, day ? 4 : 5), px(P.turtle, day ? 6 : 7), true);
    for (const f of fish) {
      const y = f.y + f.dy + Math.sin(t + f.p) * 3 - cam;
      if (y < 0 || y > H) continue;
      const s = Math.sign(f.v);
      const m = f.p > 4.2 ? M.fire : M.fish;
      const a = px(day ? m : M.fish, P.fishTop - (f.p > 4.6 ? 0 : 1));
      const b = px(day ? m : M.fish, P.fishLow - 1);
      put(f.x, y, a);
      put(f.x + s, y, a);
      put(f.x - s, y, a);
      put(f.x, y + 1, b);
      put(f.x - s * 2, y + (Math.sin(t * 9 + f.p) > 0 ? -1 : 1), b);
    }
    lanes.jellies.forEach((row, i) => {
      const x = W * [0.62, 0.86, 0.74, 0.1, 0.55, 0.88][i] + Math.sin(t * 0.2 + i) * 6;
      const y = row + 8 - ((t * 1.6 + i * 40) % 26) + Math.sin(t * 1.4 + i * 2) * 2 - cam;
      if (y < -20 || y > H + 20) return;
      if (!day) glow(x + 5, y + 3, 11, 1, M.water);
      sprite(JELLY, x, y, px(M.fish, P.jelly));
      for (let c = 2; c < 9; c++) put(x + c, y, px(M.fish, P.jellyLit));
      for (let c = 1; c < 10; c += 2) for (let j = 0; j < 9 + (c % 3) * 2; j++) put(x + c + Math.sin(j * 0.6 - t * 3 + c) * 1.2, y + 5 + j, px(M.fish, clamp(P.jelly + (day ? 1 : -1) * (j >> 2), 2, 9)));
    });
    for (const s of snow) {
      const y = (((s.y - cam * (0.5 + s.s * 0.5) + t * (2 + s.s * 4)) % H) + H) % H;
      const x = clamp((s.x + Math.sin(t * 0.4 + s.p) * 4) | 0, 0, W - 1);
      if (y + cam < pool + 20 || y + cam > bed + 6) continue;
      const v = fb[(y | 0) * W + x];
      if (v >> 4 === M.water && (day || (v & 15) < 4)) put(x, y, px(M.water, day ? Math.min(9, (v & 15) + 1) : 3 + ((s.s * 3) | 0)));
    }
    for (const k of scene.kelp) {
      const base = k.y - cam;
      if (base < 0 || base - k.h > H) continue;
      for (let i = 0; i < k.h; i++) {
        const x = k.x + Math.sin(i * 0.13 + t * 0.9 + k.phase) * i * 0.07;
        put(x, base - i, P.kelp);
        if (i % 5 === 0) for (const e of [1, 2]) put(x + e, base - i - e + 1, P.kelpLeaf);
        if (i % 5 === 3) for (const e of [1, 2]) put(x - e, base - i - e + 1, P.kelpLeaf);
      }
    }
    for (const p of scene.plants) {
      const base = p.y - cam;
      if (base < -10 || base - p.h > H + 10) continue;
      const on = Math.sin(t * 0.9 + p.phase) > -0.5;
      let x = p.x;
      let y = base;
      for (let i = 0; i < p.h; i++) {
        x = p.lean ? p.x + p.lean * i * 0.7 : p.x + Math.sin(i * 0.2 + t * 0.6 + p.phase) * i * 0.08;
        y = base - i * (p.lean ? 0.7 : 1);
        put(x, y, P.stalk);
      }
      if (on && !day) glow(x, y, 6, 2, M.water);
      for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) put(x + i, y + j, on ? P.bulb : P.bulbOff);
      if (on) put(x, y - 1, P.spark);
    }
    const crab = W * 0.5 + Math.sin(t * 0.22) * W * 0.12;
    sprite(CRAB, crab, scene.seabed(crab + 5) - 5 - cam + (Math.sin(t * 8) > 0 ? 0 : 1), px(P.crab, day ? 3 : 5), px(M.ink, day ? 1 : 9));
  }

  function camp(day: boolean) {
    const fy = floor - cam;
    if (fy < -80 || fy > H + 140) return;
    if (!day) {
      // Firelight on the rock around the cave
      const R = narrow ? 70 : 138;
      for (let y = Math.max(0, (fy - R) | 0); y < Math.min(H, fy + R * 0.55); y++) {
        for (let x = Math.max(0, (fire.x - R) | 0); x < Math.min(W, fire.x + R); x++) {
          const p = y * W + x;
          if (fb[p] >> 4 !== M.earth || hidden(x, y)) continue;
          const g = 1 - Math.hypot(x - fire.x, (y - fy) * (y > fy ? 2.1 : 1.1)) / R;
          if (g <= 0) continue;
          const v = Math.floor(g * (fb[p] & 15) * 1.15 + BAYER[(((y + cam) & 3) << 2) | (x & 3)] * 0.8);
          if (v > 0) fb[p] = px(M.fire, Math.min(v, 7));
        }
      }
    }
    for (let i = -8; i < 9; i++) {
      put(fire.x + i, fy + 6 - Math.abs(i) * 0.25, px(M.fire, 2));
      put(fire.x + i, fy + 7 - (i + 8) * 0.2, px(M.fire, 3));
    }
    for (const i of [-11, -9, 9, 11]) for (let j = 0; j < 3; j++) for (let k = 0; k < 3; k++) put(fire.x + i + k - 1, fy + 5 + j, px(M.stone, j ? 3 : 5));
    const tall = day ? 15 : 27;
    for (let y = 0; y < tall; y++) {
      const w = (7.5 - y * (7.4 / tall)) * (0.8 + noise(5, y * 5 - t * 90) * 0.5);
      const lean = (noise(y * 6, t * 60) - 0.5) * y * 0.5;
      for (let x = -w; x <= w; x++) put(fire.x + x + lean, fy + 5 - y, px(M.fire, clamp(Math.floor((day ? 4 : 5.2) + (1 - Math.abs(x) / (w + 0.1)) * (day ? 3.6 : 4.6) - y * 0.13), 4, 9)));
    }
    for (let i = 0; i < 9; i++) {
      const a = (t * (7 + i) + i * 17) % 46;
      put(fire.x + Math.sin(a * 0.2 + i) * (3 + a * 0.14), fy - 12 - a, day ? px(M.stone, clamp(6 + (a >> 4), 6, 8)) : px(M.fire, clamp(8 - (a >> 3), 3, 8)));
    }
  }

  /** Siam's cat: on the lip, down the falls in a barrel, through the sea in a bubble, asleep by the fire. */
  function companion(day: boolean, still: boolean) {
    const pose: CatPose = cam + H * 0.5 < lip + H * 0.12 ? 'sit' : cam + H * 0.62 < pool + 6 ? 'barrel' : floor - cam > H * 0.86 ? 'bubble' : 'sleep';
    const ledge = clamp(fall.x - fall.w - 16, 0, W - 18);
    const to = {
      sit: [ledge, cliff[ledge + 8] - 11 - cam - (drift?.lift(ledge + 8) ?? 0)],
      barrel: [fall.x - 8, H * 0.52 + Math.sin(t * 5) * 1.5],
      bubble: [W * (narrow ? 0.8 : 0.9) - 8 + Math.sin(t * 0.7) * 4, H * (narrow ? 0.62 : 0.5) + Math.sin(t * 0.9) * 5],
      sleep: [fire.x - (narrow ? 38 : 48), floor - cam + 1],
    }[pose];
    const ease = still || !cat.placed ? 1 : pose === 'barrel' || pose === 'bubble' ? 0.16 : 0.35;
    cat.x += (to[0] - cat.x) * ease;
    cat.y += (to[1] - cat.y) * ease;
    cat.pose = pose;
    cat.placed = true;
    const x = Math.round(cat.x);
    const y = Math.round(cat.y);
    const fur = px(M.ink, 9);
    const eye = px(M.ink, 1);
    if (pose === 'sleep') {
      sprite(CAT_ASLEEP, x, y, day ? fur : px(M.fire, 9), day ? eye : px(M.fire, 3));
      const z = (t * 5) % 16;
      if (!still && z < 12) for (const [i, j] of [[0, 0], [1, 0], [2, 0], [1, 1], [0, 2], [1, 2], [2, 2]]) put(x + 22 + z * 0.4 + i, y - 4 - z + j, day ? px(M.ink, 5) : px(M.fire, 6));
      return;
    }
    const look = t % 5 > 4.8 ? CAT_BLINK : t % 7 > 6.5 ? CAT_FLICK : CAT;
    if (pose === 'barrel') {
      for (let j = 0; j < 10; j++) {
        const w = j > 7 ? 8 : 9;
        for (let i = -w; i <= w; i++) put(x + 8 + i, y + 8 + j, j === 2 || j === 7 ? px(M.stone, 2) : px(M.fire, Math.abs(i) === w ? 2 : (i & 3) === 0 ? 3 : i < -2 ? 5 : 4));
      }
      for (let i = 0; i < 12; i++) put(x - 3 + ((i * 7 + t * 34) % 23), y + 15 - ((t * 44 + i * 5) % 9), px(M.ice, 9));
      for (const [i, j] of [[-1, 0], [1, 0], [0, -1]]) sprite(CAT_BLINK, x + i, y - 2 + j, day ? px(M.ice, 9) : px(M.ice, 1));
    }
    sprite(look, x, pose === 'barrel' ? y - 2 : y, fur, eye);
    if (pose === 'barrel') for (let i = -9; i < 10; i++) put(x + 8 + i, y + 8, px(M.fire, 6));
    if (pose === 'bubble') {
      for (let a = 0; a < 6.28; a += 0.07) put(x + 8 + Math.cos(a) * 12.4, y + 5 + Math.sin(a) * 12.4, a > 3.5 && a < 4.6 ? px(M.ice, 9) : px(M.ice, day ? 9 : 6));
      for (const [i, j] of [[2, -2], [3, -3], [2, -3]]) put(x + i, y + j, px(M.ice, 9));
      for (let i = 0; i < 4; i++) {
        const k = (t * 14 + i * 13) % 40;
        put(x + 8 + Math.sin(k * 0.3 + i) * 3, y - 9 - k, PAINT[day ? 'day' : 'night'].bubble);
      }
    }
  }

  /** The pointer is a lantern at night and a glint by day; hiding cats only show inside it. */
  function lantern(day: boolean, light: Light, cats: ReadonlyArray<{ x: number; y: number }>) {
    const R = narrow ? 20 : 27;
    const { x: lx, y: ly } = light;
    if (light.on) {
      for (let y = Math.max(0, (ly - R) | 0); y < Math.min(H, ly + R); y++) {
        for (let x = Math.max(0, (lx - R) | 0); x < Math.min(W, lx + R); x++) {
          const k = 1 - Math.hypot(x - lx, y - ly) / R;
          if (k <= 0 || hidden(x, y)) continue;
          const v = fb[y * W + x];
          if ((v & 15) > 9) continue;
          const by = Math.floor(k * (day ? 1.1 : 2.6) + BAYER[(((y + cam) & 3) << 2) | (x & 3)] * 0.8);
          if (v & 15 || k > 0.35) fb[y * W + x] = (v & 0xf0) | Math.min(9, (v & 15) + by);
        }
      }
    }
    cats.forEach((c, i) => {
      const y = c.y - cam;
      if (y < -12 || y > H) return;
      const k = light.on ? clamp(1.5 - Math.hypot(c.x + 8 - lx, y + 5 - ly) / R, 0, 1) : 0;
      if (k > 0.1) sprite(CAT, c.x, y, px(M.glow, Math.ceil(k * 9)), px(M.glow, day ? 1 : 2));
      else if (Math.sin(t * 0.8 + i) > -0.6) {
        put(c.x + 3, y + 4, px(M.glow, day ? 6 : 4));
        put(c.x + 6, y + 4, px(M.glow, day ? 6 : 4));
      }
    });
  }

  function draw(
    out: Uint32Array,
    f: { cam: number; theme: Theme; light: Light; appear?: number; still?: boolean; cats?: ReadonlyArray<{ x: number; y: number }>; companion?: boolean; snow?: Snow },
  ) {
    drift = f.snow ?? null;
    ice = winter ? (drift?.frozenTo() ?? Number.POSITIVE_INFINITY) : -1;
    const day = f.theme === 'day';
    cam = f.cam;
    backdrop(day, f.appear ?? 1);
    if ((f.appear ?? 1) > 0.55) {
      sky(day);
      sea(day);
      camp(day);
      for (const s of sparks) put(s.x, s.y - cam, s.wet ? PAINT[f.theme].bubble : px(M.ice, day ? 9 : 8));
      if (drift) drawBack(put, drift.view, cam);
      lantern(day, f.light, f.cats ?? []);
      if (f.companion !== false) {
        // Wide screens keep a lane free for the cat; elsewhere it swims behind text, but not behind captions.
        shy = W < 312 ? 180 : 255;
        companion(day, f.still ?? false);
        shy = 90;
      }
      if (drift) drawFront(put, drift.view, cam);
    }
    const table = tables[f.theme];
    for (let i = 0; i < fb.length; i++) out[i] = table[fb[i]];
  }

  return { draw, step, burst, cat, time: () => t, width: W, height: H, buffer: fb as Readonly<Uint8Array> };
}
export type Renderer = ReturnType<typeof createRenderer>;
