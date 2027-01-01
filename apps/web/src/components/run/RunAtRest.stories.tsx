import type { Meta, StoryObj } from '@storybook/react-vite';
import { QueryClientProvider } from '@tanstack/react-query';
import { http, HttpResponse } from 'msw';
import { expect, waitFor, within } from 'storybook/test';
import { RunAtRest } from './RunAtRest';
import type { RunChanged, RunRecordRead } from 'objects';
import type { RunDetail } from '@/lib/runView';
import { OWED, owed } from 'ui/stories/asked';
import { ON_GATE } from '../../../.storybook/viewer';
import { answersChanged, CHECK_QUEUED, clientFor, ENDS_ON_ITS_CLOSEOUT, MERGED, WAITS_ON_YOU } from '../../../.storybook/fixtures/runPage';
import { holding } from 'ui/stories/held';
import { saysReading } from '../../../.storybook/unread';

/** The panel beside a run's steps, only what the record fills: what it changed, what it made, what it sent, what each cap has spent. */
const meta: Meta<{ run: RunDetail; width: number }> = {
  title: 'Run/RunAtRest',
  tags: ['network'],
  parameters: {
    msw: [answersChanged()],
  },
  render: ({ run, width }) => (
    <QueryClientProvider client={clientFor(run)}>
      <div style={{ width, maxWidth: '100%', containerType: 'inline-size', containerName: 'page' }}>
        <RunAtRest run={run} />
      </div>
    </QueryClientProvider>
  ),
};
export default meta;
type Story = StoryObj<typeof meta>;

/** Waits until what the run changed is read: no file, so Changed goes. */
const changedNothing = (canvasElement: HTMLElement) =>
  waitFor(() => expect(canvasElement.querySelector('[data-at-rest="changed"]')).toBeNull());

/** A merged build: what it made, and each capped step's spend against its cap on a bar. */
export const MadeAndSpent: Story = {
  args: { run: MERGED, width: 360 },
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-at-rest="made"]')).not.toBeNull();
    await expect(canvasElement.querySelector('[data-at-rest="spent"] [data-limit-bar]')).not.toBeNull();
    await changedNothing(canvasElement);
  },
};

/** The merged build, its capped step having spent more than its cap. */
const OVERSPENT: RunDetail = {
  ...MERGED,
  steps: MERGED.steps.map((step) =>
    step.budget === null
      ? step
      : {
          ...step,
          spent: { usd: 23, measured: 1, unmeasured: 0, said: '$23.00' },
          budget: { usd: 20, said: '$20', of: '$23.00 of $20', over: true },
        },
  ),
};

/** A step past its cap: its bar runs over its tick, and its words are in the same failure hue. */
export const OverItsCap: Story = {
  args: { run: OVERSPENT, width: 360 },
  play: async ({ canvasElement }) => {
    const spent = canvasElement.querySelector<HTMLElement>('[data-at-rest="spent"]')!;
    const fill = spent.querySelector('[data-limit-bar="over"] [data-fill]')!;
    await expect(getComputedStyle(within(spent).getByText('$23.00 of $20')).color).toBe(getComputedStyle(fill).backgroundColor);
    await changedNothing(canvasElement);
  },
};

/** An intake: only what it made, nothing sent and nothing changed. */
export const OnlyMade: Story = {
  args: { run: ENDS_ON_ITS_CLOSEOUT, width: 360 },
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-at-rest="sent"]')).toBeNull();
    await expect(within(canvasElement).getByRole('link', { name: 'Read the intent' })).toHaveAttribute(
      'href',
      expect.stringMatching(/\/steps\/intake\?chip=thing%3Aintent$/),
    );
    await changedNothing(canvasElement);
  },
};

/** The read held in `ChangedReading`. */
const changed = holding();

/** What it changed still read: Changed keeps its heading over the shape of its files. */
export const ChangedReading: Story = {
  args: { run: WAITS_ON_YOU, width: 360 },
  beforeEach: changed.beforeEach,
  parameters: {
    msw: [
      http.get('/api/runs/:name/record', async () => {
        await changed.wait();
        return HttpResponse.json({ changed: { branches: [] } } satisfies RunRecordRead);
      }),
    ],
  },
  play: async (context) => {
    await saysReading('Reading files…')(context);
    await expect(within(context.canvasElement).getByRole('region', { name: 'Changed' })).toBeVisible();
    await changed.reached();
  },
};

/** A branch of 78 files over five parts of its repository, one with a name longer than a narrow column. */
const LARGE = {
  branch: 'wf/r-1/draft',
  commit: 'c0ffee1c0ffee1c0ffee1c0ffee1c0ffee1c0ffe',
  from: 'ba5eba1ba5eba1ba5eba1ba5eba1ba5eba1ba5eb',
  files: 78,
  added: 2310,
  removed: 684,
  binary: 9,
  groups: [
    { name: '(root)', files: 2, added: 6, removed: 2, binary: 0 },
    { name: 'apps/api', files: 11, added: 402, removed: 96, binary: 0 },
    { name: 'apps/web', files: 41, added: 1204, removed: 388, binary: 9 },
    { name: 'docs', files: 3, added: 58, removed: 12, binary: 0 },
    { name: 'packages/a-package-whose-name-is-longer-than-the-column', files: 21, added: 640, removed: 186, binary: 0 },
  ],
  pictures: [],
} satisfies RunChanged['branches'][number];

/** The Changed block once `branches` of the run's result are drawn in it. */
const changedDrawn = async (canvasElement: HTMLElement, branches: number) => {
  await waitFor(() => expect(canvasElement.querySelectorAll('[data-changed-branch]').length).toBe(branches));
  return canvasElement.querySelector<HTMLElement>('[data-at-rest="changed"]')!;
};

/** The merged run's change: its files and lines, then its parts, the largest first, a long name cut with the whole of it on hover. */
const largestFirst = async ({ canvasElement }: { canvasElement: HTMLElement }) => {
  const block = await changedDrawn(canvasElement, 1);
  await expect(within(block).getByText('78 files')).toBeVisible();
  const rows = [...block.querySelectorAll<HTMLElement>('[data-changed-folder]')];
  const names = rows.map((row) => row.dataset.changedFolder);
  await expect(names).toEqual(['apps/web', LARGE.groups[4].name, 'apps/api', 'docs', '(root)']);
  await expect(within(block).getByText(LARGE.groups[4].name)).toHaveAttribute('title', LARGE.groups[4].name);
  await expect(block.scrollWidth).toBeLessThanOrEqual(block.clientWidth);
};

/** A merged run still says what it changed. */
export const MergedChanged: Story = {
  args: { run: MERGED, width: 360 },
  parameters: { msw: [answersChanged([LARGE])] },
  play: largestFirst,
};

/** The same in a wide column. */
export const MergedChangedWide: Story = { ...MergedChanged, args: { run: MERGED, width: 960 } };

/** A result of two branches, each named over its lines, and one that could not be read, which says so. */
export const ChangedByBranch: Story = {
  args: { run: MERGED, width: 360 },
  parameters: {
    msw: [
      answersChanged([
        { ...LARGE, files: 2, added: 6, removed: 2, binary: 0, groups: [LARGE.groups[0]] },
        {
          ...LARGE,
          branch: 'wf/r-1/pictures',
          files: 1,
          added: 58,
          removed: 0,
          binary: 0,
          groups: [{ ...LARGE.groups[3], files: 1, removed: 0 }],
        },
        { branch: 'wf/r-1/notes', error: 'what this run changed is not known: the place has no branch wf/r-1/notes in /code/app' },
      ]),
    ],
  },
  play: async ({ canvasElement }) => {
    const block = await changedDrawn(canvasElement, 3);
    await expect(within(block).getByText('wf/r-1/pictures')).toBeVisible();
    await expect(within(block).getByText('1 file')).toBeVisible();
    await expect(block.querySelector('[data-changed-branch="wf/r-1/notes"] [data-changed-unread]')).toBeVisible();
    await expect(block.scrollWidth).toBeLessThanOrEqual(block.clientWidth);
  },
};

/** The read itself failed: one quiet line says so. */
export const ChangedNotRead: Story = {
  args: { run: MERGED, width: 360 },
  parameters: { msw: [http.get('/api/runs/:name/record', () => new HttpResponse(null, { status: 502 }))] },
  play: async ({ canvasElement }) => {
    await waitFor(() => expect(canvasElement.querySelector('[data-at-rest="changed"] [data-read-trouble]')).toBeVisible());
  },
};

/** `run` whose first step has a gate that held nothing and shows two files, its tries having the answers `filesAnswered`. */
const showing = (run: RunDetail, filesAnswered: RunDetail['steps'][number]['tries'][number]['filesAnswered'] = []) => {
  const gate = WAITS_ON_YOU.steps[0].gate!;
  const files = { ...owed(), unasked: [OWED.added, OWED.text] };
  return {
    ...run,
    steps: run.steps.map((step, at) =>
      at > 0
        ? step
        : { ...step, gate: { ...gate, awaiting: false, approval: null, files }, tries: step.tries.map((t) => ({ ...t, filesAnswered })) },
    ),
  } satisfies RunDetail;
};

/** In flight, files nobody is asked about: shown as unaccepted with no button, and how one is declined in a few words. */
export const Unaccepted: Story = {
  args: { run: showing(CHECK_QUEUED), width: 360 },
  parameters: { at: ON_GATE },
  play: async ({ canvasElement }) => {
    const shown = within(canvasElement).getByRole('region', { name: 'Unaccepted' });
    await expect(within(shown).getByText(/--decline-file/)).toBeVisible();
    await expect(within(shown).queryByRole('button', { name: /Decline/ })).toBeNull();
    await expect(canvasElement.scrollWidth).toBeLessThanOrEqual(canvasElement.clientWidth);
    await changedNothing(canvasElement);
  },
};

/** The same in a wide column. */
export const UnacceptedWide: Story = { ...Unaccepted, args: { run: showing(CHECK_QUEUED), width: 960 } };

/** Landed: still unaccepted, no way to decline one any more, and the no that came too late said with its words. */
export const UnacceptedLanded: Story = {
  args: {
    run: showing(MERGED, [
      {
        at: '2026-10-12T17:09:00.000Z',
        actor: { kind: 'user', user: 'operator' },
        base: 'a1b2',
        head: 'b2c3',
        refused: 'its files have landed',
        items: [{ ...OWED.added, answer: 'decline', message: 'The title is cut.' }],
      },
    ]),
    width: 360,
  },
  parameters: { at: ON_GATE },
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getByRole('region', { name: 'Unaccepted' })).toBeVisible();
    await expect(within(canvasElement).queryByText(/--decline-file/)).toBeNull();
    await expect(canvasElement.querySelector('[data-late-no]')).toHaveTextContent('The title is cut.');
    await changedNothing(canvasElement);
  },
};
