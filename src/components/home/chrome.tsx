import { type ReactNode, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { m, useScroll } from 'framer-motion';
import { profile } from '../../data/content';
import { haptic } from '../../lib/haptics';
import { togglePlain, usePlain } from '../../lib/plain';
import { sound, toggleSound, useSoundOn } from '../../lib/sound';
import { ArrowUpRightIcon } from '../ui/Icons';
import { ThemeToggle } from '../ui/ThemeToggle';
import { CommandMenu } from './CommandMenu';
import { SpeakerIcon } from './icons';

/** Every place to reach Siam. */
export const links = [
  { label: 'Email', href: `mailto:${profile.email}` },
  { label: 'GitHub', href: profile.github },
  { label: 'X', href: profile.x },
  { label: 'LinkedIn', href: profile.linkedin },
  { label: 'Google Scholar', href: profile.scholar },
  { label: 'ORCID', href: profile.orcid },
  { label: 'ResearchGate', href: profile.researchgate },
  { label: 'CV', href: '#resume' },
];

export const isExternal = (href: string) => href.startsWith('http');
export const ext = (href: string) => (isExternal(href) ? { target: '_blank', rel: 'noopener noreferrer' } : {});

/** Which side of the world a block sits on; the scenery keeps the other side. */
export type Side = 'left' | 'mid' | 'right' | 'wide';

/**
 * A block of the page. `data-hollow` tells the world to go to page color behind it
 * (world/scene.ts), which is what keeps text readable over the art. `year` feeds the depth gauge.
 */
export function Section({ id, title, aside, lede, year, side = 'left', children }: { id?: string; title: ReactNode; aside?: ReactNode; lede?: ReactNode; year?: string; side?: Side; children?: ReactNode }) {
  return (
    <section id={id} data-year={year} data-side={side} aria-labelledby={id && `${id}-title`} className="zone">
      <div data-hollow="" data-reveal="">
        <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
          <h2 id={id && `${id}-title`}>{title}</h2>
          {aside && <div className="text-[14px]">{aside}</div>}
        </div>
        {lede && <div className="lede">{lede}</div>}
        {children}
      </div>
    </section>
  );
}

/** Small "Label ↗" link used in section headers. */
export function HeaderLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a href={href} {...ext(href)} onMouseEnter={sound.tick} className="group -my-1.5 inline-flex items-center gap-1 py-1.5 transition-colors hover:text-foreground">
      {children}
      <ArrowUpRightIcon className="icon-arrow h-3 w-3" />
    </a>
  );
}

export function SoundToggle() {
  const on = useSoundOn();
  return (
    <button
      type="button"
      aria-pressed={on}
      aria-label="Sound"
      title={on ? 'Sound on' : 'Sound off'}
      onClick={() => {
        toggleSound();
        haptic('selection');
      }}
      className="press group grid h-9 w-9 place-items-center text-foreground/85 transition-colors hover:text-foreground"
    >
      <SpeakerIcon on={on} className="icon-pop h-4 w-4" />
    </button>
  );
}

/** A 1px bar on the header's bottom edge that fills as a paper page is read (motion-primitives' Scroll Progress). */
function ReadingProgress() {
  const { scrollYProgress } = useScroll();
  return <m.div aria-hidden="true" className="absolute inset-x-0 -bottom-px h-px origin-left bg-foreground" style={{ scaleX: scrollYProgress }} />;
}

export type Page = 'home' | 'publications' | 'work' | 'paper' | 'project' | 'notfound';

const NAV = [
  { label: 'Home', href: '/', page: 'home' },
  { label: 'Projects', href: '/#projects' },
  { label: 'Research', href: '/publications/', page: 'publications' },
  { label: 'CV', href: '#resume' },
] as const;
// Detail pages light up their parent link without claiming to be that page.
const PARENT: Record<Page, string> = { home: 'Home', publications: 'Research', work: 'Home', paper: 'Research', project: 'Projects', notfound: '' };

/**
 * The dot under the active link slides to whichever link is hovered (the
 * transitions.dev tabs-sliding pattern: measure the link, let CSS tween the dot).
 */
export function Nav({ current }: { current: Page }) {
  const [hovered, setHovered] = useState<string | null>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const dotRef = useRef<HTMLSpanElement>(null);
  const placed = useRef(false);
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const on = () => setScrolled(scrollY > 40);
    on();
    addEventListener('scroll', on, { passive: true });
    return () => removeEventListener('scroll', on);
  }, []);
  const active = PARENT[current];
  const target = hovered ?? active;

  const targetRef = useRef(target);
  targetRef.current = target;

  const place = useCallback((snap: boolean) => {
    const dot = dotRef.current;
    const link = listRef.current?.querySelector<HTMLElement>(`[data-nav="${targetRef.current}"]`);
    if (!dot) return;
    // No current link (the 404): the dot only shows under a hovered one.
    if (!link?.offsetParent) {
      dot.style.opacity = '0';
      return;
    }
    const x = link.offsetLeft + link.offsetWidth / 2 - 2;
    if (snap || !placed.current) {
      dot.style.transition = 'none';
      dot.style.transform = `translateX(${x}px)`;
      void dot.offsetWidth;
      dot.style.transition = '';
      placed.current = true;
    } else dot.style.transform = `translateX(${x}px)`;
    dot.style.opacity = '1';
  }, []);

  // biome-ignore lint/correctness/useExhaustiveDependencies: place reads the target through a ref; re-run when it changes
  useLayoutEffect(() => place(false), [target, place]);
  // Links move when the webfont swaps in or the "Projects" link appears at sm: snap the dot back under.
  useEffect(() => {
    const ul = listRef.current;
    if (!ul) return;
    const ro = new ResizeObserver(() => place(true));
    ro.observe(ul);
    document.fonts?.ready.then(() => place(true));
    return () => ro.disconnect();
  }, [place]);

  return (
    <header className="site-nav" data-scrolled={scrolled || current !== 'home' || undefined}>
      {current === 'paper' && <ReadingProgress />}
      <nav aria-label="Primary" className="flex items-center justify-between gap-3">
        <a href="/" className="font-serif text-[30px] leading-none" onMouseEnter={sound.tick}>
          Siam
        </a>
        <div className="flex items-center gap-1 sm:gap-3">
          <ul ref={listRef} className="relative flex items-center gap-3.5 text-[14px] sm:gap-5" onMouseLeave={() => setHovered(null)}>
            {NAV.map((it) => (
              <li key={it.label} className={it.label === 'Projects' ? 'hidden sm:block' : undefined}>
                <a
                  href={it.href}
                  data-nav={it.label}
                  aria-current={'page' in it && it.page === current ? 'page' : it.label === active ? 'true' : undefined}
                  onMouseEnter={() => {
                    setHovered(it.label);
                    sound.tick();
                  }}
                  className="block py-2 text-foreground/85 transition-colors hover:text-foreground aria-[current]:text-foreground"
                >
                  {it.label}
                </a>
              </li>
            ))}
            <span ref={dotRef} aria-hidden="true" className="nav-dot" />
          </ul>
          <div className="-mr-2 flex items-center">
            <CommandMenu />
            <SoundToggle />
            <ThemeToggle />
          </div>
        </div>
      </nav>
    </header>
  );
}

/** The contact links as plain text, for the hero, the campfire and every inner page's footer. */
export function LinkLine({ only, className = '' }: { only?: readonly string[]; className?: string }) {
  return (
    <ul className={`flex flex-wrap gap-x-5 gap-y-1 text-[15px] ${className}`}>
      {links
        .filter((l) => !only || only.includes(l.label))
        .map((l, i) => (
          <li key={l.label}>
            <a href={l.href} {...ext(l.href)} onMouseEnter={() => sound.note(i)} onClick={() => haptic()} className="link-line">
              {l.label === 'Google Scholar' ? 'Scholar' : l.label}
            </a>
          </li>
        ))}
    </ul>
  );
}

export function Footer({ children }: { children?: ReactNode }) {
  const plain = usePlain();
  return (
    <footer className="site-footer" data-hollow="">
      {children}
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2">
        <span>
          © {new Date().getFullYear()} {profile.name}. {profile.location}.
        </span>
        {/* The plain version (lib/plain.ts): same page, no scenery, motion or sound. */}
        <button type="button" onClick={togglePlain} aria-pressed={plain} className="link-line">
          {plain ? 'Full version' : 'Plain version'}
        </button>
      </div>
    </footer>
  );
}
