import type { Meta, StoryObj } from '@storybook/react-vite';
import { http, HttpResponse } from 'msw';
import { expect, fn, waitFor, within } from 'storybook/test';
import { NewWorkflowForm } from './NewWorkflowForm';
import { floating } from '../../../.storybook/floating';

/** The new workflow's form, which the dialog of New workflow loads as it first opens, one story a state. */
const meta: Meta<typeof NewWorkflowForm> = {
  title: 'Factory/NewWorkflowForm',
  component: NewWorkflowForm,
  decorators: [floating],
  tags: ['network'],
  args: { folder: '/work/nemia/mine', onCreated: fn(), onClose: fn() },
  render: (args) => (
    <div className="bg-surface-container" style={{ width: 640, maxWidth: '100%' }}>
      <NewWorkflowForm {...args} />
    </div>
  ),
};
export default meta;

type Story = StoryObj<typeof NewWorkflowForm>;

/** Every field empty: the two places as radios with neither chosen, and Make it held. */
export const Empty: Story = {
  play: async ({ canvasElement }) => {
    const form = within(canvasElement);
    await expect(form.getAllByRole('radio').filter((radio) => (radio as HTMLInputElement).checked)).toHaveLength(0);
    await expect(form.getByRole('button', { name: 'Make it' })).toBeDisabled();
  },
};

/** In a phone's column: the two names and the two places each stand one under the other, and nothing is cut. */
export const Narrow: Story = {
  render: (args) => (
    <div className="bg-surface-container" style={{ width: 360 }}>
      <NewWorkflowForm {...args} />
    </div>
  ),
  play: async ({ canvasElement }) => {
    const form = within(canvasElement).getByRole('form', { name: 'New workflow' });
    await expect(form.scrollWidth).toBeLessThanOrEqual(form.clientWidth);
    const names = ['Workflow name', 'First step'].map((name) => within(form).getByRole('textbox', { name }));
    for (const [above, below] of [names, within(form).getAllByRole('radio')].map((pair) =>
      pair.map((one) => one.getBoundingClientRect()),
    )) {
      await expect(below.left).toBe(above.left);
      await expect(below.top).toBeGreaterThanOrEqual(above.bottom);
    }
  },
};

/** Refused: a name taken. The api's words stand above the button, what was typed stays, and nothing is said to be made. */
export const Refused: Story = {
  parameters: {
    msw: [
      http.put('/api/workflows/:name', () =>
        HttpResponse.json(
          {
            apiVersion: 'nemia/v1',
            kind: 'Status',
            status: 'Failure',
            message: 'a workflow named triage is there already: pick another name',
            reason: 'AlreadyExists',
            code: 409,
          },
          { status: 409 },
        ),
      ),
    ],
  },
  play: async ({ args, canvasElement, userEvent }) => {
    const form = within(canvasElement);
    await userEvent.type(form.getByRole('textbox', { name: 'Description' }), 'Sort what comes in');
    await userEvent.type(form.getByRole('textbox', { name: 'Workflow name' }), 'triage');
    await userEvent.type(form.getByRole('textbox', { name: 'First step' }), 'read');
    await userEvent.type(form.getByRole('textbox', { name: 'Instructions' }), 'Read each card.');
    await userEvent.click(form.getByRole('radio', { name: /Plain folders/ }));
    await userEvent.click(form.getByRole('button', { name: 'Make it' }));
    await waitFor(() => expect(canvasElement.querySelector('[data-refused]')).toHaveTextContent('triage'));
    await expect(form.getByRole('textbox', { name: 'Workflow name' })).toHaveValue('triage');
    await expect(args.onCreated).not.toHaveBeenCalled();
  },
};
