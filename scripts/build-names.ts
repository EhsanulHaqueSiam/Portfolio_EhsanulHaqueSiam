/**
 * Builds src/data/names.json, the list the girls grid looks a name up in (src/lib/names.ts).
 *
 *   bun scripts/build-names.ts <folder>
 *
 * The folder holds Wikidata query results (CC0), `<set>_f.json` and `<set>_m.json`, each a list of {l: name}:
 * people by citizenship (bd, in, pk, and bn for
 * Bangladeshis in Bangla letters) and given names (given), plus the US Census first names (public domain),
 * cf.txt and cm.txt. It first builds from nine tenths of the people and checks the rest, then writes the full list.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { type NameList, sounds, whoIs } from '../src/lib/names';

const dir = process.argv[2];
/** `n` is how many people stand behind the row: one, except in the Census lists, which say how common each name is. */
type Row = { name: string; girl: boolean; set: string; n: number };
const text = (file: string) => (existsSync(`${dir}/${file}`) ? readFileSync(`${dir}/${file}`, 'utf8') : '');
const load = (set: string, girl: boolean): Row[] => (JSON.parse(text(`${set}_${girl ? 'f' : 'm'}.json`) || '[]') as { l: string }[]).map((r) => ({ name: r.l, girl, set, n: 1 }));
const census = (file: string, girl: boolean): Row[] => text(file).split('\n').filter(Boolean).map((l) => l.split(/\s+/)).map(([name, percent]) => ({ name, girl, set: 'us', n: Number(percent) * 100 + 0.1 }));

const PEOPLE = ['bd', 'bn', 'in', 'pk'];
const people = PEOPLE.flatMap((s) => [...load(s, true), ...load(s, false)]);
const given = [...load('given', true), ...load('given', false), ...census('cf.txt', true), ...census('cm.txt', false)];

/** How many times likelier a word is in one side's names than the other's before it takes that side. */
const LEAN = 3;
/** A first name says more than the words after it, which are often a father's. */
const FIRST = 5;
/** Most visitors are Bangladeshi, so their own use of a name outweighs their neighbours'. */
const HOME = 5;
function build(rows: Row[]): NameList {
  const seen = new Map<string, [number, number]>();
  for (const set of new Set(rows.map((r) => r.set))) {
    const mine = rows.filter((r) => r.set === set);
    const total = (g: boolean) => mine.reduce((sum, r) => sum + (r.girl === g ? r.n : 0), 0);
    const girls = total(true);
    const boys = total(false);
    if (!girls || !boys) continue; // One side alone can't say which way a word leans.
    // Wikidata lists far more men, so each side counts by its share, not its size.
    const home = set === 'bd' || set === 'bn' ? HOME : 1;
    for (const r of mine)
      sounds(r.name).forEach((w, k) => {
        const c = seen.get(w) ?? [0, 0];
        c[r.girl ? 0 : 1] += (r.n * (k === 0 ? FIRST : 1) * home * mine.length) / (r.girl ? girls : boys);
        seen.set(w, c);
      });
  }
  const side = (a: 0 | 1) => [...seen].filter(([, c]) => c[a] > LEAN * c[1 - a]).map(([w]) => w).sort().join(' ');
  return { girl: side(0), boy: side(1) };
}

const isTest = (_: Row, i: number) => i % 10 === 5;
const trial = build([...people.filter((r, i) => !isTest(r, i)), ...given]);
for (const first of [false, true])
  for (const set of PEOPLE)
    for (const girl of [true, false]) {
      const rows = people.filter(isTest).filter((r) => r.set === set && r.girl === girl).map((r) => (first ? r.name.split(' ')[0] : r.name)).filter((n) => sounds(n).length); // Initials are not a name anyone types.
      if (!rows.length) continue;
      const said = rows.map((n) => whoIs(n, trial));
      const pct = (k: number) => `${((100 * k) / rows.length).toFixed(1)}%`;
      const right = said.filter((s) => s === (girl ? 'girl' : 'boy')).length;
      const unsure = said.filter((s) => s === null).length;
      console.log(`${set} ${girl ? 'girls' : 'boys '} ${first ? 'first name only' : 'full name      '}  right ${pct(right)}  asks ${pct(unsure)}  wrong ${pct(rows.length - right - unsure)}  of ${rows.length}`);
    }

const list = build([...people, ...given]);
const out = `${JSON.stringify(list)}\n`;
writeFileSync(new URL('../src/data/names.json', import.meta.url), out);
console.log(`From ${people.length + given.length} names: ${list.girl.split(' ').length} girl sounds, ${list.boy.split(' ').length} boy sounds, ${(out.length / 1024).toFixed(0)} KB, ${(gzipSync(out).length / 1024).toFixed(0)} KB zipped`);
