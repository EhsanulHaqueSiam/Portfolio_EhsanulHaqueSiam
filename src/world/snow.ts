import { clamp, noise, noise1 } from './noise';
import { M, px, SNOW } from './ramps';
import type { Scene } from './scene';

/** A line snow can lie on: per column, the ground's row (NaN where there is none), the snow on it, and how deep it settles. */
export type Shelf = { ground: Float32Array; snow: Float32Array; cap: Float32Array };
export type Ball = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  rot: number;
  shelf: Shelf | null;
  state: 'rest' | 'roll' | 'air' | 'held' | 'stack';
  squash: number;
  /** Thrown at the visitor, by the cat or a snowman. */
  from?: 'cat' | 'man';
};
/** Two or three stacked balls, bottom first. `gx` and `gy` are where he looks; `lean` sways him. */
export type Man = { balls: Ball[]; lean: number; leanV: number; gx: number; gy: number; hat: boolean; born: number; joy: number; next: number; dx: number };
type Bit = { x: number; y: number; vx: number; vy: number; age: number; life: number; v: number; g: number; snow: number };
type Splat = { x: number; y: number; r: number; age: number; seed: number };
type Held = ({ kind: 'ball'; ball: Ball } | { kind: 'man'; man: Man } | { kind: 'hat' }) & { dx: number; dy: number };
type Cat = { x: number; y: number; pose: string };
export type SnowSound = 'crunch' | 'pat' | 'splat' | 'crack' | 'burst' | 'hiss' | 'plop' | 'meow' | 'whoosh' | 'chime';

/** What a visitor made, small enough to keep in the browser. `x` is a fraction of the width, `on` a shelf. */
export type SavedSnow = {
  balls: Array<{ x: number; r: number; on: number }>;
  men: Array<{ x: number; r: number[]; on: number; hat: boolean }>;
  /** Snow heights per shelf, kept only while the page is open. */
  snow?: number[][];
};

type Options = {
  /** Other lines snow lies on, such as the tops of the letters in the name. */
  ledges?: readonly Float32Array[];
  saved?: SavedSnow | null;
  play?: (sound: SnowSound, notes?: number) => void;
  /** What a snowman says: first when he gets his hat, then any of the rest. */
  lines?: () => readonly [string, ...string[]];
  random?: () => number;
};

const G = 270;
/** World pixels of thawed falls that freeze again each second. */
const FREEZE = 16;
const SOLID = 1e9;
/** Rows above the screen where flakes wait their turn. */
const SKY = 24;

/**
 * The snow a visitor plays with. It lies on the cliff and on the letters of the name as one height
 * per column. A ball rolled through it takes that snow with it; balls stack into a snowman, and
 * whatever breaks goes back to the ground. World pixels, y from the top of the page. Drawn by
 * snowart.ts, driven by mount.ts.
 */
export function createSnow(scene: Scene, { ledges = [], saved = null, play = () => {}, lines = () => ['Hello.'], random = Math.random }: Options = {}) {
  const { W, H, cliff, fall, lip, pool, fire, floor, narrow, orb } = scene;
  const RMAX = narrow ? 8 : 10;
  const between = (a: number, b: number) => a + random() * (b - a);
  const shelves: Shelf[] = [];
  const land: Shelf = {
    ground: Float32Array.from({ length: W }, (_, x) => (Math.abs(x - fall.x) < fall.w + 1 ? Number.NaN : cliff[x])),
    snow: new Float32Array(W),
    cap: Float32Array.from({ length: W }, (_, x) => 4 + noise1(x * 0.07 + 5) * 5),
  };
  shelves.push(land);
  for (const ground of ledges) shelves.push({ ground, snow: new Float32Array(W), cap: Float32Array.from({ length: W }, (_, x) => (2.2 + noise1(x * 0.21 + 9) * 3) * (narrow ? 0.55 : 1)) });
  for (const s of shelves) for (let x = 0; x < W; x++) if (!Number.isNaN(s.ground[x])) s.snow[x] = s.cap[x] * 0.9;

  let valley = 0;
  for (let x = Math.round(W * 0.08); x < fall.x - fall.w - 20; x++) if (cliff[x] > cliff[valley]) valley = x;

  const balls: Ball[] = [];
  const men: Man[] = [];
  const bits: Bit[] = [];
  const splats: Splat[] = [];
  const cracks: Array<{ x: number; y: number }> = [];
  const holes: Array<{ x: number; w: number; age: number }> = [];
  /** Flakes in the air on a calm day. A blizzard has three times as many. */
  const CALM = narrow ? 90 : 230;
  const falling = () => Math.floor(CALM * (1 + storm * 2));
  const flakes = Array.from({ length: CALM * 3 }, () => ({ x: random() * W, y: random() * H, z: random(), p: random() * 6.28, vx: 0 }));
  const hat = { x: Math.max(9, Math.round(W * 0.065)), y: 0, vy: 0, on: null as Man | 'cat' | null, held: false, air: false };
  hat.y = cliff[hat.x] - land.snow[hat.x] + 2;
  let held: Held | null = null;
  let talk: { text: string; x: number; y: number; until: number } | null = null;
  const ptr = { x: W * 0.7, y: H * 0.3, sx: 0, sy: 0, vx: 0, vy: 0, on: false };
  let t = 0;
  let wind = 0;
  let storm = 0;
  let stormLeft = 0;
  let camWas = 0;
  let hits = 0;
  let freezeY = SOLID;
  let thaw = 0;
  let moon = 0;
  let catSnow = 0;
  let catMad = 0;
  let crunchAt = 0;
  let hatOnCat = 0;
  /** Balls still to fall for `build`, and when. */
  let drops: Array<{ at: number; r: number }> = [];
  let cat: Cat = { x: -99, y: -99, pose: 'sit' };

  const say = (text: string, x: number, y: number) => {
    talk = { text, x, y, until: t + 3.6 };
  };
  const at = (a: Float32Array, x: number) => a[clamp(Math.round(x), 0, W - 1)];
  const top = (s: Shelf, x: number) => at(s.ground, x) - at(s.snow, x);
  /** Where a ball's center rests on a shelf: the disc rolled over the profile, so letter gaps are felt but not fallen into. */
  const rest = (s: Shelf, x: number, r: number, sink = 0.8) => {
    let y = Number.POSITIVE_INFINITY;
    const n = Math.ceil(r);
    for (let d = -n; d <= n; d++) {
      const i = Math.round(x + d);
      if (i < 0 || i >= W || Number.isNaN(s.ground[i])) continue;
      const k = r * r - d * d;
      if (k > 0) y = Math.min(y, s.ground[i] - s.snow[i] - Math.sqrt(k));
    }
    return y + sink;
  };
  const bit = (x: number, y: number, vx: number, vy: number, life = 0.9, v: number = SNOW.lit, g = 150, snow = 0.12) => {
    if (bits.length < 420) bits.push({ x, y, vx, vy, age: 0, life, v, g, snow });
  };
  const puff = (x: number, y: number, n: number, speed: number, vx = 0, vy = 0) => {
    for (let i = 0; i < n; i++) {
      const a = random() * 6.28;
      const v = random() * speed;
      bit(x + Math.cos(a) * 2, y + Math.sin(a) * 2, Math.cos(a) * v + vx, Math.sin(a) * v - speed * 0.35 + vy, between(0.5, 1.4), random() < 0.3 ? SNOW.body : SNOW.lit);
    }
  };
  /** Puts `area` pixels of snow back as a mound. */
  const mound = (s: Shelf, x: number, area: number, wide: number) => {
    let sum = 0;
    const n = Math.ceil(wide * 2.6);
    const w = (d: number) => Math.exp(-(d * d) / (2 * wide * wide));
    for (let d = -n; d <= n; d++) if (!Number.isNaN(s.ground[Math.round(x + d)] ?? Number.NaN)) sum += w(d);
    for (let d = -n; d <= n; d++) {
      const i = Math.round(x + d);
      if (i >= 0 && i < W && !Number.isNaN(s.ground[i])) s.snow[i] += (area * w(d)) / Math.max(1, sum);
    }
  };
  const drop = <T,>(list: T[], v: T) => {
    const i = list.indexOf(v);
    if (i >= 0) list.splice(i, 1);
  };
  const age = (list: Array<{ age: number }>, dt: number, life: number) => {
    for (let i = list.length - 1; i >= 0; i--) {
      list[i].age += dt;
      if (list[i].age > life) list.splice(i, 1);
    }
  };
  const manOf = (b: Ball) => men.find((m) => m.balls.includes(b));

  function crumble(b: Ball, vx = 0) {
    drop(balls, b);
    puff(b.x, b.y, Math.round(8 + b.r * 3), 30 + b.r * 5, vx * 0.35, -10);
    const s = b.shelf ?? shelves.find((k) => Math.abs(rest(k, b.x, b.r) - b.y) < b.r * 1.5);
    if (s) mound(s, b.x, Math.PI * b.r * b.r * 0.55, b.r * 0.9);
    play('splat');
  }
  function loseHat(m: Man, vx = 0) {
    if (!m.hat) return;
    m.hat = false;
    hat.on = null;
    hat.air = true;
    const h = m.balls[m.balls.length - 1];
    hat.x = h.x + vx * 0.05;
    hat.y = h.y - h.r;
    hat.vy = -60;
  }
  function collapse(m: Man) {
    loseHat(m);
    drop(men, m);
    const base = m.balls[0];
    let area = 0;
    for (const b of m.balls) {
      area += Math.PI * b.r * b.r;
      puff(b.x, b.y, 16, 60);
      drop(balls, b);
    }
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) bit(base.x + s * base.r, base.y - 8, s * between(20, 60), -between(20, 70), 1.6, SNOW.twig, 170, 0);
    if (base.shelf) mound(base.shelf, base.x, area * 0.8, base.r * 1.5);
    play('burst');
  }
  /** Something hit the snowman: the head comes off, then the rest. */
  function knock(m: Man, vx: number) {
    const h = m.balls.pop();
    if (!h) return;
    loseHat(m, vx);
    h.state = 'air';
    h.vx = clamp(vx * 0.6, -110, 110);
    h.vy = -70;
    m.leanV += vx * 0.03;
    if (m.balls.length < 2) {
      for (const b of m.balls) b.state = 'rest';
      drop(men, m);
    }
  }
  function stackOn(under: Ball, b: Ball) {
    let m = manOf(under);
    if (!m) {
      under.state = 'stack';
      m = { balls: [under], lean: 0, leanV: 0, gx: 0, gy: 0, hat: false, born: t, joy: 0, next: t + 6, dx: 0 };
      men.push(m);
    }
    b.state = 'stack';
    b.vx = b.vy = 0;
    b.squash = 1;
    under.squash = 0.6;
    b.x = under.x + (b.x - under.x) * 0.35;
    b.shelf = under.shelf;
    m.balls.push(b);
    m.leanV += (b.x - under.x) * 0.5;
    m.joy = 1.2;
    m.born = t;
    puff(b.x, b.y + b.r, 8, 26);
    if (m.balls.length > 3) {
      collapse(m);
      return;
    }
    play('pat');
    play('chime', m.balls.length);
  }

  /** Takes snow from under a rolling ball and adds it to the ball. */
  function gather(b: Ball, moved: number) {
    b.rot += moved / Math.max(2, b.r);
    if (!b.shelf || Math.abs(moved) < 0.05) return;
    const s = b.shelf;
    const n = Math.max(1, Math.round(b.r * 0.55));
    let got = 0;
    for (let d = -n; d <= n; d++) {
      const i = Math.round(b.x + d);
      if (i < 0 || i >= W || Number.isNaN(s.ground[i])) continue;
      const take = Math.max(0, s.snow[i] - 0.7) * Math.min(1, Math.abs(moved) * 0.9);
      if (b.r < RMAX) got += take;
      s.snow[i] -= b.r < RMAX ? take : take * 0.3;
    }
    if (got) b.r = Math.min(RMAX, Math.sqrt(b.r * b.r + (got * 0.8) / Math.PI));
    if (random() < Math.min(0.7, Math.abs(moved) * 0.4)) bit(b.x - Math.sign(moved) * b.r * 0.6, b.y + b.r * 0.7, -Math.sign(moved) * between(5, 25), -between(10, 34), 0.5);
    if (t - crunchAt > 0.075) {
      crunchAt = t;
      play('crunch');
    }
  }

  const hitBall = (x: number, y: number, slack: number) => {
    let best: Ball | null = null;
    let d = slack;
    for (const b of balls) {
      const k = Math.hypot(b.x - x, b.y - y) - b.r;
      if (k < d) {
        d = k;
        best = b;
      }
    }
    return best;
  };
  const snowAt = (x: number, y: number, slack: number) => shelves.find((s) => x >= 0 && x < W && !Number.isNaN(at(s.ground, x)) && at(s.snow, x) > 1.2 && y > top(s, x) - slack && y < at(s.ground, x) + slack);
  const onHat = (x: number, y: number) => Math.abs(x - hat.x) < 7 && y > hat.y - 10 && y < hat.y + 3;
  const inFalls = (x: number, y: number) => Math.abs(x - fall.x) < fall.w * 0.95 && y > lip + 2 && y < Math.min(pool - 4, freezeY);

  /** What the pointer would do here. */
  function hover(sx: number, sy: number, cam: number): 'grab' | 'crack' | null {
    const y = sy + cam;
    if (onHat(sx, y) || hitBall(sx, y, 2) || snowAt(sx, y, 3)) return 'grab';
    return inFalls(sx, y) ? 'crack' : null;
  }

  function down(sx: number, sy: number, cam: number, touch: boolean): boolean {
    const x = sx;
    const y = sy + cam;
    ptr.x = x;
    ptr.y = y;
    ptr.vx = ptr.vy = 0;
    if (onHat(x, y)) {
      if (hat.on && hat.on !== 'cat') hat.on.hat = false;
      hat.on = null;
      hat.held = true;
      held = { kind: 'hat', dx: hat.x - x, dy: hat.y - y };
      return true;
    }
    const b = hitBall(x, y, touch ? 5 : 2);
    if (b) {
      const m = manOf(b);
      if (m && b !== m.balls[m.balls.length - 1]) {
        held = { kind: 'man', man: m, dx: m.balls[0].x - x, dy: m.balls[0].y - y };
        return true;
      }
      if (m) {
        m.balls.pop();
        loseHat(m);
        if (m.balls.length < 2) {
          for (const k of m.balls) k.state = 'rest';
          drop(men, m);
        }
      }
      b.state = 'held';
      held = { kind: 'ball', ball: b, dx: b.x - x, dy: b.y - y };
      play('pat');
      return true;
    }
    const s = snowAt(x, y, touch ? 6 : 3);
    if (s) {
      if (balls.length > 13) crumble(balls.find((k) => k.state === 'rest') ?? balls[0]);
      const r = 2.3;
      // A scoop: what is in the hand is gone from the ground.
      for (let d = -2; d <= 2; d++) {
        const i = Math.round(x + d);
        if (i >= 0 && i < W && !Number.isNaN(s.ground[i])) s.snow[i] = Math.max(Math.min(s.snow[i], 0.7), s.snow[i] - (Math.PI * r * r) / 5);
      }
      const n: Ball = { x, y: rest(s, x, r), vx: 0, vy: 0, r, rot: 0, shelf: s, state: 'held', squash: 0.5 };
      balls.push(n);
      held = { kind: 'ball', ball: n, dx: 0, dy: n.y - y };
      play('crunch');
      return true;
    }
    if (inFalls(x, y)) {
      hits++;
      for (let k = 0; k < 4; k++) {
        let cx = x;
        let cy = y;
        let a = random() * 6.28;
        for (let i = 0; i < 16 + hits * 6; i++) {
          a += (random() - 0.5) * 1.1;
          cx += Math.cos(a);
          cy += Math.sin(a) * 1.3;
          if (Math.abs(cx - fall.x) < fall.w) cracks.push({ x: Math.round(cx), y: Math.round(cy) });
        }
      }
      for (let i = 0; i < 12; i++) bit(x, y, between(-50, 50), between(-70, 10), 1, px(M.ice, 9), 220, 0);
      play('crack');
      if (hits >= 5) {
        hits = 0;
        cracks.length = 0;
        freezeY = lip;
        thaw = 14;
        for (let i = 0; i < 170; i++) bit(fall.x + between(-1, 1) * fall.w, cam + between(0, 1) * H, between(-70, 70), between(-90, 40), between(0.8, 1.8), px(M.ice, random() < 0.5 ? 9 : 6), 240, 0);
        play('burst');
      }
      return true;
    }
    // Snow shaken out of whatever was tapped.
    if (y < pool) puff(x, y, 12, 34);
    return false;
  }

  function move(sx: number, sy: number, cam: number, dt: number, pressed: boolean) {
    const y = sy + cam;
    const k = Math.max(dt, 0.008);
    ptr.vx = ptr.vx * 0.6 + ((sx - ptr.x) / k) * 0.4;
    ptr.vy = ptr.vy * 0.6 + ((y - ptr.y) / k) * 0.4;
    const x0 = ptr.x;
    ptr.x = sx;
    ptr.y = y;
    ptr.sx = sx;
    ptr.sy = sy;
    ptr.on = true;
    if (held || pressed) return;
    // Brushing past loose snow, off the letters most of all.
    const speed = Math.abs(ptr.vx) + Math.abs(ptr.vy) * 0.5;
    if (speed < 26) return;
    const dir = Math.sign(sx - x0) || 1;
    for (const s of shelves) {
      const light = s === land ? 0.1 : 0.75;
      for (let i = Math.round(Math.min(x0, sx)) - 1; i <= Math.max(x0, sx) + 1; i++) {
        if (i < 0 || i >= W || Number.isNaN(s.ground[i]) || s.snow[i] < 0.8) continue;
        if (y < s.ground[i] - s.snow[i] - 3 || y > s.ground[i] + (s === land ? 2 : 7)) continue;
        const off = (s.snow[i] - 0.4) * light;
        s.snow[i] -= off;
        for (let n = 0; n < Math.min(3, off * 1.4); n++) if (random() < 0.8) bit(i, s.ground[i] - s.snow[i] - 1, dir * between(4, 34), -between(4, 40), between(0.8, 1.8), random() < 0.4 ? SNOW.body : SNOW.lit, 110, 0.35);
      }
    }
  }

  function crown(m: Man) {
    const head = m.balls[m.balls.length - 1];
    m.hat = true;
    m.joy = 3;
    m.next = t + 5;
    hat.on = m;
    hat.held = hat.air = false;
    play('chime', 5);
    for (let i = 0; i < 18; i++) bit(head.x, head.y - head.r, between(-60, 60), between(-80, -10), 1.1, SNOW.glint, 60, 0);
    say(lines()[0], head.x, head.y - head.r - 12);
  }

  function up() {
    const h = held;
    held = null;
    if (!h) return;
    const vx = clamp(ptr.vx, -330, 330);
    const vy = clamp(ptr.vy, -330, 330);
    if (h.kind === 'ball') {
      const b = h.ball;
      if (b.r < 3.4 && b.shelf && Math.hypot(vx, vy) < 60) {
        // Too small to be a ball: the scoop settles where it was left.
        drop(balls, b);
        mound(b.shelf, b.x, Math.PI * b.r * b.r, b.r * 1.3);
        puff(b.x, b.y, 4, 14);
        play('pat');
        return;
      }
      b.vx = vx;
      b.vy = vy;
      b.state = b.shelf && Math.abs(vy) < 60 ? 'roll' : 'air';
      if (b.state === 'air') b.shelf = null;
      if (Math.hypot(vx, vy) > 150) play('whoosh');
    } else if (h.kind === 'man') {
      const b = h.man.balls[0];
      if (!b.shelf) b.state = 'air';
      b.vy = 0;
    } else {
      hat.held = false;
      hat.air = true;
      hat.vy = 0;
      const m = men.find((k) => {
        const head = k.balls[k.balls.length - 1];
        return Math.abs(head.x - hat.x) < 11 && Math.abs(head.y - head.r - hat.y) < 13;
      });
      if (m) crown(m);
      else if (cat.pose === 'sit' && Math.abs(cat.x + 5 - hat.x) < 9 && Math.abs(cat.y + camWas - hat.y) < 11) {
        hat.on = 'cat';
        hat.air = false;
        play('meow');
        hatOnCat = 14;
        say('meow. Distinguished.', cat.x + 8, cat.y + camWas - 10);
      }
    }
  }

  /** A crossing from above onto a shelf, so everything is a one-way platform. */
  const crossed = (b: Ball, y0: number, y1: number) => {
    let best: Shelf | null = null;
    let by = Number.POSITIVE_INFINITY;
    for (const s of shelves) {
      const c = rest(s, b.x, b.r);
      if (Number.isFinite(c) && y0 <= c + 1.5 && y1 >= c && c < by) {
        by = c;
        best = s;
      }
    }
    return best;
  };

  function fly(b: Ball, dt: number) {
    const y0 = b.y;
    b.vy += G * dt;
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.rot += (b.vx * dt) / b.r;
    const speed = Math.hypot(b.vx, b.vy);
    if (b.x < -30 || b.x > W + 30 || b.y > floor + 60) return drop(balls, b);
    if (camWas < H * 0.5 && moon <= 0 && b.vy < 0 && speed > 150 && Math.hypot(b.x - orb.x, b.y - camWas - (orb.y - camWas * 0.55)) < orb.r * 0.75) {
      moon = 2.6;
      splats.push({ x: b.x, y: b.y - camWas, r: b.r * 1.1, age: 0, seed: random() * 99 });
      play('splat');
      return drop(balls, b);
    }
    // The cat, on its ledge.
    if (b.from !== 'cat' && cat.pose === 'sit' && speed > 60 && Math.abs(b.x - cat.x - 7) < 8 + b.r * 0.6 && Math.abs(b.y - camWas - cat.y - 6) < 6 + b.r * 0.6) {
      crumble(b, b.vx);
      catSnow = 1;
      catMad = 1.5;
      if (hat.on === 'cat') {
        hat.on = null;
        hat.air = true;
        hat.vy = -50;
      }
      play('meow');
      return;
    }
    if (b.from) {
      // Thrown at you: it lands on the glass where the pointer is.
      if (b.vy > -40 && Math.hypot(b.x - ptr.x, b.y - ptr.y) < 16) {
        splats.push({ x: b.x, y: b.y - camWas, r: 8, age: 0, seed: random() * 99 });
        play('splat');
        return drop(balls, b);
      }
    }
    for (const u of balls) {
      if (u === b || u.state === 'air' || u.state === 'held') continue;
      const m = manOf(u);
      if (m && b.from === 'man') continue;
      const d = Math.hypot(b.x - u.x, b.y - u.y);
      if (d > (u.r + b.r) * 0.88) continue;
      const isTop = !m || m.balls[m.balls.length - 1] === u;
      if (isTop && !b.from && b.vy > 0 && speed < 190 && b.y < u.y - u.r * 0.35 && b.r > 3 && u.r > 3) return stackOn(u, b);
      crumble(b, b.vx);
      if (m && (speed > 110 || b.r > 3.4)) knock(m, b.vx || 60);
      else if (!m && speed > 170 && u.state === 'rest') {
        u.state = 'roll';
        u.vx = b.vx * 0.3;
      }
      return;
    }
    if (b.y > pool && b.y < scene.bed) {
      holes.push({ x: b.x, w: b.r * 1.7, age: 0 });
      for (let i = 0; i < 26; i++) bit(b.x + between(-1, 1) * b.r, pool - 1, between(-50, 50), -between(30, 110), 1, px(M.ice, 9), 240, 0);
      play('crack');
      play('plop');
      return drop(balls, b);
    }
    if (b.y > scene.bed) {
      if (Math.abs(b.x - fire.x) < 13 + b.r * 0.5 && b.y > floor - 14) {
        for (let i = 0; i < 46; i++) bit(fire.x + between(-9, 9), floor - between(0, 12), between(-9, 9), -between(14, 46), between(1, 2.6), px(M.stone, 7), -8, 0);
        play('hiss');
        return drop(balls, b);
      }
      if (b.y > floor + 6 - b.r) return crumble(b);
      return;
    }
    const s = crossed(b, y0, b.y);
    if (s) {
      if (Math.abs(b.vy) > 210 || speed > 280 || b.from) {
        b.shelf = s;
        return crumble(b, b.vx);
      }
      b.shelf = s;
      b.y = rest(s, b.x, b.r);
      b.state = 'roll';
      b.squash = clamp(b.vy / 160, 0.2, 1);
      puff(b.x, b.y + b.r, 6 + b.r, 24);
      play('pat');
    }
  }

  function roll(b: Ball, dt: number) {
    const s = b.shelf;
    if (!s) {
      b.state = 'air';
      return;
    }
    const slope = (rest(s, b.x + 3, b.r) - rest(s, b.x - 3, b.r)) / 6;
    if (Number.isFinite(slope)) b.vx += (Math.abs(slope) > 0.13 ? clamp(slope, -1, 1) * 120 : 0) * dt;
    b.vx *= 0.985 ** (dt * 60);
    b.vx = clamp(b.vx, -120, 120);
    const dx = b.vx * dt;
    b.x += dx;
    gather(b, dx);
    const y = rest(s, b.x, b.r);
    if (!Number.isFinite(y) || y > b.y + 7) {
      b.state = 'air';
      b.shelf = null;
      b.vy = 0;
      return;
    }
    b.y = y;
    for (const u of balls) {
      if (u === b || u.state === 'air' || u.state === 'held' || u.shelf !== s) continue;
      const gap = (u.r + b.r) * 0.95 - Math.abs(u.x - b.x);
      if (gap <= 0 || Math.abs(u.y - b.y) > u.r + b.r) continue;
      const m = manOf(u);
      if (m && Math.abs(b.vx) > 46) {
        collapse(m);
        b.vx *= 0.4;
        return;
      }
      if (!m && Math.abs(b.vx) > 20) {
        u.state = 'roll';
        u.vx = b.vx * 0.8;
      }
      b.x -= Math.sign(u.x - b.x || 1) * gap;
      b.vx *= -0.15;
    }
    if (Math.abs(b.vx) < 3 && Math.abs(slope) < 0.16) {
      b.state = 'rest';
      b.vx = 0;
    }
    if (b.x < -14 || b.x > W + 14) drop(balls, b);
  }

  function step(dt: number, cam: number, c: Cat) {
    t += dt;
    cat = c;
    const dcam = cam - camWas;
    camWas = cam;
    if (talk && t > talk.until) talk = null;
    if (drops.length && t > drops[0].at) dropNext();
    if (held && dcam) ptr.y = ptr.sy + cam;
    stormLeft = Math.max(0, stormLeft - dt);
    storm += ((stormLeft ? 1 : 0) - storm) * Math.min(1, dt * 1.2);
    wind = (noise1(t * 0.13) - 0.45) * 16 + storm * (46 + Math.sin(t * 1.7) * 22);

    if (held?.kind === 'ball') {
      const b = held.ball;
      const y0 = b.y;
      const x0 = b.x;
      b.x = clamp(ptr.x + held.dx, 0, W - 1);
      const want = ptr.y + held.dy;
      if (!b.shelf) b.shelf = crossed(b, y0, want);
      if (b.shelf) {
        const c2 = rest(b.shelf, b.x, b.r);
        // A small ball clings to the snow, so a hand that wavers over a slope keeps rolling. Pull well
        // below the ledge and it comes off, so a snowball can go down the page with you.
        const cling = b.r < 4.5 ? 9 : 4;
        if (!Number.isFinite(c2) || want < c2 - cling || want > c2 + 34) {
          b.shelf = null;
          b.y = want;
        } else {
          b.y = c2;
          gather(b, b.x - x0);
        }
      } else b.y = want;
      if (b.y > scene.bed && Math.hypot(b.x - fire.x, b.y - floor) < 60) {
        b.r -= dt * 1.6;
        if (random() < 0.4) bit(b.x + between(-1, 1) * b.r, b.y + b.r, 0, 6, 0.8, px(M.ice, 8), 200, 0);
        if (b.r < 1.6) {
          drop(balls, b);
          held = null;
          play('hiss');
        }
      }
    } else if (held?.kind === 'man') {
      const m = held.man;
      const b = m.balls[0];
      const x0 = b.x;
      b.x = clamp(ptr.x + held.dx, 2, W - 3);
      // It leans against changes of speed, so a jerk throws the head and a steady carry doesn't.
      m.leanV -= (b.x - x0 - m.dx) * 0.7;
      m.dx = b.x - x0;
      const want = ptr.y + held.dy;
      const s = b.shelf ?? crossed(b, b.y, want);
      const c2 = s ? rest(s, b.x, b.r) : Number.POSITIVE_INFINITY;
      if (s && Number.isFinite(c2) && want > c2 - 2.5 && want < c2 + 34) {
        b.shelf = s;
        b.y = c2;
      } else {
        b.shelf = null;
        b.y = want;
      }
      if (Math.abs(m.leanV) > 4.2) {
        knock(m, -m.leanV * 14);
        if (!men.includes(m)) held = null;
      }
    } else if (held) {
      hat.x = ptr.x + held.dx;
      hat.y = ptr.y + held.dy;
    }

    for (const b of [...balls]) {
      b.squash *= 0.86 ** (dt * 60);
      const m = b.state === 'stack' || b.state === 'air' ? manOf(b) : undefined;
      if (b.state === 'air' && !m) fly(b, dt);
      else if (b.state === 'roll') roll(b, dt);
      else if (b.state === 'rest' && b.shelf) {
        const y = rest(b.shelf, b.x, b.r);
        if (Number.isFinite(y)) b.y += (y - b.y) * 0.2;
      }
    }
    for (const m of [...men]) {
      const base = m.balls[0];
      if (held?.kind !== 'man' || held.man !== m) {
        if (base.state === 'air') {
          const y0 = base.y;
          base.vy += G * dt;
          base.y += base.vy * dt;
          const s = crossed(base, y0, base.y);
          if (s) {
            base.shelf = s;
            base.state = 'stack';
            if (base.vy > 170) {
              collapse(m);
              continue;
            }
            play('pat');
            m.leanV += between(-1, 1);
          } else if (base.y > pool) {
            loseHat(m);
            for (const b of m.balls) drop(balls, b);
            drop(men, m);
            holes.push({ x: base.x, w: 22, age: 0 });
            for (let i = 0; i < 60; i++) bit(base.x + between(-12, 12), pool - 1, between(-60, 60), -between(40, 150), 1.2, px(M.ice, 9), 240, 0);
            play('plop');
            continue;
          }
        } else if (base.shelf) base.y = rest(base.shelf, base.x, base.r, 1.6);
      }
      m.leanV += (-m.lean * 70 - m.leanV * 5) * dt;
      m.lean += m.leanV * dt;
      m.joy = Math.max(0, m.joy - dt);
      const hop = m.hat && m.joy > 0 ? Math.abs(Math.sin(t * 9)) * 3 : 0;
      for (let i = 1; i < m.balls.length; i++) {
        const a = m.balls[i - 1];
        const b = m.balls[i];
        b.x += (a.x + m.lean * (i * 3.2) - b.x) * 0.35;
        b.y = a.y - (a.r + b.r) * 0.8 + b.squash * 2 - (i === 1 ? hop : 0);
      }
      const head = m.balls[m.balls.length - 1];
      const dx = ptr.x - head.x;
      const dy = ptr.y - head.y;
      const d = Math.hypot(dx, dy) || 1;
      const reach = Math.min(1, d / 22);
      m.gx += ((dx / d) * reach - m.gx) * Math.min(1, dt * 9);
      m.gy += ((dy / d) * reach - m.gy) * Math.min(1, dt * 9);
      // With a hat on, he plays back.
      if (m.hat && t > m.next && camWas < H * 0.6) {
        m.next = t + between(7, 12);
        m.joy = 0.8;
        if (random() < 0.5 && ptr.on) throwAt('man', head.x + Math.sign(dx) * 9, head.y + 4, ptr.x, ptr.y);
        else {
          const [, ...rest] = lines();
          if (rest.length) say(rest[Math.floor(random() * rest.length)], head.x, head.y - head.r - 12);
        }
      }
    }

    if (hat.on === 'cat') {
      hat.x = cat.x + 5;
      hat.y = cat.y + cam + 2;
      hatOnCat -= dt;
      // It has had enough of the hat.
      if (cat.pose !== 'sit' || hatOnCat <= 0) {
        hat.on = null;
        hat.air = true;
        hat.vy = -50;
        hat.x -= 10;
      }
    } else if (hat.on) {
      const head = hat.on.balls[hat.on.balls.length - 1];
      hat.x = head.x;
      hat.y = head.y - head.r * 0.66;
    } else if (hat.air) {
      const y0 = hat.y;
      hat.vy = Math.min(120, hat.vy + G * dt);
      hat.x += Math.sin(t * 5) * 12 * dt + wind * 0.1 * dt;
      hat.y += hat.vy * dt;
      for (const s of shelves) {
        const c2 = top(s, hat.x) + 1;
        if (y0 <= c2 + 1.5 && hat.y >= c2) {
          hat.y = c2;
          hat.air = false;
          hat.vy = 0;
        }
      }
      if (hat.y > pool || hat.x < 0 || hat.x > W) {
        // The wind brings it back.
        hat.x = clamp(W * 0.3, 8, W - 8);
        hat.y = camWas - 14;
        hat.vy = 0;
      }
    }

    // Cat: snow gathers on it, it shakes, and it has a good arm.
    if (cat.pose === 'sit') {
      catSnow = Math.min(1, catSnow + dt * (0.03 + storm * 0.2));
      if (catMad > 0) {
        catMad -= dt;
        if (catMad <= 0) {
          shake();
          throwAt('cat', cat.x + 2, cat.y + cam - 2, ptr.x, ptr.y);
        }
      } else if (catSnow >= 1 && random() < dt * 0.25) shake();
    } else catSnow = 0;

    moon = Math.max(0, moon - dt);
    if (thaw > 0) thaw -= dt;
    else if (freezeY < SOLID) {
      freezeY += dt * FREEZE;
      if (freezeY > pool) freezeY = SOLID;
    }
    age(holes, dt, 9);
    age(splats, dt, 3.4);

    for (let i = bits.length - 1; i >= 0; i--) {
      const p = bits[i];
      const y0 = p.y;
      p.age += dt;
      p.vy += p.g * dt;
      p.vx += (wind * 0.8 - p.vx) * dt * (p.snow ? 0.9 : 0.1);
      if (p.snow) p.vy = Math.min(p.vy, 46);
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      let gone = p.age > p.life;
      if (p.snow && p.vy > 0 && p.x >= 0 && p.x < W) {
        for (const s of shelves) {
          const c2 = top(s, p.x);
          if (y0 <= c2 && p.y >= c2) {
            s.snow[Math.round(clamp(p.x, 0, W - 1))] += p.snow;
            gone = true;
            break;
          }
        }
      }
      if (gone) bits.splice(i, 1);
    }

    // Growth and slumping.
    const grow = dt * (0.07 + storm * 0.6);
    for (const s of shelves) {
      for (let x = 0; x < W; x++) {
        if (Number.isNaN(s.ground[x])) continue;
        const max = s.cap[x] * (1 + storm * 0.6);
        if (s.snow[x] < max) s.snow[x] += grow * (0.5 + noise(x * 3, (t * 9) | 0));
        else s.snow[x] -= (s.snow[x] - max) * dt * 0.012;
      }
      for (let pass = 0; pass < 2; pass++)
        for (let x = 1; x < W; x++) {
          const a = s.ground[x - 1];
          const b = s.ground[x];
          if (Number.isNaN(a) !== Number.isNaN(b)) {
            // Past an edge there is nothing to lean on: what piles up there falls off.
            const i = Number.isNaN(a) ? x : x - 1;
            const over = s.snow[i] - s.cap[i];
            if (over > 0) {
              s.snow[i] -= over * 0.25;
              if (random() < over * 0.2) bit(i === x ? x - 1 : x, s.ground[i] - s.snow[i], (i === x ? -1 : 1) * 8, 4, 1.4, SNOW.lit, 150, 0);
            }
          }
          if (Number.isNaN(a) || Number.isNaN(b)) continue;
          const lean = b - s.snow[x] - (a - s.snow[x - 1]);
          const slack = Math.max(1.25, Math.abs(b - a) + 0.7);
          if (lean > slack) {
            const q = Math.min(s.snow[x - 1], (lean - slack) * 0.4);
            s.snow[x - 1] -= q;
            s.snow[x] += q;
          } else if (-lean > slack) {
            const q = Math.min(s.snow[x], (-lean - slack) * 0.4);
            s.snow[x] -= q;
            s.snow[x - 1] += q;
          }
        }
    }

    const inAir = falling();
    for (let i = 0; i < inAir; i++) {
      const f = flakes[i];
      const near = 0.35 + f.z * 0.65;
      const dx = f.x - ptr.sx;
      const dy = f.y - ptr.sy;
      if (ptr.on && dx * dx + dy * dy < 340) f.vx += clamp(ptr.vx, -200, 200) * dt * 2.2;
      f.vx *= 0.95 ** (dt * 60);
      f.x += (wind * near + Math.sin(t * 0.9 + f.p) * 4 + f.vx) * dt;
      if (f.x < -2) f.x += W + 4;
      if (f.x > W + 2) f.x -= W + 4;
      f.y += (7 + f.z * 13) * (1 + storm * 1.7) * dt - dcam * near;
      // Leaving one edge it comes back at the other, however far the page jumped.
      if (f.y > H + 2 || f.y < -SKY) {
        f.y = ((((f.y + SKY) % (H + SKY)) + H + SKY) % (H + SKY)) - SKY;
        f.x = random() * W;
      }
      if (f.z > 0.55) {
        for (const s of shelves) {
          const c2 = top(s, f.x) - cam;
          if (f.y >= c2 && f.y < c2 + 1.6) {
            s.snow[Math.round(clamp(f.x, 0, W - 1))] += 0.25;
            f.y = -2 - random() * 20;
            f.x = random() * W;
            break;
          }
        }
      }
    }
    const still = Math.exp(-dt / (held ? 0.14 : 0.04));
    ptr.vx *= still;
    ptr.vy *= still;
  }

  function shake() {
    for (let i = 0; i < 16; i++) bit(cat.x + 3 + random() * 10, cat.y + camWas + 2, between(-44, 44), -between(14, 50), 1, SNOW.lit);
    catSnow = 0;
  }
  function throwAt(from: 'cat' | 'man', x: number, y: number, tx: number, ty: number) {
    const time = clamp(Math.hypot(tx - x, ty - y) / 190, 0.45, 1);
    balls.push({ x, y, vx: (tx - x) / time, vy: (ty - y) / time - 0.5 * G * time, r: 3, rot: 0, shelf: null, state: 'air', squash: 0, from });
    play('whoosh');
  }

  /** Drops the next of `build`'s balls on whatever stands in the valley, then the hat. */
  function dropNext() {
    const next = drops.shift();
    if (!next) return;
    const stack = balls.filter((b) => b.state !== 'held' && Math.abs(b.x - valley) < 6);
    if (!next.r) {
      const m = men.find((k) => Math.abs(k.balls[0].x - valley) < 6);
      if (m && !m.hat) {
        if (hat.on && hat.on !== 'cat') hat.on.hat = false;
        crown(m);
      }
      return;
    }
    const y = Math.min(top(land, valley), ...stack.map((b) => b.y - b.r)) - next.r - 34;
    balls.push({ x: valley, y, vx: 0, vy: 0, r: next.r, rot: random() * 6, shelf: null, state: 'air', squash: 0 });
    puff(valley, y, 14, 30);
    play('whoosh');
  }
  /** A snowman that makes himself, for whoever can't drag. */
  function build() {
    const there = men.find((m) => m.balls.length === 3);
    if (there) return crown(there);
    for (const m of [...men]) if (Math.abs(m.balls[0].x - valley) < RMAX * 2.4) collapse(m);
    const near = balls.filter((b) => b.state !== 'held' && Math.abs(b.x - valley) < RMAX * 2.4);
    const base = near.find((b) => b.state === 'rest' && b.shelf === land && b.r > RMAX * 0.8);
    for (const b of near) if (b !== base) crumble(b);
    if (base) base.x = valley;
    drops = [0.95, 0.78, 0.64, 0].map((k, i) => ({ at: t + 0.2 + i * 0.75, r: k * RMAX }));
    if (base) drops.shift();
  }

  const place = (x: number, r: number, s: Shelf): Ball | null => {
    const y = rest(s, x, r);
    if (!Number.isFinite(y)) return null;
    const b: Ball = { x, y, vx: 0, vy: 0, r, rot: 1, shelf: s, state: 'rest', squash: 0 };
    balls.push(b);
    return b;
  };
  function save(): SavedSnow {
    const on = (b: Ball) => (b.shelf ? shelves.indexOf(b.shelf) : 0);
    return {
      balls: balls.filter((b) => !manOf(b) && b.shelf && b.r > 3).map((b) => ({ x: b.x / W, r: b.r, on: on(b) })),
      men: men.map((m) => ({ x: m.balls[0].x / W, r: m.balls.map((b) => b.r), on: on(m.balls[0]), hat: m.hat })),
      snow: shelves.map((s) => Array.from(s.snow)),
    };
  }
  if (saved) {
    saved.snow?.forEach((heights, i) => {
      if (shelves[i] && heights.length === W) shelves[i].snow.set(heights);
    });
    for (const b of saved.balls) place(clamp(b.x * W, 0, W - 1), clamp(b.r, 2.6, RMAX), shelves[b.on] ?? land);
    for (const k of saved.men) {
      const x = clamp(k.x * W, 0, W - 1);
      const s = shelves[k.on] ?? land;
      const stack = k.r.slice(0, 3).flatMap((r) => place(x, clamp(r, 2.6, RMAX), s) ?? []);
      if (stack.length < 2) continue;
      const m: Man = { balls: stack, lean: 0, leanV: 0, gx: 0, gy: 0, hat: k.hat && !hat.on, born: -9, joy: 0, next: 6, dx: 0 };
      stack.forEach((b, i) => {
        b.state = 'stack';
        if (i) b.y = stack[i - 1].y - (stack[i - 1].r + b.r) * 0.8;
      });
      men.push(m);
      if (!m.hat) continue;
      const head = stack[stack.length - 1];
      hat.on = m;
      hat.x = head.x;
      hat.y = head.y - head.r * 0.66;
    }
  }
  // One ball is already there, as an invitation.
  if (!saved?.snow && !balls.length) place(valley, RMAX * 0.95, land);

  return {
    step,
    down,
    move,
    up,
    hover,
    build,
    save,
    /** A blizzard for `seconds`. */
    storm: (seconds: number) => {
      stormLeft = seconds;
    },
    leave: () => {
      ptr.on = false;
    },
    /** Whether a finger here is on something that can be picked up, rather than on bare snow. */
    loose: (sx: number, sy: number) => onHat(sx, sy + camWas) || hitBall(sx, sy + camWas, 5) !== null,
    /** Whether a finger starting on snow at `sx` and moving by `dx`, `dy` rolls it: sideways, or along a slope too steep for that. */
    rolls: (sx: number, dx: number, dy: number) => {
      if (Math.abs(dx) > Math.abs(dy)) return true;
      const rise = (top(land, sx + 4) - top(land, sx - 4)) / 8;
      // Within 20 degrees of the slope.
      return Math.abs(dx + dy * rise) > 0.94 * Math.hypot(dx, dy) * Math.hypot(1, rise);
    },
    holding: () => held !== null,
    /** Whether something is moving that deserves every frame. */
    busy: () => held !== null || bits.length > 0 || splats.length > 0 || drops.length > 0 || men.some((m) => Math.abs(m.leanV) > 0.05 || m.joy > 0) || balls.some((b) => b.state === 'air' || b.state === 'roll' || b.squash > 0.03) || hat.air || storm > 0.3,
    /** What someone is saying, and where: world columns and rows. */
    talk: () => talk,
    /** The row the falls are frozen down to. */
    frozenTo: () => freezeY,
    holes: holes as ReadonlyArray<{ x: number; w: number }>,
    /** How far the cat sits up on the snow. */
    lift: (x: number) => Math.round((at(land.snow, x) || 0) * 0.7),
    /** Everything snowart.ts draws. */
    view: {
      scene, land, shelves, balls, men, bits, splats, cracks, flakes, hat, ptr,
      get t() { return t; },
      get wind() { return wind; },
      get falling() { return falling(); },
      get moon() { return moon; },
      get catSnow() { return catSnow; },
      get cat() { return cat; },
      get held() { return held; },
    },
  };
}
export type Snow = ReturnType<typeof createSnow>;

const isNumber = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const field = (v: unknown, key: string): unknown => (typeof v === 'object' && v !== null ? Reflect.get(v, key) : undefined);
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
/** Reads what an earlier visit stored; anything malformed is left out. */
export function parseSnow(v: unknown): SavedSnow {
  const spot = (k: unknown) => {
    const x = field(k, 'x');
    const on = field(k, 'on');
    return isNumber(x) && isNumber(on) ? { x, on } : null;
  };
  return {
    balls: list(field(v, 'balls')).slice(0, 14).flatMap((k) => {
      const at = spot(k);
      const r = field(k, 'r');
      return at && isNumber(r) ? { ...at, r } : [];
    }),
    men: list(field(v, 'men')).slice(0, 5).flatMap((k) => {
      const at = spot(k);
      const r = list(field(k, 'r')).filter(isNumber);
      return at && r.length > 1 ? { ...at, r, hat: field(k, 'hat') === true } : [];
    }),
  };
}
