import { QueryClientProvider } from '@tanstack/react-query';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { http, HttpResponse } from 'msw';
import { expect, userEvent, waitFor, within } from 'storybook/test';
import { TryAgent, TryRun } from './TryAgent';
import { saysReading, Unread } from '../../../.storybook/unread';
import { critic, scribe } from '../../../.storybook/fixtures/agents';
import { runObjectQuery } from '@/lib/api/run';
import { seeded } from '../../../.storybook/fixtures/proposals';
import { noRuns } from '../../../.storybook/fixtures/runs';
import { onceDrawn } from 'ui/stories/play';
import { NAMED, RUN, RUN_READS } from '../../../.storybook/viewer';

/** Try it, under an agent's form: a brief and Try it for an agent of yours, or why it cannot be tried. */
const meta: Meta<typeof TryAgent> = { title: 'Store/TryAgent', component: TryAgent, args: { agent: scribe } };
export default meta;

type Story = StoryObj<typeof TryAgent>;

/** The bytes of the files the try left. */
const BYTES = NAMED.reduce((sum, file) => sum + ('size' in file ? (file.size ?? 0) : 0), 0);

/** The reads of a run whose one step is filed and left `count` files. */
const triedReads = (count: number) => {
  const products = { count, size: 0, gone: 0, deeper: false, error: null };
  const steps = RUN.status.steps.map((step) => ({ ...step, taskId: 't-1', products }));
  return [...RUN_READS.slice(1), [runObjectQuery(RUN.metadata.name).queryKey, { ...RUN, status: { ...RUN.status, steps } }]] as const;
};

/** Never tried: Try it held until a brief is written, no run of it read. */
export const NoBrief: Story = {
  tags: ['network'],
  parameters: { msw: noRuns },
  play: async ({ canvasElement }) => {
    const panel = within(canvasElement);
    await expect(panel.getByRole('button', { name: 'Try it' })).toBeDisabled();
    await userEvent.type(panel.getByRole('textbox', { name: 'Brief' }), 'Write the notes of the last change.');
    await expect(panel.getByRole('button', { name: 'Try it' })).toBeEnabled();
  },
};

/** The repository's: why it cannot be tried, and the line that copies it to yours. */
export const Untried: Story = { args: { agent: critic } };

/** A try under way: the files it has written, each a chip that opens the viewer. */
export const Files: Story = {
  tags: ['network'],
  parameters: {
    msw: [
      http.get('/api/runs/:run/steps/:step', () =>
        HttpResponse.json({ files: { count: NAMED.length, size: BYTES, gone: 0, items: NAMED, next: null } }),
      ),
    ],
  },
  render: () => (
    <QueryClientProvider client={seeded(triedReads(NAMED.length))}>
      <div style={{ width: 480 }}>
        <TryRun id={RUN.metadata.name} />
      </div>
    </QueryClientProvider>
  ),
  play: async ({ canvasElement }) => {
    const files = await onceDrawn(canvasElement, () => canvasElement.querySelector<HTMLElement>('[data-try-files]'));
    await waitFor(() => expect(within(files).getByRole('link', { name: 'notes.md · 8.9 KB' })).toBeVisible());
    await expect(files.querySelector('[data-opens-view="notes.md"]')).not.toBeNull();
  },
};

/** A try that has handed on no file, and says so. */
export const NoFile: Story = {
  render: () => (
    <QueryClientProvider client={seeded(triedReads(0))}>
      <div style={{ width: 480 }}>
        <TryRun id={RUN.metadata.name} />
      </div>
    </QueryClientProvider>
  ),
  play: async ({ canvasElement }) => {
    const files = await onceDrawn(canvasElement, () => canvasElement.querySelector<HTMLElement>('[data-try-files]'));
    await expect(files).toHaveTextContent('It handed on no file.');
  },
};

/** A try started, its run still read: the shape of its box. */
export const ReadingTheTry: Story = {
  render: () => (
    <Unread>
      <div style={{ width: 480 }}>
        <TryRun id="r-try" />
      </div>
    </Unread>
  ),
  play: saysReading('Reading the try…'),
};
