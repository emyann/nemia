import { Component, Suspense, type ReactNode } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, waitFor, within } from 'storybook/test';
import { RunsFailed, RunsLoading, RunsPage } from './RunsPage';
import {
  everyState,
  joining,
  noRuns,
  nothingWaits,
  oneWaits,
  REFUSED_WORDS,
  refused,
  TARGET_RUNS,
} from '../../../.storybook/fixtures/runs';
import { ENDED, NOW_WORDS } from '@/lib/words';
import type { RunOutcome } from '@/lib/api/runs';
import { atRest, tipInRow } from '../../../.storybook/play';
import { saysReading } from '../../../.storybook/unread';

/** What holds the page as its route does: the loading page while its reads are out, the failed page when one is refused. */
class Routed extends Component<{ children: ReactNode }, { error: unknown }> {
  override state = { error: null as unknown };

  static getDerivedStateFromError(error: unknown) {
    return { error };
  }

  override render() {
    if (this.state.error !== null) return <RunsFailed error={this.state.error} />;
    return <Suspense fallback={<RunsLoading />}>{this.props.children}</Suspense>;
  }
}

/**
 * The runs page's body, its two reads answered by MSW from typed fixtures (`.storybook/fixtures/runs.ts`): the pattern a page's stories
 * copy. Its args are what the page reads of its address and what it calls when a label is chosen.
 */
const meta: Meta<typeof RunsPage> = {
  title: 'Pages/Runs',
  component: RunsPage,
  args: { at: {}, onLabel: fn() },
  render: (args) => (
    <Routed>
      <RunsPage {...args} />
    </Routed>
  ),
};
export default meta;

type Story = StoryObj<typeof RunsPage>;

/** The page drawn in `canvas` once its reads are in. */
const loaded = async (canvas: HTMLElement) => {
  await waitFor(() => expect(canvas.querySelector('[data-runs-page="loaded"]')).not.toBeNull(), { timeout: 5000 });
  return canvas.querySelector<HTMLElement>('[data-runs-page="loaded"]')!;
};

/** Each section's count chip: its count and its tone. */
const chipsOf = (page: HTMLElement) =>
  Object.fromEntries(
    [...page.querySelectorAll('[data-section]')].map((section) => {
      const chip = section.querySelector('[data-count-chip]')!;
      return [section.getAttribute('data-section'), `${chip.getAttribute('data-count-chip')} ${chip.getAttribute('data-count-tone')}`];
    }),
  );

/** The tone each row or card draws in, in the section `name`, by the run's id's last four characters. */
const tonesOf = (page: HTMLElement, name: string) =>
  Object.fromEntries(
    [...page.querySelectorAll(`[data-section="${name}"] [data-run]`)].map((run) => [
      run.getAttribute('data-run')!.slice(-4),
      (run.hasAttribute('data-now') ? run : run.querySelector('[data-now]'))?.getAttribute('data-now'),
    ]),
  );

/**
 * That lgll's row counts the two runs that wait on it in its fan, and that each of `ends` says it waits on lgll, lgll a link.
 * @param page The page.
 * @param ends The rows that wait on lgll, by their id's last four characters.
 */
const lgllWaits = async (page: HTMLElement, ends: Array<keyof typeof TARGET_RUNS>) => {
  const row = (end: keyof typeof TARGET_RUNS) =>
    page.querySelector<HTMLElement>(`[data-section="in-flight"] [data-run="${TARGET_RUNS[end].metadata.name}"]`)!;
  await expect(within(row('lgll')).getByRole('img', { name: NOW_WORDS.waitedBy(2) })).toHaveTextContent('2');
  for (const end of ends) {
    await expect(within(row(end)).getByRole('link', { name: /^lgll: / })).toHaveAttribute(
      'href',
      `/runs/${TARGET_RUNS.lgll.metadata.name}`,
    );
    await expect(row(end).querySelector('[data-now-words]')).toHaveTextContent(`${NOW_WORDS.waitsOn} lgll`);
  }
};

/**
 * That the rows' marks say their words in the kit's tooltip, each reached by the keyboard, the arrows walking its row: the last
 * finished row's title, the longest, cut to its column, whole, how long ago it finished as the whole instant, and how it ended in a
 * sentence; a row in flight's id whole behind its last four characters.
 * @param page The page.
 * @param user The user the play function is handed.
 */
const tipsSay = async (page: HTMLElement, user: Parameters<typeof tipInRow>[0]) => {
  const finished = page.querySelector<HTMLElement>('[data-section="finished"] tr[data-run]:last-child')!;
  const title = finished.querySelector('a[href^="/runs/"]')!;
  await expect(await tipInRow(user, finished, title), "a finished run's cut title whole").toHaveTextContent(title.textContent ?? '');
  await expect((await tipInRow(user, finished, finished.querySelector('time')!)).textContent, 'the whole instant').toMatch(
    /\d{4}, \d{1,2}:\d{2}:\d{2} [AP]M$/,
  );
  const outcome = finished.getAttribute('data-outcome') as RunOutcome;
  await expect(await tipInRow(user, finished, finished.querySelector('[data-ended]')!), 'how it ended').toHaveTextContent(
    ENDED[outcome].title,
  );
  const flying = page.querySelector<HTMLElement>(`[data-section="in-flight"] [data-run="${TARGET_RUNS.lgll.metadata.name}"]`)!;
  await expect(await tipInRow(user, flying, flying.querySelector('[data-run-id]')!), 'the whole id').toHaveTextContent(
    TARGET_RUNS.lgll.metadata.name,
  );
  await expect(page.querySelectorAll('[data-run-id][title], [data-ended][title], tr[data-run] time[title]')).toHaveLength(0);
  atRest();
};

/** The headings of the table named `label`. */
const headsOf = (page: HTMLElement, label: string) =>
  [...page.querySelectorAll(`[aria-label="${label}"] [role="columnheader"]`)].map((head) => head.textContent?.trim().toUpperCase());

/**
 * Nothing waits on you: the waiting part one line, its chip quiet; three runs in flight, lgll being checked and two waiting on
 * it, each naming lgll, which counts them in its fan; and a page of the finished runs, each table by its columns; and
 * the rows' marks each say their words in the kit's tooltip.
 */
export const NothingWaits: Story = {
  tags: ['network'],
  args: { at: {} },
  parameters: { msw: nothingWaits },
  play: async ({ canvasElement, userEvent }) => {
    const page = await loaded(canvasElement);
    await expect(chipsOf(page)).toEqual({ waiting: '0 quiet', 'in-flight': '3 alive', finished: '123 rest' });
    const waiting = within(page.querySelector<HTMLElement>('[data-section="waiting"]')!);
    await expect(waiting.getByText('Nothing waits on you.')).toBeVisible();
    await expect(waiting.getByRole('button', { name: 'All factories ›' })).toHaveAttribute('aria-expanded', 'false');
    await waitFor(() => expect(tonesOf(page, 'in-flight')).toEqual({ lgll: 'alive', '649a': 'waits', '5zt1': 'waits' }));
    await expect(headsOf(page, 'Runs in flight')).toEqual(['RUN', 'NOW']);
    await expect(headsOf(page, 'Finished runs')).toEqual(['RUN', 'FINISHED', 'CLOCK', 'COST', 'OUTCOME']);
    const lgll = page.querySelector<HTMLElement>(`[data-run="${TARGET_RUNS.lgll.metadata.name}"]`)!;
    await expect(within(lgll).getByRole('link', { name: 'area=api' })).toHaveTextContent('api');
    await expect(within(lgll).getByText('quick')).toBeVisible();
    await lgllWaits(page, ['649a', '5zt1']);
    await tipsSay(page, userEvent);
  },
};

/** One run waits on you, its land failed its check: its card, with one button, which opens the run; the rest as when nothing waits. */
export const OneWaitsOnYou: Story = {
  tags: ['network'],
  args: { at: {} },
  parameters: { msw: oneWaits },
  play: async ({ canvasElement }) => {
    const page = await loaded(canvasElement);
    await waitFor(() => expect(within(page).getByText(TARGET_RUNS.vqvd.spec.brief)).toBeVisible());
    await expect(page.querySelector('[data-section="waiting"] [data-nothing]')).toBeNull();
    await expect(chipsOf(page)).toEqual({ waiting: '1 yours', 'in-flight': '3 alive', finished: '123 rest' });
    const card = page.querySelector<HTMLElement>('[data-section="waiting"] article[data-run]')!;
    await expect(card.getAttribute('data-tone')).toBe('yours');
    const [open] = [...card.querySelectorAll('[data-cut-button]')];
    await expect(card.querySelectorAll('[data-cut-button]').length).toBe(1);
    await expect(open).toHaveTextContent('Open the run');
    await expect(open?.closest('a') ?? open).toHaveAttribute('href', `/runs/${TARGET_RUNS.vqvd.metadata.name}`);
    await lgllWaits(page, ['649a', '5zt1']);
  },
};

/**
 * A row in each state in flight — at work, at work past its step's cap, being checked, waiting on a run, waiting for a run
 * slot, held — the run being checked counting both in its fan; and a card of each kind of wait on you:
 * one that asks questions, which holds Answer, one whose check failed, which holds Open the run alone.
 */
export const EveryState: Story = {
  tags: ['network'],
  args: { at: {} },
  parameters: { msw: everyState },
  play: async ({ canvasElement }) => {
    const page = await loaded(canvasElement);
    await expect(tonesOf(page, 'in-flight')).toEqual({
      '1sw7': 'alive',
      wov8: 'alive',
      lgll: 'alive',
      '649a': 'waits',
      '5zt1': 'waits',
      k2rq: 'waits',
      c7un: 'waits',
    });
    await expect(tonesOf(page, 'waiting')).toEqual({ '72wy': 'yours', vqvd: 'yours' });
    const row = (end: keyof typeof TARGET_RUNS) =>
      within(page.querySelector<HTMLElement>(`[data-section="in-flight"] [data-run="${TARGET_RUNS[end].metadata.name}"]`)!);
    await expect(row('wov8').getByText('over its $6')).toBeVisible();
    await expect(row('1sw7').getByText('2/3'), 'its graph counts the round').toBeVisible();
    await expect(row('1sw7').getByRole('img', { name: 'a run waits on it' })).toHaveTextContent('1');
    await expect(row('649a').getByRole('link', { name: /^lgll: / })).toBeVisible();
    await lgllWaits(page, ['5zt1']);
    const buttons = (end: keyof typeof TARGET_RUNS) =>
      [...page.querySelectorAll(`[data-section="waiting"] [data-run="${TARGET_RUNS[end].metadata.name}"] [data-cut-button]`)].map(
        (button) => button.getAttribute('aria-label') ?? button.textContent,
      );
    await expect(buttons('72wy'), 'the run whose design signed off blocked holds Answer').toEqual(['Answer design', 'Open the run']);
    await expect(buttons('vqvd'), 'vqvd, with nothing to answer from its card, holds Open the run alone').toEqual(['Open the run']);
  },
};

/** What every width of the joining runs shows: two under Joining, each with its count, one naming the part that waits. */
const joiningSays: Story['play'] = async ({ canvasElement }) => {
  const page = await loaded(canvasElement);
  await waitFor(() =>
    expect(chipsOf(page)).toEqual({ waiting: '1 yours', 'in-flight': '1 alive', joining: '2 rest', finished: '123 rest' }),
  );
  const section = page.querySelector<HTMLElement>('[data-section="joining"]')!;
  await expect(section.querySelector('[data-count-chip]')).toHaveTextContent(/joining/i);
  await expect(within(section).getAllByText(/3 of 5 done/)).toHaveLength(2);
  await expect(within(section).getByRole('link', { name: 'chapter-4' })).toHaveAttribute('href', '/runs/chapter-4-r4');
  const cards = [...page.querySelectorAll('[data-section="waiting"] article[data-run]')];
  await expect(cards.map((card) => card.getAttribute('data-run'))).toEqual(['chapter-4-r4']);
  await expect(page.scrollWidth).toBeLessThanOrEqual(page.clientWidth + 1);
};

/** Two runs open on their parts, apart from the one in flight and from what waits on the person, which is the part alone. */
export const Joining: Story = {
  tags: ['network'],
  parameters: { msw: joining },
  play: joiningSays,
};

/** The same in a column of 360 pixels: each row is one cell, its count and its part under its title. */
export const JoiningNarrow: Story = {
  tags: ['network'],
  parameters: { msw: joining },
  render: (args) => (
    <div className="@container/page" style={{ width: 360, maxWidth: '100%' }}>
      <Routed>
        <RunsPage {...args} />
      </Routed>
    </div>
  ),
  play: joiningSays,
};

/** No run at all: each section says it holds nothing. */
export const NoRuns: Story = {
  tags: ['network'],
  args: { at: {} },
  parameters: { msw: noRuns },
  play: async ({ canvasElement }) => {
    const page = within(canvasElement);
    await waitFor(() => expect(page.getByText('Nothing waits on you.')).toBeVisible());
    await expect(page.getByText('Nothing is in flight.')).toBeVisible();
    await expect(page.getByText('No run has finished yet.')).toBeVisible();
  },
};

/** The api refuses the page's reads: the page says it could not load them, with the api's words as they came. */
export const ReadRefused: Story = {
  tags: ['network'],
  args: { at: {} },
  parameters: { msw: refused },
  play: async ({ canvasElement }) => {
    const page = within(canvasElement);
    await waitFor(() => expect(page.getByRole('alert')).toBeVisible());
    await expect(page.getByText(REFUSED_WORDS)).toBeVisible();
  },
};

/** The page while its two reads are out, as its route draws it: the shape of its three parts, beside the page drawn above. */
export const Loading: Story = {
  render: () => <RunsLoading />,
  play: saysReading('Loading the runs…'),
};
