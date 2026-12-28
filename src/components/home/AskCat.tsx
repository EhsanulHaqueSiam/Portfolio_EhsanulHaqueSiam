import { useEffect, useRef, useState } from 'react';
import { CAT, CAT_BLINK, CAT_FLICK, type Sprite } from '../../world/sprites';

/** One path for every filled pixel of a drawing. */
export const pixels = (rows: Sprite, dx = 0, dy = 0) => rows.map((row, y) => [...row].map((c, x) => (c === '.' || c === 'e' ? '' : `M${dx + x} ${dy + y}h1v1h-1z`)).join('')).join('');

/** The bouncer's sunglasses, for a cat drawn at 0,0. */
export const SHADES = 'M1 4h8v1h-8zM2 5h2v1h-2zM6 5h2v1h-2z';
const HEART: Sprite = ['.x.x.', 'xxxxx', 'xxxxx', '.xxx.', '..x..'];
const LETTER = 'M-7 5h8v5h-8z';
const LETTER_FLAP = 'M-7 5h1v1h-1zM-6 6h1v1h-1zM-5 7h1v1h-1zM-4 7h2v1h-2zM-2 7h1v1h-1zM-1 6h1v1h-1zM0 5h1v1h-1z';
const NOTEPAD = 'M-6 4h5v6h-5z';

// What it does with each plan on the form (PLANS in AskOut.tsx). Props stand to the left, where the cat looks.
const CUP: Sprite = ['xxxxx..', 'xxxxxxx', 'xxxxx.x', 'xxxxxxx', '.xxx...'];
const STEAM: Sprite = ['.x..x', 'x..x.', '.x..x'];
const FUCHKA: Sprite = ['.x.x.', 'xx.xx', 'xxxxx', '.xxx.'];
const FLOWER: Sprite = ['.x.', 'x.x', '.x.'];
const LAPTOP: Sprite = ['xxxxxxxxx..', 'x.......x..', 'x.......x..', 'x.......x..', 'x.......x..', 'xxxxxxxxx..', 'xxxxxxxxxxx'];
const CODE: Sprite = ['xxx.x', '.xx..', '.xxxx', 'x....'];

const paws = (at: number): Sprite => CAT.map((row, y) => (y === at ? `.xx${row.slice(3)}` : row));
const legs = (row: string): Sprite => [...CAT.slice(0, 9), '...xxxxxxxxxx....', row];
const FRAMES = {
  sit: CAT,
  blink: CAT_BLINK,
  flick: CAT_FLICK,
  runA: legs('..x..x.....x..x..'),
  runB: legs('....xx...xx......'),
  typeA: paws(8),
  typeB: paws(9),
} satisfies Record<string, Sprite>;
type Frame = keyof typeof FRAMES;

export type Mood = 'wait' | 'sniff' | 'notes' | 'love' | 'cool' | 'doubt' | 'post' | 'coffee' | 'fuchka' | 'walk' | 'laptop';
/** What the cat does over and over in each mood: a frame, and how long it holds. Timers, so nothing repaints in between. */
const LOOPS: Record<Mood, [Frame, number][]> = {
  wait: [['sit', 1900], ['blink', 130], ['sit', 700], ['flick', 240]],
  sniff: [['sit', 120], ['blink', 120]],
  notes: [['sit', 420], ['blink', 180]],
  love: [['sit', 900], ['blink', 260], ['flick', 240]],
  cool: [['sit', 1600], ['flick', 260]],
  doubt: [['blink', 1500], ['sit', 160]],
  post: [['runA', 90], ['runB', 90]],
  coffee: [['sit', 1100], ['blink', 420], ['sit', 500], ['flick', 240]],
  fuchka: [['sit', 200], ['blink', 160]],
  walk: [['runA', 150], ['runB', 150]],
  laptop: [['typeA', 100], ['typeB', 100], ['typeA', 100], ['typeB', 100], ['typeA', 100], ['sit', 700], ['blink', 130]],
};
/** Moods that end, in ms. Then it sits down again. The lengths match their animations in index.css. */
const ENDS: Partial<Record<Mood, number>> = { post: 1700, walk: 4400, fuchka: 4200 };
const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.hasAttribute('data-plain');

/**
 * Siam's cat on a ledge across the top of the dialog, acting out what is going on: it walks along as a name is
 * typed (`steps`), sniffs it, takes notes, falls in love, puts its sunglasses on, or runs off with a letter. On the form it acts out the plan she picks.
 */
export function CatStage({ mood, steps = 0 }: { mood: Mood; steps?: number }) {
  const [frame, setFrame] = useState<Frame>('sit');
  const walked = useRef(steps);

  useEffect(() => {
    if (still()) return setFrame(mood === 'doubt' ? 'blink' : 'sit');
    const loop: [Frame, number][] = walked.current === steps ? LOOPS[mood] : [['runA', 80], ['runB', 80], ['runA', 80]];
    const walking = walked.current !== steps;
    walked.current = steps;
    let timer = 0;
    const started = performance.now();
    const play = (i: number) => {
      const done = performance.now() - started > (ENDS[mood] ?? Infinity);
      const list = done || (walking && i >= loop.length) ? LOOPS.wait : loop;
      const [f, hold] = list[i % list.length];
      setFrame(f);
      timer = window.setTimeout(() => play(i + 1), hold);
    };
    play(0);
    return () => clearTimeout(timer);
  }, [mood, steps]);

  return (
    <div aria-hidden="true" data-mood={mood} className="cat-stage relative h-[76px] overflow-hidden border-b border-border">
      <div className="absolute bottom-0 right-[60px] h-[44px] w-[68px] transition-transform duration-200 ease-[steps(3,end)] motion-reduce:transition-none" style={{ transform: `translateX(${-Math.min(steps, 14) * 12}px)` }}>
        <svg key={mood} aria-hidden="true" viewBox="0 0 17 11" shapeRendering="crispEdges" className="ask-cat block h-full w-full overflow-visible">
          <path d={pixels(FRAMES[frame])} className="fill-foreground" />
          {mood === 'notes' && (
            <>
              <path d={NOTEPAD} className="fill-muted-foreground" />
              <path d="M-5 5h3v1h-3zM-5 7h3v1h-3z" className="fill-card" />
              <path d="M0 5h1v1h-1zM-1 6h1v1h-1z" className="ask-pencil fill-[hsl(var(--crush))]" />
            </>
          )}
          {mood === 'cool' && <path d={SHADES} className="ask-shades fill-[hsl(var(--crush))]" />}
          {mood === 'doubt' && <path d="M3 3h2v1h-2zM5 2h2v1h-2z" className="fill-card" />}
          {mood === 'post' && (
            <g className="ask-letter">
              <path d={LETTER} className="fill-[hsl(var(--crush))]" />
              <path d={LETTER_FLAP} className="fill-card" />
            </g>
          )}
          {mood === 'coffee' && (
            <>
              <path d={pixels(CUP, -9, 6)} className="fill-[hsl(var(--crush))]" />
              <path d={pixels(STEAM, -9, 2)} className="ask-steam fill-muted-foreground" />
            </>
          )}
          {mood === 'fuchka' && (
            <>
              <path d={pixels(FUCHKA, -12, 7)} className="fill-[hsl(var(--crush))]" />
              <path d={pixels(FUCHKA, -3, 5)} className="ask-bite fill-[hsl(var(--crush))]" />
            </>
          )}
          {mood === 'walk' && <path d={pixels(FLOWER, -1, 4)} className="fill-[hsl(var(--crush))]" />}
          {mood === 'laptop' && (
            <>
              <path d={pixels(LAPTOP, -11, 4)} className="fill-[hsl(var(--crush))]" />
              <path d={pixels(CODE, -9, 5)} className="ask-code fill-foreground" />
            </>
          )}
          {mood === 'love' && [0, 1, 2].map((i) => <path key={i} d={pixels(HEART, [-7, 9, 1][i], [2, 0, -6][i])} className="ask-heart fill-[hsl(var(--crush))]" style={{ '--n': i } as React.CSSProperties} />)}
        </svg>
      </div>
    </div>
  );
}
