/**
 * Renders the world to a contact sheet without a browser, for checking the art:
 *   bun scripts/world-shot.ts out.png night 360 225 0,300,700 winter
 * Arguments: file, theme, screen width and height in world pixels, camera rows ("0.5" = halfway),
 * and "winter" for the snow, with a snowman.
 */
import { deflateSync } from 'node:zlib';
import { writeFileSync } from 'node:fs';
import { createRenderer } from '../src/world/render';
import type { Theme } from '../src/world/ramps';
import { createScene } from '../src/world/scene';
import { createSnow } from '../src/world/snow';

const [file = 'world.png', theme = 'night', w = '360', h = '225', at = '0', season] = process.argv.slice(2);
const W = Number(w);
const H = Number(h);
const pool = Math.round(H * 4);
const bed = Math.round(pool + H * 8);
const floor = Math.round(bed + H * 3.4);
const length = Math.round(floor + H * 0.3);
const scene = createScene({ W, H, length, pool, bed, floor, pipe: Math.round(bed - H * 0.9), hollows: [], winter: season === 'winter' });
const world = createRenderer(scene, { now: Date.UTC(2026, 11, 24) });
for (let i = 0; i < 60; i++) world.step(1 / 15, { x: 0, y: 0, on: false });

const snow = scene.winter ? createSnow(scene) : undefined;
snow?.build();
for (let i = 0; i < 600; i++) snow?.step(1 / 60, 0, world.cat);

const cams = at.split(',').map((v) => Math.round(v.includes('.') ? Number(v) * (length - H) : Number(v)));
const cols = Math.min(cams.length, W > 200 ? 3 : 6);
const rows = Math.ceil(cams.length / cols);
const SW = cols * (W + 2);
const SH = rows * (H + 2);
const sheet = new Uint32Array(SW * SH).fill(0xff2020c0);
const one = new Uint32Array(W * H);
let ms = 0;
cams.forEach((cam, i) => {
  // Drawn twice: once to place the cat and build the rows, once to time.
  for (let k = 0; k < 2; k++) {
    const t0 = performance.now();
    world.draw(one, { cam, theme: theme as Theme, light: { x: W * 0.4, y: H * 0.5, on: false }, still: k === 0, snow });
    if (k) ms = Math.max(ms, performance.now() - t0);
  }
  for (let y = 0; y < H; y++) sheet.set(one.subarray(y * W, (y + 1) * W), ((i / cols | 0) * (H + 2) + y) * SW + (i % cols) * (W + 2));
});

const table = Int32Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c;
});
const chunk = (type: string, data: Buffer) => {
  const body = Buffer.concat([Buffer.from(type), data]);
  let c = -1;
  for (const b of body) c = table[(c ^ b) & 255] ^ (c >>> 8);
  const out = Buffer.alloc(body.length + 8);
  out.writeUInt32BE(data.length, 0);
  body.copy(out, 4);
  out.writeUInt32BE((c ^ -1) >>> 0, body.length + 4);
  return out;
};
const head = Buffer.alloc(13);
head.writeUInt32BE(SW, 0);
head.writeUInt32BE(SH, 4);
head.set([8, 6, 0, 0, 0], 8);
const raw = Buffer.alloc((SW * 4 + 1) * SH);
for (let y = 0; y < SH; y++) Buffer.from(sheet.buffer, y * SW * 4, SW * 4).copy(raw, y * (SW * 4 + 1) + 1);
writeFileSync(file, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]));
console.log(`${file} ${SW}x${SH}, slowest frame ${ms.toFixed(1)}ms, page ${length} rows`);
