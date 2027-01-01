import type { Meta, StoryObj } from '@storybook/react-vite';
import { QueryClientProvider } from '@tanstack/react-query';
import { expect, within } from 'storybook/test';
import { NotAccepted } from './NotAccepted';
import type { RunDetail } from '@/lib/runView';
import { DECLINE_WITH, OWED, owed } from 'ui/stories/asked';
import { ON_GATE } from '../../../.storybook/viewer';
import { CHECK_QUEUED, clientFor, MERGED, WAITS_ON_YOU } from '../../../.storybook/fixtures/runPage';

/** The files a run's gates only show, on its page, where no answer is given. */
const meta: Meta<{ run: RunDetail; width: number }> = {
  title: 'Run/NotAccepted',
  tags: ['network'],
  parameters: { at: ON_GATE },
  render: ({ run, width }) => (
    <QueryClientProvider client={clientFor(run)}>
      <div style={{ width, maxWidth: '100%', containerType: 'inline-size', containerName: 'page' }}>
        <NotAccepted run={run} />
      </div>
    </QueryClientProvider>
  ),
};
export default meta;
type Story = StoryObj<typeof meta>;

/** `run` whose first step has a gate that held nothing and shows two files, its tries having the answers `filesAnswered`. */
const showing = (run: RunDetail, filesAnswered: RunDetail['steps'][number]['tries'][number]['filesAnswered'] = []) => {
  const gate = WAITS_ON_YOU.steps[0].gate!;
  const files = {
    ...owed(),
    unasked: [OWED.added, OWED.text],
    declineWith: DECLINE_WITH,
  };
  return {
    ...run,
    steps: run.steps.map((step, at) =>
      at > 0
        ? step
        : { ...step, gate: { ...gate, awaiting: false, approval: null, files }, tries: step.tries.map((t) => ({ ...t, filesAnswered })) },
    ),
  } satisfies RunDetail;
};

/** In flight: shown as unaccepted with no button, and how one is declined in a few words. */
export const InFlight: Story = {
  args: { run: showing(CHECK_QUEUED), width: 360 },
  play: async ({ canvasElement }) => {
    const shown = within(canvasElement).getByRole('region', { name: 'Unaccepted' });
    await expect(within(shown).getByText(/--decline-file/)).toBeVisible();
    await expect(within(shown).queryByRole('button', { name: /Decline/ })).toBeNull();
    await expect(canvasElement.scrollWidth).toBeLessThanOrEqual(canvasElement.clientWidth);
  },
};

/** The same in a wide column. */
export const InFlightWide: Story = { ...InFlight, args: { run: showing(CHECK_QUEUED), width: 960 } };

/** Merged: still unaccepted, no way to decline one any more, and the no that came too late said with its words. */
export const Merged: Story = {
  args: {
    run: showing(MERGED, [
      {
        at: '2026-10-12T17:09:00.000Z',
        actor: { kind: 'user', user: 'operator' },
        base: 'a1b2',
        head: 'b2c3',
        refused: 'its files are merged',
        items: [{ ...OWED.added, answer: 'decline', message: 'The title is cut.' }],
      },
    ]),
    width: 360,
  },
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getByRole('region', { name: 'Unaccepted' })).toBeVisible();
    await expect(within(canvasElement).queryByText(/--decline-file/)).toBeNull();
    await expect(canvasElement.querySelector('[data-late-no]')).toHaveTextContent('The title is cut.');
  },
};
