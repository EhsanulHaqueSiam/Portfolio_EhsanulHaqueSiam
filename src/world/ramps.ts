/**
 * The world is drawn as material + level, one byte per pixel: `material << 4 | level`, levels 0
 * (page color) to 9 (brightest). A theme is only a color table over those bytes, so night and day
 * share every shape. Night comes from the site's original pixel-art banner.
 */
export type Theme = 'night' | 'day';

export const M = {
  rock: 0,
  water: 1,
  ice: 2,
  fire: 3,
  glow: 4,
  pipe: 5,
  moss: 6,
  sky: 7,
  pine: 8,
  sand: 9,
  fish: 10,
  ink: 11,
  stone: 12,
  reef: 13,
  earth: 14,
  haze: 15,
} as const;
export type Material = (typeof M)[keyof typeof M];
export const px = (m: Material, level: number) => (m << 4) | level;

type Ramp = readonly [string, string, string, string, string, string, string, string, string, string];
type Table = Record<keyof typeof M, Ramp>;

const TEAL: Ramp = ['#000000', '#010810', '#061625', '#07202f', '#083846', '#095967', '#0f7682', '#14909c', '#3fcfd8', '#c9fefe'];

const NIGHT: Table = {
  rock: ['#000000', '#040b12', '#07151f', '#12202b', '#1f2f39', '#253d48', '#294653', '#355766', '#437283', '#5b9caf'],
  water: TEAL,
  ice: ['#000000', '#356777', '#437788', '#4b93a5', '#84b3bf', '#74cbe7', '#89d7f0', '#95e6fc', '#b3f6fd', '#ecffff'],
  fire: ['#000000', '#120703', '#2b1006', '#54200a', '#8a3a0f', '#c2571a', '#ee8b2d', '#ffbd55', '#ffe39a', '#fff7dc'],
  glow: ['#000000', '#021a22', '#04323d', '#0a5a66', '#14909c', '#1fb3bd', '#3fcfd8', '#7be9ee', '#b3f6fd', '#ffffff'],
  pipe: ['#000000', '#03170a', '#07290f', '#0d4219', '#146127', '#1f8138', '#35a852', '#5fcf78', '#a0f0b0', '#e6ffea'],
  moss: ['#000000', '#04131a', '#082029', '#0d303a', '#14444c', '#1d5a60', '#2f7680', '#4b93a5', '#7fc3cc', '#c4eef0'],
  sky: TEAL,
  pine: ['#000000', '#030b13', '#061625', '#082634', '#083846', '#0c4a57', '#14616c', '#1f7a83', '#3fa3aa', '#8adbdc'],
  sand: ['#000000', '#030d16', '#071c28', '#0b2c38', '#103f4b', '#185560', '#256f79', '#3a8d95', '#63b5ba', '#a9e4e4'],
  fish: ['#000000', '#083846', '#095967', '#0f7682', '#14909c', '#2bb3bd', '#3fcfd8', '#7be9ee', '#b3f6fd', '#ffffff'],
  ink: ['#000000', '#000000', '#061625', '#12303c', '#355766', '#74a3b0', '#a8ccd4', '#cfe8ec', '#e2f7f9', '#f2ffff'],
  stone: ['#000000', '#030d15', '#071a26', '#0c2834', '#133a47', '#1c4f5c', '#2b6975', '#458b96', '#74b8c0', '#b9ecee'],
  reef: ['#000000', '#020a12', '#061625', '#08202f', '#083040', '#0a4453', '#0f5e6b', '#1a7e89', '#3fb3bb', '#a9f0f0'],
  earth: ['#000000', '#05090f', '#0a1119', '#101a24', '#172530', '#20323e', '#2c424f', '#3d5866', '#577786', '#86a7b3'],
  haze: ['#000000', '#02070d', '#04101b', '#07192a', '#0b2436', '#103042', '#183f52', '#235366', '#356777', '#5b9caf'],
};

const DAY: Table = {
  rock: ['#ffffff', '#4b5a63', '#5d6d74', '#728187', '#889599', '#9ea9aa', '#b4bdba', '#cad0cb', '#e0e3dd', '#f6f6f1'],
  water: ['#ffffff', '#0c5a78', '#157493', '#258fac', '#40a9c0', '#66c0cf', '#8fd4dc', '#b5e5e8', '#d6f3f2', '#f0fcfa'],
  ice: ['#ffffff', '#5aa9c9', '#74bcd7', '#8fcde2', '#a9dbeb', '#c0e7f2', '#d4f0f7', '#e5f7fb', '#f3fcfd', '#ffffff'],
  fire: ['#ffffff', '#5a2a12', '#8a3f17', '#bd5a1f', '#e27a2c', '#f59a3e', '#ffb85c', '#ffd488', '#ffecbd', '#fffaeb'],
  glow: ['#ffffff', '#c3dfe3', '#9cc4cc', '#76a5b1', '#567f90', '#3d5f72', '#2a4358', '#1e2f43', '#172436', '#101a2a'],
  pipe: ['#ffffff', '#14502a', '#1a6a35', '#238543', '#33a056', '#4fbb6d', '#79d08d', '#a5e2b0', '#cdf1d3', '#effbf0'],
  moss: ['#ffffff', '#2f5e34', '#3f763d', '#548f47', '#6da653', '#8abb63', '#a8cd7c', '#c5de9f', '#dfedc7', '#f6faec'],
  sky: ['#ffffff', '#4aa5df', '#62b3e6', '#7cc2ec', '#97d0f1', '#b1ddf6', '#c9e8f9', '#deF2fc', '#eff9fe', '#ffffff'],
  pine: ['#ffffff', '#1f4f40', '#2b6450', '#3b7a5f', '#51906f', '#6da682', '#8dbb99', '#b0d0b4', '#d3e5d3', '#f2f8f0'],
  sand: ['#ffffff', '#b98a52', '#caa067', '#d9b57e', '#e5c896', '#eed8b0', '#f4e4c7', '#f9eedb', '#fcf6ea', '#fffcf6'],
  fish: ['#ffffff', '#7a2417', '#a83a20', '#cf4f2a', '#ea6c3b', '#f58a54', '#faa97b', '#fcc8a5', '#fee4d1', '#fff6ef'],
  ink: ['#ffffff', '#ffffff', '#d9e6ea', '#aebfc8', '#7b8f9c', '#516476', '#34455a', '#243247', '#1a2538', '#111a2b'],
  stone: ['#ffffff', '#6f8f96', '#84a2a7', '#9ab4b7', '#b0c5c6', '#c5d5d4', '#d7e3e1', '#e6eeec', '#f2f7f5', '#fcfefd'],
  reef: ['#ffffff', '#23708a', '#33839a', '#4896a9', '#61a9b7', '#7dbbc5', '#9bcdd3', '#b9dfe1', '#d6eeee', '#f0fbfa'],
  earth: ['#ffffff', '#b28a62', '#c09a73', '#cdaa85', '#d9ba98', '#e3c9ac', '#ecd8c0', '#f3e5d4', '#f9f0e5', '#fefaf4'],
  haze: ['#ffffff', '#6aa6bf', '#80b6cb', '#97c5d6', '#aed3e0', '#c2dfe9', '#d4e9f0', '#e4f2f6', '#f1f9fb', '#ffffff'],
};

/** The 256-entry RGBA table (little-endian ABGR) for one theme. */
export function colorTable(theme: Theme) {
  const table = theme === 'night' ? NIGHT : DAY;
  const out = new Uint32Array(256);
  for (const name of Object.keys(M) as Array<keyof typeof M>) {
    table[name].forEach((hex, level) => {
      const n = Number.parseInt(hex.slice(1), 16);
      out[px(M[name], level)] = (0xff000000 | ((n & 255) << 16) | (n & 0xff00) | (n >> 16)) >>> 0;
    });
  }
  return out;
}
