import { moonPhase } from '../world/scene';

const dhaka = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en', { ...o, timeZone: 'Asia/Dhaka' });

/** What a snowman says: first when he gets his hat, then any of the rest. True ones, like the cat's. */
export function snowmanLines(now = new Date()): [string, ...string[]] {
  const hour = Number(dhaka({ hour: 'numeric', hourCycle: 'h23' }).format(now));
  return [
    'Oh. Hello. Nice hat.',
    `It’s ${dhaka({ hour: 'numeric', minute: '2-digit' }).format(now)} in Dhaka.${hour < 5 ? ' Siam should be asleep.' : ''}`,
    Math.abs(moonPhase(now.getTime()) - 0.5) < 0.04 ? 'Full moon tonight. That one’s real.' : 'The moon here keeps step with the real one.',
    'It doesn’t snow in Dhaka. Hence me.',
    'There’s a fire at the bottom. I’ll wait here.',
    'The cat throws harder than you.',
  ];
}
