import type { Meta, StoryObj } from '@storybook/react-vite';
import { Actor } from './Actor.tsx';

/** Who made a write, on one line: a glyph of who it is, and their name. */
const meta: Meta<typeof Actor> = {
  title: 'Look/Actor',
  component: Actor,
  args: { actor: { kind: 'user', user: 'robin', token: 'laptop' } },
};
export default meta;

type Story = StoryObj<typeof Actor>;

/** A person, on the token they presented. */
export const Person: Story = {};

/** An agent, by the run and the step its session worked in. */
export const Agent: Story = { args: { actor: { kind: 'agent', agent: 'courier', run: 'the-morning-round-2e13', step: 'pack' } } };

/** A factory, by its name. */
export const Factory: Story = { args: { actor: { kind: 'factory', factory: 'bakery' } } };
