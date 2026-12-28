import { type FormEvent, useEffect, useId, useRef, useState } from 'react';
import { profile } from '../../data/content';
import { KNOCKS, QUESTIONS, QUIZ_ASIDES, VERDICTS } from '../../data/girls';
import { dayName, offer, todayIso } from '../../lib/askOut';
import { fromAnswers, fromName, type Guess, guess, readSignals, type Who } from '../../lib/guess';
import { haptic } from '../../lib/haptics';
import { type NameList, whoIs } from '../../lib/names';
import { sound } from '../../lib/sound';
import { CAT } from '../../world/sprites';

const PLANS = ['Coffee', 'Fuchka', 'A long walk', 'Fixing my laptop'];
const CHECKS = ['Siam is free that day', 'Siam is free every day', 'Approved by Siam before you opened it'];
const REPO = `${profile.github}/Portfolio_EhsanulHaqueSiam`;

const BUTTON = 'press min-h-[44px] px-4 py-2.5 text-[15px] font-medium focus-visible:!outline-foreground';
const PINK = `${BUTTON} bg-[hsl(var(--crush))] text-background`;
const WHITE = `${BUTTON} bg-foreground text-background`;
const FIELD = 'mt-1 block h-11 w-full border border-border bg-background px-2.5 text-[16px] text-foreground';

// Each answer replaces what was focused, so the next thing to do takes focus as it appears.
const takeFocus = (el: HTMLElement | null) => el?.focus();

// Just the letters the sign needs, 5x7.
const LETTERS: Record<string, string[]> = {
  N: ['x...x', 'xx..x', 'x.x.x', 'x..xx', 'x...x', 'x...x', 'x...x'],
  O: ['.xxx.', 'x...x', 'x...x', 'x...x', 'x...x', 'x...x', '.xxx.'],
  B: ['xxxx.', 'x...x', 'x...x', 'xxxx.', 'x...x', 'x...x', 'xxxx.'],
  Y: ['x...x', 'x...x', '.x.x.', '..x..', '..x..', '..x..', '..x..'],
  S: ['.xxx.', 'x...x', 'x....', '.xxx.', '....x', 'x...x', '.xxx.'],
  A: ['.xxx.', 'x...x', 'x...x', 'xxxxx', 'x...x', 'x...x', 'x...x'],
  L: ['x....', 'x....', 'x....', 'x....', 'x....', 'x....', 'xxxxx'],
  W: ['x...x', 'x...x', 'x...x', 'x.x.x', 'x.x.x', 'xx.xx', 'x...x'],
  E: ['xxxxx', 'x....', 'x....', 'xxxx.', 'x....', 'x....', 'xxxxx'],
  D: ['xxxx.', 'x...x', 'x...x', 'x...x', 'x...x', 'x...x', 'xxxx.'],
};
/** One path for every filled pixel of a drawing. */
const pixels = (rows: readonly string[], dx: number, dy: number) => rows.map((row, y) => [...row].map((c, x) => (c === '.' ? '' : `M${dx + x} ${dy + y}h1v1h-1z`)).join('')).join('');
const word = (text: string, y: number) => [...text].map((c, i) => pixels(LETTERS[c], Math.round((57 - text.length * 6 + 1) / 2) + i * 6, y)).join('');
const SIGN = word('NO', 15) + word('BOYS', 24) + word('ALLOWED', 33);

/** The cat, in sunglasses, on top of the sign. */
function Bouncer() {
  return (
    <svg viewBox="0 0 57 50" shapeRendering="crispEdges" role="img" aria-label="A pixel sign that says no boys allowed, with a cat in sunglasses sitting on it" className="mx-auto block w-[228px]">
      <path d="M12 43h3v7h-3zM42 43h3v7h-3z" className="fill-muted-foreground" />
      <path d="M3 12h51v1h1v29h-1v1h-51v-1h-1v-29h1z" className="fill-[hsl(var(--crush))]" />
      <path d={SIGN} className="fill-background" />
      <path d={pixels(CAT, 34, 1)} className="fill-foreground" />
      <path d="M35 5h8v1h-8zM36 6h2v1h-2zM40 6h2v1h-2z" className="fill-[hsl(var(--crush))]" />
    </svg>
  );
}

function Boys({ fooled }: { fooled: boolean }) {
  const [knocks, setKnocks] = useState(0);
  const out = knocks === KNOCKS.length;
  return (
    <div className="flex flex-col items-center gap-5 text-center">
      <div key={knocks} className={knocks ? 'knocked' : undefined}>
        <Bouncer />
      </div>
      <p aria-live="polite" className="flex min-h-[3em] max-w-[20em] items-center text-[17px] leading-snug">
        {knocks === 0 ? `${fooled ? 'You fooled the algorithm. Not the cat.' : 'The cat is the bouncer.'} You can try knocking.` : KNOCKS[knocks - 1]}
      </p>
      {out ? (
        <a ref={takeFocus} href={REPO} target="_blank" rel="noopener noreferrer" className={WHITE}>
          Open a real pull request
        </a>
      ) : (
        <button
          type="button"
          ref={takeFocus}
          onClick={() => {
            setKnocks(knocks + 1);
            sound.meow();
            haptic();
          }}
          className={WHITE}
        >
          {knocks === 0 ? 'Knock' : 'Knock again'}
        </button>
      )}
    </div>
  );
}

function Girls({ next, name, doubted, onSent }: { next: string; name: string; doubted: boolean; onSent: () => void }) {
  const [sent, setSent] = useState<string | null>(null);

  const send = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const name = String(data.get('name')).trim();
    const plan = String(data.get('plan'));
    const when = dayName(String(data.get('day')));
    // No server: her own email app sends it, so nothing about her is stored here.
    const mail = `mailto:${profile.email}?subject=${encodeURIComponent(`${plan} on ${when}?`)}&body=${encodeURIComponent(`Hi Siam, I’m ${name}.\n\n${plan} on ${when}?\n\n(Sent from the empty graph on your website.)`)}`;
    setSent(mail);
    onSent();
    sound.open(true);
    haptic('success');
    location.href = mail;
  };

  if (sent)
    return (
      <div className="space-y-4 text-[16px]">
        <p>
          <span className="bg-merged px-2.5 py-1 text-[14px] font-medium text-background">Ready to merge</span>
        </p>
        <p ref={takeFocus} tabIndex={-1} className="!shadow-none outline-none">
          Your email app has the message. Press send there, and I’ll act calm about it.
        </p>
        <p className="text-[14px] text-muted-foreground">
          Nothing opened?{' '}
          <a href={sent} className="inline-link text-foreground">
            Try again
          </a>{' '}
          or write to
          <span className="block select-all text-foreground">{profile.email}</span>
        </p>
      </div>
    );

  return (
    <form onSubmit={send} className="space-y-4">
      <div>
        <p className="font-serif text-[30px] leading-none">feat: go out with Siam</p>
        <p className="mt-2 font-mono text-[13px] text-muted-foreground">siam/weekend ← you/free-time</p>
      </div>
      <div className="grid gap-3 min-[420px]:grid-cols-2">
        <label className="text-[14px] text-muted-foreground">
          Author
          {/* The pattern asks for one visible character, so a name of only spaces doesn't pass. */}
          <input ref={takeFocus} name="name" required pattern=".*\S.*" title="Your name" defaultValue={name} maxLength={60} autoComplete="given-name" placeholder="Your name…" className={FIELD} />
        </label>
        <label className="text-[14px] text-muted-foreground">
          Merge date
          <input name="day" type="date" required min={todayIso()} defaultValue={next} className={`${FIELD} appearance-none`} />
        </label>
      </div>
      <label className="block text-[14px] text-muted-foreground">
        Changes
        <select name="plan" className={FIELD}>
          {PLANS.map((p) => (
            <option key={p}>{p}</option>
          ))}
        </select>
      </label>
      <ul className="space-y-1 text-[14px]">
        {(doubted ? [...CHECKS, 'Algorithm fired for doubting you'] : CHECKS).map((c) => (
          <li key={c}>
            <span aria-hidden="true" className="mr-2 text-signal-success">
              ✓
            </span>
            {c}
          </li>
        ))}
      </ul>
      <button type="submit" className={PINK}>
        Merge into my weekend
      </button>
    </form>
  );
}

type Stage = { at: 'name' } | { at: 'quiz'; answers: Who[] } | { at: 'guess'; guess: Guess };

// About as big as a photo, so it only loads once someone opens the dialog. Without it, the questions still work.
const loadNames = (): Promise<NameList | null> => import('../../data/names.json').then((m) => m.default).catch(() => null);

type AskingProps = { stage: Stage; setStage: (s: Stage) => void; name: string; setName: (n: string) => void; day: string | null; answer: (w: Who) => void; close: () => void };

/** Works out who is asking: from the name when the list knows it, else from three questions. Answering directly is always possible. */
function Asking({ stage, setStage, name, setName, day, answer, close }: AskingProps) {
  useEffect(() => {
    loadNames();
  }, []);

  const lookUp = async (e: FormEvent) => {
    e.preventDefault();
    sound.click();
    haptic('selection');
    const list = await loadNames();
    const found = list && whoIs(name, list);
    setStage(found ? { at: 'guess', guess: guess(fromName(name.trim(), found), readSignals(day)) } : { at: 'quiz', answers: [] });
  };
  const reply = (answers: Who[]) => {
    sound.click();
    haptic('selection');
    const settled = (['girl', 'boy'] as const).find((w) => answers.filter((a) => a === w).length === 2);
    setStage(settled ? { at: 'guess', guess: guess(fromAnswers(settled), readSignals(day)) } : { at: 'quiz', answers });
  };

  const guessed = stage.at === 'guess';
  const question = stage.at === 'quiz' ? QUESTIONS[stage.answers.length] : null;
  const quiet = `${BUTTON} !px-1 text-muted-foreground hover:text-foreground`;
  return (
    <>
      {stage.at === 'name' && (
        <form onSubmit={lookUp}>
          <label className="block font-serif text-[34px] leading-none">
            Who’s asking?
            <input ref={takeFocus} value={name} onChange={(e) => setName(e.target.value)} required pattern=".*\S.*" title="Your name" maxLength={60} autoComplete="given-name" placeholder="Your name…" className={`${FIELD} !mt-4 font-sans`} />
          </label>
          <button type="submit" className={`${WHITE} mt-3`}>
            Guess who I am
          </button>
        </form>
      )}
      {stage.at === 'quiz' && question && (
        <div key={question.ask}>
          <p className="text-[14px] text-muted-foreground">{stage.answers.length === 0 ? `“${name.trim()}” could go either way. Quick test.` : QUIZ_ASIDES[stage.answers.length - 1]}</p>
          <p ref={takeFocus} tabIndex={-1} className="mt-2 font-serif text-[30px] leading-[1.05] !shadow-none outline-none">
            {question.ask}
          </p>
          <div className="mt-4 grid gap-2">
            {(stage.answers.length % 2 ? (['girl', 'boy'] as const) : (['boy', 'girl'] as const)).map((w) => (
              <button key={w} type="button" onClick={() => reply([...stage.answers, w])} className={`${BUTTON} border border-border text-left transition-colors hover:bg-secondary`}>
                {question[w]}
              </button>
            ))}
          </div>
        </div>
      )}
      {guessed && (
        <>
          <p ref={takeFocus} tabIndex={-1} className="font-serif text-[34px] leading-none !shadow-none outline-none">
            You’re a <span className={stage.guess.who === 'girl' ? 'text-[hsl(var(--crush))]' : undefined}>{stage.guess.who}</span>. {stage.guess.sure}% sure.
          </p>
          <p className="mt-2.5 text-[16px] leading-snug">{VERDICTS[stage.guess.who]}</p>
          <ul className="mt-4 space-y-1 font-mono text-[13px] leading-snug">
            {stage.guess.clues.map((c, i) => (
              <li key={c.text} className="swap-in flex justify-between gap-4" style={{ '--n': i * 6 } as React.CSSProperties}>
                <span className="min-w-0 break-words">{c.text}</span>
                <span className="shrink-0 text-muted-foreground">
                  {c.weight > 0 ? 'girl' : 'boy'} +{Math.abs(c.weight)}
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
      <div className={`mt-5 flex flex-wrap ${guessed ? 'gap-2.5' : 'gap-x-5 border-t border-border pt-2'}`}>
        <button type="button" onClick={() => answer('girl')} className={guessed ? PINK : quiet}>
          I’m a girl
        </button>
        <button type="button" onClick={() => answer('boy')} className={guessed ? WHITE : quiet}>
          I’m a boy
        </button>
        <button type="button" onClick={close} className={quiet}>
          Just looking
        </button>
      </div>
    </>
  );
}

/**
 * What a click on the girls grid opens. Girls get a pull request that asks Siam out, boys get the cat.
 * Mounted only while open, so every visit starts from the question.
 */
export function AskOut({ day, onClose, onSent }: { day: string | null; onClose: () => void; onSent: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [who, setWho] = useState<Who | null>(null);
  const [{ line, next }] = useState(() => offer(day, todayIso()));
  const [name, setName] = useState('');
  const [stage, setStage] = useState<Stage>({ at: 'name' });
  const hunch = stage.at === 'guess' ? stage.guess.who : null;
  const titleId = useId();


  useEffect(() => {
    const d = dialog.current;
    if (!d || d.open) return;
    d.showModal();
    // showModal focuses the close button, which comes first in the markup.
    d.querySelector('input')?.focus();
  }, []);

  const answer = (a: Who) => {
    setWho(a);
    sound.click();
    haptic('selection');
  };
  const close = () => dialog.current?.close();

  return (
    // biome-ignore lint/a11y/useKeyWithClickEvents: the click only closes on the backdrop; Esc already closes a modal dialog
    <dialog
      ref={dialog}
      aria-labelledby={titleId}
      onClose={() => {
        sound.open(false);
        onClose();
      }}
      onClick={(e) => e.target === e.currentTarget && close()}
      className="cmdk m-auto max-h-[calc(100dvh-32px)] w-[min(460px,calc(100vw-32px))] max-w-none overflow-y-auto overscroll-contain border border-border bg-card p-0 text-foreground"
    >
      <div className="relative p-5 sm:p-6">
        <button type="button" aria-label="Close" onClick={close} className="press absolute right-1.5 top-1.5 grid h-11 w-11 place-items-center text-muted-foreground transition-colors hover:text-foreground">
          <svg viewBox="0 0 12 12" aria-hidden="true" className="h-3 w-3" stroke="currentColor" strokeWidth="1.5">
            <path d="m1 1 10 10M11 1 1 11" />
          </svg>
        </button>
        <h3 id={titleId} className={who === 'boy' ? 'sr-only' : 'mb-5 pr-9 text-[20px] leading-snug'}>
          {who === 'boy' ? (
            'No boys allowed'
          ) : (
            <>
              {line} <span className="inline-block text-[hsl(var(--crush))]">{next === day ? 'I’m free.' : `${dayName(next)} is free.`}</span>
            </>
          )}
        </h3>
        {who === null && <Asking stage={stage} setStage={setStage} name={name} setName={setName} day={day} answer={answer} close={close} />}
        {who === 'girl' && <Girls next={next} name={name} doubted={hunch === 'boy'} onSent={onSent} />}
        {who === 'boy' && <Boys fooled={hunch === 'girl'} />}
      </div>
    </dialog>
  );
}
