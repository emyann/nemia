import type { Meta, StoryObj } from '@storybook/react-vite';
import { QueryClientProvider } from '@tanstack/react-query';
import { http, HttpResponse } from 'msw';
import { expect, waitFor, within } from 'storybook/test';
import { RunOverview } from './RunPage';
import type { JoinState } from '../../../.storybook/fixtures/join';
import { atJoin, clientFor } from '../../../.storybook/fixtures/runPage';

/**
 * The page of a run open at its join, at a wide window (1280 px) and a narrow column (360 px): it stands as joining, with how many of its
 * parts are done, and names each part that needs the person, linked to its run.
 */
const meta: Meta<{ state: JoinState; width: number }> = {
  title: 'Pages/Run/Join',
  tags: ['network'],
  parameters: {
    msw: [http.get('/api/runs/:runId/decision', () => HttpResponse.json({ nothing: 'it is not finished' }))],
  },
  render: ({ state, width }) => (
    <QueryClientProvider client={clientFor(atJoin(state))}>
      <div style={{ width, maxWidth: '100%', containerType: 'inline-size', containerName: 'page' }}>
        <RunOverview run={atJoin(state)} />
      </div>
    </QueryClientProvider>
  ),
};
export default meta;
type Story = StoryObj<typeof meta>;

/** That the page says how the run stands and its join's count, names `needs` alone, shows no command, and does not scroll sideways. */
const stands = async (canvasElement: HTMLElement, standing: string, needs: string | null) => {
  await waitFor(() => expect(canvasElement.querySelector('[data-run-state]')).toHaveAttribute('data-run-state', standing));
  const join = canvasElement.querySelector<HTMLElement>('[data-run-join]')!;
  await expect(within(join).getByRole('heading', { name: 'Joining' })).toBeVisible();
  await expect(join.querySelector('[data-join-count]')?.textContent).toBe('3 of 5 done');
  await expect([...join.querySelectorAll('[data-part-needs]')].map((part) => part.textContent)).toEqual(needs === null ? [] : [needs]);
  if (needs !== null) await expect(within(join).getByRole('link')).toHaveAttribute('href', '/runs/chapter-4-r4');
  await expect(canvasElement.querySelector('[data-step-row="join"]')).toHaveTextContent('3 of 5 done');
  await expect(canvasElement.querySelector('[data-run-ask]')).toBeNull();
  await expect(canvasElement.textContent).not.toContain('nemia retry');
  if (standing === 'joining')
    await expect(canvasElement.querySelector('[data-run-line]')).toHaveTextContent('Where it stands: joining, join.');
  const page = canvasElement.querySelector<HTMLElement>('article')!;
  await expect(page.scrollWidth).toBeLessThanOrEqual(page.clientWidth + 1);
};

/** Its parts are at work, and nothing waits on the person: it says so in grey. */
export const Joining: Story = {
  args: { state: 'waiting', width: 1280 },
  play: async ({ canvasElement }) => stands(canvasElement, 'joining', null),
};

/** The same in a narrow column. */
export const JoiningNarrow: Story = {
  args: { state: 'waiting', width: 360 },
  play: async ({ canvasElement }) => stands(canvasElement, 'joining', null),
};

/** A part waits on the person at its own gate: the run still joins, and names the part in yellow. */
export const APartWaits: Story = {
  args: { state: 'asks', width: 1280 },
  play: async ({ canvasElement }) => stands(canvasElement, 'joining', 'chapter-4waits on you'),
};

/** The same in a narrow column. */
export const APartWaitsNarrow: Story = {
  args: { state: 'asks', width: 360 },
  play: async ({ canvasElement }) => stands(canvasElement, 'joining', 'chapter-4waits on you'),
};

/** A part failed: the run itself waits on the person, with no form here, since the part's own run is where it is tried again. */
export const APartFailed: Story = {
  args: { state: 'failed', width: 1280 },
  play: async ({ canvasElement }) => stands(canvasElement, 'waiting', 'chapter-4failed'),
};

/** The same in a narrow column. */
export const APartFailedNarrow: Story = {
  args: { state: 'failed', width: 360 },
  play: async ({ canvasElement }) => stands(canvasElement, 'waiting', 'chapter-4failed'),
};
