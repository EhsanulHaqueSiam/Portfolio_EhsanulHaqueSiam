import { useSyncExternalStore } from 'react';
import { parseSnow, type SavedSnow } from '../world/snow';

/**
 * Winter: from December to February the world is under snow a visitor can play with (world/snow.ts).
 * Layout.astro sets `data-winter` on <html> before first paint, and world/mount.ts redraws when it
 * changes. A visitor's own choice is kept in localStorage `winter`, and only while it differs from
 * the season, so an "on" from July doesn't outlive the next spring.
 */
const inSeason = () => [11, 0, 1].includes(new Date().getMonth());
const isWinter = () => document.documentElement.hasAttribute('data-winter');

export function toggleWinter() {
  const on = !isWinter();
  document.documentElement.toggleAttribute('data-winter', on);
  try {
    if (on === inSeason()) localStorage.removeItem('winter');
    else localStorage.setItem('winter', on ? 'on' : 'off');
  } catch {
    /* applies for this visit */
  }
}

const subscribe = (cb: () => void) => {
  const mo = new MutationObserver(cb);
  mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-winter'] });
  return () => mo.disconnect();
};
export const useWinter = () => useSyncExternalStore(subscribe, isWinter, () => false);

/** Things ⌘K can ask of the snow. An order given on another page waits until the home page takes it. */
export type SnowOrder = 'build' | 'storm';
let order: SnowOrder | null = null;
export function orderSnow(what: SnowOrder) {
  order = what;
  dispatchEvent(new Event('snow-order'));
}
export function takeSnowOrder() {
  const what = order;
  order = null;
  return what;
}

const KEY = 'snowman';
/** The snowman this visitor left behind, if any. */
export function loadSnow(): SavedSnow | null {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? parseSnow(JSON.parse(raw)) : null;
  } catch {
    return null;
  }
}
/** Keeps what was built. The snow itself settles again by the next visit. */
export function keepSnow({ balls, men }: SavedSnow) {
  try {
    if (men.length) localStorage.setItem(KEY, JSON.stringify({ balls, men }));
    else localStorage.removeItem(KEY);
  } catch {
    /* storage blocked: it melts */
  }
}
