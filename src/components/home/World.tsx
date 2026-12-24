import { type RefObject, useEffect, useRef } from 'react';
import type { CatId } from '../../lib/cats';
import { usePlain } from '../../lib/plain';
import { haptic } from '../../lib/haptics';
import { sound } from '../../lib/sound';
import { keepSnow, loadSnow, takeSnowOrder } from '../../lib/winter';
import { snowmanLines } from '../../data/snowman';
import { letterTops } from '../../world/letters';
import { mountWorld } from '../../world/mount';
import type { SnowSound } from '../../world/snow';
import type { Scene } from '../../world/scene';
import { type Depth, stripLayout, stripRow } from '../../world/strip';
import { CompanionCat, WorldCat } from './PixelCat';

const playSnow = (what: SnowSound, notes?: number) => {
  sound.snow(what, notes);
  if (what === 'chime') haptic('success');
  else if (what === 'pat' || what === 'crack' || what === 'burst') haptic();
};
const splash = () => sound.note(Math.floor(Math.random() * 6));

/** Rows where a cat may hide: dark corners the text leaves alone, checked against the page's hollows. */
const HIDING: Record<'falls' | 'reef' | 'deep', (s: Scene) => { x: number; y: number }> = {
  falls: (s) => ({ x: s.narrow ? 6 : s.W * 0.88, y: s.pool - s.H * 0.34 }),
  reef: (s) => ({ x: s.W * (s.narrow ? 0.7 : 0.5), y: s.at(0.42) }),
  deep: (s) => ({ x: s.W * (s.narrow ? 0.12 : 0.6), y: s.at(0.84) }),
};
const HIDERS = Object.keys(HIDING) as Array<keyof typeof HIDING>;

/** Slides a hiding place down until no text covers it. */
function clear(s: Scene, at: { x: number; y: number }) {
  let y = Math.round(at.y);
  const x = Math.round(at.x);
  for (let i = 0; i < 40 && s.hollowAt(x + 8, y + 6) + s.hollowAt(x, y) + s.hollowAt(x + 16, y + 12) > 0; i++) y += 6;
  return { x, y };
}

/**
 * The world behind the home page. It reads the page to know where everything is:
 * `data-world` marks the water line, the seabed, the pipe and the campfire, and `data-hollow`
 * marks text. The canvas is fixed and one screen tall; only the camera moves.
 */
export function HomeWorld({ page }: { page: RefObject<HTMLElement | null> }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const cat = useRef<HTMLSpanElement>(null);
  const bubble = useRef<HTMLDivElement>(null);
  const plain = usePlain();

  useEffect(() => {
    const root = page.current;
    if (plain || !canvas.current || !root) return;
    return mountWorld(canvas.current, {
      measure: ({ P, W, H }) => {
        const base = root.getBoundingClientRect().top;
        const top = (el: Element) => (el.getBoundingClientRect().top - base) / P;
        const mark = (name: string) => {
          const el = root.querySelector(`[data-world="${name}"]`);
          return el ? Math.round(top(el)) : null;
        };
        const length = Math.ceil(root.offsetHeight / P);
        return {
          W,
          H,
          length,
          heroEnd: Math.round((root.querySelector('#top > :last-child')?.getBoundingClientRect().bottom ?? base) - base) / P,
          pool: mark('pool') ?? length,
          bed: mark('bed') ?? length,
          floor: mark('fire') ?? length,
          // Its rim shows beside the text of the block it belongs to.
          pipe: (mark('pipe') ?? length) + Math.round(H * (W < 200 ? 0.52 : 0.2)),
          hollows: [...root.querySelectorAll('[data-hollow]')].map((el) => {
            const r = el.getBoundingClientRect();
            return { x0: Math.round(r.left / P), x1: Math.round(r.right / P), y0: Math.round((r.top - base) / P), y1: Math.round((r.bottom - base) / P), quiet: el.getAttribute('data-hollow') === 'quiet' };
          }),
        };
      },
      scroll: () => scrollY,
      hiding: (s) => HIDERS.map((id) => ({ ...clear(s, HIDING[id](s)), button: root.querySelector<HTMLElement>(`[data-cat="${id}"]`) })),
      companion: cat.current,
      snow: {
        ledges: ({ P, W }) => [...root.querySelectorAll<HTMLElement>('#top h1 > span')].map((line) => letterTops(line, root, P, W)),
        play: playSnow,
        lines: snowmanLines,
        touch: root.querySelector<HTMLElement>('#top'),
        bubble: bubble.current,
        load: loadSnow,
        keep: keepSnow,
        order: takeSnowOrder,
      },
      watch: root,
      onSplash: splash,
    });
  }, [plain, page]);

  return (
    <>
      <div aria-hidden="true" data-playful="" className="world world-fixed">
        <canvas ref={canvas} />
        <div ref={bubble} className="snow-says" />
      </div>
      {!plain && <CompanionCat ref={cat} />}
      {HIDERS.map((id: CatId) => (
        <WorldCat key={id} id={id} />
      ))}
    </>
  );
}

/** A band of the world across the top of an inner page, at the depth its subject belongs to. */
export function WorldStrip({ depth, cat, tall = false }: { depth: Depth; /** Makes Siam's cat, when the strip shows it, one of the cats to find. */ cat?: CatId; tall?: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const plain = usePlain();
  useEffect(() => {
    if (plain || !canvas.current) return;
    return mountWorld(canvas.current, {
      measure: ({ W, H }) => stripLayout(depth, W, H),
      scroll: (s, P) => stripRow(depth, s) * P,
      companion: button.current,
      onSplash: splash,
    });
  }, [plain, depth]);
  return (
    <div data-playful="" className={`world world-strip ${tall ? 'world-tall' : ''}`}>
      <canvas ref={canvas} />
      {cat && !plain && <WorldCat ref={button} id={cat} />}
    </div>
  );
}
