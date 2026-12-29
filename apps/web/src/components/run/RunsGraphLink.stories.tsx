import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect } from 'storybook/test';
import { failedRuns } from '../../../.storybook/fixtures/runsGraph';
import { graphIn, GraphInRoom } from '../../../.storybook/runsGraph';

/** A link in the meaning of the run it leaves. */
const meta: Meta<typeof GraphInRoom> = {
  title: 'Run/RunsGraphLink',
  component: GraphInRoom,
  tags: ['network'],
  args: { width: 1152, height: 520 },
  parameters: { msw: failedRuns },
};
export default meta;

type Story = StoryObj<typeof GraphInRoom>;

/** A finished run that failed, whose link is red, and an open one whose check failed, which waits on a person as its row says. */
export const FailedRun: Story = {
  play: async ({ canvasElement }) => {
    const graph = await graphIn(canvasElement);
    const says = [...graph.querySelectorAll('[data-link]')].map((link) => [
      link.getAttribute('data-link')!.split('>')[0].slice(-4),
      link.getAttribute('data-says'),
    ]);
    await expect(Object.fromEntries(says)).toEqual({ '3n28': 'done', csan: 'yours', yobs: 'yours', gc6p: 'failed' });
  },
};
