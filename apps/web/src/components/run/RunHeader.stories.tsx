import type { Meta, StoryObj } from '@storybook/react-vite';
import { QueryClientProvider } from '@tanstack/react-query';
import { http, HttpResponse } from 'msw';
import { expect, userEvent, waitFor, within } from 'storybook/test';
import { working } from '@/lib/atWork';
import { container } from '@/lib/meaning';
import type { RunDetail } from '@/lib/runView';
import { LATE, owesClient } from '../../../.storybook/fixtures/owes';
import { IN_FLIGHT } from '../../../.storybook/fixtures/runPage';
import { settled } from '../../../.storybook/play';
import { RunHeader } from './RunHeader';

/** The api taking a skip. */
const SKIPS = http.put('/api/namespaces/:namespace/runs/:name/conditions/:condition', ({ params }) =>
  HttpResponse.json({ duty: { name: String(params.condition), phase: 'teardown', try: 1, state: 'done', reason: null } }),
);

/** A run's head inside an article, as its page holds it, at a narrow column (360 px) and a wide window (1280 px). */
const meta: Meta<{ run: RunDetail }> = {
  title: 'Run/RunHeader',
  tags: ['network'],
  render: ({ run }) => (
    <QueryClientProvider client={owesClient()}>
      <div className="space-y-6">
        {[360, 1280].map((width) => (
          <article key={width} data-width={width} style={{ width, maxWidth: '100%', containerType: 'inline-size', containerName: 'page' }}>
            <RunHeader run={run} />
          </article>
        ))}
      </div>
    </QueryClientProvider>
  ),
};
export default meta;
type Story = StoryObj<typeof meta>;

/** The one duty the run still owed skipped: its box goes, and the focus is on the run's title. */
export const LastSkipped: Story = {
  args: { run: LATE },
  parameters: { msw: [SKIPS] },
  play: async ({ canvasElement }) => {
    const heads = [...canvasElement.querySelectorAll<HTMLElement>('[data-width]')];
    await expect(heads).toHaveLength(2);
    for (const head of heads) {
      await userEvent.click(within(head).getByRole('button', { name: 'Skip preview-gone…' }));
      await userEvent.click(within(head).getByRole('button', { name: 'Skip' }));
      await waitFor(() => expect(head.querySelector('[data-run-owes]')).toBeNull());
      await expect(head.querySelector('[data-run-title]')).toHaveFocus();
      await expect(head.scrollWidth).toBeLessThanOrEqual(head.clientWidth);
    }
    await settled(canvasElement);
  },
};

/** Whether the run's tag is in the hue of what runs, at both widths. */
const tagAlive = (canvasElement: HTMLElement) =>
  [...canvasElement.querySelectorAll('[data-run-state]')].map((tag) =>
    container.alive.split(' ').every((name) => tag.classList.contains(name)),
  );

/** A session is at work: the tag is violet. */
export const AtWork: Story = {
  args: { run: IN_FLIGHT },
  play: async ({ canvasElement }) => {
    await expect(tagAlive(canvasElement)).toEqual([true, true]);
  },
};

/** The run goes on and its one step's check waits on a condition: nothing of it runs here, so the tag is at rest. */
export const WaitsOnACondition: Story = {
  args: {
    run: {
      ...IN_FLIGHT,
      steps: IN_FLIGHT.steps.map((step) => (working(IN_FLIGHT, step) ? { ...step, reason: 'Checking', checking: 'condition' } : step)),
    },
  },
  play: async ({ canvasElement }) => {
    await expect(tagAlive(canvasElement)).toEqual([false, false]);
  },
};
