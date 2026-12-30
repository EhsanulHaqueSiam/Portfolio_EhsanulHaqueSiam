import { useRef, useSyncExternalStore } from 'react';
import { haptic } from '../../lib/haptics';
import { sound } from '../../lib/sound';
import { createSpill, freezeWorld } from '../../lib/spill';
import { MoonIcon, SunIcon } from './Icons';

type Transition = { ready: Promise<void>; finished: Promise<void>; skipTransition: () => void };
type VTDocument = Document & { startViewTransition?: (cb: () => void) => Transition };

export const isDark = () => document.documentElement.classList.contains('dark');
export const subscribeTheme = (cb: () => void) => {
  const mo = new MutationObserver(cb);
  mo.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
  return () => mo.disconnect();
};

/** How a switch looks: `cover` runs as the theme changes, `run` once both themes are on screen as pictures. */
type Reveal = { cover?: () => void; run: () => Animation; clean?: () => void };

/** The new theme grows from the top middle as a circle. */
const circle: Reveal = {
  run: () => {
    const at = `at ${innerWidth / 2}px 0px`;
    return document.documentElement.animate(
      { clipPath: [`circle(0px ${at})`, `circle(${Math.hypot(innerWidth / 2, innerHeight)}px ${at})`] },
      { duration: 600, easing: 'cubic-bezier(0.65, 0, 0.35, 1)', fill: 'forwards', pseudoElement: '::view-transition-new(root)' },
    );
  },
};

let running: Transition | null = null;
/** When a press last skipped a switch. The click that ends that press may land on the button. */
let skippedAt = Number.NEGATIVE_INFINITY;
const PRESS_MS = 400;

/**
 * Switches light/dark and saves the choice in localStorage `theme`. From a button (`from`, its
 * middle on screen) ink bursts out and brings the night, or runs back in for the day
 * (lib/spill.ts); from the command menu the new theme grows as a circle. Pressing again while it
 * plays skips to the end. Without View Transitions, with reduced motion or in the plain version it
 * switches instantly.
 */
export function toggleTheme(from?: { x: number; y: number }) {
  if (running) return running.skipTransition();
  if (performance.now() - skippedAt < PRESS_MS) return;
  const root = document.documentElement;
  const toNight = !isDark();
  const apply = () => {
    root.classList.toggle('dark', toNight);
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', toNight ? '#000000' : '#ffffff');
    try {
      localStorage.setItem('theme', toNight ? 'dark' : 'light');
    } catch {
      /* private mode */
    }
  };
  haptic('selection');

  const doc = document as VTDocument;
  if (!doc.startViewTransition || matchMedia('(prefers-reduced-motion: reduce)').matches || root.hasAttribute('data-plain')) {
    sound.whoosh();
    return apply();
  }

  if (from) sound.ink(toNight);
  else sound.whoosh();
  const reveal: Reveal = from ? createSpill(from, toNight) : circle;
  // Page transitions are paused so colors don't fade after, and in CSS the page on top starts
  // clipped away, so no frame shows it whole before the animation begins.
  root.classList.add('theme-vt');
  root.classList.toggle('theme-vt-back', from !== undefined && !toNight);
  const thaw = freezeWorld();
  const vt = doc.startViewTransition(() => {
    thaw();
    apply();
    reveal.cover?.();
  });
  running = vt;
  const skip = () => {
    skippedAt = performance.now();
    vt.skipTransition();
  };
  addEventListener('pointerdown', skip);
  let clip: Animation | undefined;
  // It rejects when a switch is skipped before it starts.
  vt.ready.then(
    () => {
      clip = reveal.run();
    },
    () => {},
  );
  vt.finished.finally(() => {
    running = null;
    removeEventListener('pointerdown', skip);
    // A finished animation would still clip the pages of the next switch.
    clip?.cancel();
    reveal.clean?.();
    root.classList.remove('theme-vt', 'theme-vt-back');
  });
}

/** Light/dark toggle button; the ink comes out of it. */
export function ThemeToggle({ className = '' }: { className?: string }) {
  const ref = useRef<HTMLButtonElement>(null);
  const dark = useSyncExternalStore(subscribeTheme, isDark, () => true);

  const toggle = () => {
    const r = ref.current?.getBoundingClientRect();
    toggleTheme(r && { x: r.left + r.width / 2, y: r.top + r.height / 2 });
  };

  return (
    <button
      ref={ref}
      type="button"
      onClick={toggle}
      aria-label={dark ? 'Switch to light theme' : 'Switch to dark theme'}
      className={`press group relative flex h-9 w-9 items-center justify-center rounded-md text-muted-foreground transition-colors hover:text-foreground ${className}`}
    >
      <SunIcon className="icon-pop h-[18px] w-[18px] dark:hidden" />
      <MoonIcon className="icon-pop hidden h-[18px] w-[18px] dark:block" />
    </button>
  );
}
