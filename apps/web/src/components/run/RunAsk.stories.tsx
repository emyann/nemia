import type { Meta, StoryObj } from '@storybook/react-vite';
import { QueryClientProvider } from '@tanstack/react-query';
import { http, HttpResponse } from 'msw';
import { expect } from 'storybook/test';
import { RunAsk } from './RunAsk';
import type { RunDetail } from '@/lib/runView';
import { clientFor, WAITS_ON_YOU } from '../../../.storybook/fixtures/runPage';

/** What a run asks of a person, in one frame: the gate's words and its one filled action. */
const meta: Meta<{ run: RunDetail; width: number }> = {
  title: 'Run/RunAsk',
  tags: ['network'],
  parameters: {
    msw: [http.get('/api/runs/:runId/decision', () => HttpResponse.json({ nothing: 'its branch is already on its base' }))],
  },
  render: ({ run, width }) => (
    <QueryClientProvider client={clientFor(run)}>
      <div style={{ width, maxWidth: '100%', containerType: 'inline-size', containerName: 'page' }}>
        <RunAsk run={run} />
      </div>
    </QueryClientProvider>
  ),
};
export default meta;
type Story = StoryObj<typeof meta>;

/** A run at its gate: one frame, with Approve its one filled action. */
export const AtItsGate: Story = {
  args: { run: WAITS_ON_YOU, width: 640 },
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelectorAll('[data-run-ask]').length).toBe(1);
    await expect(canvasElement.querySelector('[data-run-ask-form] [data-gate-place="page"]')).not.toBeNull();
  },
};
