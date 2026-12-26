import type { Meta, StoryObj } from '@storybook/react-vite';
import { QueryClientProvider } from '@tanstack/react-query';
import { http, HttpResponse } from 'msw';
import { expect, waitFor, within } from 'storybook/test';
import { RunAtRest } from './RunAtRest';
import type { RunDetail } from '@/lib/runView';
import { clientFor, ENDS_ON_ITS_CLOSEOUT, MERGED, WAITS_ON_YOU } from '../../../.storybook/fixtures/runPage';
import { holding } from '../../../.storybook/held';
import { saysReading } from '../../../.storybook/unread';

/** The panel beside a run's steps, drawing only what the record fills: what it made, what it sent, what each cap has spent. */
const meta: Meta<{ run: RunDetail; width: number }> = {
  title: 'Run/RunAtRest',
  tags: ['network'],
  parameters: {
    msw: [http.get('/api/runs/:runId/decision', () => HttpResponse.json({ nothing: 'its branch is already on its base' }))],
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

/** Waits until the decision is read: it holds no files, so Changed goes. */
const decided = (canvasElement: HTMLElement) => waitFor(() => expect(canvasElement.querySelector('[data-at-rest="changed"]')).toBeNull());

/** A merged build: what it made, and each capped step's spend against its cap on a bar. */
export const MadeAndSpent: Story = {
  args: { run: MERGED, width: 360 },
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-at-rest="made"]')).not.toBeNull();
    await expect(canvasElement.querySelector('[data-at-rest="spent"] [data-limit-bar]')).not.toBeNull();
    await decided(canvasElement);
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
    await decided(canvasElement);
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
    await decided(canvasElement);
  },
};

/** The decision held in `ChangedReading`. */
const decision = holding();

/** Its decision still read: Changed keeps its heading over the shape of its files. */
export const ChangedReading: Story = {
  args: { run: WAITS_ON_YOU, width: 360 },
  beforeEach: decision.beforeEach,
  parameters: {
    msw: [
      http.get('/api/runs/:runId/decision', async () => {
        await decision.wait();
        return HttpResponse.json({ nothing: 'its branch is already on its base' });
      }),
    ],
  },
  play: async (context) => {
    await saysReading('Reading files…')(context);
    await expect(within(context.canvasElement).getByRole('region', { name: 'Changed' })).toBeVisible();
    await decision.reached();
  },
};
