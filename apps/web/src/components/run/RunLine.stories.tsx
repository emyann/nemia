import type { Meta, StoryObj } from '@storybook/react-vite';
import { QueryClientProvider } from '@tanstack/react-query';
import { http, HttpResponse } from 'msw';
import { expect } from 'storybook/test';
import { RunLine } from './RunLine';
import type { RunDetail } from '@/lib/runView';
import { clientFor, ENDS_ON_ITS_CLOSEOUT, FAILED, HANDS_ON, MERGED } from '../../../.storybook/fixtures/runPage';

/** The line under a run's title, said once: the conditions it met, what it made, or where it stands. */
const meta: Meta<{ run: RunDetail; width: number }> = {
  title: 'Run/RunLine',
  tags: ['network'],
  parameters: {
    msw: [http.get('/api/runs/:runId/decision', () => HttpResponse.json({ nothing: 'its branch is already on its base' }))],
  },
  render: ({ run, width }) => (
    <QueryClientProvider client={clientFor(run)}>
      <div style={{ width, maxWidth: '100%', containerType: 'inline-size', containerName: 'page' }}>
        <RunLine run={run} />
      </div>
    </QueryClientProvider>
  ),
};
export default meta;
type Story = StoryObj<typeof meta>;

/** A build that merged: every met condition of its wait, in the wait's order. */
export const Met: Story = {
  args: { run: MERGED, width: 640 },
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-run-line="met"]')).not.toBeNull();
  },
};

/** An intake that ended on its closeout: what it made. */
export const Made: Story = {
  args: { run: ENDS_ON_ITS_CLOSEOUT, width: 640 },
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-run-line="made"]')).not.toBeNull();
  },
};

/** A run that failed: where it stands, linked to the step that says it. */
export const Stands: Story = {
  args: { run: FAILED, width: 640 },
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-run-line="stands"]')).not.toBeNull();
  },
};

/** An intake that handed on: what it sent. */
export const Sent: Story = {
  args: { run: HANDS_ON, width: 640 },
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-run-line="sent"]')).not.toBeNull();
  },
};
