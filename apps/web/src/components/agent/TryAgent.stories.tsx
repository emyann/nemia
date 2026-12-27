import { QueryClientProvider } from '@tanstack/react-query';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent, within } from 'storybook/test';
import { TryAgent, TryRun } from './TryAgent';
import { saysReading, Unread } from '../../../.storybook/unread';
import { critic, scribe } from '../../../.storybook/fixtures/agents';
import { runObjectQuery } from '@/lib/api/run';
import { seeded } from '../../../.storybook/fixtures/proposals';
import { noRuns } from '../../../.storybook/fixtures/runs';
import { onceDrawn } from '../../../.storybook/play';
import { RUN, RUN_READS } from '../../../.storybook/viewer';

/** Try it, under an agent's form: a brief and Try it for an agent of yours, or why it cannot be tried. */
const meta: Meta<typeof TryAgent> = { title: 'Store/TryAgent', component: TryAgent, args: { agent: scribe } };
export default meta;

type Story = StoryObj<typeof TryAgent>;

/** The run's reads, its one step filed. */
const FILED = { ...RUN, status: { ...RUN.status, steps: RUN.status.steps.map((step) => ({ ...step, taskId: 't-1' })) } };
const TRY_READS = [...RUN_READS.slice(1), [runObjectQuery(RUN.metadata.name).queryKey, FILED]] as const;

/** The same, the step having written nothing. */
const EMPTY = { ...FILED, status: { ...FILED.status, steps: FILED.status.steps.map((step) => ({ ...step, files: [] })) } };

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
  render: () => (
    <QueryClientProvider client={seeded(TRY_READS)}>
      <div style={{ width: 480 }}>
        <TryRun id={RUN.metadata.name} />
      </div>
    </QueryClientProvider>
  ),
  play: async ({ canvasElement }) => {
    const files = await onceDrawn(canvasElement, () => canvasElement.querySelector<HTMLElement>('[data-try-files]'));
    await expect(within(files).getByRole('link', { name: 'notes.md · 8.9 KB' })).toBeVisible();
    await expect(files.querySelector('[data-opens-view="notes.md"]')).not.toBeNull();
  },
};

/** A try that has written no file: its folder said empty. */
export const EmptyFolder: Story = {
  render: () => (
    <QueryClientProvider client={seeded([...RUN_READS.slice(1), [runObjectQuery(RUN.metadata.name).queryKey, EMPTY]])}>
      <div style={{ width: 480 }}>
        <TryRun id={RUN.metadata.name} />
      </div>
    </QueryClientProvider>
  ),
  play: async ({ canvasElement }) => {
    const files = await onceDrawn(canvasElement, () => canvasElement.querySelector<HTMLElement>('[data-try-files]'));
    await expect(files).toHaveTextContent('Its folder is empty.');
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
