import type { Light, Renderer } from './render';
import { createRenderer } from './render';
import type { Theme } from './ramps';
import type { Layout, Scene } from './scene';
import { createScene } from './scene';

/** CSS pixels per world pixel. */
export const pixelSize = (width: number) => (width >= 1700 ? 5 : width >= 820 ? 4 : 3);

type Options = {
  /** Where things are on the page now, for a canvas of `W` x `H` world pixels. */
  measure: (size: { P: number; W: number; H: number }) => Layout;
  /** Scroll position in CSS pixels, or a fixed world row. */
  scroll: (scene: Scene, P: number) => number;
  /** Buttons for the cats that hide in the dark; moved over their cat after each layout. */
  hiding?: (scene: Scene) => ReadonlyArray<{ x: number; y: number; button: HTMLElement | null }>;
  /** The button that rides on Siam's cat. */
  companion?: HTMLElement | null;
  /** Watched for size changes, which move everything below them. */
  watch?: Element;
  /** Called when empty scenery is clicked. */
  onSplash?: () => void;
};

const themeNow = (): Theme => (document.documentElement.classList.contains('dark') ? 'night' : 'day');
/** Idle redraws a second. Scrolling always redraws at once. */
const IDLE_MS = 1000 / 15;
const FADE_MS = 700;

/**
 * Runs the world in a canvas that fills its parent, and keeps it in step with the page. Draws
 * nothing while hidden, off screen or in a background tab. Returns a cleanup function.
 */
export function mountWorld(canvas: HTMLCanvasElement, o: Options) {
  const box = canvas.parentElement;
  const ctx = canvas.getContext('2d', { alpha: false });
  if (!box || !ctx) return () => {};
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const light: Light = { x: 0, y: 0, on: false };
  let P = 4;
  let scene: Scene | null = null;
  let world: Renderer | null = null;
  let image: ImageData | null = null;
  let pixels = new Uint32Array(0);
  let hiding: ReadonlyArray<{ x: number; y: number; button: HTMLElement | null }> = [];
  let key = '';
  let raf = 0;
  let last = 0;
  let lastScroll = -1;
  let born = 0;
  let stale = true;
  let visible = true;

  function layout() {
    if (!box || !ctx) return;
    const width = box.clientWidth;
    if (!width || !box.clientHeight) return;
    P = pixelSize(innerWidth);
    const W = Math.ceil(width / P) + 1;
    const H = Math.ceil(box.clientHeight / P) + 2;
    const next = o.measure({ P, W, H });
    const nextKey = JSON.stringify(next);
    if (nextKey === key) return;
    key = nextKey;
    scene = createScene(next);
    world = createRenderer(scene, { time: world?.time() });
    if (canvas.width !== W || canvas.height !== H) {
      canvas.width = W;
      canvas.height = H;
      canvas.style.width = `${W * P}px`;
      canvas.style.height = `${H * P}px`;
      image = ctx.createImageData(W, H);
      pixels = new Uint32Array(image.data.buffer);
    }
    hiding = o.hiding?.(scene) ?? [];
    for (const c of hiding) if (c.button) c.button.style.transform = `translate(${(c.x + 8) * P}px, ${(c.y + 6) * P}px) translate(-50%, -50%)`;
    stale = true;
  }

  function paint(now: number) {
    if (!scene || !world || !image || !ctx) return;
    const s = o.scroll(scene, P);
    const cam = Math.min(Math.max(0, Math.floor(s / P)), Math.max(0, scene.length - scene.H));
    born ||= now;
    const appear = still ? 1 : Math.min(1, (now - born) / FADE_MS);
    world.draw(pixels, { cam, theme: themeNow(), light, appear, still, cats: hiding, companion: o.companion !== null });
    ctx.putImageData(image, 0, 0);
    // The canvas moves in whole world pixels; the remainder keeps it locked to the text.
    canvas.style.transform = `translate3d(0, ${-(s - Math.floor(s / P) * P)}px, 0)`;
    if (o.companion) o.companion.style.transform = `translate(${(world.cat.x + 9) * P}px, ${(world.cat.y + 5) * P}px) translate(-50%, -50%)`;
    lastScroll = s;
    stale = appear < 1;
  }

  function frame(now: number) {
    raf = requestAnimationFrame(frame);
    if (!scene || !world || !visible || document.hidden) return;
    const moved = o.scroll(scene, P) !== lastScroll;
    const due = !still && now - last >= IDLE_MS;
    if (!moved && !due && !stale) return;
    if (!still) world.step(Math.min(0.1, (now - last) / 1000), light);
    last = now;
    paint(now);
  }

  const point = (e: PointerEvent) => {
    const r = box.getBoundingClientRect();
    light.x = (e.clientX - r.left) / P;
    light.y = (e.clientY - r.top) / P;
    light.on = true;
    if (still) stale = true;
  };
  const down = (e: PointerEvent) => {
    point(e);
    const t = e.target;
    if (e.button || !world || still || (t instanceof Element && t.closest('a, button, input, dialog, [data-hollow], [data-pull]')) || light.y > world.height) return;
    world.burst(light.x, light.y);
    o.onSplash?.();
  };
  const away = () => {
    light.on = false;
    stale = true;
  };
  const up = (e: PointerEvent) => e.pointerType !== 'mouse' && away();
  let queued = 0;
  const relayout = () => {
    cancelAnimationFrame(queued);
    queued = requestAnimationFrame(layout);
  };
  const retheme = new MutationObserver(() => paint(performance.now()));
  const sizes = new ResizeObserver(relayout);
  const seen = new IntersectionObserver(([e]) => {
    visible = e.isIntersecting;
  });

  addEventListener('pointermove', point, { passive: true });
  addEventListener('pointerdown', down, { passive: true });
  addEventListener('pointerup', up, { passive: true });
  addEventListener('pointercancel', away, { passive: true });
  document.documentElement.addEventListener('pointerleave', away);
  retheme.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
  sizes.observe(box);
  if (o.watch) sizes.observe(o.watch);
  seen.observe(box);
  document.fonts?.ready.then(relayout);
  layout();
  raf = requestAnimationFrame(frame);

  return () => {
    cancelAnimationFrame(raf);
    cancelAnimationFrame(queued);
    removeEventListener('pointermove', point);
    removeEventListener('pointerdown', down);
    removeEventListener('pointerup', up);
    removeEventListener('pointercancel', away);
    document.documentElement.removeEventListener('pointerleave', away);
    retheme.disconnect();
    sizes.disconnect();
    seen.disconnect();
  };
}
