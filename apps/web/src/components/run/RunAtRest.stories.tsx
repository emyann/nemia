import type { Meta, StoryObj } from '@storybook/react-vite';
import { QueryClientProvider } from '@tanstack/react-query';
import { http, HttpResponse } from 'msw';
import { expect } from 'storybook/test';
import { RunAtRest } from './RunAtRest';
import type { RunDetail } from '@/lib/runView';
import { clientFor, ENDS_ON_ITS_CLOSEOUT, MERGED } from '../../../.storybook/fixtures/runPage';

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

/** A merged build: what it made, and each capped step's spend against its cap on a rule. */
export const MadeAndSpent: Story = {
  args: { run: MERGED, width: 360 },
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-at-rest="made"]')).not.toBeNull();
    await expect(canvasElement.querySelector('[data-at-rest="spent"] [data-rule-bar]')).not.toBeNull();
  },
};

/** An intake: only what it made, nothing sent and nothing changed. */
export const OnlyMade: Story = {
  args: { run: ENDS_ON_ITS_CLOSEOUT, width: 360 },
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-at-rest="sent"]')).toBeNull();
  },
};
