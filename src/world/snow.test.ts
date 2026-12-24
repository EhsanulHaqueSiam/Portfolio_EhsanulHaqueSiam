import { expect, test } from 'vitest';
import { seeded } from './noise';
import { colorTable } from './ramps';
import { createRenderer } from './render';
import { createScene } from './scene';
import { createSnow, parseSnow, type SavedSnow } from './snow';

const DT = 1 / 120;
const NOON = Date.UTC(2026, 11, 24);

/** The first screen with a hand on it: every move takes real time, as a pointer does. */
function play({ W = 361, H = 227, saved }: { W?: number; H?: number; saved?: SavedSnow } = {}) {
  const pool = Math.round(H * 2.4);
  const bed = pool + H * 2;
  const floor = bed + Math.round(H * 1.7);
  const scene = createScene({ W, H, length: floor + 50, pool, bed, floor, pipe: null, hollows: [], heroEnd: W > 200 ? 136 : 124, winter: true });
  const world = createRenderer(scene, { now: NOON });
  const heard: string[] = [];
  const snow = createSnow(scene, { saved, play: (s) => heard.push(s), lines: () => ['hat', 'chat'], random: seeded(11) });
  const out = new Uint32Array(W * H);
  let x = W * 0.55;
  let y = 60;
  const draw = () => {
    world.draw(out, { cam: 0, theme: 'night', light: { x: 0, y: 0, on: false }, still: true, snow });
    return out;
  };
  const wait = (s: number, dt = DT) => {
    for (let i = 0; i < s / dt; i++) snow.step(dt, 0, world.cat);
  };
  const to = (x1: number, y1: number, s: number) => {
    const n = Math.max(1, Math.round(s / DT));
    const x0 = x;
    const y0 = y;
    for (let i = 1; i <= n; i++) {
      x = x0 + ((x1 - x0) * i) / n;
      y = y0 + ((y1 - y0) * i) / n;
      snow.move(x, y, 0, DT, snow.holding());
      snow.step(DT, 0, world.cat);
    }
  };
  const depth = (at: number) => snow.view.land.snow[Math.round(at)];
  const top = (at: number) => scene.cliff[Math.round(at)] - depth(at);
  const press = (x1: number, y1: number) => {
    x = x1;
    y = y1;
    snow.move(x, y, 0, 1, true);
    return snow.down(x, y, 0, false);
  };
  const { balls, men } = snow.view;
  const first = balls[0]?.x ?? 0;
  /** Rolls a ball along the cliff and keeps hold of it. */
  const roll = (from: number, until: number) => {
    press(from, top(from) + 1);
    to(until, top(until) - 2, 0.9);
    const held = snow.view.held;
    if (held?.kind !== 'ball') throw new Error('nothing in hand');
    return held.ball;
  };
  const summit = () => balls.filter((b) => Math.abs(b.x - first) < 10 && b.state !== 'held').reduce((a, b) => (a.y < b.y ? a : b));
  /** Lifts what is held over the ball in the valley and lets go. */
  const stack = () => {
    const t = summit();
    to(t.x, t.y - t.r - 26, 0.4);
    to(t.x, t.y - t.r - 9, 0.2);
    wait(0.15);
    snow.up();
    wait(0.7);
  };
  draw();
  return { snow, scene, world, heard, balls, men, first, draw, wait, to, depth, press, roll, stack, summit, W, H };
}

/** Two balls high, in the valley. */
function snowman() {
  const g = play();
  g.roll(135, 111);
  g.stack();
  return g;
}

test('a rolling ball grows and leaves bare ground behind', () => {
  const g = play();
  const before = g.depth(125);
  const ball = g.roll(135, 111);
  expect(ball.r).toBeGreaterThan(5);
  expect(g.depth(125)).toBeLessThan(before / 2);
});

test('a small scoop settles as a mound where it is let go', () => {
  const g = play();
  g.press(150, g.scene.cliff[150] - g.depth(150) + 1);
  const scooped = g.depth(150);
  g.wait(0.1);
  g.snow.up();
  expect(g.balls).toHaveLength(1); // the one that was there
  expect(g.depth(150)).toBeGreaterThan(scooped + 1);
});

test('two balls make a snowman, three give him a scarf, a fourth brings him down in a heap', () => {
  const g = snowman();
  expect(g.men.map((m) => m.balls.length)).toEqual([2]);
  g.roll(40, 76);
  g.stack();
  expect(g.men.map((m) => m.balls.length)).toEqual([3]);
  g.roll(168, 122);
  g.stack();
  expect(g.men).toHaveLength(0);
  expect(g.balls).toHaveLength(0);
  expect(g.depth(g.first)).toBeGreaterThan(12);
});

test('he looks at the pointer', () => {
  const g = snowman();
  g.to(340, 40, 0.4);
  g.wait(0.5);
  expect(g.men[0].gx).toBeGreaterThan(0.5);
  g.to(5, 40, 0.4);
  g.wait(0.5);
  expect(g.men[0].gx).toBeLessThan(-0.5);
});

test('a hat brings him to life', () => {
  const g = snowman();
  const { hat } = g.snow.view;
  g.press(hat.x, hat.y - 4);
  const head = g.summit();
  g.to(head.x, head.y - head.r + 2, 0.5);
  g.snow.up();
  expect(g.men[0].hat).toBe(true);
  expect(g.snow.talk()?.text).toBe('hat');
});

test('carried by his base he comes along, shaken he loses his head', () => {
  const g = snowman();
  const [base] = g.men[0].balls;
  g.press(base.x, base.y + 2);
  g.to(120, 100, 0.6);
  expect(g.men).toHaveLength(1);
  expect(base.y).toBeLessThan(130);
  for (let i = 0; i < 14 && g.men.length; i++) g.to(i & 1 ? 90 : 150, 100, 0.09);
  expect(g.men).toHaveLength(0);
});

test('five cracks free the falls, and they freeze again', () => {
  const g = play();
  const { x } = g.scene.fall;
  for (let i = 0; i < 5; i++) {
    expect(g.press(x + i * 4 - 8, 150 + i * 5)).toBe(true);
    g.snow.up();
  }
  g.wait(0.2);
  expect(g.snow.frozenTo()).toBeLessThan(g.scene.lip + 10);
  g.wait(14 + (g.scene.pool - g.scene.lip) / 16 + 1, 1 / 40);
  expect(g.snow.frozenTo()).toBeGreaterThan(g.scene.pool);
});

test('a hit cat throws back', () => {
  const g = play();
  g.roll(140, 165);
  g.to(165, 118, 0.3);
  g.wait(0.3);
  g.to(171, 114, 0.05);
  const held = g.snow.view.held;
  if (held?.kind !== 'ball') throw new Error('nothing in hand');
  const { cat } = g.world;
  const T = 0.42;
  const vx = (cat.x + 7 - held.ball.x) / (T + 0.06);
  const vy = (cat.y + 6 - held.ball.y - 0.5 * 270 * T * T) / (T + 0.06);
  g.to(held.ball.x + vx * 0.06, held.ball.y + vy * 0.06, 0.06);
  g.snow.up();
  g.wait(0.8);
  expect(g.heard).toContain('meow');
  g.to(120, 90, 0.2);
  g.wait(1.6);
  expect(g.balls.some((b) => b.from === 'cat') || g.snow.view.splats.length > 0).toBe(true);
});

test('asked from the menu, a snowman builds himself, again and again', () => {
  for (const size of [{}, { W: 131, H: 253 }]) {
    const g = play(size);
    g.snow.build();
    g.wait(5);
    expect(g.men.map((m) => [m.balls.length, m.hat])).toEqual([[3, true]]);
    g.snow.build();
    g.wait(5);
    expect(g.men).toHaveLength(1);
  }
});

test('a finger rolls snow along a steep slope, and a swipe up or down still scrolls', () => {
  const g = play({ W: 135, H: 292 });
  const surface = Array.from({ length: 110 }, (_, x) => g.scene.cliff[x] - g.depth(x));
  const rise = (x: number) => (surface[x + 4] - surface[x - 4]) / 8;
  const steep = Array.from({ length: 80 }, (_, i) => i + 12).reduce((a, b) => (Math.abs(rise(b)) > Math.abs(rise(a)) ? b : a));
  expect(Math.abs(rise(steep))).toBeGreaterThan(1.2);
  for (const way of [-3, 3]) expect(g.snow.rolls(steep, way, way * rise(steep))).toBe(true);
  for (let x = 12; x < 92; x++) {
    expect(g.snow.rolls(x, 5, 1)).toBe(true);
    for (const dy of [-5, 5]) expect(g.snow.rolls(x, 0, dy), `column ${x}`).toBe(Math.abs(rise(x)) > 2.75);
  }
});

test('left alone the snow stays calm, and a blizzard has a ceiling and an end', () => {
  const g = play();
  const deepest = () => Math.max(...g.snow.view.land.snow.slice(0, 200));
  g.wait(120, 1 / 40);
  expect(deepest()).toBeLessThan(24);
  g.snow.storm(40);
  g.wait(35, 1 / 40);
  expect(g.snow.busy()).toBe(true);
  expect(deepest()).toBeLessThan(40);
  g.wait(20, 1 / 40);
  expect(g.snow.view.wind).toBeLessThan(12);
});

test('a snowman is still there on the next visit, and junk in storage is not', () => {
  const g = play();
  g.snow.build();
  g.wait(5);
  const { snow: _, ...kept } = g.snow.save();
  const back = play({ saved: parseSnow(JSON.parse(JSON.stringify(kept))) });
  const [man] = back.men;
  expect([man.balls.length, man.hat]).toEqual([3, true]);
  expect(man.balls[0].x).toBeCloseTo(g.men[0].balls[0].x, 0);
  // Stacked before the first step, for a page that never steps.
  expect(man.balls[2].y).toBeLessThan(man.balls[0].y - 10);

  const junk = parseSnow({ balls: [{ x: 'a', r: 3, on: 0 }, null, { x: 9, r: 1e9, on: 77 }], men: [{ x: 0.2, on: 0, r: [4] }, 7] });
  expect(junk).toEqual({ balls: [{ x: 9, r: 1e9, on: 77 }], men: [] });
  const odd = play({ saved: junk });
  odd.wait(1);
  expect(odd.balls.every((b) => b.x <= odd.W + 14 && b.r <= 10)).toBe(true);
  expect(parseSnow('nonsense')).toEqual({ balls: [], men: [] });
});

test('every pixel is a winter color, whatever is going on', () => {
  const table = new Set(colorTable('night', true));
  const g = snowman();
  g.roll(40, 76);
  g.stack();
  g.snow.storm(9);
  for (let i = 0; i < 12; i++) {
    g.wait(0.3);
    expect(g.draw().every((c) => table.has(c) && c >>> 24 === 255)).toBe(true);
  }
});
