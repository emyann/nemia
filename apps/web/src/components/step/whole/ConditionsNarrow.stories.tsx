import type { Meta, StoryObj } from '@storybook/react-vite';
import { ConditionsAt, HOLDS, NAMES, type ConditionsArgs } from '../../../../.storybook/conditionsAt';

/** The conditions of a wait in a phone's column: each a row that wraps, its words under its name and its result. */
const meta: Meta<ConditionsArgs> = {
  title: 'Run/ConditionsNarrow',
  args: { names: NAMES.met, width: 336 },
  render: (args) => <ConditionsAt {...args} />,
};
export default meta;

type Story = StoryObj<typeof meta>;

/** Every condition met. */
export const Met: Story = { play: HOLDS.met };

/** A condition nothing is written for yet, in its place among the others. */
export const NotWritten: Story = { args: { names: NAMES.notWritten }, play: HOLDS.notWritten };

/** A condition that failed, with the names of its fixes. */
export const FailedWithFixes: Story = { args: { names: NAMES.failed }, play: HOLDS.failed };

/** A condition that links out to what it is about, in a new tab. */
export const LinksOut: Story = { args: { names: NAMES.linksOut }, play: HOLDS.linksOut };

/** A condition whose program is down: why, and the command that writes it by hand. */
export const ByHand: Story = { args: { names: NAMES.byHand }, play: HOLDS.byHand };

/** A long name, result, message and subject: the message whole, the others inside their columns. */
export const LongMessage: Story = { args: { names: NAMES.long }, play: HOLDS.long };
