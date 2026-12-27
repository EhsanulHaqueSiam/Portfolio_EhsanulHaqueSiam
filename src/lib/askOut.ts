/** The date maths behind the girls grid: how late someone is for an old day, and which day to offer instead. */
const DAY = 86_400_000;
// ISO dates parse as UTC midnight, so whole days divide evenly whatever the visitor's timezone.
const toNumber = (iso: string) => Date.parse(iso) / DAY;
const toIso = (n: number) => new Date(n * DAY).toISOString().slice(0, 10);

const short = new Intl.DateTimeFormat('en', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' });
export const dayName = (iso: string) => short.format(new Date(iso));

/** Today where the visitor is, as an ISO date. */
export function todayIso(now = new Date()) {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

const A_FRIDAY = toNumber('2026-01-02');

/** `day` is the square that was clicked, or null when the form was opened without one. */
export function offer(day: string | null, today: string): { line: string; next: string } {
  const now = toNumber(today);
  const nextLike = (n: number) => toIso(now + ((((n - now) % 7) + 7) % 7 || 7));
  if (day === null) return { line: 'You can fix this graph.', next: nextLike(A_FRIDAY) };

  const then = toNumber(day);
  const late = now - then;
  if (late <= 0) return { line: 'That’s today. You’re right on time.', next: today };
  if (day.endsWith('-02-14')) {
    const year = Number(today.slice(0, 4));
    const next = `${today < `${year}-02-14` ? year : year + 1}-02-14`;
    return { line: `Valentine’s Day. You’re ${late} days late. Or ${toNumber(next) - now} days early.`, next };
  }
  const next = nextLike(then);
  if (late === 1) return { line: `${dayName(day)} is gone. You just missed me.`, next };
  if (late < 30) return { line: `${dayName(day)} is gone. You’re ${late} days late. So close.`, next };
  if (late < 183) return { line: `${dayName(day)} is gone. You’re ${late} days late.`, next };
  return { line: `${dayName(day)} was ${late} days ago. I had hope back then.`, next };
}
