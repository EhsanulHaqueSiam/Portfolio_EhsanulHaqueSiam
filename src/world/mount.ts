import type { Light, Renderer } from './render';
import { createRenderer } from './render';
import type { Theme } from './ramps';
import type { Layout, Scene } from './scene';
import { createScene } from './scene';
import { createSnow, type SavedSnow, type Snow, type SnowSound } from './snow';

/** CSS pixels per world pixel. */
export const pixelSize = (width: number) => (width >= 1700 ? 5 : width >= 820 ? 4 : 3);

type Size = { P: number; W: number; H: number };
/** Snow to play with, on a page whose world starts at the cliff. Only in winter. */
type SnowOptions = {
  /** Lines of the page that snow settles on, one row per column. */
  ledges: (size: Size) => Float32Array[];
  play: (sound: SnowSound, notes?: number) => void;
  lines: () => readonly [string, ...string[]];
  /** Where fingers can roll and lift snow. Elsewhere a touch only scrolls or taps. */
  touch: HTMLElement | null;
  /** Shows what the snowman says. */
  bubble: HTMLElement | null;
  load: () => SavedSnow | null;
  keep: (snow: SavedSnow) => void;
  /** The next thing asked for from the menu, after a `snow-order` event. */
  order: () => 'build' | 'storm' | null;
};
type Options = {
  /** Where things are on the page now, for a canvas of `W` x `H` world pixels. */
  measure: (size: Size) => Layout;
  snow?: SnowOptions;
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

const root = () => document.documentElement;
const themeNow = (): Theme => (root().classList.contains('dark') ? 'night' : 'day');
/** Idle redraws a second. Scrolling always redraws at once. */
const IDLE_MS = 1000 / 15;
/** Falling snow needs a little more, and snow in the hand every frame, up to 60 a second. */
const SNOWFALL_MS = 1000 / 20;
const PLAY_MS = 1000 / 70;
const FADE_MS = 700;
const BLIZZARD_S = 40;
const interactive = (t: EventTarget | null) => t instanceof Element && t.closest('a, button, input, dialog, [data-hollow], [data-pull]') !== null;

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
  let gone = false;
  let snow: Snow | null = null;
  /** Set once the visitor has changed the snow, so there is something worth keeping. */
  let played = false;
  let pointedAt = 0;
  let pressed = false;

  function layout() {
    if (!box || !ctx) return;
    const width = box.clientWidth;
    if (!width || !box.clientHeight) return;
    P = pixelSize(innerWidth);
    const W = Math.ceil(width / P) + 1;
    const H = Math.ceil(box.clientHeight / P) + 2;
    const winter = root().hasAttribute('data-winter');
    const next: Layout = { ...o.measure({ P, W, H }), winter };
    // The letters snow lies on change shape when the web font arrives.
    const nextKey = JSON.stringify(next) + (winter && o.snow ? document.fonts?.status : '');
    if (nextKey === key) return;
    key = nextKey;
    scene = createScene(next);
    world = createRenderer(scene, { time: world?.time() });
    if (snow && !winter) keep();
    const { ledges, play, lines, load } = o.snow ?? {};
    snow = winter && ledges ? createSnow(scene, { ledges: ledges({ P, W, H }), saved: snow ? snow.save() : load?.(), play, lines }) : null;
    setCursor(null);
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

  const rowAt = (s: Scene, scroll: number) => Math.min(Math.max(0, Math.floor(scroll / P)), Math.max(0, s.length - s.H));
  const camera = () => (scene ? rowAt(scene, o.scroll(scene, P)) : 0);
  const keep = () => {
    if (snow && played) o.snow?.keep(snow.save());
  };
  let cursor: string | null = null;
  function setCursor(next: 'grab' | 'grabbing' | 'crack' | null) {
    if (next === cursor) return;
    cursor = next;
    if (next) root().dataset.snow = next;
    else delete root().dataset.snow;
  }

  /** Beside the speaker's head, and only where that covers none of the page's own words. */
  function speak(cam: number) {
    const bubble = o.snow?.bubble;
    if (!bubble || !scene) return;
    const talk = snow?.talk();
    if (!talk) {
      delete bubble.dataset.on;
      return;
    }
    if (bubble.textContent !== talk.text) bubble.textContent = talk.text;
    const room = scene.W * P - bubble.offsetWidth - 12;
    const beside = (talk.x + 17) * P;
    const x = Math.max(12, Math.min(beside, room));
    // Without room beside him it goes above his head.
    const y = beside <= room ? (talk.y - cam + 17) * P : (talk.y - cam - 4) * P - bubble.offsetHeight;
    bubble.toggleAttribute('data-on', y > ((scene.heroEnd ?? 0) - cam) * P || x > scene.W * P * 0.62);
    bubble.style.transform = `translate(${x}px, ${y}px)`;
  }

  function paint(now: number) {
    if (!scene || !world || !image || !ctx) return;
    const s = o.scroll(scene, P);
    const cam = rowAt(scene, s);
    born ||= now;
    const appear = still ? 1 : Math.min(1, (now - born) / FADE_MS);
    world.draw(pixels, { cam, theme: themeNow(), light, appear, still, cats: hiding, companion: o.companion !== null, snow: snow ?? undefined });
    ctx.putImageData(image, 0, 0);
    // The canvas moves in whole world pixels; the remainder keeps it locked to the text.
    canvas.style.transform = `translate3d(0, ${-(s - Math.floor(s / P) * P)}px, 0)`;
    if (o.companion) o.companion.style.transform = `translate(${(world.cat.x + 9) * P}px, ${(world.cat.y + 5) * P}px) translate(-50%, -50%)`;
    speak(cam);
    lastScroll = s;
    stale = appear < 1;
  }

  function frame(now: number) {
    raf = requestAnimationFrame(frame);
    if (!scene || !world || !visible || document.hidden) return;
    const moved = o.scroll(scene, P) !== lastScroll;
    const cam = camera();
    const playing = snow && (snow.busy() || (cam < scene.H && now - pointedAt < 300));
    const due = !still && now - last >= (playing ? PLAY_MS : snow && cam < scene.pool ? SNOWFALL_MS : IDLE_MS);
    if (!moved && !due && !stale) return;
    if (!still) {
      const dt = Math.min(0.1, (now - last) / 1000);
      world.step(dt, light);
      // In short steps, so a fast ball can't pass through a ledge.
      const n = Math.ceil(dt / 0.025);
      for (let i = 0; i < n; i++) snow?.step(dt / n, cam, world.cat);
    }
    last = now;
    paint(now);
  }

  const locate = (e: { clientX: number; clientY: number }) => {
    const r = box.getBoundingClientRect();
    return { x: (e.clientX - r.left) / P, y: (e.clientY - r.top) / P };
  };
  const point = (e: PointerEvent) => {
    Object.assign(light, locate(e));
    light.on = !snow?.holding();
    if (still) stale = true;
  };
  /** Tells the snow where the pointer went, and how fast. */
  const drag = (x: number, y: number, now: number) => {
    snow?.move(x, y, camera(), (now - pointedAt) / 1000, pressed);
    pointedAt = now;
  };
  const grab = (x: number, y: number, touch: boolean) => {
    played = true;
    pointedAt = performance.now();
    snow?.down(x, y, camera(), touch);
  };
  const letGo = () => {
    pressed = false;
    snow?.up();
    setCursor(null);
  };
  /** Snow is above the water. */
  const snowy = (y: number) => snow !== null && scene !== null && y + camera() < scene.pool;
  const move = (e: PointerEvent) => {
    point(e);
    if (!snow || still || e.pointerType === 'touch') return;
    // The button came up outside the window.
    if (pressed && !e.buttons) letGo();
    drag(light.x, light.y, performance.now());
    if (snow.holding()) setCursor('grabbing');
    else setCursor(interactive(e.target) || !snowy(light.y) ? null : snow.hover(light.x, light.y, camera()));
  };
  const down = (e: PointerEvent) => {
    point(e);
    if (e.button || !world || still || interactive(e.target) || light.y > world.height) return;
    if (snowy(light.y)) {
      // A finger may be starting a scroll: `up` tells a tap from that, and touchstart a grab.
      if (e.pointerType === 'touch') {
        tap = { x: light.x, y: light.y };
        return;
      }
      pressed = true;
      grab(light.x, light.y, false);
      if (snow?.holding()) {
        light.on = false;
        setCursor('grabbing');
      }
      return;
    }
    world.burst(light.x, light.y);
    o.onSplash?.();
  };
  const away = () => {
    light.on = false;
    stale = true;
    tap = null;
    if (!snow?.holding()) {
      snow?.leave();
      setCursor(null);
    }
  };
  const up = (e: PointerEvent) => {
    if (e.pointerType === 'touch') {
      const at = locate(e);
      if (tap && !finger && Math.hypot(at.x - tap.x, at.y - tap.y) < 4) {
        grab(tap.x, tap.y, true);
        letGo();
      }
    } else if (pressed) letGo();
    if (e.pointerType !== 'mouse') away();
  };
  const cancel = () => {
    if (pressed) letGo();
    away();
  };
  // Dragging snow must not select the text it passes.
  const keepText = (e: MouseEvent) => {
    if (snow?.holding()) e.preventDefault();
  };

  // Touch. Something loose under the finger is picked up at once. On bare snow a sideways start
  // rolls a ball and anything else scrolls, so the page never gets stuck.
  let tap: { x: number; y: number } | null = null;
  let finger: { x: number; y: number; at: 'ask' | 'play' } | null = null;
  const touchStart = (e: TouchEvent) => {
    if (!snow || still || e.touches.length > 1 || interactive(e.target)) return;
    const p = locate(e.touches[0]);
    const loose = snow.loose(p.x, p.y);
    finger = loose || snow.hover(p.x, p.y, camera()) === 'grab' ? { ...p, at: loose ? 'play' : 'ask' } : null;
    if (!loose) return;
    e.preventDefault();
    grab(p.x, p.y, true);
  };
  const touchMove = (e: TouchEvent) => {
    if (!finger) return;
    const p = locate(e.touches[0]);
    if (finger.at === 'ask') {
      // Along the slope counts as sideways: on a phone the cliff is steep.
      if (Math.abs(p.x - finger.x) <= Math.abs(p.y - finger.y) * 0.6) {
        finger = null;
        return;
      }
      finger.at = 'play';
      grab(finger.x, finger.y, true);
    }
    e.preventDefault();
    drag(p.x, p.y, performance.now());
  };
  const touchEnd = () => {
    if (finger?.at === 'play') letGo();
    finger = null;
  };

  /** Does what the menu asked for, once there is snow that will stay: the font's arrival rebuilds it. */
  const order = () => {
    if (!snow || still || document.fonts?.status === 'loading') return;
    const what = o.snow?.order();
    if (what) played = true;
    if (what === 'build') snow.build();
    else if (what === 'storm') snow.storm(BLIZZARD_S);
  };
  const hide = () => document.hidden && keep();
  let queued = 0;
  const relayout = () => {
    cancelAnimationFrame(queued);
    queued = requestAnimationFrame(() => {
      layout();
      order();
    });
  };
  const retheme = new MutationObserver((changes) => {
    if (changes.some((c) => c.attributeName === 'data-winter')) layout();
    paint(performance.now());
  });
  const sizes = new ResizeObserver(relayout);
  const seen = new IntersectionObserver(([e]) => {
    visible = e.isIntersecting;
  });

  addEventListener('pointermove', move, { passive: true });
  addEventListener('pointerdown', down, { passive: true });
  addEventListener('pointerup', up, { passive: true });
  addEventListener('pointercancel', cancel, { passive: true });
  const hand = o.snow?.touch;
  if (o.snow) {
    addEventListener('mousedown', keepText);
    addEventListener('snow-order', order);
    addEventListener('pagehide', keep);
    document.addEventListener('visibilitychange', hide);
    // These may stop a scroll, so they can't be passive; they only listen where the snow is.
    hand?.addEventListener('touchstart', touchStart, { passive: false });
    hand?.addEventListener('touchmove', touchMove, { passive: false });
    hand?.addEventListener('touchend', touchEnd);
    hand?.addEventListener('touchcancel', touchEnd);
  }
  document.documentElement.addEventListener('pointerleave', away);
  retheme.observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'data-winter'] });
  sizes.observe(box);
  if (o.watch) sizes.observe(o.watch);
  seen.observe(box);
  document.fonts?.ready.then(() => !gone && relayout());
  layout();
  raf = requestAnimationFrame(frame);

  return () => {
    gone = true;
    cancelAnimationFrame(raf);
    cancelAnimationFrame(queued);
    keep();
    setCursor(null);
    removeEventListener('pointermove', move);
    removeEventListener('pointerdown', down);
    removeEventListener('pointerup', up);
    removeEventListener('pointercancel', cancel);
    removeEventListener('mousedown', keepText);
    removeEventListener('snow-order', order);
    removeEventListener('pagehide', keep);
    document.removeEventListener('visibilitychange', hide);
    hand?.removeEventListener('touchstart', touchStart);
    hand?.removeEventListener('touchmove', touchMove);
    hand?.removeEventListener('touchend', touchEnd);
    hand?.removeEventListener('touchcancel', touchEnd);
    document.documentElement.removeEventListener('pointerleave', away);
    retheme.disconnect();
    sizes.disconnect();
    seen.disconnect();
  };
}
