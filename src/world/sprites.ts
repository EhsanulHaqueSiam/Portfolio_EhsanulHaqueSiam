/** Pixel drawings. `x` is the body; other letters are picked out by the renderer. */
export type Sprite = readonly string[];

/** The site's cat (same drawing as PixelCat's SVG). `e` marks the eyes. */
export const CAT: Sprite = [
  '..x....x.........',
  '..x....x.........',
  '..xxxxxx.........',
  '..xxxxxx......x..',
  '..xexxex......x..',
  '..xexxex......x..',
  '..xxxxxx.....x...',
  '...xxxxxxxxxx....',
  '...xxxxxxxxx.....',
  '...xxxxxxxxx.....',
  '..xxxxxxxxxxx....',
];
export const CAT_BLINK: Sprite = CAT.map((r, i) => (i === 4 ? r.replaceAll('e', 'x') : r));
export const CAT_FLICK: Sprite = CAT.map((r, i) => (i >= 3 && i <= 5 ? `${r.slice(0, 14)}...` : i === 6 ? `${r.slice(0, 13)}xx..` : r));
export const CAT_ASLEEP: Sprite = [
  '.............x.....x....',
  '.............xxxxxxx....',
  '....xxxxxxxxxxxxxxxx....',
  '...xxxxxxxxxxxeexxee....',
  '..xxxxxxxxxxxxxxxxxx....',
  '.xxxxxxxxxxxxxxxxxxx....',
  '.xxxxxxxxxxxxxxxxx......',
];
export const JELLY: Sprite = ['...xxxxx...', '..xxxxxxx..', '.xxxxxxxxx.', '.xxxxxxxxx.', '.x.x.x.x.x.'];
export const TURTLE: Sprite = [
  '......xxxxx........',
  '....xxoxoxoxx......',
  '...xoxoxoxoxox.xxx.',
  '..xxxxxxxxxxxxxxexx',
  'xx.xxxxxxxxxxxx.xx.',
  '....xx.....xx......',
  '...xx.......xx.....',
];
export const CRAB: Sprite = ['x.x.....x.x', 'xxx.....xxx', '.x.xxxxx.x.', '..xexxxex..', '..xxxxxxx..', '.x.x.x.x.x.'];
export const AMMONITE: Sprite = [
  '....xxxxx....',
  '..xx.....xx..',
  '.x..xxxxx..x.',
  '.x.x.....x.xx',
  'x.x..xxx..x.x',
  'x.x.x..x..x.x',
  'x.x.x.xx.x..x',
  '.x.x....x..x.',
  '.x..xxxx..x..',
  '..xx....xx...',
  '....xxxx.....',
];
export const FISHBONE: Sprite = [
  '....x..x..x..x........',
  '.xx.x..x..x..x..x.....',
  'xexxxxxxxxxxxxxxxx.x.x',
  'xxxxxxxxxxxxxxxxxxxxx.',
  '.xx.x..x..x..x..xx.x.x',
  '....x..x..x..x........',
];
export const FEMUR: Sprite = ['.xx........xx.', 'xxxxxxxxxxxxxx', 'xxxxxxxxxxxxxx', '.xx........xx.'];
/** A swept-back sailing hull, broken amidships. */
export const WRECK: Sprite = [
  '..............x.............................',
  '..............x.............x...............',
  '..............xx............x...............',
  '........x.....x.x...........x...............',
  '........x.....x..x..........xx..............',
  '........xx....x...x.........x.x.............',
  '........x.x...x....x........x..x............',
  '........x..x..x.....x.......x...x...........',
  '........x...x.x..............x..............',
  'x.......x.....x..............x.............x',
  'xxx.....x.....x..............x..........xxxx',
  'xxxxxxxxxxxxxxxxxx.......xxxxxxxxxxxxxxxxxxx',
  '.xoxxoxxoxxoxxoxx.........xxoxxoxxoxxoxxoxx.',
  '.xxxxxxxxxxxxxxx...........xxxxxxxxxxxxxxx..',
  '..xxxxxxxxxxxxx.x.........xxxxxxxxxxxxxxx...',
  '...xxxxxxxxxxxx..........x.xxxxxxxxxxxxx....',
  '.....xxxxxxxxxxx...........xxxxxxxxxxx......',
];
