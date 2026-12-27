import { Collapsible, CollapsiblePanel, CollapsibleTrigger } from '@ui-sdk/react/collapsible';
import { SegmentedControl, SegmentedControlIndicator, SegmentedControlItem } from '@ui-sdk/react/segmented-control';
import { useEffect, useId, useRef, useState } from 'react';
import { profile, quote, skills } from '../../data/content';
import { excuseFor, NICE_TRY } from '../../data/girls';
import { haptic } from '../../lib/haptics';
import { sound } from '../../lib/sound';
import { HeaderLink, Section } from './chrome';
import { RollNumber } from './RollNumber';

// Short tab labels for the skills.json categories; unlisted ones show only under "All".
const TABS: Record<string, string> = {
  'AI & Machine Learning': 'AI',
  'Web Development': 'Web',
  'Backend & Databases': 'Backend',
  'Mobile Development': 'Mobile',
  'Tools & Platforms': 'Tools',
};

export function Stack() {
  const [tab, setTab] = useState('All');
  // Settle-in only after a pointer change; keyboard changes stay instant (DESIGN.md: no motion on keyboard actions).
  const [changed, setChanged] = useState(false);
  const byPointer = useRef(false);
  // "All" keeps the strongest skills so the strip stays short; a tab shows its whole category.
  const shown = skills.categories
    .filter((c) => tab === 'All' || TABS[c.name] === tab)
    .flatMap((c) => c.skills.filter((s) => tab !== 'All' || s.level === 'advanced' || s.level === 'expert').map((s) => s.name));
  const unique = [...new Set(shown)];

  return (
    <Section
      id="stack"
      title="Tech stack"
      year="2022"
      side="wide"
      aside={
        <SegmentedControl
          onPointerDown={() => {
            byPointer.current = true;
          }}
          onKeyDown={() => {
            byPointer.current = false;
          }}
          aria-label="Filter skills"
          value={tab}
          onValueChange={(next) => {
            if (typeof next !== 'string') return;
            setTab(next);
            setChanged(byPointer.current);
            sound.click();
            haptic('selection');
          }}
          className="flex-wrap"
        >
          <SegmentedControlIndicator />
          {['All', ...Object.values(TABS)].map((t) => (
            <SegmentedControlItem key={t} value={t}>
              {t}
            </SegmentedControlItem>
          ))}
        </SegmentedControl>
      }
    >
      {/* Keyed by tab so a new filter re-staggers every chip in. */}
      <ul key={tab} className="chips">
        {unique.map((name, i) => (
          <li key={name} className={changed ? 'swap-in' : undefined} style={{ '--n': Math.min(i, 16) } as React.CSSProperties}>
            {/* biome-ignore lint/a11y/noStaticElementInteractions: hover/tap only plays a note; the chip has no action */}
            <span
              onMouseEnter={() => sound.note(i)}
              onPointerDown={(e) => {
                if (e.pointerType === 'mouse') return;
                sound.note(i);
                haptic();
              }}
              className="press chip"
            >
              {name}
            </span>
          </li>
        ))}
      </ul>
    </Section>
  );
}

type Day = { date: string; count: number; level: number };
const USER = profile.github.split('/').pop() ?? '';
const FILL = ['hsl(var(--foreground)/0.07)', 'hsl(var(--foreground)/0.22)', 'hsl(var(--foreground)/0.42)', 'hsl(var(--foreground)/0.68)', 'hsl(var(--foreground)/0.95)'];
// Legend only: no day has ever earned one, and a clicked day loses it again.
const PINK = [FILL[0], 'hsl(var(--crush)/0.35)', 'hsl(var(--crush)/0.6)', 'hsl(var(--crush)/0.8)', 'hsl(var(--crush))'];
// The grid spans two calendar years, so the year disambiguates days at either end.
const fmt = new Intl.DateTimeFormat('en', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });
const fmtShort = new Intl.DateTimeFormat('en', { weekday: 'short', month: 'short', day: 'numeric' });
const localDate = (day: Day) => new Date(`${day.date}T00:00:00`);

const commitTip = (day: Day) => `${day.count === 0 ? 'No' : day.count} contribution${day.count === 1 ? '' : 's'} on ${fmt.format(localDate(day))}`;
const girlsTip = (day: Day) => `${fmtShort.format(localDate(day))}: ${excuseFor(day.date)}`;

function Legend({ fills }: { fills: string[] }) {
  return (
    <span className="flex items-center gap-1">
      Less
      {fills.map((f) => (
        <span key={f} className="h-2.5 w-2.5" style={{ background: f }} />
      ))}
      More
    </span>
  );
}

/** A year of days, one square each; hovering a day rings it, names it and plays a note for its level. */
function YearGrid({ days, label, tip: tipFor, empty = false }: { days: Day[] | null; label: string; tip: (day: Day) => string; empty?: boolean }) {
  const box = useRef<HTMLDivElement>(null);
  const ring = useRef<SVGRectElement>(null);
  const tip = useRef<HTMLSpanElement>(null);
  const cellId = useId();
  const tries = useRef(0);

  const weeks: Day[][] = [];
  if (days) for (let i = 0; i < days.length; i += 7) weeks.push(days.slice(i, i + 7));

  // One ring and one tooltip travel to the day under the pointer (after Bencho's stacked bars).
  // Both are moved by hand, so sweeping the grid never re-renders its 365 cells.
  const place = (target: SVGElement, t: HTMLElement) => {
    if (!box.current) return;
    const cell = target.getBoundingClientRect();
    const b = box.current.getBoundingClientRect();
    // Centred over the cell, kept inside the section.
    const x = Math.min(Math.max(cell.left + cell.width / 2 - b.left - t.offsetWidth / 2, 0), b.width - t.offsetWidth);
    t.style.transform = `translate(${x}px, ${cell.top - b.top - t.offsetHeight - 6}px)`;
  };
  const point = (target: EventTarget) => {
    if (!(target instanceof SVGElement)) return;
    const day = days?.[Number(target.dataset.i)];
    const r = ring.current;
    const t = tip.current;
    if (!day || !r || !t) return;
    const fresh = t.dataset.on !== 'true';
    for (const el of [r, t]) if (fresh) el.style.transition = 'none';
    r.style.transform = `translate(${target.getAttribute('x')}px, ${target.getAttribute('y')}px)`;
    t.textContent = tipFor(day);
    place(target, t);
    if (fresh) {
      void t.offsetWidth;
      for (const el of [r, t]) el.style.transition = '';
    }
    r.dataset.on = t.dataset.on = 'true';
    if (day.count && !empty) sound.note(day.level * 2);
  };
  // Clicking an empty day turns it pink for a moment. It never lasts.
  const attempt = (target: EventTarget) => {
    if (!(target instanceof SVGElement) || !target.dataset.i || !tip.current) return;
    point(target);
    tip.current.textContent = NICE_TRY[tries.current++ % NICE_TRY.length];
    place(target, tip.current);
    target.animate([{ fill: PINK[4] }, { fill: PINK[4], offset: 0.35 }, { fill: FILL[0] }], { duration: 900, easing: 'ease-out' });
    sound.open(false);
    haptic();
  };
  const leave = () => {
    if (ring.current) ring.current.dataset.on = 'false';
    if (tip.current) tip.current.dataset.on = 'false';
  };

  return (
    <div ref={box} className="relative">
      {/* biome-ignore lint/a11y/useKeyWithClickEvents: the click is a gag that changes nothing, so there is nothing for a keyboard to miss */}
      {/* biome-ignore lint/a11y/useSemanticElements: a fieldset implies form controls; this only names the scroller */}
      <div
        // biome-ignore lint/a11y/noNoninteractiveTabindex: the grid overflows on phones, so its scroller must take focus for keyboard scrolling (WCAG 2.1.1)
        tabIndex={0}
        role="group"
        aria-label={`${label}, scrollable grid`}
        // 3px of room on every side so the hover ring and its stroke are not clipped by the scroller.
        className="gh-scroll -m-[3px] overflow-x-auto p-[3px] pb-1.5"
        ref={(el) => {
          // Narrow screens open on the most recent weeks (once, so later renders don't yank it back).
          if (el && days && !el.dataset.scrolled) {
            el.scrollLeft = el.scrollWidth;
            el.dataset.scrolled = '1';
          }
        }}
        onPointerOver={(e) => point(e.target)}
        onClick={empty ? (e) => attempt(e.target) : undefined}
        onMouseLeave={leave}
        onScroll={leave}
      >
        {days ? (
          <svg viewBox={`0 0 ${weeks.length * 12} 84`} className="block h-auto w-full min-w-[520px] overflow-visible" role="img" aria-label={label}>
            {weeks.map((w, x) => w.map((d, y) => <rect key={d.date} data-i={x * 7 + y} x={x * 12} y={y * 12} width={10} height={10} fill={(!empty && FILL[d.level]) || FILL[0]} />))}
            <rect ref={ring} className="gh-ring" x={-1.5} y={-1.5} width={13} height={13} />
          </svg>
        ) : (
          // The empty grid, at the loaded grid's exact size, so nothing moves when the data lands.
          <svg viewBox="0 0 636 84" aria-hidden="true" className="block h-auto w-full min-w-[520px]">
            <defs>
              <pattern id={cellId} width="12" height="12" patternUnits="userSpaceOnUse">
                <rect width="10" height="10" fill={FILL[0]} />
              </pattern>
            </defs>
            <rect width="636" height="84" fill={`url(#${cellId})`} />
          </svg>
        )}
      </div>
      <span ref={tip} aria-hidden="true" className="gh-tip" />
    </div>
  );
}

const ZERO = '0 hours spent talking to girls in the last year';

/** The joke under the commit grid: the same year, counted in hours spent talking to girls. */
function GirlsGrid({ days }: { days: Day[] | null }) {
  return (
    <div data-playful="" className="mt-8">
      <YearGrid days={days} label={ZERO} tip={girlsTip} empty />
      <div className="mt-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-[14px] text-muted-foreground">
        <span className="text-foreground">{ZERO}</span>
        <Legend fills={PINK} />
      </div>
      <Collapsible
        onOpenChange={(open) => {
          sound.open(open);
          haptic('selection');
        }}
        className="mt-1 text-[14px]"
      >
        <CollapsibleTrigger onMouseEnter={sound.tick} className="link-line text-muted-foreground transition-colors hover:text-foreground">
          Learn how we count hours
        </CollapsibleTrigger>
        <CollapsiblePanel>
          <p className="pt-0.5">Rounded down to the nearest hour. Mom, the cat and code review don’t count.</p>
        </CollapsiblePanel>
      </Collapsible>
    </div>
  );
}

/** Last year of GitHub contributions, then the girls grid. */
export function Activity() {
  const [days, setDays] = useState<Day[] | null>(null);
  const [total, setTotal] = useState(0);
  const [failed, setFailed] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  // Fetch once the grid nears the viewport; the API is third-party and not needed above the fold.
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(
      ([e]) => {
        if (!e.isIntersecting) return;
        io.disconnect();
        fetch(`https://github-contributions-api.jogruber.de/v4/${USER}?y=last`)
          .then((r) => (r.ok ? r.json() : Promise.reject(r.status)))
          .then((d: { total: { lastYear: number }; contributions: Day[] }) => {
            setDays(d.contributions);
            setTotal(d.total.lastYear);
          })
          .catch(() => setFailed(true));
      },
      { rootMargin: '300px' },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  return (
    <Section id="github" year="2022" side="wide" title="A year of commits" aside={<HeaderLink href={profile.github}>@{USER}</HeaderLink>}>
      <div ref={ref} className="mt-7">
        {failed && <p className="text-[13px] text-muted-foreground">Couldn’t load contributions right now. Try the GitHub link above.</p>}
        {!failed && (
          <>
            <YearGrid days={days} label={days ? `${total} contributions in the last year` : 'Contributions'} tip={commitTip} />
            <div className="mt-2 flex items-center justify-between gap-3 text-[14px] text-muted-foreground">
              <span className="tabular-nums">
                {days ? (
                  <>
                    <RollNumber value={total} /> contributions in the last year
                  </>
                ) : (
                  'Loading contributions…'
                )}
              </span>
              <Legend fills={FILL} />
            </div>
            <GirlsGrid days={days} />
          </>
        )}
      </div>
      <p className="mt-9 max-w-[30em] font-serif text-[clamp(25px,2.2vw,36px)] italic leading-[1.15]">
        “{quote.text}” <span className="whitespace-nowrap not-italic">{quote.by}</span>
      </p>
    </Section>
  );
}
