import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, waitFor, within } from 'storybook/test';
import { RunsLoading, RunsPage } from './RunsPage';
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
import { NOW_WORDS } from '@/lib/words';
import { atRest, tipInRow } from 'ui/stories/play';
import { chipsOf, headsOf, loaded, RunsAtPlace } from '../../../.storybook/runsPage';
import { saysReading } from '../../../.storybook/unread';

/**
 * The runs page's body on its In flight tab, its two reads answered by MSW from typed fixtures (`.storybook/fixtures/runs.ts`): the
 * pattern a page's stories copy. Its args are what the page reads of its address and what it calls when a press moves it. Its Finished
 * tab and its label are `RunsPageTabs.stories.tsx`'s.
 */
const meta: Meta<typeof RunsPage> = {
  title: 'Pages/Runs',
  component: RunsPage,
  args: { at: {}, onMove: fn() },
  render: (args) => <RunsAtPlace {...args} />,
};
export default meta;

type Story = StoryObj<typeof RunsPage>;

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
 * That a row in flight says its id whole, behind its last four characters, in the kit's tooltip, reached by the keyboard.
 * @param page The page.
 * @param user The user the play function is handed.
 */
const idSays = async (page: HTMLElement, user: Parameters<typeof tipInRow>[0]) => {
  const flying = page.querySelector<HTMLElement>(`[data-section="in-flight"] [data-run="${TARGET_RUNS.lgll.metadata.name}"]`)!;
  await expect(await tipInRow(user, flying, flying.querySelector('[data-run-id]')!), 'the whole id').toHaveTextContent(
    TARGET_RUNS.lgll.metadata.name,
  );
  await expect(page.querySelectorAll('[data-run-id][title]')).toHaveLength(0);
  atRest();
};

/**
 * Nothing waits on you: no waiting section, the two tabs first on the page, In flight open; three runs in flight, lgll being checked and
 * two waiting on it, each naming lgll, which counts them in its fan; and a row's id says itself whole in the kit's tooltip.
 */
export const NothingWaits: Story = {
  tags: ['network'],
  args: { at: {} },
  parameters: { msw: nothingWaits },
  play: async ({ canvasElement, userEvent }) => {
    const page = await loaded(canvasElement);
    await expect(chipsOf(page)).toEqual(['In flight: 3 rest', 'Finished: 123 quiet']);
    await expect(page.querySelector('[data-section="waiting"]')).toBeNull();
    const tabs = within(page).getByRole('tablist', { name: 'Runs' });
    await expect(tabs.getBoundingClientRect().top, 'the tabs are the first thing on the page').toBe(page.getBoundingClientRect().top);
    await expect(page.querySelector('[data-section="finished"]'), 'the closed tab draws no table').toBeNull();
    await waitFor(() => expect(tonesOf(page, 'in-flight')).toEqual({ lgll: 'alive', '649a': 'waits', '5zt1': 'waits' }));
    await expect(headsOf(page, 'Runs in flight')).toEqual(['RUN', 'NOW']);
    const lgll = page.querySelector<HTMLElement>(`[data-run="${TARGET_RUNS.lgll.metadata.name}"]`)!;
    await expect(within(lgll).getByRole('link', { name: 'area=api' })).toHaveTextContent('api');
    await expect(within(lgll).getByText('quick')).toBeVisible();
    await lgllWaits(page, ['649a', '5zt1']);
    await idSays(page, userEvent);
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
    await expect(chipsOf(page)).toEqual(['Waiting on you: 1 yours', 'In flight: 3 rest', 'Finished: 123 quiet']);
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

/**
 * What every width of the joining runs shows: two last under In flight, counted there, each with its parts' count, one naming the part
 * that waits.
 */
const joiningSays: Story['play'] = async ({ canvasElement }) => {
  const page = await loaded(canvasElement);
  await waitFor(() => expect(chipsOf(page)).toEqual(['Waiting on you: 1 yours', 'In flight: 3 rest', 'Finished: 123 quiet']));
  const section = page.querySelector<HTMLElement>('[data-section="in-flight"]')!;
  await expect([...section.querySelectorAll('tr[data-run]')].map((row) => row.getAttribute('data-run'))).toEqual([
    TARGET_RUNS.lgll.metadata.name,
    'book-the-harbour-b7k2',
    'book-the-river-q4m9',
  ]);
  await expect(within(section).getAllByText(/3 of 5 done/)).toHaveLength(2);
  await expect(within(section).getByRole('link', { name: 'chapter-4' })).toHaveAttribute('href', '/runs/chapter-4-r4');
  const cards = [...page.querySelectorAll('[data-section="waiting"] article[data-run]')];
  await expect(cards.map((card) => card.getAttribute('data-run'))).toEqual(['chapter-4-r4']);
  await expect(page.scrollWidth).toBeLessThanOrEqual(page.clientWidth + 1);
};

/** Two runs open on their parts, under the one in flight and apart from what waits on the person, which is the part alone. */
export const Joining: Story = {
  tags: ['network'],
  parameters: { msw: joining },
  play: joiningSays,
};

/** The same in a column of 360 pixels: each row is one cell, its count and its part under its title. */
export const JoiningNarrow: Story = {
  tags: ['network'],
  parameters: { msw: joining },
  render: (args) => <RunsAtPlace {...args} width={360} />,
  play: joiningSays,
};

/** No run at all: no waiting section, both tabs at zero, the open one still light grey, saying it holds nothing. */
export const NoRuns: Story = {
  tags: ['network'],
  args: { at: {} },
  parameters: { msw: noRuns },
  play: async ({ canvasElement, userEvent }) => {
    const page = await loaded(canvasElement);
    await expect(page.querySelector('[data-section="waiting"]')).toBeNull();
    await expect(chipsOf(page)).toEqual(['In flight: 0 rest', 'Finished: 0 quiet']);
    await expect(within(page).getByText('Nothing is in flight.')).toBeVisible();
    await userEvent.click(within(page).getByRole('tab', { name: /finished/i }));
    await waitFor(() => expect(within(page).getByText('No run has finished yet.')).toBeVisible());
    await expect(chipsOf(page)).toEqual(['In flight: 0 quiet', 'Finished: 0 rest']);
    await userEvent.click(within(page).getByRole('tab', { name: /in flight/i }));
    await waitFor(() => expect(page.querySelector('[data-section="finished"]')).toBeNull());
    atRest();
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

/** The page while its two reads are out, as its route draws it: the shape of its two tabs over the rows of the open one. */
export const Loading: Story = {
  render: () => <RunsLoading />,
  play: saysReading('Loading the runs…'),
};
