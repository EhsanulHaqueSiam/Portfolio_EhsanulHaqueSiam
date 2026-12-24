/**
 * The top edge of a line of text, read off the letters themselves, as a shelf for snow: one row per
 * world column, NaN between letters. `el` holds one line; `root` is the element the world starts at.
 */
export function letterTops(el: HTMLElement, root: HTMLElement, P: number, W: number) {
  const out = new Float32Array(W).fill(Number.NaN);
  const width = el.offsetWidth;
  const height = el.offsetHeight;
  const g = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  if (!g || !width || !height) return out;
  // Offsets instead of a bounding box: they ignore the entrance animation's transform.
  let left = 0;
  let top = 0;
  for (let e: Element | null = el; e instanceof HTMLElement && e !== root; e = e.offsetParent) {
    left += e.offsetLeft;
    top += e.offsetTop;
  }
  // Letters overhang their line box, more so with a line height under 1.
  const pad = 40;
  g.canvas.width = width + pad;
  g.canvas.height = height + pad * 2;
  const css = getComputedStyle(el);
  g.font = `${css.fontWeight} ${css.fontSize} ${css.fontFamily}`;
  if ('letterSpacing' in g) g.letterSpacing = css.letterSpacing;
  const text = el.textContent ?? '';
  const m = g.measureText(text);
  const baseline = (height - m.fontBoundingBoxAscent - m.fontBoundingBoxDescent) / 2 + m.fontBoundingBoxAscent;
  g.fillText(text, 0, baseline + pad);
  const { width: cw, height: ch } = g.canvas;
  const { data } = g.getImageData(0, 0, cw, ch);
  for (let x = 0; x < cw; x++) {
    const i = Math.floor((left + x) / P);
    if (i < 0 || i >= W) continue;
    for (let y = 0; y < ch; y++) {
      if (data[(y * cw + x) * 4 + 3] < 120) continue;
      const row = (top + y - pad) / P;
      // Only what faces the sky: tails below the letters hold no snow.
      if (y - pad < baseline - 8 && !(row >= out[i])) out[i] = row;
      break;
    }
  }
  // A column that starts far below its neighbors is the inside of a letter, not its top.
  const near = Math.round((height / P) * 0.2);
  return out.map((v, i) => {
    let high = v;
    for (let k = -near; k <= near; k++) if (out[i + k] < high) high = out[i + k];
    return v - high > height / P / 3 ? Number.NaN : v;
  });
}
