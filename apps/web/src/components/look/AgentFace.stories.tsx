import type { Meta, StoryObj } from '@storybook/react-vite';
import { AgentFace } from './AgentFace';

/** An agent's face, drawn from its name. */
const meta: Meta<typeof AgentFace> = { title: 'Look/AgentFace', component: AgentFace, args: { name: 'courier', size: 96 } };
export default meta;

type Story = StoryObj<typeof AgentFace>;

/** On its grey round. */
export const OnItsRound: Story = {};

/** On its own backdrop, in the colours of the face. */
export const OnItsPlate: Story = { args: { plate: true } };
