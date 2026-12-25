import type { Meta, StoryObj } from '@storybook/react-vite';
import { QueryClientProvider } from '@tanstack/react-query';
import { http, HttpResponse } from 'msw';
import { expect, waitFor } from 'storybook/test';
import { RunOverview } from './RunPage';
import { clientFor, SPLIT } from '../../../.storybook/fixtures/runPage';

/** The page of a run that split its work, at a wide window (1280 px) and a narrow column (360 px): what its graph says of the split. */
const meta: Meta<{ width: number }> = {
  title: 'Pages/Run/Split',
  tags: ['network'],
  parameters: {
    msw: [http.get('/api/runs/:runId/decision', () => HttpResponse.json({ nothing: 'its branch is already on its base' }))],
  },
  render: ({ width }) => (
    <QueryClientProvider client={clientFor(SPLIT)}>
      <div style={{ width, maxWidth: '100%', containerType: 'inline-size', containerName: 'page' }}>
        <RunOverview run={SPLIT} />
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

/** A run that split in five: the lane says its route and the count, the nodes what they made, and an empty list is quiet. */
export const Wide: Story = {
  args: { width: 1280 },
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
export const Narrow: Story = {
  args: { width: 360 },
  play: async ({ canvasElement }) => {
    await waitFor(() => expect(canvasElement.querySelector('[data-graph-mark]')).not.toHaveAttribute('data-size', 'm'));
    await expect(canvasElement.querySelector('[data-figure="split"]')?.textContent).toBe('5');
    await expect(canvasElement.querySelector('[data-figure="shelve"]')).toBeNull();
    await fits(canvasElement);
  },
};
