import { Collapsible, CollapsiblePanel, CollapsibleTrigger } from '@ui-sdk/react/collapsible';
import type { OpenSourceRepo } from '../../data/opensource';
import { haptic } from '../../lib/haptics';
import { sound } from '../../lib/sound';
import { GlideList } from '../../lib/useGlide';
import { ArrowUpRightIcon } from '../ui/Icons';
import { Brand, ChevronIcon, MergeIcon, StarOutlineIcon, T3Mark } from './icons';
import { Section } from './chrome';
import { RollNumber } from './RollNumber';

const compact = new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 });

function RepoCard({ r, defaultOpen }: { r: OpenSourceRepo; defaultOpen: boolean }) {
  const merged = r.prs.filter((p) => p.state === 'merged').length;

  return (
    <Collapsible
      defaultOpen={defaultOpen}
      onOpenChange={(open) => {
        sound.open(open);
        haptic('selection');
      }}
      className="border-b border-border last:border-b-0"
    >
      <CollapsibleTrigger
        aria-label={`${r.name}: ${compact.format(r.stars)} star${r.stars === 1 ? '' : 's'}, ${r.prs.length} pull request${r.prs.length > 1 ? 's' : ''}, ${merged} merged`}
        onMouseEnter={sound.tick}
        className="group -mx-2 flex w-[calc(100%+1rem)] items-center gap-3 px-2 py-3.5 text-left transition-colors hover:bg-secondary/60"
      >
        <span className="grid h-10 w-10 shrink-0 place-items-center overflow-hidden bg-card">
          {r.logo === 't3' ? (
            <T3Mark className="h-full w-full" />
          ) : r.logo === 'ardia' || r.logo === 'nuvio' ? (
            <img src={`/images/icons/${r.logo}.webp`} alt="" width={40} height={40} loading="lazy" className="h-full w-full object-cover" />
          ) : (
            <Brand name="betterAuth" className="icon-pop h-5 w-5" />
          )}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-serif text-[24px] leading-none">{r.name}</span>
          <span className="mt-1 block truncate font-mono text-[13px] text-muted-foreground">{r.repo}</span>
        </span>
        <span className="flex items-center gap-1 text-[15px] tabular-nums">
          <StarOutlineIcon className="star h-3.5 w-3.5 text-muted-foreground" />
          <RollNumber value={r.stars} format={{ notation: 'compact', maximumFractionDigits: 1 }} />
        </span>
        <span className="hidden text-[14px] text-muted-foreground sm:inline">
          {r.prs.length} PR{r.prs.length > 1 ? 's' : ''}, {merged} merged
        </span>
        <ChevronIcon className="h-4 w-4 text-muted-foreground transition-transform duration-[250ms] ease-[cubic-bezier(0.22,1,0.36,1)] group-data-[open]:rotate-180" />
      </CollapsibleTrigger>

      <CollapsiblePanel keepMounted>
        <GlideList className="mb-3 sm:ml-[52px] divide-y divide-border border-t border-border">
          {r.prs.map((p) => (
            <li key={p.number}>
              <a
                href={`https://github.com/${r.repo}/pull/${p.number}`}
                aria-label={`${p.title}${p.note ? ` (${p.note})` : ''}, ${p.state} pull request #${p.number}`}
                target="_blank"
                rel="noopener noreferrer"
                onMouseEnter={sound.tick}
                onClick={() => haptic()}
                className="group -mx-2 grid grid-cols-[16px_1fr_auto] items-start gap-3 px-2 py-2.5 active:bg-secondary/60"
              >
                <MergeIcon className={`icon-pop mt-0.5 h-4 w-4 ${p.state === 'merged' ? 'text-merged' : 'text-signal-success'}`} />
                <span className="text-[15px] leading-snug">
                  {p.title}
                  {p.note && <span className="text-[12px] text-muted-foreground"> ({p.note})</span>}
                </span>
                <span className="flex items-center gap-2 whitespace-nowrap text-[13px]">
                  <span className={p.state === 'merged' ? 'text-merged' : 'text-signal-success'}>{p.state === 'merged' ? 'Merged' : 'Open'}</span>
                  <span className="font-mono text-muted-foreground">#{p.number}</span>
                  <ArrowUpRightIcon className="icon-arrow h-3 w-3 text-muted-foreground" />
                </span>
              </a>
            </li>
          ))}
        </GlideList>
      </CollapsiblePanel>
    </Collapsible>
  );
}

export function OpenSource({ repos }: { repos: OpenSourceRepo[] }) {
  const total = repos.flatMap((r) => r.prs).filter((p) => p.state === 'merged').length;
  return (
    <Section id="open-source" year="2026" title="Open source" lede={`${total} pull requests merged into tools I use every day.`}>
      <div className="mt-5">
      {repos.map((r, i) => (
        <RepoCard key={r.repo} r={r} defaultOpen={i === 0} />
      ))}
      </div>
    </Section>
  );
}
