import { describe, expect, test } from 'vitest';
import { createInk, drawInk, dryPath, STEPS } from './ink';

const SCREENS = [
  { name: 'desktop', W: 320, H: 180, from: { x: 304, y: 8 } },
  { name: 'phone', W: 131, H: 282, from: { x: 120, y: 11 } },
  { name: 'button past the edge', W: 60, H: 40, from: { x: 75, y: -4 } },
];
const RECT = /M(\d+) (\d+)h(\d+)v(\d+)h-\d+z/g;

/** The world pixels a path covers, at one CSS pixel each. */
function covered(path: string, W: number, H: number) {
  const out = new Uint8Array(W * H);
  for (const [x, y, w, h] of [...path.matchAll(RECT)].map((m) => m.slice(1).map(Number)))
    for (let j = y; j < Math.min(H, y + h); j++) for (let i = x; i < Math.min(W, x + w); i++) out[j * W + i] = 1;
  return out;
}

describe.each(SCREENS)('ink on a $name screen', ({ W, H, from }) => {
  const ink = createInk(W, H, from);
  const px = new Uint32Array(W * H);
  const count = (now: number) => {
    drawInk(px, ink, now, true);
    return px.reduce((n, p) => n + (p ? 1 : 0), 0) / px.length;
  };

  test('starts small, and is gone at the end with all of the page switched', () => {
    expect(count(0.05)).toBeLessThan(0.05);
    expect(count(0.6)).toBeGreaterThan(0.2);
    expect(count(1)).toBe(0);
    expect(covered(dryPath(ink, STEPS, 1, { x: 0, y: 0 }), W, H)).not.toContain(0);
  });

  test('always covers the seam: a pixel without ink shows the page it should', () => {
    for (let step = 0; step < STEPS; step++) {
      const dry = covered(dryPath(ink, step, 1, { x: 0, y: 0 }), W, H);
      for (const now of [step / STEPS, (step + 0.99) / STEPS]) {
        drawInk(px, ink, now, true);
        const wrong = px.findIndex((p, i) => !p && dry[i] !== (ink.wet[i] <= now ? 1 : 0));
        expect(wrong, `pixel at ${now.toFixed(3)}`).toBe(-1);
      }
    }
  });
});
