import { describe, expect, test } from 'vitest';
import { colorTable, M, px } from './ramps';
import { createRenderer } from './render';
import { createScene, type Layout, moonPhase } from './scene';
import { depthOf, stripLayout, stripRow } from './strip';

const W = 160;
const H = 120;
const layout: Layout = {
  W,
  H,
  length: 1700,
  pool: 420,
  bed: 1100,
  floor: 1600,
  pipe: 1010,
  hollows: [{ x0: 20, y0: 200, x1: 80, y1: 260 }],
};
const off = { x: 0, y: 0, on: false };
const frame = (theme: 'night' | 'day', cam: number, winter: boolean) => {
  const world = createRenderer(createScene({ ...layout, winter }), { now: Date.UTC(2026, 11, 24) });
  const out = new Uint32Array(W * H);
  world.draw(out, { cam, theme, light: off, still: true });
  return { world, out };
};

describe.each([
  ['night', false],
  ['day', false],
  ['night', true],
  ['day', true],
] as const)('%s, winter %s', (theme, winter) => {
  test('every pixel, everywhere, is a color from the palette', () => {
    const table = new Set(colorTable(theme, winter));
    const world = createRenderer(createScene({ ...layout, winter }));
    const out = new Uint32Array(W * H);
    for (let cam = 0; cam <= layout.length - H; cam += 40) {
      world.step(1 / 15, { x: 60, y: 60, on: true });
      world.draw(out, { cam, theme, light: { x: 60, y: 60, on: true }, cats: [{ x: 50, y: cam + 40 }] });
      expect(out.every((c) => table.has(c) && c >>> 24 === 255), `row ${cam}`).toBe(true);
    }
  });

  test('the world is page color behind text', () => {
    const page = colorTable(theme, winter)[px(M.rock, 0)];
    const { out } = frame(theme, 180, winter);
    for (let y = 200; y < 260; y++) for (let x = 20; x < 80; x++) expect(out[(y - 180) * W + x]).toBe(page);
  });
});

test('page color is true black at night and white by day in every material', () => {
  for (const m of Object.values(M)) {
    for (const winter of [false, true]) {
      expect(colorTable('night', winter)[px(m, 0)]).toBe(0xff000000);
      expect(colorTable('day', winter)[px(m, 0)]).toBe(0xffffffff);
    }
  }
});

test('the cat sits, rides, dives and sleeps as the page goes down', () => {
  const world = createRenderer(createScene(layout));
  const out = new Uint32Array(W * H);
  const poses = [0, 200, 800, layout.length - H].map((cam) => {
    world.draw(out, { cam, theme: 'night', light: off, still: true });
    return world.cat.pose;
  });
  expect(poses).toEqual(['sit', 'barrel', 'bubble', 'sleep']);
});

test('rows look the same however the camera reached them', () => {
  const a = createScene(layout);
  const b = createScene(layout);
  for (let y = 0; y < layout.length; y += 64) a.chunk(y);
  expect(a.chunk(640).solid).toEqual(b.chunk(640).solid);
});

test('the moon follows the real cycle', () => {
  expect(moonPhase(Date.UTC(2026, 11, 24, 1, 28))).toBeCloseTo(0.5, 1); // full moon of 24 Dec 2026
  expect(Math.min(moonPhase(Date.UTC(2026, 7, 12, 17, 37)), 1 - moonPhase(Date.UTC(2026, 7, 12, 17, 37)))).toBeLessThan(0.03); // solar eclipse, so new
});

test('inner pages open at the depth of their year', () => {
  expect(depthOf('Sep 2026–Present')).toBe('falls');
  expect(depthOf('2026')).toBe('shallows');
  expect(depthOf('Aug 2025–May 2026')).toBe('shallows');
  expect(depthOf('Dec 2025 | Book Chapter')).toBe('deep');
  expect(depthOf('2024')).toBe('pipe');
  expect(depthOf('2023')).toBe('bed');
  expect(depthOf(undefined)).toBe('pipe');
  const strip = stripLayout('camp', 200, 80);
  expect(stripRow('camp', strip) + strip.H).toBeLessThan(strip.length);
});
