import { useState, type ReactNode } from 'react';
import { QueryClientProvider } from '@tanstack/react-query';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, waitFor, within } from 'storybook/test';
import { Button } from '@/components/ui/ds';
import { factoriesQuery } from '@/lib/api/factories';
import type { InboxEntry } from '@/lib/api/inbox';
import { FACTORY, factoryView, queuedCard, seeded, unstartedCard } from '../../../.storybook/fixtures/proposals';
import { CARD_LEAST, InboxCard, InboxList, LabelFilter, type CardSize } from './InboxCard';

/**
 * What it holds, under a page that filters by a label, as the Inbox page is: each label pressed is said, `key=value`, in a hidden output
 * a play reads.
 */
function Filtering({ children }: { children: ReactNode }) {
  const [pressed, setPressed] = useState<readonly string[]>([]);
  return (
    <LabelFilter.Provider value={(key, value) => setPressed((before) => [...before, `${key}=${value}`])}>
      {children}
      <output hidden data-filtered>
        {pressed.join(' ')}
      </output>
    </LabelFilter.Provider>
  );
}

/** A card drawn in `size`, over a store that holds the factory `nemia`, `width` wide, on a page that filters by a label. */
const drawn = (entry: InboxEntry, size: CardSize | undefined, width: number | string = 340) => (
  <QueryClientProvider client={seeded([[factoriesQuery.queryKey, [factoryView(FACTORY)]]])}>
    <Filtering>
      <div style={{ width }}>
        <InboxCard entry={entry} size={size} />
      </div>
    </Filtering>
  </QueryClientProvider>
);

/** The list of `entries`, whose last card goes on a press of a button no one sees: the look's browser tests press it. */
function Losing({ entries }: { entries: readonly InboxEntry[] }) {
  const [shown, setShown] = useState(entries);
  return (
    <>
      <InboxList entries={shown} />
      <Button variant="outlined" className="hidden" data-lose-card onPress={() => setShown((before) => before.slice(0, -1))}>
        Lose one
      </Button>
    </>
  );
}

/** The cards `entries` as the list, in a page column of its own (`@container/page`) `width` wide, over the same store and page. */
const listed = (entries: readonly InboxEntry[], width: number) => (
  <QueryClientProvider client={seeded([[factoriesQuery.queryKey, [factoryView(FACTORY)]]])}>
    <Filtering>
      <div className="@container/page" style={{ width }}>
        <Losing entries={entries} />
      </div>
    </Filtering>
  </QueryClientProvider>
);

/** What a play does as a person: press, type, move the pointer off. */
type Person = {
  click: (el: Element) => Promise<void>;
  keyboard: (keys: string) => Promise<void>;
  unhover: (el: Element) => Promise<void>;
};

/**
 * Refuses unless the label `area: board` in `card` is a link named for its filter, its `key: value` on hover, and pressing it by the
 * pointer and by Enter filters by it each time and opens no card. It leaves the label as it found it: no pointer and no focus on it.
 * @param canvas The story's canvas, which holds the output the presses are said in.
 * @param card The card or the row the label is pressed in.
 * @param person The play's `userEvent`.
 */
async function filtersByLabel(canvas: HTMLElement, card: HTMLElement, person: Person) {
  const label = within(card).getByRole('link', { name: 'Filter by area: board' });
  await expect(label).toHaveTextContent('board');
  await expect(label.closest('[title]')).toHaveAttribute('title', 'area: board');
  await person.click(label);
  await waitFor(() => expect(canvas.querySelector('[data-filtered]')).toHaveTextContent('area=board'));
  label.focus();
  await person.keyboard('{Enter}');
  await waitFor(() => expect(canvas.querySelector('[data-filtered]')).toHaveTextContent('area=board area=board'));
  await expect(canvas.querySelector('[data-story-ground]')).toHaveAttribute('data-moves', '0');
  label.blur();
  await person.unhover(label);
}

/** A card whose run has been started: its state, phase and the run it was started as. */
const started = (state: InboxEntry['state'], phase: InboxEntry['phase']) => ({
  ...unstartedCard('ship-it', FACTORY),
  title: 'Ship it: the first slice',
  workflow: 'quick',
  startedAs: ['ship-it-k2rq'],
  state,
  phase,
  labels: { area: 'board', work: 'feature' },
});

/**
 * A card of the Inbox, one story a state: filed with its one Start, queued behind a chain, at work, waiting on its person, done,
 * refused, stuck behind a card only a person can release, filed without the labels its factory requires, in the compact size of a
 * chain, and as the list, wide and narrow. The frame takes a colour only for a card at work, waiting, refused or stuck.
 */
const meta: Meta<typeof InboxCard> = { title: 'Store/InboxCard', component: InboxCard, tags: ['network'] };
export default meta;

type Story = StoryObj<typeof InboxCard>;

/**
 * A card filed and not started: its tag says nothing, its labels show their values, each a link that filters the page by it without
 * opening the card, and its one filled-out press is Start.
 */
export const Filed: Story = {
  args: { entry: { ...unstartedCard('decode-the-reads', FACTORY), title: 'Decode the reads', labels: { area: 'board', work: 'feature' } } },
  render: (args) => drawn(args.entry, args.size),
  play: async ({ canvasElement, userEvent }) => {
    const card = within(canvasElement).getByRole('article', { name: 'Card decode-the-reads' });
    await expect(within(card).getByRole('button', { name: 'Start' })).toBeVisible();
    await expect(within(card).getByRole('button', { name: 'More actions on decode-the-reads' })).toBeVisible();
    await expect(within(card).getByRole('link', { name: 'Filter by work: feature' })).toBeVisible();
    await filtersByLabel(canvasElement, card, userEvent);
  },
};

/** The two label keys the factory requires that a card lacks: `team`, which takes two values, and `area`, which names none. */
const LACKING = [
  { key: 'team', takes: ['core', 'web'] },
  { key: 'area', takes: [] },
];

/**
 * A card filed without the label keys its factory requires: a quiet tag under its labels names them, and its hover the values its
 * factory takes. Nothing is refused: its Start stands as on any card filed.
 */
export const LabelsMissing: Story = {
  args: {
    entry: {
      ...unstartedCard('decode-the-reads', FACTORY),
      title: 'Decode the reads',
      labels: { work: 'feature' },
      labelsMissing: LACKING,
    },
  },
  render: (args) => drawn(args.entry, args.size),
  play: async ({ canvasElement }) => {
    const card = within(canvasElement).getByRole('article', { name: 'Card decode-the-reads' });
    const tag = card.querySelector('[data-card-labels-missing="team area"]');
    await expect(tag).toHaveTextContent('team, area');
    await expect(tag?.getAttribute('title')).toContain('team (core, web), area');
    await expect(card.querySelector('[data-card-state]')).toBeNull();
    await expect(within(card).getByRole('button', { name: 'Start' })).toBeEnabled();
  },
};

/** A card queued behind cards not done: blocked, with what it waits on said in a line; no Start, the menu takes the start back. */
export const Blocked: Story = {
  args: {
    entry: {
      ...queuedCard('second-slice', FACTORY, 1),
      title: 'The second slice',
      phase: 'blocked',
      chained: true,
      waits: [{ card: 'first-slice', kind: 'waiting', state: 'filed', stalled: false }],
    },
  },
  render: (args) => drawn(args.entry, args.size),
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-card-state="blocked"]')).not.toBeNull();
    await expect(canvasElement.querySelector('[data-card-waits]')).toHaveTextContent('Runs once the cards before it are done.');
    await expect(within(canvasElement).queryByRole('button', { name: 'Start' })).toBeNull();
  },
};

/** A card whose run is at work: its frame in the colour of a session at work, and Open run. */
export const Working: Story = {
  args: { entry: started('running', 'working') },
  render: (args) => drawn(args.entry, args.size),
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-cut-frame]')).toHaveAttribute('data-cut-frame', 'alive');
    await expect(within(canvasElement).getByRole('link', { name: 'Open run' })).toBeVisible();
  },
};

/** A card whose run waits on its person: the frame in the colour of what is yours, and the tag filled. */
export const Waiting: Story = {
  args: { entry: started('waiting', 'waiting') },
  render: (args) => drawn(args.entry, args.size),
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-cut-frame]')).toHaveAttribute('data-cut-frame', 'yours');
  },
};

/** A card whose run is done: no colour on its frame. */
export const Done: Story = {
  args: { entry: started('succeeded', 'done') },
  render: (args) => drawn(args.entry, args.size),
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-cut-frame]')).toHaveAttribute('data-cut-frame', 'none');
  },
};

/** A card whose start was refused: the frame in the failure's colour, the tick's try said, and Edit in place of Start. */
export const Refused: Story = {
  args: {
    entry: {
      ...queuedCard('route-the-idea', FACTORY, 1),
      state: 'refused',
      workflow: 'gone',
      tried: { at: '2026-11-19T00:00:00.000Z', repo: '/work/nemia', why: 'no workflow gone.', refused: true },
    },
  },
  render: (args) => drawn(args.entry, args.size),
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-cut-frame]')).toHaveAttribute('data-cut-frame', 'failure');
    await expect(within(canvasElement).getByRole('link', { name: 'Edit' })).toBeVisible();
  },
};

/** A card that waits on one only a person can release: stuck, and Edit, which opens what it runs after. */
export const Stuck: Story = {
  args: { entry: { ...unstartedCard('third-slice', FACTORY), waits: [{ card: 'no-such-slice', kind: 'missing', stalled: true }] } },
  render: (args) => drawn(args.entry, args.size),
  play: async ({ canvasElement, userEvent }) => {
    await expect(canvasElement.querySelector('[data-card-state="stuck"]')).not.toBeNull();
    await userEvent.click(within(canvasElement).getByRole('button', { name: 'Edit' }));
    await waitFor(() => expect(within(document.body).getByRole('dialog', { name: 'Run third-slice after' })).toBeVisible());
    await userEvent.click(within(document.body).getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(within(document.body).queryByRole('dialog')).toBeNull());
  },
};

/** The compact size, in a chain: no labels, no line of what it waits on, its name short. */
export const Compact: Story = {
  args: { entry: { ...unstartedCard('decode-the-reads', FACTORY), labels: { area: 'board' }, chained: true }, size: 'compact' },
  render: (args) => drawn(args.entry, args.size),
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-card-labels]')).toBeNull();
  },
};

/**
 * A card whose run waits for its parts while one of them waits on the person: the card reads as waiting on them, and names the part,
 * linked to its run.
 */
export const APartWaitsOnYou: Story = {
  args: {
    entry: {
      ...started('waiting', 'waiting'),
      asks: [{ run: 'chapter-4-r4', part: 'chapter-4' }],
    },
  },
  render: (args) => drawn(args.entry, args.size),
  play: async ({ canvasElement }) => {
    const line = canvasElement.querySelector<HTMLElement>('[data-card-asks="chapter-4-r4"]')!;
    await expect(line.textContent).toBe('chapter-4waits on you');
    await expect(within(line).getByRole('link', { name: 'chapter-4' })).toHaveAttribute('href', '/runs/chapter-4-r4');
  },
};

/** The list's rows, one of each kind: at work with its tag, filed and not started, one that reads a run, one with a long title. */
const ROWS: readonly InboxEntry[] = [
  started('running', 'working'),
  { ...unstartedCard('decode-the-reads', FACTORY), title: 'Decode the reads', labels: { area: 'board', work: 'feature' } },
  { ...unstartedCard('read-the-run', FACTORY), title: 'Read the run before it', from: ['ship-it-k2rq'] },
  {
    ...unstartedCard('tools-touched-runs-at-most-h-a599', FACTORY),
    title: 'Touched runs at most half of a workspace, and names each file it refuses where it refuses one of them',
  },
];

/** The left edge of what each cell of the list's rows draws, column by column, to the pixel; an empty or hidden cell is left out. */
const edgesOf = (root: HTMLElement) => {
  const rows = [...root.querySelectorAll('tbody tr')];
  const columns = rows[0]?.children.length ?? 0;
  return Array.from({ length: columns }, (_, column) =>
    rows.flatMap((row) => {
      const drawn = row.children[column]?.firstElementChild;
      return drawn && drawn.getClientRects().length > 0 ? [Math.round(drawn.getBoundingClientRect().left)] : [];
    }),
  );
};

/** What each row's Card cell draws past the State column's left edge: its tag and the row's card, for each part that runs over. */
const pastCardOf = (root: HTMLElement) =>
  [...root.querySelectorAll('tbody tr')].flatMap((row) => {
    const state = row.querySelector('[data-card-tag]');
    const card = row.querySelector('[data-card-cell]');
    if (state === null || card === null) return [`${row.getAttribute('data-card')}: no Card or State cell`];
    const edge = state.getBoundingClientRect().left + 0.5;
    return [...card.querySelectorAll('*')]
      .filter((part) => part.getClientRects().length > 0 && part.getBoundingClientRect().right > edge)
      .map((part) => `${row.getAttribute('data-card')}: ${part.tagName}`);
  });

/**
 * The cards as the list, wide: one header row of five columns, and every column's content standing at one x down the rows, whatever the
 * tag, the time or the button says. A row's label pressed filters by it and opens nothing; a row lights under the pointer, and a press on
 * it opens the card's page.
 */
export const List: Story = {
  args: { entry: started('running', 'working') },
  render: () => listed(ROWS, 1040),
  play: async ({ canvasElement, userEvent }) => {
    const table = within(canvasElement).getByRole('grid', { name: 'Cards' });
    await expect(
      within(table)
        .getAllByRole('columnheader')
        .map((head) => head.textContent),
    ).toEqual(['Card', 'State', 'Factory / workflow', 'Filed', 'Actions']);
    const edges = edgesOf(table);
    await expect(edges.map((column) => column.length)).toEqual([4, 1, 4, 4, 4]);
    await expect(edges.map((column) => new Set(column).size)).toEqual([1, 1, 1, 1, 1]);
    await expect(pastCardOf(table)).toEqual([]);
    const row = table.querySelector<HTMLElement>('tr[data-card="decode-the-reads"]');
    if (row === null) throw new Error('the row of decode-the-reads is not drawn');
    await filtersByLabel(canvasElement, row, userEvent);
    await userEvent.hover(row);
    await waitFor(() => expect(row).toHaveAttribute('data-hovered'));
    const filed = row.querySelector<HTMLElement>('[data-card-filed]');
    if (filed === null) throw new Error('the Filed cell of decode-the-reads is not drawn');
    await userEvent.click(filed);
    const ground = canvasElement.querySelector('[data-story-ground]');
    await waitFor(() => expect(ground?.getAttribute('data-at')).toBe('/inbox/decode-the-reads'));
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    await userEvent.unhover(row);
    await waitFor(() => expect(row).not.toHaveAttribute('data-hovered'));
  },
};

/** The list, wide, with a row filed without the label keys its factory requires: the tag that names them stands under its labels. */
export const ListLabelsMissing: Story = {
  args: { entry: started('running', 'working') },
  render: () =>
    listed(
      [
        started('running', 'working'),
        { ...unstartedCard('decode-the-reads', FACTORY), title: 'Decode the reads', labels: { work: 'feature' }, labelsMissing: LACKING },
      ],
      1040,
    ),
  play: async ({ canvasElement }) => {
    const table = within(canvasElement).getByRole('grid', { name: 'Cards' });
    await expect(table.querySelector('tr[data-card="decode-the-reads"] [data-card-labels-missing="team area"]')).toHaveTextContent(
      'team, area',
    );
    await expect(table.querySelector('tr[data-card="ship-it"] [data-card-labels-missing]')).toBeNull();
    await expect(pastCardOf(table)).toEqual([]);
  },
};

/**
 * The list in a page column just past the frame grid's 768-pixel step, under the 1024-pixel one: Filed has its column, Factory /
 * workflow folds under each title, and nothing a Card cell draws, its name and copy control included, reaches the State column.
 */
export const ListBetween: Story = {
  args: { entry: started('running', 'working') },
  render: () => listed(ROWS, 800),
  play: async ({ canvasElement }) => {
    const table = within(canvasElement).getByRole('grid', { name: 'Cards' });
    await expect(
      within(table)
        .getAllByRole('columnheader')
        .map((head) => head.textContent),
    ).toEqual(['Card', 'State', 'Filed', 'Actions']);
    const folded = table.querySelector('tr[data-card="ship-it"] [data-card-folded]');
    await expect(folded).toBeVisible();
    await expect(folded).toHaveTextContent('nemia / quick');
    await expect(folded?.querySelector('time')).not.toBeVisible();
    await expect(pastCardOf(table)).toEqual([]);
    const edges = edgesOf(table).filter((column) => column.length > 0);
    await expect(edges.map((column) => new Set(column).size)).toEqual([1, 1, 1, 1]);
  },
};

/**
 * The list in a page column under the frame grid's 768-pixel step: Factory / workflow and Filed fold under each title, and a row's label
 * pressed filters by it as wide.
 */
export const ListNarrow: Story = {
  args: { entry: started('running', 'working') },
  render: () => listed(ROWS, 600),
  play: async ({ canvasElement, userEvent }) => {
    const table = within(canvasElement).getByRole('grid', { name: 'Cards' });
    await expect(
      within(table)
        .getAllByRole('columnheader')
        .map((head) => head.textContent),
    ).toEqual(['Card', 'State', 'Actions']);
    const folded = table.querySelector('tr[data-card="ship-it"] [data-card-folded]');
    await expect(folded).toBeVisible();
    await expect(folded).toHaveTextContent('nemia / quick');
    await expect(pastCardOf(table)).toEqual([]);
    const edges = edgesOf(table).filter((column) => column.length > 0);
    await expect(edges.map((column) => new Set(column).size)).toEqual([1, 1, 1]);
    const row = table.querySelector<HTMLElement>('tr[data-card="decode-the-reads"]');
    if (row === null) throw new Error('the row of decode-the-reads is not drawn');
    await filtersByLabel(canvasElement, row, userEvent);
  },
};

/**
 * The longest name the store holds, 28 characters and its 4-character tail, at the narrowest width the grid gives a card: nothing draws
 * past the card.
 */
export const LongestName: Story = {
  args: { entry: { ...unstartedCard('tools-touched-runs-at-most-h-a599', FACTORY), title: 'Touched runs at most half of a workspace' } },
  render: (args) => drawn(args.entry, args.size, CARD_LEAST),
  play: async ({ canvasElement }) => {
    const card = within(canvasElement).getByRole('article', { name: 'Card tools-touched-runs-at-most-h-a599' });
    const edge = card.getBoundingClientRect().right + 0.5;
    const past = [...card.querySelectorAll('*')].filter((part) => part.getBoundingClientRect().right > edge);
    await expect(past.map((part) => part.tagName)).toEqual([]);
    const copy = within(card).getByRole('button', { name: 'Copy the card name tools-touched-runs-at-most-h-a599' });
    await expect(copy.getBoundingClientRect().right).toBeLessThanOrEqual(edge);
  },
};
