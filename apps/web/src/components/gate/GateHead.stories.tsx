import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, waitFor, within } from 'storybook/test';
import { settled } from '../../../.storybook/play';
import { gateRun } from '../../../.storybook/fixtures/gate';
import { NOW } from '../../../.storybook/fixtures/steps';
import { stepPartOf } from '@/lib/stepPart';
import { GateHead } from './GateHead';

/** A gate's head at a width, under the run's title or under a page that has it. */
const Head = ({ title, width }: { title: string | null; width: number }) => {
  const run = gateRun({});
  return (
    <div style={{ width, maxWidth: '100%' }}>
      <GateHead run={run} step={run.steps[0]} head={stepPartOf(run, 'design', NOW, undefined, () => true).head} title={title} />
    </div>
  );
};

/** A gate's head: what is asked, of which run, who asks, since when and what it spent. Its session's facts open under the line. */
const meta: Meta<typeof Head> = {
  title: 'Run/GateHead',
  component: Head,
  args: { title: 'Drop what a finished run no longer needs', width: 640 },
};
export default meta;

type Story = StoryObj<typeof Head>;

/** Its session's facts opened. */
export const SessionOpen: Story = {
  play: async ({ canvasElement, userEvent }) => {
    await userEvent.click(within(canvasElement).getByRole('button', { name: 'Session' }));
    await waitFor(() => expect(canvasElement.querySelectorAll('[data-gate-session] [data-fact]')).toHaveLength(5));
    await settled(canvasElement);
  },
};

/** The same in a 360 px column. */
export const SessionOpenNarrow: Story = { ...SessionOpen, args: { width: 360 } };

/** On a page that says the run's title: what is asked is the heading. */
export const NoTitle: Story = {
  args: { title: null },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole('heading', { name: /Approve design/ })).toBeVisible();
  },
};
