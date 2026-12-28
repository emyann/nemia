import type { Meta, StoryObj } from '@storybook/react-vite';
import { SentAsk, SentWord } from './SentAsk';

/** An ask that is sent and that the run has not picked up yet, drawn where its action was. */
const meta: Meta<typeof SentAsk> = {
  title: 'Look/SentAsk',
  component: SentAsk,
  args: { sent: { step: 'pack', said: 'Your answer is sent. The run picks it up next.' } },
};
export default meta;

type Story = StoryObj<typeof SentAsk>;

/** On its step's own surface: the step, the word and what happens next. */
export const Asked: Story = {};

/** The word alone, as a row or a card says it. */
export const WordAlone: Story = { render: () => <SentWord /> };
