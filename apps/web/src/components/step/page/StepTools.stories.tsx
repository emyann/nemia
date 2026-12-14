import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, waitFor, within } from 'storybook/test';
import { StepTools } from './StepTools';
import { REVIEW, StepGround } from '../../../../.storybook/fixtures/stepPage';

/** The step's own fence: a text filter and an All, Allowed, Denied switch over rules grouped by tool. */
const meta: Meta<typeof StepTools> = {
  title: 'Pages/StepPage/StepTools',
  component: StepTools,
  args: { rules: REVIEW.shares.step.rules },
  render: (args) => (
    <StepGround width={1100}>
      <StepTools {...args} />
    </StepGround>
  ),
};
export default meta;

type Story = StoryObj<typeof StepTools>;

/** Typing keeps the groups of that tool, whatever the case. */
export const Filtered: Story = {
  play: async ({ canvasElement, userEvent }) => {
    await userEvent.type(within(canvasElement).getByRole('textbox', { name: 'Filter' }), 'WEBFETCH');
    await waitFor(() =>
      expect([...new Set([...canvasElement.querySelectorAll('[data-tool]')].map((one) => one.getAttribute('data-tool')))]).toEqual([
        'WebFetch',
      ]),
    );
  },
};

/** Where no rule is left, it says so. */
export const NoRule: Story = {
  args: { rules: [] },
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-no-rules]')).not.toBeNull();
  },
};
