import { useEffect, useState } from 'react';
import { QueryClientProvider } from '@tanstack/react-query';
import type { Meta, StoryObj } from '@storybook/react-vite';
import type { Run } from 'objects';
import { expect, userEvent, waitFor, within } from 'storybook/test';
import { settled } from 'ui/stories/play';
import type { UnjudgedRun } from '@/lib/api/judged';
import { openOf } from '@/lib/api/runs';
import { forgetStored, store } from '@/lib/stored';
import { seeded } from '../../../.storybook/fixtures/proposals';
import { mayAll } from '../../../.storybook/fixtures/remedies';
import { ROW_RUNS, waitingList } from '../../../.storybook/fixtures/runs';
import { waitSeeds } from '../../../.storybook/waitSeeds';
import { FOLD_KEY, WaitingRow } from './WaitingRow';

/** The page's column at a 1440 window with its sidebar open, one where a card fills it and two short rows do, and a phone's, in pixels. */
const [WIDE, MIDDLE, PHONE] = [1120, 760, 360];

/** Runs whose cards hold one filled action between them, as many as asked, the first at a gate. */
const CARDS = [
  ROW_RUNS.gate,
  ROW_RUNS.stop,
  ROW_RUNS.sent,
  ...['s8op', 's9op'].map((end) => ({ ...ROW_RUNS.stop, metadata: { ...ROW_RUNS.stop.metadata, name: `book-a-run-${end}` } })),
];

/** One run a kind of wait: a gate, an ask, a stop with a fix, a stop with none, and an answer sent. */
const KINDS = Object.values(ROW_RUNS);

/** A run that waits and that the list could not judge, its id longer than a short row is wide. */
const UNJUDGED: UnjudgedRun = {
  id: 'book-the-harbour-chapter-is-told-again-from-the-lighthouse-u2jd',
  factory: null,
  unjudged: 'its journal could not be read',
};

/**
 * The event that has the row read again, as the feed does: its `detail` is the id of a run that waits no more, or empty where none
 * changed. Sent by a play here and by `test/e2e/motion.test.ts`.
 */
const READ = 'story-runs-read';

/** The row over `runs`, after those the list could not judge, read again at each `READ`. */
function Row({ runs: first, unjudged }: { runs: Run[]; unjudged: UnjudgedRun[] }) {
  const [runs, setRuns] = useState(first);
  useEffect(() => {
    const read = (event: Event) => {
      const gone = (event as CustomEvent<string>).detail;
      setRuns((now) => now.filter((run) => run.metadata.name !== gone).map((run) => ({ ...run })));
    };
    window.addEventListener(READ, read);
    return () => window.removeEventListener(READ, read);
  }, []);
  const open = openOf(waitingList(runs));
  return (
    <WaitingRow
      runs={[...unjudged, ...open.waiting]}
      count={unjudged.length + open.counts.waiting}
      among={[]}
      asOf={new Date(open.asOf)}
      arrives={() => false}
    />
  );
}

/** The row of the runs that wait, in a column `width` across; `folded` as this browser would have kept it. */
const meta: Meta<{ runs: Run[]; unjudged: UnjudgedRun[]; width: number; folded: boolean }> = {
  title: 'Run/WaitingRow',
  tags: ['overlay'],
  parameters: { msw: [mayAll()] },
  args: { runs: CARDS.slice(0, 3), unjudged: [], width: WIDE, folded: false },
  beforeEach: ({ args }) => {
    store(FOLD_KEY, args.folded ? 'lines' : 'cards');
    return () => forgetStored(FOLD_KEY);
  },
  render: ({ runs, unjudged, width }) => (
    <QueryClientProvider client={seeded(waitSeeds(ROW_RUNS.gate, 'draft'))}>
      <div data-column style={{ width }}>
        <Row runs={runs} unjudged={unjudged} />
      </div>
    </QueryClientProvider>
  ),
};
export default meta;
type Story = StoryObj<typeof meta>;

/** Which items the row says are in view, or null with no arrows. */
const said = (canvas: HTMLElement) => canvas.querySelector('[data-side-said]')?.textContent ?? null;

/** The list as it stands once no other is leaving. */
const listAt = (canvas: HTMLElement, drawn: 'cards' | 'lines') =>
  waitFor(() => {
    const lists = canvas.querySelectorAll('[data-waiting-list]');
    if (lists.length !== 1 || lists[0].getAttribute('data-waiting-list') !== drawn) throw new Error(`the ${drawn} are not alone yet`);
    return lists[0];
  });

/** The runs that are whole in view, by their id's last four characters. */
const shown = (canvas: HTMLElement) => {
  const room = canvas.querySelector('[data-side-scroll]')!.getBoundingClientRect();
  return [...canvas.querySelectorAll<HTMLElement>('[data-item]')]
    .filter((item) => {
      const at = item.getBoundingClientRect();
      return at.left >= room.left - 1 && at.right <= room.right + 1;
    })
    .map((item) => item.dataset.item!.slice(-4));
};

/** That every item stands on one line, its run inside it, and the column scrolls nowhere sideways. */
const oneRow = async (canvas: HTMLElement) => {
  const tops = [...canvas.querySelectorAll('[data-item]')].map((item) => Math.round(item.getBoundingClientRect().top));
  await expect(new Set(tops).size, 'one row').toBe(1);
  for (const item of canvas.querySelectorAll('[data-item]')) {
    const end = Math.max(
      ...[...item.querySelectorAll('[data-run], [data-run-says], a, button')].map((part) => part.getBoundingClientRect().right),
    );
    await expect(end, 'what a run says stands inside its item').toBeLessThanOrEqual(item.getBoundingClientRect().right + 1);
  }
  const column = canvas.querySelector('[data-column]')!;
  await expect(column.scrollWidth).toBeLessThanOrEqual(column.clientWidth);
};

/** One run waits: its card at half the row, no arrow and no position. */
export const One: Story = {
  args: { runs: CARDS.slice(0, 1) },
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-side-arrows]')).toBeNull();
    await expect(said(canvasElement)).toBeNull();
    await expect(shown(canvasElement)).toEqual(['g8te']);
  },
};

/** One run waits, folded. */
export const OneFolded: Story = { args: { runs: CARDS.slice(0, 1), folded: true }, play: One.play };

/** Three wait, two in view; folded, all three are, so the arrows go, and come back with the cards: the button never moves. */
export const Three: Story = {
  play: async ({ canvasElement }) => {
    const button = within(canvasElement).getByRole('button', { name: 'Collapse' });
    const stands = () => {
      const { left, top } = button.getBoundingClientRect();
      return { left, top };
    };
    await waitFor(() => expect(said(canvasElement)).toBe('1–2 of 3'));
    await oneRow(canvasElement);
    const at = stands();
    await userEvent.click(button);
    await listAt(canvasElement, 'lines');
    await waitFor(() => expect(said(canvasElement), 'folded, all are shown').toBeNull());
    await expect(button).toHaveTextContent('Expand');
    await expect(button).toHaveAttribute('aria-expanded', 'false');
    await expect(stands()).toEqual(at);
    await userEvent.click(button);
    await listAt(canvasElement, 'cards');
    await waitFor(() => expect(said(canvasElement)).toBe('1–2 of 3'));
    await expect(stands()).toEqual(at);
    await settled(canvasElement);
  },
};

/** Three wait, folded: three in view and no arrows. */
export const ThreeFolded: Story = {
  args: { folded: true },
  play: async ({ canvasElement }) => {
    await expect(said(canvasElement)).toBeNull();
    await expect(shown(canvasElement)).toHaveLength(3);
    await oneRow(canvasElement);
  },
};

/** Five wait: scrolled to the third, a press on Collapse leaves that run in view, and one on Expand too. */
export const Five: Story = {
  args: { runs: CARDS },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await waitFor(() => expect(said(canvasElement)).toBe('1–2 of 5'));
    await expect(canvas.getByRole('button', { name: 'Scroll left' })).toHaveAttribute('aria-disabled', 'true');
    await userEvent.click(canvas.getByRole('button', { name: 'Scroll right' }));
    await waitFor(() => expect(said(canvasElement)).toBe('3–4 of 5'));
    const [third] = shown(canvasElement);
    await userEvent.click(canvas.getByRole('button', { name: 'Collapse' }));
    await listAt(canvasElement, 'lines');
    await waitFor(() => expect(said(canvasElement)).toBe('3–5 of 5'));
    await expect(shown(canvasElement)[0]).toBe(third);
    await userEvent.click(canvas.getByRole('button', { name: 'Expand' }));
    await listAt(canvasElement, 'cards');
    await waitFor(() => expect(said(canvasElement)).toBe('3–4 of 5'));
    await expect(shown(canvasElement)[0]).toBe(third);
    await settled(canvasElement);
  },
};

/** Read again while it is scrolled, the row stays where it was; and once a run in view waits no more, the one after it takes its place. */
export const ReadAgain: Story = {
  args: { runs: CARDS },
  play: async ({ canvasElement }) => {
    const read = (gone = '') => window.dispatchEvent(new CustomEvent(READ, { detail: gone }));
    await userEvent.click(within(canvasElement).getByRole('button', { name: 'Scroll right' }));
    await waitFor(() => expect(said(canvasElement)).toBe('3–4 of 5'));
    const [gone, next] = shown(canvasElement);
    read();
    await waitFor(() => expect(shown(canvasElement)).toEqual([gone, next]));
    read(`book-a-run-${gone}`);
    await waitFor(() => expect(said(canvasElement)).toBe('3–4 of 4'));
    await expect(shown(canvasElement)[0]).toBe(next);
    await settled(canvasElement);
  },
};

/**
 * Scrolled so that no card is whole in view, in a column a card fills and two short rows do: Collapse leaves the run that shows most in
 * view, the first of the rows, and Expand brings its card back whole.
 */
export const Partway: Story = {
  args: { runs: CARDS, width: MIDDLE },
  play: async ({ canvasElement }) => {
    const box = canvasElement.querySelector<HTMLElement>('[data-side-scroll]')!;
    const third = canvasElement.querySelectorAll<HTMLElement>('[data-item]')[2];
    box.scrollLeft = third.getBoundingClientRect().left - box.getBoundingClientRect().left + 60;
    await expect(shown(canvasElement), 'no card is whole in view').toEqual([]);
    await userEvent.click(within(canvasElement).getByRole('button', { name: 'Collapse' }));
    await listAt(canvasElement, 'lines');
    await expect(shown(canvasElement)[0]).toBe(third.dataset.item!.slice(-4));
    await userEvent.click(within(canvasElement).getByRole('button', { name: 'Expand' }));
    await listAt(canvasElement, 'cards');
    await waitFor(() => expect(said(canvasElement)).toBe('3 of 5'));
    await settled(canvasElement);
  },
};

/**
 * One folded a kind of wait, after one the list could not judge: each holds the small button its card would, or none, and the one at a
 * gate opens it; the one not judged is its id, a link cut where its row ends, and the tag that it waits.
 */
export const KindsFolded: Story = {
  args: { runs: KINDS, unjudged: [UNJUDGED], folded: true },
  play: async ({ canvasElement }) => {
    await waitFor(() => expect(said(canvasElement)).toBe('1–3 of 6'));
    const unread = canvasElement.querySelector<HTMLElement>(`[data-run="${UNJUDGED.id}"]`)!;
    const link = within(unread).getByRole('link', { name: UNJUDGED.id });
    await expect(link).toHaveAttribute('href', `/runs/${UNJUDGED.id}`);
    await expect(link.scrollWidth, 'its id is cut').toBeGreaterThan(link.clientWidth);
    await expect(link).toHaveAttribute('title', UNJUDGED.id);
    await expect(unread.querySelector('[data-wait-tag]')).toBeVisible();
    const row = (end: string) => canvasElement.querySelector<HTMLElement>(`[data-run="book-a-run-${end}"]`)!;
    const held = (end: string) => [...row(end).querySelectorAll('button')].map((one) => one.getAttribute('aria-label'));
    await expect(['g8te', 'a5ks', 'f1xs', 's7op', 's3nt'].map(held)).toEqual([
      ['Approve draft'],
      ['Answer outline'],
      ['Fix it polish'],
      [],
      [],
    ]);
    await expect(row('s3nt').querySelector('[data-sent]'), 'an answer sent says so').not.toBeNull();
    await oneRow(canvasElement);
    const button = within(row('g8te')).getByRole('button', { name: 'Approve draft' });
    await userEvent.click(button);
    const dialog = await waitFor(() => within(document.body).getByRole('dialog', { name: 'Approve draft' }));
    await waitFor(() => expect(dialog.querySelector('[data-gate-place="sheet"]')).not.toBeNull());
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(document.querySelector('[role="dialog"]')).toBeNull());
    await waitFor(() => expect(button).toHaveFocus());
    canvasElement.querySelector('[data-side-scroll]')!.scrollLeft = 0;
    await waitFor(() => expect(said(canvasElement)).toBe('1–3 of 6'));
    await settled(canvasElement);
  },
};

/** What a phone's column shows: one at a time, the arrows in it, and nothing past its edges. */
const phoneSays: Story['play'] = async ({ canvasElement }) => {
  await waitFor(() => expect(said(canvasElement)).toBe('1 of 5'));
  await expect(shown(canvasElement)).toHaveLength(1);
  await oneRow(canvasElement);
};

/** Five wait in a phone's column. */
export const Narrow: Story = { args: { runs: CARDS, width: PHONE }, play: phoneSays };

/** Five folded in a phone's column. */
export const NarrowFolded: Story = { args: { runs: KINDS, width: PHONE, folded: true }, play: phoneSays };
