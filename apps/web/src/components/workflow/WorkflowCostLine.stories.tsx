import type { Meta, StoryObj } from '@storybook/react-vite';
import { delay, http, HttpResponse } from 'msw';
import { expect, userEvent, waitFor, within } from 'storybook/test';
import { atRest, settled } from '../../../.storybook/play';
import { WorkflowCostLine } from './WorkflowCostLine';
import { refusal } from '../../../.storybook/fixtures/refusal';

/**
 * A workflow's cost line, in the aside of its page, one story a state: none set, a line set, a Save still out and a write the api
 * refuses. A write waits in words alone, so nothing moves.
 */
const meta: Meta<typeof WorkflowCostLine> = {
  title: 'Pages/Workflow/CostLine',
  component: WorkflowCostLine,
  args: { factory: 'nemia', workflow: 'build', usd: null },
  decorators: [
    (Story) => (
      <div className="w-64 @container/page">
        <Story />
      </div>
    ),
  ],
};
export default meta;

type Story = StoryObj<typeof WorkflowCostLine>;

/** No line: it says so, Save waits for an amount, and there is nothing to clear. */
export const None: Story = {
  play: async ({ canvasElement }) => {
    const page = within(canvasElement);
    const field = page.getByRole('textbox', { name: 'Cost line of build, in dollars' });
    await expect(canvasElement.querySelector('[data-cost-line-said="none"]')).not.toBeNull();
    await expect(page.getByRole('button', { name: 'Save' })).toBeDisabled();
    await expect(page.queryByRole('button', { name: 'Clear' })).toBeNull();
    await userEvent.type(field, '12.5');
    await expect(field).toHaveFocus();
    await expect(page.getByRole('button', { name: 'Save' })).toBeEnabled();
    await userEvent.clear(field);
    await expect(page.getByRole('button', { name: 'Save' })).toBeDisabled();
    atRest();
  },
};

/** A line of $80: the field holds it, Save waits for another amount, and Clear is offered. */
export const Set: Story = {
  args: { usd: 80 },
  play: async ({ canvasElement }) => {
    const page = within(canvasElement);
    await expect(page.getByRole('textbox', { name: 'Cost line of build, in dollars' })).toHaveValue('$80.00');
    await expect(page.getByRole('button', { name: 'Save' })).toBeDisabled();
    await expect(page.getByRole('button', { name: 'Clear' })).toBeEnabled();
    atRest();
  },
};

/** A Save still out: it reads Saving…, draws the wait and takes no second press until the api answers. */
export const Saving: Story = {
  tags: ['network'],
  parameters: { msw: [http.get('/api/factories/:name', async () => delay('infinite'))] },
  play: async ({ canvasElement }) => {
    const page = within(canvasElement);
    await userEvent.type(page.getByRole('textbox', { name: 'Cost line of build, in dollars' }), '4');
    await userEvent.click(page.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(page.getByRole('button', { name: 'Saving…' })).toHaveAttribute('aria-disabled', 'true'));
    await expect(canvasElement.querySelector('[data-pending]')).not.toBeNull();
    await settled(canvasElement);
  },
};

/** A write the api refuses: said under the form as an alert, in the api's words. */
export const Refused: Story = {
  tags: ['network'],
  parameters: {
    msw: [
      http.get('/api/factories/:name', () =>
        HttpResponse.json(refusal(422, 'This factory does not offer build, so it sets no line for it.'), { status: 422 }),
      ),
    ],
  },
  play: async ({ canvasElement }) => {
    const page = within(canvasElement);
    await userEvent.type(page.getByRole('textbox', { name: 'Cost line of build, in dollars' }), '4');
    await userEvent.click(page.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(canvasElement.querySelector('[data-cost-line-refused]')).not.toBeNull());
    await expect(canvasElement.querySelector('[data-cost-line-refused]')).toHaveAttribute('role', 'alert');
    await settled(canvasElement);
  },
};
