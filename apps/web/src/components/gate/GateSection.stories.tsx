import type { Meta, StoryObj } from '@storybook/react-vite';
import { GateSection } from './GateSection';

/** One part of a gate: a hairline, its heading with what it says beside it, and what it holds. */
const meta: Meta<typeof GateSection> = {
  title: 'Run/GateSection',
  component: GateSection,
  args: { name: 'decide', title: 'Decide', note: 'Nothing open: it asks you nothing' },
};
export default meta;

type Story = StoryObj<typeof GateSection>;

/** With nothing to hold: its heading and its note say it all. */
export const HeadingAlone: Story = {};
