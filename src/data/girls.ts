/** What the girls grid says about a day. All of it is a joke, so nothing here comes from hq. */
const EXCUSES = [
  'Practiced “hello” in the mirror. Got left on read.',
  'She smiled. At the guy behind me.',
  'Typed “hey”. Deleted “hey”.',
  'Opening line failed code review.',
  'She waved. At the bus.',
  '404: game not found.',
  'Talked to my cat for 3 hours. Doesn’t count.',
  'Almost said hi. Then the build finished.',
  'Eye contact: 0.4 seconds. Rounded down.',
  '“Wanna see my dotfiles?” did not work.',
  'Mom called. Doesn’t count.',
  'Works in theory. Never tested in production.',
  'Merge conflict with my own courage.',
  'Rehearsed for 2 hours. Performed for 0.',
  'Someone said hi. She was on the phone.',
  'Explained Neovim to her. Out loud. Alone.',
  'Connection refused.',
  'Will talk to her tomorrow. See tomorrow.',
  'Asked an AI what to say. Talked to the AI.',
  'Said “you too” to the waitress. Left the city.',
  'Went outside. Bug in the environment. Went back.',
  'Drafted a text. It’s still in draft. Needs review.',
];

// Keyed by month and day.
const OCCASIONS: Record<string, string> = {
  '01-01': 'New year, new me. Same number.',
  '02-14': 'Valentine’s Day. Table for one, please.',
  '04-01': 'Told everyone I had a date. April Fools.',
  '10-31': 'Halloween. Got ghosted. On theme.',
  '12-31': 'Last chance this year. Slept at 9.',
};

/** The same day always gets the same line, and neighbours on the grid never share one. */
export function excuseFor(date: string): string {
  return OCCASIONS[date.slice(5)] ?? EXCUSES[Math.floor(Date.parse(date) / 86_400_000) % EXCUSES.length];
}

/** What the bouncer says each time a boy knocks. After the last one he is offered a job. */
export const KNOCKS = [
  'Meow. That means Siam only dates girls.',
  'The cat checked the list. You’re not on it.',
  'There is no list. The cat just enjoys this.',
  'Siam isn’t allowed in either. He’s outside with you.',
  'Fine. You can’t date him, but you can be his wingman.',
];

/** Asked when a name isn't on the list. Two answers the same way settle it. */
export const QUESTIONS = [
  { ask: 'How many bottles are in your shower?', boy: 'One. It does everything', girl: 'I lost count' },
  { ask: 'How many pillows are on your bed?', boy: 'One, I think', girl: 'It’s mostly pillows' },
  { ask: 'Your friend gets a haircut. You say:', boy: 'Nothing. I didn’t notice', girl: 'OMG turn around' },
];

/** Said above each question after the first. */
export const QUIZ_ASIDES = ['Interesting. The cat is taking notes.', 'It’s a tie. This one decides everything.'];

/** Under the guess, before they confirm it. */
export const VERDICTS = {
  girl: 'Siam needs a minute to fix his hair.',
  boy: 'Siam only dates girls. He got excited for nothing.',
};
