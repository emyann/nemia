import type { Meta, StoryObj } from '@storybook/react-vite';
import { QueryClientProvider } from '@tanstack/react-query';
import { http, HttpResponse } from 'msw';
import { expect, waitFor, within } from 'storybook/test';
import { mayAll } from '../../../.storybook/fixtures/remedies';
import { TARGET_RUNS } from '../../../.storybook/fixtures/runs';
import { runObjectQuery } from '@/lib/api/run';
import type { RunDetail } from '@/lib/runView';
import { RunOverview } from './RunPage';
import type { JoinState } from '../../../.storybook/fixtures/join';
import { atJoin, clientFor } from '../../../.storybook/fixtures/runPage';

/** The stories' client for `run`, the run object read as the page has it, which a fix is pressed against. */
const readBy = (run: RunDetail) => {
  const client = clientFor(run);
  client.setQueryData(runObjectQuery(run.id).queryKey, TARGET_RUNS['1sw7']);
  return client;
};

/**
 * The page of a run open at its join, at a wide window (1280 px) and a narrow column (360 px): it stands as joining, with how many of its
 * parts are done, and names each part that needs the person, linked to its run. A part that stopped has its fixes to press below.
 */
const meta: Meta<{ state: JoinState; width: number }> = {
  title: 'Pages/Run/Join',
  tags: ['network'],
  parameters: {
    msw: [http.get('/api/runs/:runId/decision', () => HttpResponse.json({ nothing: 'it is not finished' })), mayAll()],
  },
  render: ({ state, width }) => (
    <QueryClientProvider client={readBy(atJoin(state))}>
      <div style={{ width, maxWidth: '100%', containerType: 'inline-size', containerName: 'page' }}>
        <RunOverview run={atJoin(state)} />
      </div>
    </QueryClientProvider>
  ),
};
export default meta;
type Story = StoryObj<typeof meta>;

/** What each part's fixes are, by their names, the recommended first. */
const FIXES = ['Try the failed run again', 'Go on without it', 'Cancel this run; its other parts keep running'];

/**
 * That the page says how the run stands and its join's count, names `needs` alone, has the fixes `fixes` to press, and does not scroll
 * sideways.
 */
const stands = async (canvasElement: HTMLElement, standing: string, needs: string | null, fixes: readonly string[] = []) => {
  await waitFor(() => expect(canvasElement.querySelector('[data-run-state]')).toHaveAttribute('data-run-state', standing));
  const join = canvasElement.querySelector<HTMLElement>('[data-run-join]')!;
  await expect(within(join).getByRole('heading', { name: 'Joining' })).toBeVisible();
  await expect(join.querySelector('[data-join-count]')?.textContent).toBe('3 of 5 done');
  await expect([...join.querySelectorAll('[data-part-needs]')].map((part) => part.textContent)).toEqual(needs === null ? [] : [needs]);
  if (needs !== null) await expect(within(join).getByRole('link')).toHaveAttribute('href', '/runs/chapter-4-r4');
  await expect(canvasElement.querySelector('[data-step-row="join"]')).toHaveTextContent('3 of 5 done');
  for (const name of fixes) await waitFor(() => expect(within(canvasElement).getByRole('button', { name })).toBeEnabled());
  if (fixes.length === 0) await expect(canvasElement.querySelector('[data-run-ask]')).toBeNull();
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
  play: async ({ canvasElement }) => stands(canvasElement, 'joining', 'chapter-4needs you'),
};

/** The same in a narrow column. */
export const APartWaitsNarrow: Story = {
  args: { state: 'asks', width: 360 },
  play: async ({ canvasElement }) => stands(canvasElement, 'joining', 'chapter-4needs you'),
};

/** A part failed: the run itself waits on the person, with each fix of that part to press. */
export const APartFailed: Story = {
  args: { state: 'failed', width: 1280 },
  play: async ({ canvasElement }) => stands(canvasElement, 'waiting', 'chapter-4failed', FIXES),
};

/** The same in a narrow column. */
export const APartFailedNarrow: Story = {
  args: { state: 'failed', width: 360 },
  play: async ({ canvasElement }) => stands(canvasElement, 'waiting', 'chapter-4failed', FIXES),
};
