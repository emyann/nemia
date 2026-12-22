import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect } from 'storybook/test';
import { Body } from '@/components/ui/ds';
import { GateSection } from './GateSection';

/** One part of a gate: a hairline, its heading with what it says beside it, and what it holds; in the yours colour where a person acts. */
const meta: Meta<typeof GateSection> = {
  title: 'Run/GateSection',
  component: GateSection,
  args: { name: 'decide', title: 'Decide', note: 'Nothing open: it asks you nothing' },
};
export default meta;

type Story = StoryObj<typeof GateSection>;

/** With nothing to hold: its heading and its note say it all. */
export const HeadingAlone: Story = {};

/** One that asks a person to act, over what there is to do. */
export const Yours: Story = {
  args: { title: 'For you to do', note: '1 card', yours: true, children: <Body size="medium">File one card.</Body> },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole('heading', { name: 'For you to do' })).toBeVisible();
  },
};
