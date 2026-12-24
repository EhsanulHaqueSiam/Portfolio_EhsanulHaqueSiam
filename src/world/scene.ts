import { clamp, dither, mix, noise, noise1, seeded, smooth } from './noise';
import { M, type Material, px } from './ramps';
import { AMMONITE, FEMUR, FISHBONE, type Sprite, WRECK } from './sprites';

/** A block of text: the world goes to page color behind it. World pixels. */
export type Hollow = {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  /** Only dims the scenery and keeps creatures off, for captions on open water. */
  quiet?: boolean;
};

/** Where the page puts things, in world pixels from the top of the page. */
export type Layout = {
  W: number;
  /** Height of one screen. */
  H: number;
  /** Height of the whole page. */
  length: number;
  /** Water line, seabed and the campfire's floor. */
  pool: number;
  bed: number;
  floor: number;
  /** Top of the green pipe (2024), when the page has it. */
  pipe: number | null;
  hollows: readonly Hollow[];
  /** Bottom of the hero text, when there is one: the left cliff and its pines stay below it. */
  heroEnd?: number;
  /** Winter: icicles under the ledges, and render.ts puts snow on everything. */
  winter?: boolean;
};

const CHUNK = 64;
type Chunk = { solid: Uint8Array; hollow: Uint8Array };
type Plant = { x: number; y: number; h: number; phase: number; lean: -1 | 0 | 1 };
type Cloud = { x: number; y: number; w: number; h: number; speed: number; depth: number; px: Uint8Array };
export type Scene = ReturnType<typeof createScene>;

/** A flat-bottomed cumulus as shade values: 0 empty, 1 lit top, 2 body, 3 underside. */
function cloud(seed: number, w: number): Pick<Cloud, 'w' | 'h' | 'px'> {
  const r = seeded(seed);
  const h = Math.round(w * 0.34);
  const puffs = Array.from({ length: 7 }, (_, i) => {
    const t = (i + 0.5) / 7;
    const rad = h * (0.24 + 0.5 * Math.sin(t * Math.PI) * (0.6 + r() * 0.55));
    return { x: t * w, y: h - rad * 0.62, rad };
  });
  const out = new Uint8Array(w * h);
  for (let x = 0; x < w; x++) {
    let top = h;
    for (const p of puffs) {
      const d = p.rad * p.rad - (x - p.x) ** 2;
      if (d > 0) top = Math.min(top, p.y - Math.sqrt(d));
    }
    top = Math.max(0, Math.round(top));
    for (let y = top; y < h; y++) {
      const t = (y - top) / Math.max(4, h - top);
      const v = t * 2.6 + (y / h) * 0.7 + (dither(x, y) - 0.5) * 0.7;
      out[y * w + x] = v < 0.75 ? 1 : v < 2 ? 2 : 3;
    }
  }
  return { w, h, px: out };
}

/**
 * Everything about the world that does not move: cliffs, sea walls, seabed, bedrock, cave and
 * what is stuck in them. Rows are made in chunks the first time they scroll into view, so a long
 * page costs a phone nothing up front.
 */
export function createScene(layout: Layout) {
  const { W, H, length, pool, bed, floor, pipe, hollows, heroEnd = 0, winter = false } = layout;
  const narrow = W < 200;
  // The first screen's composition, stretched when the hero text needs more room than a short screen has.
  const S = Math.max(H, Math.round((heroEnd + 30) / 0.72));
  const lip = Math.round(S * (narrow ? 0.68 : 0.56));
  const fall = { x: Math.round(W * (narrow ? 0.79 : 0.72)), w: Math.round(clamp(W * 0.1, 14, 52)) };
  const fire = { x: Math.round(W * (narrow ? 0.7 : 0.71)), y: floor };
  const orbR = Math.round(Math.min(S * 0.17, W * 0.19));
  // On phones the moon hangs between the hero text and the falls instead of beside the name.
  const orb = { x: fall.x + fall.w * 0.2, y: narrow ? Math.max(S * 0.475, heroEnd + orbR + 7) : S * 0.33, r: orbR };

  const shoulder = clamp(heroEnd + 30, S * (narrow ? 0.75 : 0.6), S * 0.84);
  // Cliff silhouette, one top per column: a shoulder on the left, a valley, the lip, a tall right wall.
  const cliff = Int16Array.from({ length: W }, (_, x) => {
    const t = x / W;
    const d = Math.abs(x - fall.x) / W;
    let y = mix(shoulder, Math.max(S * 0.8, shoulder + S * 0.1), smooth(0, 0.3, t));
    y = mix(y, lip - 1, smooth(0.34, 0.56, t));
    if (x > fall.x + fall.w) y = mix(lip, S * (narrow ? 0.5 : 0.36), smooth(0, 0.09, (x - fall.x - fall.w) / W));
    y += (noise1(x * 0.09) - 0.5) * 16 * smooth(0.06, 0.16, d) + (noise1(x * 0.4 + 50) - 0.5) * 5 * smooth(0.05, 0.12, d);
    return Math.round(y);
  });

  const depth = bed - pool;
  const wall = (y: number, side: 0 | 1) => {
    const open = clamp((y - pool) / 60, 0, 1);
    const n = side ? noise1(y * 0.045 + 80) * 0.8 + noise1(y * 0.2 + 40) * 0.35 : noise1(y * 0.05) * 0.8 + noise1(y * 0.17 + 9) * 0.35;
    const w = (narrow ? 2 : W * 0.03) + n * W * (narrow ? 0.045 : 0.06) + (side ? 0 : (1 - open) * W * 0.16);
    return side ? W - w : w;
  };
  const seabed = (x: number) => bed + 16 + (noise1(x * 0.035 + 7) - 0.5) * 22 + (noise1(x * 0.2) - 0.5) * 4;

  // The cave: a flat floor and a dripping ceiling, open to the right on wide screens.
  const cave = { rx: narrow ? W * 0.72 : W * 0.36, h: narrow ? Math.min(H * 0.34, 105) : H * 0.55 };
  const ceiling = (x: number) => {
    const u = (x - fire.x) / cave.rx;
    if (Math.abs(u) >= 1) return floor + 8;
    const drip = Math.max(0, noise1(x * 0.23 + 11) - 0.52) * 46 * (1 - u * u) + noise1(x * 0.7) * 3;
    return floor + 8 - cave.h * Math.sqrt(1 - u * u) + drip;
  };

  const r = seeded(42);
  const pines: Array<{ x: number; y: number; h: number; level: number }> = [];
  for (let x = 2; x < W; x += 3 + ((r() * 3) | 0)) {
    if (noise(x * 31, 90) > 0.4 && Math.abs(x - fall.x) > fall.w + 6) pines.push({ x, y: cliff[x] + 3, h: 8 + noise(x * 17, 33) * 26, level: r() > 0.75 ? 3 : 4 });
  }
  const vines = Array.from({ length: Math.round(W / 7) }, () => {
    const x = (r() * W) | 0;
    return { x, y: cliff[x] + 5 + r() * (pool - lip) * 0.92, h: 7 + r() * 26, bloom: r() > 0.6 };
  }).filter((v) => Math.abs(v.x - fall.x) > fall.w * 1.25);
  const ledges = Array.from({ length: Math.round((pool - lip) / 26) }, (_, i) => {
    const left = r() > 0.35;
    return { x: left ? r() * (fall.x - fall.w * 2) : fall.x + fall.w * (1.4 + r()), y: lip + 24 + i * 26 + r() * 14, w: 12 + r() * 34 };
  }).filter((l) => l.y < pool - 14 && l.y > Math.max(cliff[clamp(l.x | 0, 0, W - 1)], cliff[clamp((l.x + l.w) | 0, 0, W - 1)]) + 12);
  const at = (k: number) => Math.round(pool + depth * k);
  /** The row nearest `at(k)` with `half` rows of open water either side, so big creatures never pass behind text. */
  const lane = (k: number, half: number) => {
    const free = (y: number) => y - half > pool + 6 && y + half < bed - 10 && !hollows.some((h) => h.y0 - 14 < y + half && h.y1 + 14 > y - half);
    for (let d = 0; d < depth; d += 4) for (const y of [at(k) + d, at(k) - d]) if (free(y)) return y;
    return at(k);
  };
  const relics: Array<{ sprite: Sprite; x: number; y: number; m: Material; level: number; dark: number; scale?: number }> = [
    { sprite: WRECK, x: narrow ? W * 0.44 : W * 0.5, y: seabed(W * 0.58) - (narrow ? 14 : 29), m: M.stone, level: 4, dark: 2, scale: narrow ? 1 : 2 },
  ];
  const strata = floor - cave.h - bed;
  if (strata > 90) {
    relics.push(
      { sprite: AMMONITE, x: W * 0.86, y: bed + 62, m: M.stone, level: 6, dark: 3 },
      { sprite: FISHBONE, x: W * (narrow ? 0.62 : 0.77), y: bed + strata * 0.5, m: M.stone, level: 6, dark: 2 },
      { sprite: FEMUR, x: W * 0.9, y: bed + strata * 0.72, m: M.stone, level: 6, dark: 3 },
      { sprite: AMMONITE, x: W * 0.06, y: bed + strata * 0.8, m: M.stone, level: 5, dark: 3 },
    );
  }
  const gems = Array.from({ length: Math.round((Math.max(0, strata) * W) / 5200) }, () => ({ x: (r() * W) | 0, y: Math.round(bed + 44 + r() * (strata - 40)), s: 1 + ((r() * 3) | 0), m: r() > 0.5 ? M.ice : M.pipe }));

  const plants: Plant[] = [];
  for (let i = 0; i < W / 8; i++) {
    const x = (r() * W) | 0;
    if (r() > 0.35) plants.push({ x, y: Math.round(seabed(x)) + 1, h: 6 + r() * 15, phase: r() * 6.28, lean: 0 });
  }
  for (let i = 0; i < depth / 26; i++) {
    const y = (pool + 20 + r() * depth * 0.92) | 0;
    const left = r() > 0.5;
    plants.push({ x: Math.round(wall(y, left ? 0 : 1)) + (left ? -1 : 1), y, h: 4 + r() * 6, phase: r() * 6.28, lean: left ? 1 : -1 });
  }
  // Rock spires standing in the deep, far behind the page: two rows of tops per column.
  const spires = [0, 1].map((k) =>
    Float32Array.from({ length: W }, (_, x) => {
      const n = Math.max(0, noise1(x * (narrow ? 0.09 : 0.05) + 60 + k * 31) - 0.42) * 2.6;
      return bed - H * (0.2 + k * 0.08) - n ** 1.6 * H * (k ? 1.3 : 2.4) - noise1(x * 0.3 + k * 9) * 7;
    }),
  );
  const kelp: Plant[] = [];
  for (let i = 0; i < W / 9; i++) {
    const x = (r() * W) | 0;
    if (Math.min(x, W - x) / W < 0.24) kelp.push({ x, y: Math.round(seabed(x)) + 2, h: 24 + r() * 60, phase: r() * 6.28, lean: 0 });
  }
  const coral = Array.from({ length: Math.round(depth / 34) }, (_, i) => {
    const y = pool + 34 + (i + r()) * 34 * 0.55;
    const side: 0 | 1 = r() > 0.5 ? 1 : 0;
    return { x: wall(y, side), y, side, h: 7 + r() * 9, m: r() > 0.5 ? M.fish : M.pipe };
  });
  const clouds: Cloud[] = Array.from({ length: narrow ? 3 : 7 }, (_, i) => {
    const w = Math.round((narrow ? 26 : 52) + r() * (narrow ? 18 : 62));
    return { ...cloud(i * 97 + 5, w), x: r() * (W + w), y: H * (0.06 + 0.44 * r()), speed: 0.7 + r() * 1.5, depth: 0.2 + r() * 0.2 };
  });
  const stars = Array.from({ length: Math.round(W * 0.42) }, () => ({ x: (r() * W) | 0, y: r() * r() * H * 0.8, size: r(), phase: r() * 6.28 }));

  const fill = (solid: Uint8Array, y0: number) => {
    const y1 = y0 + CHUNK;
    const set = (x: number, y: number, v: number) => {
      if (x >= 0 && x < W && y >= y0 && y < y1) solid[((y | 0) - y0) * W + (x | 0)] = v;
    };
    const lit = (m: Material, level: number, x: number, y: number) => px(m, clamp(Math.floor(level + dither(x, y)), 1, 9));
    const draw = (s: Sprite, x: number, y: number, m: Material, level: number, dark: number, scale = 1) => {
      x = Math.round(x);
      y = Math.round(y);
      if (y > y1 || y + s.length * scale < y0) return;
      for (let j = 0; j < s.length * scale; j++) {
        const row = s[(j / scale) | 0];
        for (let i = 0; i < row.length * scale; i++) {
          const c = row[(i / scale) | 0];
          if (c !== '.') set(x + i, y + j, c === 'x' ? lit(m, level + 0.6 - (j / (s.length * scale)) * 1.8, x + i, y + j) : px(m, dark));
        }
      }
    };

    if (y0 < H * 1.4) {
      for (const p of pines) {
        for (let i = 0; i < p.h; i++) {
          const half = Math.max(0, p.h * 0.3 * (i / p.h) * (0.55 + 0.55 * ((i % 7) / 7)) + (i % 7 === 6 ? 1.5 : 0));
          for (let dx = -half | 0; dx <= half; dx++) set(p.x + dx, Math.round(p.y - p.h + i), px(M.pine, p.level + (dx > half * 0.3 && i % 7 < 3 ? 1 : 0)));
        }
      }
    }

    for (let y = y0; y < y1; y++) {
      const L0 = y > pool ? wall(y, 0) : -1;
      const R0 = y > pool ? wall(y, 1) : W;
      const row = (y - y0) * W;
      for (let x = 0; x < W; x++) {
        const top = cliff[x];
        if (y < top) continue;
        const grain = noise(x, y) - 0.5;
        const wx = x + (noise(x, y >> 2) - 0.5) * 9 + y * 0.02;
        if (y <= pool) {
          // Basalt columns: flat facets, dark cracks, moonlight from the falls, darker with depth.
          const f = noise1(wx * 0.17);
          const near = 1 - clamp(Math.abs(x - fall.x) / (W * 0.42), 0, 1);
          const down = clamp((y - top) / Math.max(1, pool - lip), 0, 1);
          let level = 3 + (Math.floor(f * 6) / 6) * 3.7 + near * 1.9 - down * 2 + (noise(x * 2, y) - 0.5) * 1.5;
          if (Math.abs(f * 6 - Math.round(f * 6)) < 0.07) level -= 1.7;
          const seam = noise(x >> 2, y);
          if (seam > 0.66 && seam < 0.69) level += 1.3;
          const k = y - top;
          const turf = 3 + noise1(x * 0.5 + 20) * 6;
          solid[row + x] = k < 1.5 ? px(M.moss, 7) : k < turf ? lit(M.moss, 6.6 - (k / turf) * 2.2 + grain * 2, x, y) : lit(M.rock, level, x, y);
          continue;
        }
        const sb = seabed(x);
        if (y > sb) {
          const roof = ceiling(x);
          if (y > roof && y < floor + 7) continue;
          const k = y - sb;
          if (k < 14) {
            solid[row + x] = lit(M.sand, k < 1.4 ? 7.6 : 6 - k * 0.24 + grain * 1.6 + (noise(x * 2, y * 7) > 0.62 ? 0.8 : 0), x, y);
            continue;
          }
          // Bedrock in tilted layers, brighter along the cave's rim.
          const band = noise1((y + noise1(x * 0.02) * 26 + x * 0.05) * 0.085);
          let level = 1.9 + Math.floor(band * 5) * 0.72 + grain * 1.7;
          if (Math.abs(band * 5 - Math.round(band * 5)) < 0.05) level -= 1.1;
          const rim = Math.min(Math.abs(y - roof), y > floor ? y - floor : 99);
          if (Math.abs(x - fire.x) < cave.rx && rim < 5) level += (5 - rim) * 0.7;
          solid[row + x] = lit(M.earth, level, x, y);
          continue;
        }
        if (x < L0 || x > R0) {
          const edge = x < W / 2 ? L0 - x : x - R0;
          const dark = clamp((y - pool) / (depth * 0.5), 0, 1);
          solid[row + x] = lit(M.reef, (edge < 1.5 ? 5 : 2.9 + (Math.floor(noise1(wx * 0.17) * 6) / 6) * 1.7) * (1 - dark * 0.5) + (noise(x * 3, y * 2) - 0.5), x, y);
        }
      }
    }

    for (const l of ledges) {
      if (l.y > y1 || l.y + 9 < y0) continue;
      for (let i = 0; i < l.w; i++) {
        const t = i / l.w;
        const thick = Math.round(5 * Math.sin(Math.PI * clamp(t, 0.06, 0.94)) + noise(i * 9, l.y) * 3);
        const x = Math.round(l.x + i);
        if (Math.abs(x - fall.x) < fall.w * 1.2) continue;
        set(x, Math.round(l.y), px(M.moss, 7));
        if (noise(i * 23, l.y) > 0.45) set(x, Math.round(l.y) - 1, px(M.moss, 6));
        for (let k = 1; k <= thick; k++) set(x, Math.round(l.y) + k, px(M.rock, k === 1 ? 6 : 4));
        set(x, Math.round(l.y) + thick + 1, px(M.rock, 1));
        set(x, Math.round(l.y) + thick + 2, px(M.rock, 2));
        if (winter && noise(i * 31 + 7, l.y) > 0.5) {
          const long = 2 + noise(i * 17, l.y + 9) * 13 * Math.sin(Math.PI * t);
          for (let k = 0; k < long; k++) set(x, Math.round(l.y) + thick + 1 + k, px(M.ice, k > long - 2 ? 9 : k < 2 ? 4 : 6));
        }
      }
    }
    for (const v of vines) {
      if (v.y > Math.min(y1, pool) || v.y + v.h < y0) continue;
      for (let i = 0; i < v.h; i++) {
        const x = Math.round(v.x + Math.sin(i * 0.35 + v.x) * 0.8);
        set(x, v.y + i, px(M.moss, i % 3 ? 4 : 5));
        if (i % 4 === 1) set(x + (i % 8 === 1 ? 1 : -1), v.y + i, px(M.moss, 6));
      }
      if (v.bloom) {
        set(v.x, v.y + v.h, px(M.water, 8));
        set(v.x, v.y + v.h + 1, px(M.fish, 6));
      }
    }
    for (const c of coral) {
      if (c.y > y1 || c.y + c.h < y0 || c.y > pool + depth * 0.5) continue;
      const dir = c.side ? -1 : 1;
      // A little fan: branches leave one foot on the wall and bend upward.
      for (const spread of [0.15, 0.6, 1.15]) {
        const len = c.h * (1.1 - Math.abs(spread - 0.6) * 0.5);
        for (let i = 0; i < len; i++) {
          const x = c.x + dir * (1 + i * spread * 0.8);
          const y = c.y - i * (1 - spread * 0.35);
          set(x, y, px(c.m, i > len - 2 ? 7 : 5));
          if (i < len * 0.45) set(x + dir, y, px(c.m, 4));
          if (i > 3 && i % 4 === 0) set(x + dir, y - 1, px(c.m, 6));
        }
      }
    }

    // The drowned dome is the globe building at AIUB, where it started.
    if (!narrow) {
      const rad = Math.round(H * 0.15);
      const ox = Math.round(W * 0.37);
      const oy = Math.round(seabed(ox)) + 5;
      for (let y = Math.max(-rad, y0 - oy); y < 4 && oy + y < y1; y++) {
        for (let x = -rad; x <= rad; x++) {
          const d = Math.hypot(x, y);
          if (d > rad || oy + y > seabed(ox + x) + 2) continue;
          const lon = Math.asin(clamp(x / Math.sqrt(Math.max(1, rad * rad - y * y)), -1, 1));
          const lat = Math.asin(clamp(y / rad, -1, 1));
          const cell = (v: number, n: number) => Math.abs(((((v * n) % 1) + 1) % 1) - 0.5);
          const seam = cell(lon, 5.2) > 0.42 || cell(lat, 6) > 0.4;
          const lamp = !seam && noise(Math.floor(lon * 5.2 + 9) * 37, Math.floor(lat * 6 + 9) * 53) > 0.63;
          if (lamp) set(ox + x, oy + y, px(M.fire, dither(x, y) > 0.5 ? 6 : 5));
          else set(ox + x, oy + y, lit(M.stone, d > rad - 1.5 ? 6.4 : seam ? 2 : 4.4 - (x / rad) * 1.7, x, y));
        }
      }
    }
    if (pipe !== null) {
      const ox = Math.round(W * (narrow ? 0.84 : 0.78));
      const half = narrow ? 8 : 13;
      const end = Math.round(seabed(ox)) + 3;
      for (let y = Math.max(pipe, y0); y < Math.min(end, y1); y++) {
        const k = y - pipe;
        const w = k < 11 ? half + 3 : half;
        for (let x = -w; x <= w; x++) {
          const t = (x + w) / (2 * w);
          const edge = Math.abs(x) === w || k === 0 || k === 10;
          const algae = end - y < 26 && noise(ox + x * 3, y * 2) > 0.5 ? 1.6 : 0;
          set(ox + x, y, edge ? px(M.pipe, 2) : lit(M.pipe, 7.4 - Math.abs(t - 0.28) * 7 - algae - (k === 11 || k === 12 ? 2 : 0), x, y));
        }
      }
    }
    for (const s of relics) draw(s.sprite, s.x, s.y, s.m, s.level, s.dark, s.scale);
    for (const g of gems) {
      if (g.y > y1 || g.y + 5 < y0) continue;
      for (let j = -g.s; j <= g.s; j++) for (let i = -g.s; i <= g.s; i++) if (Math.abs(i) + Math.abs(j) <= g.s) set(g.x + i, g.y + j, px(g.m, clamp(5 - i - j, 3, 8)));
    }
  };

  const carve = (out: Uint8Array, y0: number) => {
    const pad = narrow ? 3 : 9;
    const soft = narrow ? 7 : 24;
    // Noise pushes the edge out by up to half of `soft` again.
    const far = pad + Math.ceil(soft * 1.6);
    for (const h of hollows) {
      const top = Math.max(y0, Math.floor(h.y0 - far));
      const end = Math.min(y0 + CHUNK, h.y1 + far);
      for (let y = top; y < end; y++) {
        const dy = Math.max(h.y0 - pad - y, 0, y - h.y1 - pad);
        for (let x = Math.max(0, Math.floor(h.x0 - far)); x < Math.min(W, h.x1 + far); x++) {
          const d = Math.hypot(Math.max(h.x0 - pad - x, 0, x - h.x1 - pad), dy);
          const v = (h.quiet ? 104 : 255) * (1 - clamp((d + (noise(x * 2, y * 2) - 0.5) * soft * 1.1 * Math.min(1, d / 7)) / soft, 0, 1));
          const p = (y - y0) * W + x;
          if (v > out[p]) out[p] = v;
        }
      }
    }
  };

  const chunks = new Map<number, Chunk>();
  /** The chunk holding world row `y`; made on first use. */
  const chunk = (y: number) => {
    const i = Math.floor(y / CHUNK);
    let c = chunks.get(i);
    if (!c) {
      c = { solid: new Uint8Array(W * CHUNK), hollow: new Uint8Array(W * CHUNK) };
      fill(c.solid, i * CHUNK);
      carve(c.hollow, i * CHUNK);
      chunks.set(i, c);
      // Two screens each way is plenty; drop the farthest so memory stays flat on long pages.
      if (chunks.size > Math.ceil(H / CHUNK) * 5) chunks.delete([...chunks.keys()].reduce((a, b) => (Math.abs(a - i) > Math.abs(b - i) ? a : b)));
    }
    return c;
  };
  const inside = (x: number, y: number) => x >= 0 && x < W && y >= 0 && y < length;

  return {
    ...layout,
    winter,
    narrow,
    lip,
    fall,
    fire,
    orb,
    cliff,
    shoulder,
    cave,
    depth,
    plants,
    kelp,
    spires,
    clouds,
    stars,
    seabed,
    at,
    lane,
    chunk,
    solidAt: (x: number, y: number) => (inside(x, y) ? chunk(y).solid[(y % CHUNK) * W + x] : 0),
    hollowAt: (x: number, y: number) => (inside(x, y) ? chunk(y).hollow[(y % CHUNK) * W + x] : 0),
  };
}
export const CHUNK_ROWS = CHUNK;

/** Fraction of the lunar cycle in 0..1 (0 new, 0.5 full), from the new moon of 2000-01-06 18:14 UTC. */
export function moonPhase(now: number) {
  const cycle = 29.530588853;
  return (((now / 864e5 - 10962.76) % cycle) + cycle) % cycle / cycle;
}
