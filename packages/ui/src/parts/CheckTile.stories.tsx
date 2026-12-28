import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect } from 'storybook/test';
import { atRest } from '../../stories/play.ts';
import { CheckTile, CheckTileGroup } from './CheckTile.tsx';

/** The tiles a story draws: three places answers may go, the last of which cannot be picked. */
type Tiles = { chosen: string[]; layout: 'row' | 'column'; width: number };

/** Several choices among a few, each a tile with its title and its line: the twin of the radio tile for a question that takes any. */
const meta: Meta<Tiles> = {
  title: 'Look/CheckTile',
  args: { chosen: [], layout: 'column', width: 420 },
  render: ({ chosen, layout, width }) => (
    <div style={{ width, padding: 8 }}>
      <CheckTileGroup label="Where the answers go" defaultValue={chosen} layout={layout}>
        <CheckTile value="retry" title="retry" description="Into the next try, as its brief." />
        <CheckTile value="gate" title="gate" description="With the approval, for the steps after it." />
        <CheckTile value="chat" title="chat" isDisabled description="This run has no conversation to carry them." />
      </CheckTileGroup>
    </div>
  ),
};
export default meta;

type Story = StoryObj<typeof meta>;

/** None chosen yet: each tile a stop of its own, Space choosing the one in focus, the disabled one faded apart from the others. */
export const NoneChosen: Story = {
  play: async ({ canvas, userEvent }) => {
    const boxes = canvas.getAllByRole('checkbox');
    for (const box of boxes) await expect(box).not.toBeChecked();
    await expect(boxes[2]).toBeDisabled();
    await userEvent.tab();
    await expect(boxes[0]).toHaveFocus();
    await userEvent.keyboard(' ');
    await expect(boxes[0]).toBeChecked();
    await userEvent.tab();
    await expect(boxes[1]).toHaveFocus();
    atRest();
  },
};

/** Two chosen, a check in the place of each one's number: pressing a chosen tile anywhere takes it back, the other kept. */
export const TwoChosen: Story = {
  args: { chosen: ['retry', 'gate'] },
  play: async ({ canvas, userEvent }) => {
    const [retry, gate] = canvas.getAllByRole('checkbox');
    await expect(retry).toBeChecked();
    await expect(gate).toBeChecked();
    await userEvent.click(retry.closest('label')!);
    await expect(retry).not.toBeChecked();
    await expect(gate).toBeChecked();
    atRest();
  },
};

/** All side by side where each has the room. */
export const InARow: Story = { args: { chosen: ['gate'], layout: 'row', width: 740 } };

/** A question that takes several: a chosen option's letter gives way to the check, and is still read. */
export const Question: Story = {
  args: { width: 480 },
  render: ({ width }) => (
    <div style={{ width, padding: 8 }}>
      <CheckTileGroup label="Where do the answers go?" defaultValue={['retry', 'gate']} layout="column">
        <CheckTile value="retry" letter="a" note="Its pick" title="retry" description="Into the next try, as its brief." />
        <CheckTile value="gate" letter="b" title="gate" description="With the approval, for the steps after it." />
        <CheckTile value="chat" letter="c" title="chat" description="Into the conversation, where the person asked." />
      </CheckTileGroup>
    </div>
  ),
  play: async ({ canvas }) => {
    const [retry, , chat] = canvas.getAllByRole('checkbox');
    await expect(retry).toHaveAccessibleName(/^a retry Its pick/);
    await expect(chat).toHaveAccessibleName(/^c chat/);
  },
};
