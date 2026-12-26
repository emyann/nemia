import type { Meta, StoryObj } from '@storybook/react-vite';
import { ViewLine } from './ViewLine';

/** The line over what a step's page shows: its name, a few words of it, and the rule under both. */
const meta: Meta<typeof ViewLine> = {
  title: 'Run/StepViewLine',
  component: ViewLine,
  args: { name: 'findings', children: 'from outline, try 2' },
  render: (args) => (
    <div className="max-w-180">
      <ViewLine {...args} />
    </div>
  ),
};
export default meta;

/** A name and its words. */
export const Named: StoryObj<typeof meta> = {};

/** A long name in a phone's column: it breaks, and its words go under it. */
export const LongNarrow: StoryObj<typeof meta> = {
  args: { name: 'what-the-reader-must-know-before-the-first-page' },
  render: (args) => (
    <div style={{ width: 336 }}>
      <ViewLine {...args} />
    </div>
  ),
};
