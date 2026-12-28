import type { Meta, StoryObj } from '@storybook/react-vite';
import { PairMark } from './PairMark.tsx';
import { ON_CARD } from '../../stories/grounds.ts';

/** The mark of a before and an after, on a plate of the files strip. */
const meta: Meta<typeof PairMark> = { title: 'Look/PairMark', component: PairMark, args: {} };
export default meta;

/** The mark, on a card's ground. */
export const Mark: StoryObj<typeof PairMark> = {
  render: () => (
    <div style={ON_CARD}>
      <PairMark />
    </div>
  ),
};
