import type { Meta, StoryObj } from '@storybook/react-vite';
import { QueryClientProvider } from '@tanstack/react-query';
import { expect, within } from 'storybook/test';
import { stepToldQuery, stepTriesQuery } from '@/lib/api/run';
import { stepStamp } from '@/lib/lifecyclePath';
import { seeded } from '../../../.storybook/fixtures/proposals';
import { RunBody } from './RunBar';
import { CODES, runOf, stepOf, tryOf } from '../../../.storybook/fixtures/steps';

/** A run at its gate: it asks a person to approve its one step, which the bar lists and points to. */
const AT_GATE = runOf(stepOf(CODES.gate, [tryOf(1, CODES.gate, true, null)], true));

/** The same run as the api answers its object: its steps as rows, which the bar opens by reading their tries. */
const ROWS = { ...AT_GATE, steps: AT_GATE.steps.map((step) => ({ ...step, read: false, tries: [] })) };

/** What the frame's bar holds of a run: what it asks of a person, each step a line names a button; its steps, each a button; its brief. */
const meta: Meta<typeof RunBody> = {
  title: 'Run/RunBar',
  component: RunBody,
  args: { id: AT_GATE.id, run: ROWS, error: null },
  render: (args) => (
    <QueryClientProvider
      client={seeded(
        AT_GATE.steps.flatMap((step) => [
          [
            stepTriesQuery(AT_GATE.id, step.name, stepStamp(step)).queryKey,
            AT_GATE.steps.find((s) => s.name === step.name)!.tries,
          ] as const,
          [stepToldQuery(AT_GATE.id, step.name, stepStamp(step)).queryKey, null] as const,
        ]),
      )}
    >
      <div style={{ width: 400 }} className="space-y-4">
        <RunBody {...args} />
      </div>
    </QueryClientProvider>
  ),
};
export default meta;

/** A run at its gate: the ask, pointing to its step, and its steps, each pressed to show it in the bar. */
export const AtItsGate: StoryObj<typeof meta> = {
  play: async ({ canvasElement }) => {
    const bar = within(canvasElement);
    await expect(bar.getByRole('region', { name: 'Steps' })).toBeInTheDocument();
    await expect(canvasElement.querySelector(`button[data-step="${AT_GATE.steps[0].name}"]`)).not.toBeNull();
  },
};
