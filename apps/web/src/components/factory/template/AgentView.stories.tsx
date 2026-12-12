import { expect, waitFor } from 'storybook/test';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { noSideways, viewOf, shaped } from '../../../../.storybook/appliedTab';
import { appliedSeeded, millFactory } from '../../../../.storybook/fixtures/applied';
import { AgentView } from './AgentView';

/** The part as the Template tab draws it, one story a state, wide and at 360 pixels. Nothing moves. */
const meta: Meta<typeof AgentView> = {
  title: 'Factory/TemplateAgentView',
  component: AgentView,
  parameters: { layout: 'fullscreen' },
};
export default meta;

type Story = StoryObj<typeof meta>;

/** An agent: its role, description, model and effort, skills, and the steps it is hired into. */
export const Agent: Story = {
  render: () => shaped(appliedSeeded(millFactory(), {}), 1100, 'agent:smith'),
  play: async ({ canvasElement }) => {
    await waitFor(() => expect(viewOf(canvasElement)).toBe('agent'));
    await expect(canvasElement.querySelector('[data-agent-line="Hired into"]')?.textContent).toContain('ship/load');
    await expect(canvasElement.querySelector('[data-agent-line="Model"]')?.textContent).toContain('sonnet');
  },
};

/** The same at 360 pixels: the definition list stacks. */
export const AgentNarrow: Story = {
  render: () => shaped(appliedSeeded(millFactory(), {}), 360, 'agent:courier'),
  play: async ({ canvasElement }) => {
    await waitFor(() => expect(viewOf(canvasElement)).toBe('agent'));
    await expect(canvasElement.querySelector('[data-agent-line="Hired into"]')?.textContent).toContain('No step');
    await noSideways();
  },
};
