import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, waitFor, within } from 'storybook/test';
import { RunsPage } from './RunsPage';
import { nothingWaits, oneWaits } from '../../../.storybook/fixtures/runs';
import { ENDED } from '@/lib/words';
import type { RunOutcome } from '@/lib/api/runs';
import { atRest, tipInRow } from 'ui/stories/play';
import { chipsOf, headsOf, loaded, RunsAtPlace } from '../../../.storybook/runsPage';

/** The runs page's Finished tab, and the tag that says the label its address filters by. Its In flight tab is `RunsPage.stories.tsx`'s. */
const meta: Meta<typeof RunsPage> = {
  title: 'Pages/RunsTabs',
  component: RunsPage,
  tags: ['network'],
  args: { at: {}, onMove: fn() },
  render: (args) => <RunsAtPlace {...args} />,
};
export default meta;

type Story = StoryObj<typeof RunsPage>;

/** Where each tab stands on the page: its left edge, its top and its size, in pixels. */
const tabsAt = (page: HTMLElement) =>
  within(page)
    .getAllByRole('tab')
    .map((tab) => {
      const { left, top, width, height } = tab.getBoundingClientRect();
      return [left, top, width, height].map(Math.round);
    });

/**
 * Finished open, its table by its columns; the rows' marks say their words in the kit's tooltip, each reached by the keyboard: the last
 * row's title, the longest, cut to its column, whole, how long ago it finished as the whole instant, and how it ended in a sentence. A
 * press on In flight and back moves neither tab.
 */
export const Finished: Story = {
  args: { at: { tab: 'finished' } },
  parameters: { msw: oneWaits },
  play: async ({ canvasElement, userEvent, args }) => {
    const page = await loaded(canvasElement);
    await expect(chipsOf(page)).toEqual(['Waiting on you: 1 yours', 'In flight: 3 quiet', 'Finished: 123 rest']);
    await expect(headsOf(page, 'Finished runs')).toEqual(['RUN', 'FINISHED', 'TIME', 'COST', 'OUTCOME']);
    await expect(page.querySelector('[data-section="in-flight"]')).toBeNull();
    const last = page.querySelector<HTMLElement>('[data-section="finished"] tr[data-run]:last-child')!;
    const title = last.querySelector('a[href^="/runs/"]')!;
    await expect(await tipInRow(userEvent, last, title), "a finished run's cut title whole").toHaveTextContent(title.textContent ?? '');
    await expect((await tipInRow(userEvent, last, last.querySelector('time')!)).textContent, 'the whole instant').toMatch(
      /\d{4}, \d{1,2}:\d{2}:\d{2} [AP]M$/,
    );
    const outcome = last.getAttribute('data-outcome') as RunOutcome;
    await expect(await tipInRow(userEvent, last, last.querySelector('[data-ended]')!), 'how it ended').toHaveTextContent(
      ENDED[outcome].title,
    );
    await expect(page.querySelectorAll('[data-ended][title], tr[data-run] time[title]')).toHaveLength(0);
    const before = tabsAt(page);
    await userEvent.click(within(page).getByRole('tab', { name: /in flight/i }));
    await expect(args.onMove).toHaveBeenLastCalledWith({ tab: undefined, older: undefined, l: undefined });
    await waitFor(() => expect(page.querySelector('[data-section="finished"]')).toBeNull());
    await expect(tabsAt(page), 'In flight open').toEqual(before);
    await userEvent.click(within(page).getByRole('tab', { name: /finished/i }));
    await waitFor(() => expect(page.querySelector('[data-section="in-flight"]')).toBeNull());
    await expect(tabsAt(page), 'Finished open again').toEqual(before);
    atRest();
  },
};

/** The page kept to a label: the tag says it at the right of the tabs, which stand where they stand without it. */
export const Labelled: Story = {
  args: { at: { l: 'team=core' } },
  parameters: { msw: nothingWaits },
  play: async ({ canvasElement }) => {
    const page = await loaded(canvasElement);
    const tag = page.querySelector<HTMLElement>('[data-labelled]')!;
    await expect(tag).toHaveTextContent('team=core');
    const tabs = within(page).getByRole('tablist').getBoundingClientRect();
    await expect(tag.getBoundingClientRect().left).toBeGreaterThan(tabs.right);
    await expect(Math.round(tag.getBoundingClientRect().right), "at the page's right edge").toBe(
      Math.round(page.getBoundingClientRect().right),
    );
  },
};

/**
 * The cross pressed: the address loses the label and its trail and keeps the tab, the tag goes, the tabs stay, and the focus is on the
 * open one.
 */
export const LabelCleared: Story = {
  args: { at: { tab: 'finished', older: 'f.a', l: 'team=core' } },
  parameters: { msw: nothingWaits },
  play: async ({ canvasElement, userEvent, args }) => {
    const before = tabsAt(await loaded(canvasElement));
    const cross = within(canvasElement).getByRole('button', { name: 'Clear the label filter' });
    cross.focus();
    await userEvent.keyboard('{Enter}');
    await expect(args.onMove).toHaveBeenCalledWith({ tab: 'finished', older: undefined, l: undefined });
    await waitFor(() => expect(canvasElement.querySelector('[data-labelled]')).toBeNull());
    const page = await loaded(canvasElement);
    await expect(within(page).getByRole('tab', { selected: true })).toHaveAccessibleName(/finished/i);
    await expect(tabsAt(page)).toEqual(before);
    await expect(chipsOf(page)).toEqual(['In flight: 3 quiet', 'Finished: 123 rest']);
    atRest();
  },
};

/**
 * Finished with a long label in a column of 360 pixels: the tabs on one line at the left edge, the tag whole under them, nothing past the
 * page.
 */
export const LabelledNarrow: Story = {
  args: { at: { tab: 'finished', l: 'team=core,initiative=runs-in-flight-and-finished' } },
  parameters: { msw: nothingWaits },
  render: (args) => <RunsAtPlace {...args} width={360} />,
  play: async ({ canvasElement }) => {
    const page = await loaded(canvasElement);
    const [first, second] = tabsAt(page);
    await expect(first?.[0]).toBe(Math.round(page.getBoundingClientRect().left));
    await expect(second?.[1], 'one line of tabs').toBe(first?.[1]);
    const tag = page.querySelector<HTMLElement>('[data-labelled]')!;
    await expect(tag.getBoundingClientRect().top).toBeGreaterThan(first[1] + first[3]);
    const { right } = page.getBoundingClientRect();
    const past = [...page.querySelectorAll('*')].filter(
      (part) => !part.parentElement?.closest('[data-table-box]') && part.getBoundingClientRect().right > right + 1,
    );
    await expect(past, 'nothing runs past the page').toEqual([]);
  },
};
