import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect } from 'storybook/test';
import { design } from '../../../../.storybook/fixtures/side';
import { TryPicker } from './TryPicker';

/** A step's tries, as many as `rounds` holds, each in the round it says, the last one current. */
const triesIn = (rounds: readonly number[]) =>
  rounds.map((round, i) => ({ ...design.tries[0], try: i + 1, round, current: i === rounds.length - 1 }));

/** What a story draws: the round of each try, the try shown, and the width of its place. */
type Args = { rounds: readonly number[]; shown: number; width: number };

/** Which try of a step its part shows: a quick choice, the tries by round. */
const meta: Meta<Args> = {
  title: 'Run/TryPicker',
  args: { rounds: [1, 1, 2], shown: 3, width: 640 },
  render: ({ rounds, shown, width }) => (
    <div style={{ width }}>
      <TryPicker step="design" tries={triesIn(rounds)} shown={shown} />
    </div>
  ),
};
export default meta;

/** Three tries in two rounds, the current one shown: one group, whatever the round. */
export const TwoRounds: StoryObj<typeof meta> = {
  play: async ({ canvas }) => {
    await expect(canvas.getAllByRole('radiogroup')).toHaveLength(1);
    await expect(canvas.getByRole('radio', { name: 'try 3 (current)' })).toBeChecked();
  },
};

/** Three rounds of one try each: a toggle a round. */
export const RoundsOfOneTry: StoryObj<typeof meta> = {
  args: { rounds: [1, 2, 3], shown: 2 },
  play: async ({ canvas }) => {
    await expect(canvas.getAllByRole('radio')).toHaveLength(3);
    await expect(canvas.getByRole('radio', { name: 'Round 2' })).toBeChecked();
  },
};

/** Eight tries in a narrow column: they wrap, and none passes it. */
export const ManyNarrow: StoryObj<typeof meta> = {
  args: { rounds: [1, 1, 1, 1, 1, 2, 2, 3], shown: 2, width: 336 },
  play: async ({ canvas, canvasElement }) => {
    const { right } = canvas.getByRole('radiogroup').getBoundingClientRect();
    for (const radio of canvas.getAllByRole('radio')) await expect(radio.getBoundingClientRect().right).toBeLessThanOrEqual(right + 0.5);
    await expect(canvasElement.scrollWidth).toBeLessThanOrEqual(canvasElement.clientWidth);
  },
};
