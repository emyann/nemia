import type { Meta, StoryObj } from '@storybook/react-vite';
import { QueryClientProvider } from '@tanstack/react-query';
import { http, HttpResponse } from 'msw';
import { expect, waitFor } from 'storybook/test';
import { RunOverview } from './RunPage';
import type { RunDetail } from '@/lib/runView';
import {
  clientFor,
  ENDS_ON_ITS_CLOSEOUT,
  FAILED,
  HANDS_ON,
  IN_FLIGHT,
  MERGED,
  SPLIT,
  WAITS_ON_YOU,
} from '../../../.storybook/fixtures/runPage';

/**
 * A run's page at one height, a story a state, each at a narrow column (360 px) and a wide window (1280 px): its head, the ask where it
 * waits on you, its graph, its step list beside the panel at rest, and its receipts as links. Each run's reads are seeded as typed
 * fixtures.
 */
const meta: Meta<{ run: RunDetail; width: number }> = {
  title: 'Pages/Run',
  tags: ['network'],
  parameters: {
    msw: [http.get('/api/runs/:runId/decision', () => HttpResponse.json({ nothing: 'its branch is already on its base' }))],
  },
  render: ({ run, width }) => (
    <QueryClientProvider client={clientFor(run)}>
      <div style={{ width, maxWidth: '100%', containerType: 'inline-size', containerName: 'page' }}>
        <RunOverview run={run} />
      </div>
    </QueryClientProvider>
  ),
};
export default meta;
type Story = StoryObj<typeof meta>;

/** That the page does not scroll sideways: nothing in it is wider than its column. */
const fits = async (canvasElement: HTMLElement) => {
  const page = canvasElement.querySelector<HTMLElement>('article')!;
  await expect(page.scrollWidth).toBeLessThanOrEqual(page.clientWidth + 1);
};

/**
 * A build that merged: the met conditions said once, the graph a mark, two rows and one fold of the two idle nodes, the panel's Made and
 * Spent.
 */
export const Merged: Story = {
  args: { run: MERGED, width: 1280 },
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-run-line="met"]')).not.toBeNull();
    await expect(canvasElement.querySelector('.react-flow'), '.react-flow').toBeNull();
    await expect(canvasElement.querySelector('[data-graph-mark="run"]')).not.toBeNull();
    await expect(canvasElement.querySelector('[data-step-fold="2"]')?.textContent).toContain('2 more');
    await expect(canvasElement.querySelector('[data-at-rest="made"]')).not.toBeNull();
    await expect(canvasElement.querySelector('[data-run-ask]'), '[data-run-ask]').toBeNull();
    await expect(canvasElement.querySelector('[data-receipt-link="where"]')).not.toBeNull();
    await fits(canvasElement);
  },
};

/** The same build at a narrow column: the rows stack under the graph and the panel under the rows. */
export const MergedNarrow: Story = { args: { run: MERGED, width: 360 }, play: async ({ canvasElement }) => fits(canvasElement) };

/** An intake that ended on its closeout: what it made said once, no Sent and no Changed. */
export const EndsOnItsCloseout: Story = {
  args: { run: ENDS_ON_ITS_CLOSEOUT, width: 1280 },
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-run-line="made"]')).not.toBeNull();
    await expect(canvasElement.querySelector('[data-at-rest="sent"]')).toBeNull();
    await waitFor(() => expect(canvasElement.querySelector('[data-at-rest="changed"]')).toBeNull());
  },
};

/** The same intake at a narrow column. */
export const EndsOnItsCloseoutNarrow: Story = {
  args: { run: ENDS_ON_ITS_CLOSEOUT, width: 360 },
  play: async ({ canvasElement }) => fits(canvasElement),
};

/** A run waiting on you: one framed ask, the only thing above the fold that asks to be read. */
export const WaitsOnYou: Story = {
  args: { run: WAITS_ON_YOU, width: 1280 },
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelectorAll('[data-run-ask]').length).toBe(1);
  },
};

/** The same ask at a narrow column. */
export const WaitsOnYouNarrow: Story = { args: { run: WAITS_ON_YOU, width: 360 }, play: async ({ canvasElement }) => fits(canvasElement) };

/** A run that failed: where it stands, linked to the step that says it. */
export const Failed: Story = {
  args: { run: FAILED, width: 1280 },
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-run-line="stands"]')).not.toBeNull();
  },
};

/** The same failed run at a narrow column. */
export const FailedNarrow: Story = { args: { run: FAILED, width: 360 }, play: async ({ canvasElement }) => fits(canvasElement) };

/** An intake that hands on: the result line says what it sent, and the panel at rest has a Sent block. */
export const HandsOn: Story = {
  args: { run: HANDS_ON, width: 1280 },
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-run-line="sent"]')).not.toBeNull();
    await expect(canvasElement.querySelector('[data-at-rest="sent"]')).not.toBeNull();
    await fits(canvasElement);
  },
};

/** The same intake at a narrow column. */
export const HandsOnNarrow: Story = { args: { run: HANDS_ON, width: 360 }, play: async ({ canvasElement }) => fits(canvasElement) };

/** A run that split in five: the lane says its route and the count, the nodes what they made, and an empty list is quiet. */
export const Split: Story = {
  args: { run: SPLIT, width: 1280 },
  play: async ({ canvasElement }) => {
    await waitFor(() => expect(canvasElement.querySelector('[data-graph-mark]')).toHaveAttribute('data-size', 'm'));
    await expect(canvasElement.querySelector('[data-lane-label="split"]')?.textContent).toBe('cut5');
    await expect(canvasElement.querySelector('[data-lane-label="shelve"]')?.textContent).toBe('cards');
    await expect(canvasElement.querySelector('[data-named="split"]')?.textContent).toContain('5 runs');
    await expect(canvasElement.querySelector('[data-named="shelve"]')?.textContent).toContain('no card');
    await fits(canvasElement);
  },
};

/** The same split at a narrow column: the graph at the size that fits, its count beside the node. */
export const SplitNarrow: Story = {
  args: { run: SPLIT, width: 360 },
  play: async ({ canvasElement }) => {
    await waitFor(() => expect(canvasElement.querySelector('[data-graph-mark]')).not.toHaveAttribute('data-size', 'm'));
    await expect(canvasElement.querySelector('[data-figure="split"]')?.textContent).toBe('5');
    await expect(canvasElement.querySelector('[data-figure="shelve"]')).toBeNull();
    await fits(canvasElement);
  },
};

/** A run in flight: where it stands in the line, its working step's row with its spend, and the cost figure matching it. */
export const InFlight: Story = {
  args: { run: IN_FLIGHT, width: 1280 },
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-run-line="stands"]')).not.toBeNull();
    await expect(canvasElement.querySelector('[data-run-ask]')).toBeNull();
    await fits(canvasElement);
  },
};

/** The same run in flight at a narrow column. */
export const InFlightNarrow: Story = { args: { run: IN_FLIGHT, width: 360 }, play: async ({ canvasElement }) => fits(canvasElement) };
