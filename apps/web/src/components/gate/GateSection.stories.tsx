import type { Meta, StoryObj } from '@storybook/react-vite';
import { GateSection } from './GateSection';

/** One part of a gate: a hairline, its heading with what it says beside it, and what it holds. */
const meta: Meta<typeof GateSection> = {
  title: 'Run/GateSection',
  component: GateSection,
  args: { name: 'word', title: 'Your word', note: 'Optional; every later step is told it', children: 'Keep what I pinned.' },
};
export default meta;

type Story = StoryObj<typeof GateSection>;

/** Its heading, its note beside it, and what it holds under them. */
export const Noted: Story = {};
