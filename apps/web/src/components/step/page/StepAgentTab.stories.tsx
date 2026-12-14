import type { Meta, StoryObj } from '@storybook/react-vite';
import { http, HttpResponse } from 'msw';
import { expect, within } from 'storybook/test';
import { StepAgentTab } from './StepAgentTab';
import { NO_AGENT, PLACE, REVIEW, StepGround } from '../../../../.storybook/fixtures/stepPage';

/** The Agent tab: the agent as hired, its skills, its instructions and its own fence, with Hire and Fire beside it. */
const meta: Meta<typeof StepAgentTab> = {
  title: 'Pages/StepPage/StepAgentTab',
  component: StepAgentTab,
  args: { page: { ...REVIEW, hired: 'reviewer' }, place: PLACE },
  render: (args) => (
    <StepGround read={args.page} width={1100}>
      <StepAgentTab {...args} />
    </StepGround>
  ),
};
export default meta;

type Story = StoryObj<typeof StepAgentTab>;

/** Hired: the agent, Fire beside it, and the step's override beside its model. */
export const Hired: Story = {
  play: async ({ canvasElement }) => {
    await within(canvasElement).findByText('Fire');
    await expect(canvasElement.querySelectorAll('[data-verdict="deny"] li').length).toBe(45);
    await expect(canvasElement.querySelector('[data-mcp="linear"]'), "the agent's own server").not.toBeNull();
  },
};

/** With no factory picked, each factory that hires into the step is linked, and nothing is marked hired. */
export const HiredElsewhere: Story = {
  args: { page: { ...REVIEW, factory: null, hired: null, hiredIn: [{ factory: 'acme', agent: 'reviewer' }] }, place: {} },
  tags: ['network'],
  parameters: { msw: [http.get('/api/namespaces/default/agents/reviewer', () => new HttpResponse(null, { status: 404 }))] },
  play: async ({ canvasElement }) => {
    await within(canvasElement).findByText(/Hired into this step by/);
    await expect(canvasElement.querySelector('[data-hired-in="acme"]')).not.toBeNull();
    await expect(canvasElement.querySelector('[data-hired]')).toBeNull();
  },
};

/** A file that names no agent says so. */
export const None: Story = {
  args: { page: NO_AGENT },
  play: async ({ canvasElement }) => {
    await within(canvasElement).findByText("This step's file names no agent.");
  },
};
