import type { Who } from './guess';

/** Names by how they sound, for each side, space-separated. Built from real people's names by scripts/build-names.ts. */
export type NameList = { girl: string; boy: string };

// Spellings of one name that differ only by habit: Sumaiya, Sumaya and Sumaiyah, or Tanvir and Tanbheer.
const SAME: [RegExp, string][] = [
  [/ph/g, 'f'],
  [/ee|e|y/g, 'i'],
  [/oo|ou/g, 'u'],
  [/z/g, 'j'],
  [/q|ck|kh/g, 'k'],
  [/sh/g, 's'],
  [/bh|v/g, 'b'],
  [/w/g, 'o'],
  [/([dtg])h/g, '$1'],
  [/(.)\1+/g, '$1'],
  [/h$/, ''],
];

/** The words of a name in Latin or Bangla letters, each reduced to how it sounds. Accents and single letters are dropped. */
export const sounds = (name: string) =>
  name
    .normalize('NFD')
    .toLowerCase()
    .replace(/[^a-z\u0980-\u09ff\s-]/g, '')
    .split(/[\s-]+/)
    .filter((w) => w.length > 1)
    .map((w) => SAME.reduce((s, [from, to]) => s.replace(from, to), w));

/** Every word of the name votes; a tie goes to the first word that has a side. Null when none is on the list. */
export function whoIs(name: string, list: NameList): Who | null {
  const has = (words: string, w: string) => ` ${words} `.includes(` ${w} `);
  const votes = sounds(name).flatMap((w): Who[] => (has(list.girl, w) ? ['girl'] : has(list.boy, w) ? ['boy'] : []));
  const girls = votes.filter((v) => v === 'girl').length;
  if (girls * 2 === votes.length) return votes[0] ?? null;
  return girls * 2 > votes.length ? 'girl' : 'boy';
}
