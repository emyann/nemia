import type { Meta, StoryObj } from '@storybook/react-vite';
import { QueryClientProvider } from '@tanstack/react-query';
import { http, HttpResponse } from 'msw';
import { expect } from 'storybook/test';
import { StepRows } from './StepRows';
import type { RunDetail } from '@/lib/runView';
import { clientFor, MERGED, WITHOUT_ONE } from '../../../.storybook/fixtures/runPage';

/** A run's steps, a row for each that did work; two or more nodes that did nothing fold into one line. */
const meta: Meta<{ run: RunDetail; width: number }> = {
  title: 'Run/StepRows',
  tags: ['network'],
  parameters: {
    msw: [http.get('/api/runs/:runId/decision', () => HttpResponse.json({ nothing: 'its branch is already on its base' }))],
  },
  render: ({ run, width }) => (
    <QueryClientProvider client={clientFor(run)}>
      <div style={{ width, maxWidth: '100%', containerType: 'inline-size', containerName: 'page' }}>
        <StepRows run={run} />
      </div>
    </QueryClientProvider>
  ),
};
export default meta;
type Story = StoryObj<typeof meta>;

/** Two rows and a land wait, with the two idle nodes folded into one line. */
export const WithAFold: Story = {
  args: { run: MERGED, width: 640 },
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelectorAll('[data-step-row]').length).toBe(3);
    await expect(canvasElement.querySelector('[data-step-fold="2"]')?.textContent).toContain('2 more');
  },
};

/** A run that went on without a step that stopped: its row says omitted, among the rows of the steps that did their work. */
export const WithoutAStep: Story = {
  args: { run: WITHOUT_ONE, width: 640 },
  play: async ({ canvasElement }) => {
    const rows = [...canvasElement.querySelectorAll('[data-step-row]')];
    await expect(rows.filter((one) => one.textContent.includes('omitted')).length).toBe(1);
    await expect(rows.length).toBe(4);
  },
};

/** The same run in a narrow column: the word stays whole on the row's second line. */
export const WithoutAStepNarrow: Story = { args: { run: WITHOUT_ONE, width: 360 } };

/** The same rows at a narrow column: each fact and its end take a second line. */
export const WithAFoldNarrow: Story = { args: { run: MERGED, width: 360 } };
