import { type ReactNode, useEffect, useRef, useState } from 'react';
import { companyLogo, education, experience, feats, featuredPublications, findRole, paperSlug, profile, profileImage, projectHref, projectIcon, projects, projectSlug, quote, restProjects, shots, workSlug } from '../../data/content';
import type { OpenSourceRepo } from '../../data/opensource';
import type { Experience, Project } from '../../data/types';
import { haptic } from '../../lib/haptics';
import { useReveal } from '../../lib/reveal';
import { sound } from '../../lib/sound';
import { Marked } from '../ui/Marked';
import { Badge } from './Badge';
import { ext, Footer, HeaderLink, LinkLine, Section } from './chrome';
import { ChevronIcon } from './icons';
import { OpenSource } from './OpenSource';
import { RollNumber } from './RollNumber';
import { pubMeta, shortRange, shortRole } from './Rows';
import { Signature } from './Signature';
import { Activity, Stack } from './StackActivity';
import { HomeWorld } from './World';

const tap = { onMouseEnter: sound.tick, onClick: () => haptic() };
const A = ({ href, children }: { href: string; children: ReactNode }) => (
  <a href={href} {...ext(href)} {...tap} className="inline-link">
    {children}
  </a>
);

const dhaka = new Intl.DateTimeFormat('en', { hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Dhaka' });
/** Siam's local time, filled in after hydration so the static HTML never shows a stale clock. */
function LocalTime() {
  const [time, setTime] = useState<string | null>(null);
  useEffect(() => {
    let id = 0;
    const tick = () => {
      setTime(dhaka.format(new Date()));
      id = window.setTimeout(tick, 60_000 - (Date.now() % 60_000));
    };
    tick();
    return () => clearTimeout(id);
  }, []);
  const city = profile.location.split(',')[0];
  return time ? (
    <>
      <span className="tabular-nums">{time}</span> in {city}
    </>
  ) : (
    profile.location
  );
}

function Hero() {
  return (
    <section data-year="Now" id="top" className="hero" aria-label="Introduction">
      <h1 className="enter">
        <span className="block">{profile.firstName}</span> <span className="block">{profile.lastName}</span>
      </h1>
      <p className="enter hero-role" style={{ '--n': 1 } as React.CSSProperties}>
        {profile.title}
      </p>
      <p className="enter hero-status" style={{ '--n': 2 } as React.CSSProperties}>
        {profile.available && (
          <>
            <span aria-hidden="true" className="mr-2.5 inline-block h-[7px] w-[7px] bg-signal-success align-[2px]" />
            Open to work<span className="mx-2.5">·</span>
          </>
        )}
        <LocalTime />
      </p>
      <div className="enter" style={{ '--n': 3 } as React.CSSProperties}>
        <LinkLine only={['Email', 'GitHub', 'LinkedIn', 'X', 'CV']} className="mt-6" />
      </div>
    </section>
  );
}

/** A picture that arrives as big pixels and sharpens once, the first time it scrolls in. */
function PixelImage({ src, alt, width, height, matte, className = '' }: { src: string; alt: string; width: number; height: number; matte?: string; className?: string }) {
  const cover = useRef<HTMLCanvasElement>(null);
  const [state, setState] = useState<'idle' | 'busy' | 'done'>('idle');
  useEffect(() => {
    const c = cover.current;
    const img = c?.previousElementSibling;
    const g = c?.getContext('2d');
    if (!c || !g || !(img instanceof HTMLImageElement) || matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.hasAttribute('data-plain')) return;
    // Already on screen or passed: show it plainly.
    if (img.getBoundingClientRect().top < innerHeight) return setState('done');
    setState('busy');
    const timers: number[] = [];
    const run = () => {
      // The same framing the CSS gives the picture: cropped from the top, or whole on its matte.
      const ratios = [c.width / img.naturalWidth, c.height / img.naturalHeight];
      const scale = matte ? Math.min(...ratios) : Math.max(...ratios);
      const w = img.naturalWidth * scale;
      const h = img.naturalHeight * scale;
      const x = (c.width - w) / 2;
      const y = matte ? (c.height - h) / 2 : 0;
      [44, 28, 16, 9, 5].forEach((block, i, all) => {
        timers.push(
          window.setTimeout(() => {
            const cols = Math.ceil(c.width / block);
            const rows = Math.ceil(c.height / block);
            g.imageSmoothingEnabled = true;
            g.fillStyle = matte ?? '#000';
            g.fillRect(0, 0, cols, rows);
            g.drawImage(img, x / block, y / block, w / block, h / block);
            g.imageSmoothingEnabled = false;
            g.drawImage(c, 0, 0, cols, rows, 0, 0, c.width, c.height);
            if (i === all.length - 1) timers.push(window.setTimeout(() => setState('done'), 100));
          }, i * 100),
        );
      });
    };
    const io = new IntersectionObserver(
      ([e]) => {
        if (!e.isIntersecting) return;
        io.disconnect();
        img.decode().then(run, () => setState('done'));
      },
      { threshold: 0.2 },
    );
    io.observe(img);
    return () => {
      io.disconnect();
      timers.forEach(clearTimeout);
    };
  }, [matte]);
  return (
    <span className={`notch ${className}`} style={{ aspectRatio: `${width}/${height}`, background: matte }} data-matte={matte && ''}>
      <img src={src} alt={alt} width={width} height={height} loading="lazy" decoding="async" />
      <canvas ref={cover} width={480} height={Math.round((480 * height) / width)} data-state={state} />
    </span>
  );
}

const cgpa = education[0]?.details.find((d) => d.startsWith('Cumulative CGPA'))?.replace('Cumulative ', '').replaceAll(' ', '\u00a0');

function About() {
  return (
    <Section id="about" year="2026" title="Hello, I’m Siam">
      <div className="mt-7 grid gap-7 sm:grid-cols-[168px_1fr]">
        <PixelImage src={profileImage} alt={profile.name} width={546} height={640} className="w-[150px] sm:w-full" />
        <div className="grid content-start gap-3.5 text-[17px] leading-[1.55]">
          <p>
            {profile.currentRole} at <A href="https://ledgercross.com">{profile.currentCompany}</A>. I build backend services, mobile apps, AI features, and the pipelines that ship them.
          </p>
          <p>
            I lead Bengali NLP and LLM research at <A href="https://www.archelab.org">Arché Intelligence Lab</A>, with papers in <A href="/publications/">IEEE Xplore and Taylor &amp; Francis</A>.
          </p>
          <p>
            I fix things in the tools I use every day, like <A href="#open-source">T3 Code and Better Auth</A>.
          </p>
        </div>
      </div>
      <dl className="stats">
        {profile.stats.map((s) => {
          const m = s.value.match(/^([\d.]+)(.*)$/);
          return (
            <div key={s.label}>
              <dt>{s.label}</dt>
              <dd>
                {m ? (
                  <>
                    <RollNumber value={Number(m[1])} format={{ maximumFractionDigits: 1 }} />
                    {m[2]}
                  </>
                ) : (
                  s.value
                )}
              </dd>
            </div>
          );
        })}
      </dl>
    </Section>
  );
}

/** The current job by its three biggest numbers. */
function Feats() {
  const { role, items } = feats;
  const since = role.earlier?.date.split('–')[0] ?? role.date.split('–')[0];
  const merged = role.earlier?.role.match(/\d+ merged PRs across \d+ products/)?.[0];
  return (
    <Section
      id="experience"
      year="2026"
      title={role.company}
      lede={
        <>
          {role.role} since {since}.{merged && ` ${merged}.`}
        </>
      }
    >
      <ol className="feats">
        {items.map((f) => (
          <li key={f.name}>
            <span className="feat-n">{f.n}</span>
            <p>
              {f.href ? <A href={f.href}>{f.name}</A> : <b>{f.name}</b>} {f.line}
            </p>
          </li>
        ))}
      </ol>
      <p className="mt-8">
        <A href={`/work/${workSlug(role)}/`}>Everything at {role.company}</A>
      </p>
    </Section>
  );
}

function Shots() {
  const [open, setOpen] = useState(false);
  const total = shots.length + restProjects.length;
  return (
    <section id="projects" data-year="2026" data-side="wide" aria-labelledby="projects-title" className="zone">
      <h2 id="projects-title" data-hollow="" className="w-max max-w-full">
        Things I’ve shipped
      </h2>
      <ul className="shots">
        {shots.map(({ project: p, line, image, matte }) => (
          <li key={p.name}>
            <a href={projectHref(p)} {...ext(projectHref(p))} {...tap} className="shot">
              <PixelImage src={image} alt="" width={1280} height={800} matte={matte} />
              <div data-hollow="quiet">
                <h3>{p.name}</h3>
                <p>{line}</p>
              </div>
            </a>
          </li>
        ))}
      </ul>
      <div data-hollow="" className="mt-[10vh]">
        <button
          type="button"
          aria-expanded={open}
          aria-controls="more-projects"
          onClick={() => {
            setOpen(!open);
            sound.open(!open);
            haptic();
          }}
          className="press group inline-flex items-center gap-2.5 font-serif text-[30px] leading-none sm:text-[36px]"
        >
          {open ? 'Show fewer' : `All ${total} projects`}
          <ChevronIcon className={`h-6 w-6 transition-transform duration-200 ${open ? 'rotate-180' : ''}`} />
        </button>
        <ul id="more-projects" hidden={!open} className="index-list">
          {restProjects.map((p) => (
            <ProjectRow key={p.name} p={p} />
          ))}
        </ul>
      </div>
    </section>
  );
}

function ProjectRow({ p }: { p: Project }) {
  const icon = projectIcon(p.name);
  return (
    <li>
      <a href={projectHref(p)} {...ext(projectHref(p))} {...tap} className="index-row">
        {icon ? <img src={icon} alt="" width={36} height={36} loading="lazy" /> : <span aria-hidden="true">{p.name[0]}</span>}
        <span className="min-w-0">
          <b>{p.name}</b>
          <span>{p.metrics[0]}</span>
        </span>
        <em>{p.years?.split(/[–-]/).pop()}</em>
      </a>
    </li>
  );
}

/** One past role: logo, company, what came of it. */
function Role({ e }: { e: Experience }) {
  const logo = companyLogo(e);
  return (
    <li>
      <a href={`/work/${workSlug(e)}/`} {...tap} className="role">
        {logo ? <img src={logo} alt="" width={44} height={44} loading="lazy" /> : <span aria-hidden="true">{e.company[0]}</span>}
        <span className="min-w-0">
          <b>{e.company}</b>
          <span className="role-when">
            {shortRole(e)}, {shortRange(e.date)}
          </span>
          {e.highlights?.[0] && (
            <span className="role-what">
              <Marked text={e.highlights[0]} />
            </span>
          )}
        </span>
      </a>
    </li>
  );
}
const Roles = ({ of }: { of: string[] }) => (
  <ul className="mt-7 grid gap-6">
    {of.map((c) => (
      <Role key={c} e={findRole(c)} />
    ))}
  </ul>
);

function Research() {
  return (
    <Section id="publications" year="2026" side="mid" title="Research" aside={<HeaderLink href="/publications/">All publications</HeaderLink>}>
      <ul className="papers">
        {featuredPublications.map((p) => {
          const [short, rest] = p.title.split(/:\s*/);
          return (
            <li key={p.title}>
              <a href={`/publications/${paperSlug(p)}/`} {...tap}>
                <h3>{short}</h3>
                {rest && <p>{rest}</p>}
                <p className="paper-where">
                  {p.conference}, {pubMeta(p).when}
                </p>
              </a>
            </li>
          );
        })}
      </ul>
      <Roles of={['Arché Intelligence Lab']} />
    </Section>
  );
}

/** Projects from the first years, read off hq's `years`. */
const early = projects.filter((p) => p.showInHome && p.years === '2023');

function Education() {
  const ed = education[0];
  if (!ed) return null;
  return (
    <Section id="education" year="2022" title="Where it started" lede={<>{ed.degree}, {ed.institution}. {cgpa}.</>}>
      <ul className="facts">
        {ed.details
          .filter((d) => !d.startsWith('Cumulative CGPA'))
          .map((d) => (
            <li key={d}>{d}</li>
          ))}
        {early.map((p) => (
          <li key={p.name}>
            <A href={p.caseStudy ? `/projects/${projectSlug(p)}/` : projectHref(p)}>{p.name}</A>: {p.metrics.slice(0, 2).join(', ').replace('⭐ ', '')}
          </li>
        ))}
      </ul>
    </Section>
  );
}

function Camp() {
  return (
    <section id="contact" data-year="Here" aria-labelledby="contact-title" className="camp">
      <div data-hollow="" data-reveal="" className="camp-text">
        <h2 id="contact-title">You came all this way.</h2>
        <a href={`mailto:${profile.email}`} {...tap} className="mail">
          {profile.email}
        </a>
        <LinkLine className="mt-6" only={['GitHub', 'X', 'LinkedIn', 'Google Scholar', 'ORCID', 'ResearchGate', 'CV']} />
        <Signature className="mt-9 block w-[140px]" />
        <p className="mt-8 font-serif text-[22px] italic leading-[1.25]">
          “{quote.text}” <span className="whitespace-nowrap not-italic">{quote.by}</span>
        </p>
      </div>
      <Badge />
      <div data-world="fire" className="camp-fire" />
    </section>
  );
}

const YEARS = [
  ['Now', 'top'],
  ['2026', 'about'],
  ['2025', 'y2025'],
  ['2024', 'y2024'],
  ['2022', 'education'],
  ['Here', 'contact'],
] as const;

/** Depth as time: the year you are at, and a way to jump to another. */
function Gauge({ page }: { page: React.RefObject<HTMLElement | null> }) {
  const [year, setYear] = useState('Now');
  useEffect(() => {
    const root = page.current;
    if (!root) return;
    const zones = [...root.querySelectorAll<HTMLElement>('[data-year]')];
    let raf = 0;
    const read = () => {
      raf = 0;
      let at = zones[0];
      for (const z of zones) if (z.getBoundingClientRect().top < innerHeight * 0.55) at = z;
      setYear(at?.dataset.year ?? 'Now');
    };
    const on = () => {
      raf ||= requestAnimationFrame(read);
    };
    read();
    addEventListener('scroll', on, { passive: true });
    return () => {
      removeEventListener('scroll', on);
      cancelAnimationFrame(raf);
    };
  }, [page]);
  return (
    <nav aria-label="Years" className="gauge" data-playful="">
      {YEARS.map(([label, id]) => (
        <a key={label} href={`#${id}`} aria-current={label === year ? 'true' : undefined} onMouseEnter={sound.tick}>
          {label}
        </a>
      ))}
    </nav>
  );
}

/**
 * The home page: one descent from the moon to a campfire, newest work at the top. The order also
 * serves a hiring reader, who gets the current job's numbers and shipped work first.
 */
export function Descent({ openSource }: { openSource: OpenSourceRepo[] }) {
  const page = useRef<HTMLElement>(null);
  useReveal(page);
  return (
    <>
      <main id="main-content" ref={page} className="descent">
        <Hero />
        <About />
        <Feats />
        <OpenSource repos={openSource} />
        <div data-world="pool" className="water-line" />
        <Shots />
        <Research />
        <Section year="2026" side="right" title="Spring">
          <Roles of={['BetaScript LLC', 'Deepchain Labs', 'Unies']} />
        </Section>
        <Section id="y2025" year="2025" title="BDTracks" lede={<>{shortRole(findRole('BDTracks'))}, {shortRange(findRole('BDTracks').date)}.</>}>
          <p className="mt-5 text-[17px] leading-[1.55]">{findRole('BDTracks').desc}</p>
          <p className="mt-6">
            <A href="/work/bdtracks/">More on BDTracks</A>
          </p>
        </Section>
        <div data-world="pipe" />
        <Section
          id="y2024"
          year="2024"
          title="Mario’s Multiverse"
          lede={
            <>
              <Marked text={experience.find((e) => e.company === 'AIUB')?.highlights?.[0] ?? ''} />.
            </>
          }
        >
          <ul className="facts">
            <li>1st runner-up at AIUB CS Fest, App Showcase</li>
            <li>
              Presented <A href="/publications/cyclones-and-calamity/">cyclone losses in Bangladesh</A> at the South Asian Climate Conference
            </li>
          </ul>
        </Section>
        <div data-world="bed" className="sea-bed" />
        <Education />
        <Stack />
        <Activity />
        <Camp />
        <Footer />
        {/* Last, so the cats come after the content in tab order; z-index puts the world behind it. */}
        <HomeWorld page={page} />
      </main>
      <Gauge page={page} />
    </>
  );
}
