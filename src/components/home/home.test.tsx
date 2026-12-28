import { act, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createAgent } from '@ui-sdk/react/agent';
import { domAnimation, LazyMotion } from 'framer-motion';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { featuredProjects } from '../../data/content';
import { KNOCKS, QUESTIONS, VERDICTS } from '../../data/girls';
import type { OpenSourceRepo } from '../../data/opensource';
import { GlideList } from '../../lib/useGlide';
import { Nav } from './chrome';
import { Descent } from './Descent';
import { OpenSource } from './OpenSource';
import { shortRange } from './Rows';
import { formatBibtex } from '../../data/papers';
import { Activity, Stack } from './StackActivity';

const wrap = (ui: ReactNode) => render(<LazyMotion features={domAnimation}>{ui}</LazyMotion>);

const repos: OpenSourceRepo[] = [
  { name: 'T3 Code', repo: 'pingdotgg/t3code', logo: 't3', stars: 1, cv: 'one', prs: [{ number: 1, title: 'fix: one', state: 'merged' }] },
  { name: 'Better Auth', repo: 'better-auth/better-auth', logo: 'betterAuth', stars: 1, cv: 'two', prs: [{ number: 2, title: 'feat: two', state: 'merged', note: 'co-author' }] },
];

const home = () => wrap(<Descent openSource={repos} />);

describe('home', () => {
  test('six projects show large and the rest wait behind one button', async () => {
    const user = userEvent.setup();
    home();
    expect(screen.getByRole('link', { name: /ScholarHub/ })).toHaveAttribute('href', '/projects/scholarhub/'); // has a case study, so it opens that
    const more = screen.getByRole('button', { name: `All ${featuredProjects.length} projects` });
    expect(more).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('link', { name: /TTT Autos/ })).toBeNull();

    await user.click(more);
    expect(screen.getByRole('button', { name: 'Show fewer' })).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('link', { name: /TTT Autos/ })).toBeInTheDocument();
    const list = document.getElementById('more-projects');
    expect(list?.children).toHaveLength(featuredProjects.length - 6);
  });

  test('roles, papers and years link to their pages', () => {
    home();
    expect(screen.getByRole('link', { name: 'Everything at Ledgercross' })).toHaveAttribute('href', '/work/ledgercross/');
    expect(screen.getByRole('link', { name: /Deepchain Labs/ })).toHaveAttribute('href', '/work/deepchain-labs/');
    expect(screen.getByRole('link', { name: /^Decoding Research Trends/ })).toHaveAttribute('href', '/publications/decoding-research-trends/');
    const years = within(screen.getByRole('navigation', { name: 'Years' }));
    for (const link of years.getAllByRole('link')) expect(document.querySelector(link.getAttribute('href') ?? ''), `${link.textContent} goes nowhere`).not.toBeNull();
  });

  test('the cat tells one fact per click and stops on Escape', async () => {
    const user = userEvent.setup();
    home();
    await user.click(screen.getByRole('button', { name: 'Ask the cat for a fact about Siam' }));
    expect(screen.getByRole('status')).toHaveTextContent(/^meow\..*1 of/);
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('status')).toBeNull();
  });
});

describe('open source', () => {
  test('the first repo starts open and each trigger toggles its pull requests', async () => {
    const user = userEvent.setup();
    wrap(<OpenSource repos={repos} />);
    const t3 = screen.getByRole('button', { name: /^T3 Code: 1 star, 1 pull request, 1 merged/ });
    const ba = screen.getByRole('button', { name: /^Better Auth:/ });
    expect(t3).toHaveAttribute('aria-expanded', 'true');
    expect(ba).toHaveAttribute('aria-expanded', 'false');
    expect(screen.getByRole('link', { name: 'fix: one, merged pull request #1' })).toHaveAttribute('href', 'https://github.com/pingdotgg/t3code/pull/1');

    await user.click(ba);
    expect(ba).toHaveAttribute('aria-expanded', 'true');
    expect(await screen.findByRole('link', { name: 'feat: two (co-author), merged pull request #2' })).toBeInTheDocument();
  });
});

describe('tech stack', () => {
  test('a category filter narrows the chips', async () => {
    const user = userEvent.setup();
    wrap(<Stack />);
    const filter = screen.getByRole('radiogroup', { name: 'Filter skills' });
    expect(screen.getByText('Scikit-learn')).toBeInTheDocument();
    await user.click(within(filter).getByRole('radio', { name: 'Mobile' }));
    expect(screen.getByText('Android SDK')).toBeInTheDocument();
    expect(screen.queryByText('Scikit-learn')).not.toBeInTheDocument();
  });
});

describe('nav', () => {
  test('only the page itself is marked current; detail pages mark their parent as current', () => {
    const { rerender } = wrap(<Nav current="publications" />);
    expect(screen.getByRole('link', { name: 'Research' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('link', { name: 'Home' })).not.toHaveAttribute('aria-current');

    rerender(
      <LazyMotion features={domAnimation}>
        <Nav current="paper" />
      </LazyMotion>,
    );
    expect(screen.getByRole('link', { name: 'Research' })).toHaveAttribute('aria-current', 'true');
  });
});

describe('glide highlight', () => {
  test('follows keyboard focus between rows and hides when focus leaves', () => {
    render(
      <GlideList>
        <li>
          <a href="#a">A</a>
        </li>
        <li>
          <a href="#b">B</a>
        </li>
      </GlideList>,
    );
    const pill = document.querySelector<HTMLElement>('.glide');
    act(() => screen.getByRole('link', { name: 'B' }).focus());
    expect(pill?.style.opacity).toBe('1');
    act(() => screen.getByRole('link', { name: 'B' }).blur());
    expect(pill?.style.opacity).toBe('0');
  });
});

describe('helpers', () => {
  test('BibTeX from doi.org gets one field per line and every ampersand escaped', () => {
    const raw = ' @inproceedings{X_2026, title={A &amp;amp; B}, booktitle={C &amp; D}, year={2026} }';
    expect(formatBibtex(raw)).toBe('@inproceedings{X_2026,\n  title={A \\& B},\n  booktitle={C \\& D},\n  year={2026}\n}');
  });

  test('shortRange folds a shared year and says now for present roles', () => {
    expect(shortRange('Jun 2026–Present')).toBe('Jun 2026 – now');
    expect(shortRange('Apr 2026–May 2026')).toBe('Apr – May 2026');
    expect(shortRange('Aug 2025–May 2026')).toBe('Aug 2025 – May 2026');
  });
});

test('an agent can find and use every ui-sdk control on the page', async () => {
  const agent = createAgent();
  wrap(
    <>
      <OpenSource repos={repos} />
      <Stack />
    </>,
  );
  const entries = agent.snapshot().filter((e) => !e.offPage && e.component !== 'more');
  for (const e of entries) expect(e.label, `${e.component} ${e.ref} has no name`).toBeTruthy();
  const labels = entries.map((e) => e.label);
  for (const label of ['Filter skills', 'T3 Code: 1 star, 1 pull request, 1 merged', 'Better Auth: 1 star, 1 pull request, 1 merged']) {
    expect(labels, `${label} is missing`).toContain(label);
  }

  let result: Awaited<ReturnType<typeof agent.act>> | undefined;
  await act(async () => {
    result = await agent.act({
      steps: [
        { ref: 'Filter skills', action: 'setValue', args: ['Tools'] },
      ],
    });
  });
  expect(result?.ok, result?.error?.message).toBe(true);
  expect(screen.getByRole('radio', { name: 'Tools' })).toBeChecked();
});

describe('girls grid', () => {
  const ZERO = '0 hours spent talking to girls in the last year';
  const openGrid = async () => {
    const days = [
      { date: '2026-02-13', count: 12, level: 4 },
      { date: '2026-02-14', count: 0, level: 0 },
    ];
    vi.stubGlobal('fetch', async () => Response.json({ total: { lastYear: 12 }, contributions: days }));
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        constructor(private seen: (entries: { isIntersecting: boolean }[]) => void) {}
        observe() {
          this.seen([{ isIntersecting: true }]);
        }
        disconnect() {}
      },
    );
    wrap(<Activity />);
    const grid = await screen.findByRole('img', { name: ZERO });
    return { user: userEvent.setup(), grid, cells: [...grid.querySelectorAll('[data-i]')] };
  };
  afterEach(() => vi.unstubAllGlobals());

  test('every day is empty, has its own excuse and never mentions commits', async () => {
    const { user, grid, cells } = await openGrid();
    expect(new Set(cells.map((c) => c.getAttribute('fill'))).size).toBe(1);

    const tip = grid.closest('[role=group]')?.nextElementSibling;
    fireEvent.pointerOver(cells[0]);
    expect(tip).toHaveTextContent(/^Fri, Feb 13: ./);
    expect(tip).not.toHaveTextContent(/contribution|commit/i);
    fireEvent.pointerOver(cells[1]);
    expect(tip).toHaveTextContent('Sat, Feb 14: Valentine’s Day. Table for one, please.');

    await user.click(screen.getByRole('button', { name: 'Learn how we count hours' }));
    expect(screen.getByText(/code review don’t count/)).toBeInTheDocument();
  });

  test('a girl who clicks an old day can ask Siam out, and that day turns pink', async () => {
    const { user, cells } = await openGrid();
    fireEvent.click(cells[1]);
    expect(screen.getByRole('dialog', { name: /Valentine’s Day. You’re \d+ days late/ })).toBeInTheDocument();
    await user.type(screen.getByLabelText('Who’s asking?'), 'Nadia');
    await user.click(screen.getByRole('button', { name: 'Guess who I am' }));
    expect(screen.getByRole('status')).toHaveTextContent('Sniffing “Nadia”…');
    expect(await screen.findByText(/^You’re a/, {}, { timeout: 3000 })).toHaveTextContent(/^You’re a girl. 9\d% sure.$/);
    await user.click(screen.getByRole('button', { name: 'I’m a girl' }));

    const name = screen.getByLabelText('Author');
    expect(name).toHaveFocus();
    expect(screen.getByLabelText<HTMLInputElement>('Merge date').value).toMatch(/-02-14$/);
    expect(name).toHaveValue('Nadia');
    await user.clear(name);
    await user.type(name, '  ');
    expect(name).toBeInvalid();
    await user.clear(name);
    await user.type(name, 'Nadia & co');
    const cat = document.querySelector('[data-mood]');
    expect(cat).toHaveAttribute('data-mood', 'coffee');
    await user.selectOptions(screen.getByLabelText('Changes'), 'Fuchka');
    expect(cat).toHaveAttribute('data-mood', 'fuchka');
    await user.click(screen.getByRole('button', { name: 'Merge into my weekend' }));

    const mail = new URL(screen.getByRole<HTMLAnchorElement>('link', { name: 'Try again' }).href);
    expect(mail.protocol).toBe('mailto:');
    expect(cat).toHaveAttribute('data-mood', 'post');
    expect(mail.searchParams.get('subject')).toMatch(/^Fuchka on \w+, Feb 14\?$/);
    expect(mail.searchParams.get('body')).toContain('I’m Nadia & co.');
    expect(screen.getByText(/1 pending review/)).toBeInTheDocument();
    expect(cells[1].getAttribute('fill')).not.toBe(cells[0].getAttribute('fill'));
  });

  test('a boy never sees the form: he gets the cat, then a job as wingman', async () => {
    const { user, cells } = await openGrid();
    await user.click(screen.getByRole('button', { name: 'Help fix this' }));
    expect(screen.getByRole('dialog', { name: /^You can fix this graph. Fri, .+ is free.$/ })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'I’m a girl' })).toBeNull(); // no way past the cat without a name
    await user.type(screen.getByLabelText('Who’s asking?'), 'Rakib{Enter}');
    await user.click(await screen.findByRole('button', { name: 'I’m a boy' }, { timeout: 3000 }));
    expect(screen.getByRole('img', { name: /no boys allowed/ })).toBeInTheDocument();
    expect(screen.queryByLabelText('Author')).toBeNull();
    for (const _ of KNOCKS) await user.click(screen.getByRole('button', { name: /^Knock/ }));
    expect(screen.queryByRole('button', { name: /^Knock/ })).toBeNull();

    const wingman = screen.getByRole('button', { name: 'Send this to a girl' });
    expect(wingman).toHaveFocus();
    await user.click(wingman);
    expect(await screen.findByRole('button', { name: 'Copied. Go be brave' })).toBeInTheDocument();
    expect(await navigator.clipboard.readText()).toContain('https://ehsiam.me/#github');
    expect(screen.getByRole('link', { name: 'Or open a real pull request' })).toHaveAttribute('href', expect.stringContaining('github.com'));

    await user.click(screen.getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(cells[0].getAttribute('fill')).toBe(cells[1].getAttribute('fill'));
    // A quick reopen starts over and stays open.
    fireEvent.click(cells[0]);
    expect(screen.getByLabelText('Who’s asking?')).toHaveValue('');
  });

  test('a name it does not know gets questions, and two answers alike settle it', async () => {
    const { user, cells } = await openGrid();
    fireEvent.click(cells[0]);
    await user.type(screen.getByLabelText('Who’s asking?'), 'Xqzv');
    await user.click(screen.getByRole('button', { name: 'Guess who I am' }));
    await user.click(await screen.findByRole('button', { name: QUESTIONS[0].girl }, { timeout: 3000 }));
    await user.click(screen.getByRole('button', { name: QUESTIONS[1].boy }));
    await user.click(screen.getByRole('button', { name: QUESTIONS[2].boy }));
    expect(screen.getByText(/^You’re a/)).toHaveTextContent('You’re a boy.');

    expect(screen.getByText(VERDICTS.boy)).toBeInTheDocument();

    // It is only a guess: she can still say otherwise, if she promises.
    await user.click(screen.getByRole('button', { name: 'I’m a girl' }));
    expect(screen.queryByLabelText('Author')).toBeNull();
    await user.click(screen.getByRole('button', { name: 'I promise, I’m a girl' }));
    expect(screen.getByText('Algorithm fired for doubting you')).toBeInTheDocument();
  });
});
