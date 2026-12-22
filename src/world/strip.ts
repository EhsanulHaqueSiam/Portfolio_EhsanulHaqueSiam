import type { Layout, Scene } from './scene';

/** The part of the world an inner page opens on. Deeper is older, as on the home page. */
export type Depth = 'falls' | 'shallows' | 'reef' | 'deep' | 'pipe' | 'bed' | 'camp';

/** A whole descent, squeezed to a strip's height, that is only ever looked at from one row. */
export function stripLayout(depth: Depth, W: number, H: number): Layout {
  const pool = H * 4;
  const bed = pool + H * 8;
  const floor = Math.round(bed + H * 2.6);
  const base = { W, H, length: floor + H, pool, bed, floor, pipe: Math.round(bed - H * 0.62), hollows: [] };
  const cam = stripRow(depth, base);
  // Its last rows dissolve into the page below.
  return { ...base, hollows: [{ x0: -60, x1: W + 60, y0: cam + H + (W < 200 ? -4 : 6), y1: cam + H * 2 }] };
}

export function stripRow(depth: Depth, s: Pick<Layout, 'H' | 'pool' | 'bed' | 'floor'> | Scene) {
  const rows: Record<Depth, number> = {
    falls: s.H * 1.7,
    shallows: s.pool - s.H * 0.42,
    reef: s.pool + s.H * 1.1,
    deep: s.pool + s.H * 4.4,
    pipe: s.bed - s.H * 0.86,
    bed: s.bed - s.H * 0.6,
    camp: s.floor - s.H * 0.74,
  };
  return Math.round(rows[depth]);
}

/** 2026 is near the surface, 2022 on the bottom. */
export function depthOf(years: string | undefined): Depth {
  const last = Math.max(...(years?.match(/\d{4}/g) ?? ['2024']).map(Number));
  if (/present/i.test(years ?? '')) return 'falls';
  return last >= 2026 ? 'shallows' : last === 2025 ? 'deep' : last === 2024 ? 'pipe' : 'bed';
}
