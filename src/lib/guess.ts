/**
 * The algorithm behind "Who's asking?". The name (lib/names.ts) or three questions decide it; the clues any
 * page can see are there for the laugh and can't outweigh them. All of it stays in the browser, and it only
 * ever suggests: the visitor always answers for themselves.
 */
export type Who = 'girl' | 'boy';
export type Signals = { ua: string; from: string; hour: number; light: boolean; day: string | null };
/** A positive weight points to a girl, a negative one to a boy. */
export type Clue = { text: string; weight: number };
export type Guess = { who: Who; sure: number; clues: Clue[] };

const SOURCES: [RegExp, Clue][] = [
  [/instagram|\big\b/i, { text: 'Came from Instagram', weight: 35 }],
  [/pinterest/i, { text: 'Came from Pinterest', weight: 45 }],
  [/tiktok/i, { text: 'Came from TikTok', weight: 25 }],
  [/facebook|messenger|\bfb\b|FBAN|FBAV/i, { text: 'Came from Facebook. Maybe an aunt', weight: 20 }],
  [/github/i, { text: 'Came from GitHub', weight: -40 }],
  [/reddit/i, { text: 'Came from Reddit', weight: -35 }],
  [/ycombinator/i, { text: 'Came from Hacker News', weight: -45 }],
  [/linkedin/i, { text: 'Came from LinkedIn. Recruiter?', weight: 5 }],
  [/\/\/(t\.co|x\.com|twitter\.com)|twitter/i, { text: 'Came from X', weight: -20 }],
  [/google|bing|duckduckgo/i, { text: 'Searched for me. Flattering', weight: 15 }],
];

// First match wins, so the specific ones come before the browsers that copy their names.
const DEVICES: [RegExp, Clue][] = [
  [/iPhone/, { text: 'On an iPhone', weight: 15 }],
  [/iPad/, { text: 'On an iPad', weight: 10 }],
  [/SamsungBrowser/, { text: 'Samsung Internet. On purpose?', weight: 5 }],
  [/Firefox/, { text: 'Firefox. Has opinions', weight: -25 }],
  // `wv` marks a browser inside another app.
  [/Android(?!.*; wv\)).*Chrome/, { text: 'Chrome on Android', weight: -10 }],
  [/Android/, { text: 'On Android', weight: -10 }],
  [/Linux|X11/, { text: 'Linux. Has never been outside', weight: -45 }],
  [/Edg\//, { text: 'Edge. Couldn’t find Chrome', weight: 5 }],
  [/Windows/, { text: 'Windows. Probably gaming', weight: -20 }],
  [/Macintosh/, { text: 'On a Mac, likely in a café', weight: 10 }],
];

const first = (list: [RegExp, Clue][], text: string) => list.find(([re]) => re.test(text))?.[1];

/** What actually settles it, and how sure that makes us. Names the list knows are right about 19 times in 20. */
type Proof = { who: Who; text: string; sure: number };
export const fromName = (name: string, who: Who): Proof => ({ who, text: `“${name}” is a ${who}’s name`, sure: 94 });
export const fromAnswers = (who: Who): Proof => ({ who, text: `Answers like a ${who}`, sure: 80 });
/** More than every joke clue put together, so the proof always wins. */
const DECISIVE = 200;

export function guess(proof: Proof, { ua, from, hour, light, day }: Signals): Guess {
  // Apps such as Instagram open links in their own browser and name themselves there.
  const source = first(SOURCES, from) ?? first(SOURCES.slice(0, 4), ua);
  const clues = [
    { text: proof.text, weight: proof.who === 'girl' ? DECISIVE : -DECISIVE },
    { text: 'Reading a developer’s portfolio', weight: -15 },
    source ?? { text: 'Came from nowhere. Mysterious', weight: 10 },
    first(DEVICES, ua),
    hour < 5 ? { text: `Awake at ${hour === 0 ? 12 : hour} AM`, weight: -15 } : undefined,
    light ? { text: 'Uses light mode. Brave', weight: 10 } : undefined,
    day?.endsWith('-02-14') ? { text: 'Went straight for Valentine’s Day', weight: 25 } : undefined,
  ].filter((c) => c !== undefined);
  // The jokes only nudge the number, a few points either way.
  const nudge = (Math.abs(clues.reduce((sum, c) => sum + c.weight, 0)) - DECISIVE) / 25;
  return { who: proof.who, sure: Math.round(Math.min(proof.sure + nudge, 99)), clues };
}

/** What this page can see. A link from another page of the site says nothing about where they came from. */
export function readSignals(day: string | null): Signals {
  const params = new URLSearchParams(location.search);
  const tagged = params.get('utm_source') ?? params.get('ref') ?? '';
  const referrer = document.referrer.startsWith(location.origin) ? '' : document.referrer;
  return { ua: navigator.userAgent, from: tagged || referrer, hour: new Date().getHours(), light: !document.documentElement.classList.contains('dark'), day };
}
