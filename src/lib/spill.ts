import { createInk, drawInk, drawScraps, type Ink, nightPath, STEPS } from '../world/ink';
import { pixelSize } from '../world/mount';

const SPILL_MS = 1700;

type Shot = { w: number; h: number; P: number; ink: Ink };
let last: { key: string; shot: Shot } | null = null;
/** The ink for this window and button. Kept, since most visitors who switch switch back. */
function shotFrom(at: { x: number; y: number }): Shot {
  const key = [innerWidth, innerHeight, at.x, at.y].join();
  if (last?.key === key) return last.shot;
  const P = pixelSize(innerWidth);
  const W = Math.ceil(innerWidth / P);
  const H = Math.ceil(innerHeight / P);
  const shot = { w: W * P, h: H * P, P, ink: createInk(W, H, { x: Math.round(at.x / P), y: Math.round(at.y / P) }) };
  last = { key, shot };
  return shot;
}

const canvasOf = (width: number, height: number) => Object.assign(document.createElement('canvas'), { width, height });

/**
 * Paints the parts of the page the scraps come from: its color, the world, pictures and text. A
 * page can't be copied as pixels, but at this size and speed this passes for it.
 */
function picture({ w, h, P, ink }: Shot) {
  const canvas = canvasOf(w, h);
  const g = canvas.getContext('2d');
  if (!g) return canvas;
  const torn = (r: DOMRect) => ink.scraps.some((s) => r.right > s.x * P && r.left < (s.x + s.w) * P && r.bottom > s.y * P && r.top < (s.y + s.h) * P);
  g.fillStyle = getComputedStyle(document.body).backgroundColor;
  g.fillRect(0, 0, w, h);
  g.imageSmoothingEnabled = false;
  for (const el of document.querySelectorAll<HTMLCanvasElement | HTMLImageElement>('.world canvas, main img')) {
    const r = el.getBoundingClientRect();
    const ready = el instanceof HTMLImageElement ? el.complete && el.naturalWidth > 0 : el.width > 0;
    if (ready && torn(r)) g.drawImage(el, r.left, r.top, r.width, r.height);
  }
  const texts = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  for (let node = texts.nextNode(); node; node = texts.nextNode()) {
    const el = node.parentElement;
    const text = node.nodeValue ?? '';
    if (!el || !text.trim()) continue;
    range.selectNodeContents(node);
    if (!torn(range.getBoundingClientRect()) || !el.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
    const style = getComputedStyle(el);
    g.font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
    g.letterSpacing = style.letterSpacing === 'normal' ? '0px' : style.letterSpacing;
    g.fillStyle = style.color;
    // Word by word, since a line of text can wrap anywhere.
    for (const word of text.matchAll(/\S+/g)) {
      range.setStart(node, word.index);
      range.setEnd(node, word.index + word[0].length);
      const r = range.getBoundingClientRect();
      if (torn(r)) g.fillText(word[0], r.left, r.top + g.measureText(word[0]).fontBoundingBoxAscent);
    }
  }
  return canvas;
}

/**
 * Covers each world canvas with a copy until the returned function runs. Safari keeps a canvas in
 * a view transition's old picture by reference, so the old page would show the new theme's world.
 */
export function freezeWorld() {
  const copies = [...document.querySelectorAll<HTMLCanvasElement>('.world > canvas')].map((world) => {
    const copy = canvasOf(world.width, world.height);
    copy.style.cssText = world.style.cssText;
    copy.style.position = 'absolute';
    copy.style.inset = '0 auto auto 0';
    if (world.width) copy.getContext('2d')?.drawImage(world, 0, 0);
    world.after(copy);
    return copy;
  });
  return () => {
    for (const copy of copies) copy.remove();
  };
}

/**
 * The ink switch (world/ink.ts), over a view transition that holds both themes as pictures. Going
 * to night the new page is clipped to the ink; going to day the old one is, and the ink runs back
 * into the button. `cover` goes inside the transition's update, `run` once it is ready.
 */
export function createSpill(at: { x: number; y: number }, toNight: boolean) {
  const shot = shotFrom(at);
  const { w, h, P, ink } = shot;
  const canvas = canvasOf(w, h);
  canvas.className = 'spill';
  canvas.ariaHidden = 'true';
  const g = canvas.getContext('2d');
  const layer = canvasOf(ink.W, ink.H);
  const lg = layer.getContext('2d');
  const image = lg?.createImageData(ink.W, ink.H);
  // The scraps are always day, so they are taken before it goes or after it comes.
  let page = toNight ? picture(shot) : null;

  const draw = (now: number) => {
    if (!g || !lg || !image) return;
    drawInk(new Uint32Array(image.data.buffer), ink, now);
    lg.putImageData(image, 0, 0);
    g.imageSmoothingEnabled = false;
    g.clearRect(0, 0, w, h);
    g.drawImage(layer, 0, 0, w, h);
    if (page) drawScraps(g, page, ink, now, P);
  };

  return {
    cover: () => {
      document.body.append(canvas);
      draw(toNight ? 0 : 1);
    },
    run: () => {
      page ??= picture(shot);
      const root = document.documentElement;
      // On phones the pictures start above the page, behind the address bar.
      const { e: x, f: y } = new DOMMatrix(getComputedStyle(root, '::view-transition-group(spill)').transform);
      const steps = Array.from({ length: STEPS }, (_, i) => nightPath(ink, i, P, { x, y }));
      if (!toNight) steps.reverse();
      const clip = root.animate(
        [...steps, steps[STEPS - 1]].map((path) => ({ clipPath: `path("${path}")`, easing: 'step-end' })),
        { duration: SPILL_MS, fill: 'forwards', pseudoElement: `::view-transition-${toNight ? 'new' : 'old'}(root)` },
      );
      const frame = () => {
        if (!canvas.isConnected) return;
        // Off the clip's own clock, so the two never drift apart.
        const t = Math.min(1, Number(clip.currentTime ?? 0) / SPILL_MS);
        draw(toNight ? t : 1 - t);
        if (t < 1) requestAnimationFrame(frame);
      };
      frame();
      return clip;
    },
    clean: () => canvas.remove(),
  };
}
