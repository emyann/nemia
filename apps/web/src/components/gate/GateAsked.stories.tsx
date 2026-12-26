import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, waitFor, within } from 'storybook/test';
import { settled } from '../../../.storybook/play';
import { viewDrawn, WholePage, type PageArgs } from '../../../.storybook/stepWhole';

/** What a gate asks beside its questions, in the main view of the step's page: its files, its changes, its budgets and its things to do. */
const meta: Meta<PageArgs> = {
  title: 'Run/GateAsked',
  args: { place: 'gate', width: 1152, viewer: 'owner' },
  parameters: { at: '/runs/r-1/steps/design' },
  render: (args) => <WholePage {...args} />,
};
export default meta;

type Story = StoryObj<typeof meta>;

/** What the gate asks beside its questions: an amount typed there is kept while another chip is shown. */
export const AmountsAtItsGate: Story = {
  args: { place: 'gate' },
  parameters: { at: '/runs/r-1/steps/design?chip=gate' },
  play: async ({ canvas, canvasElement, userEvent }) => {
    const main = () => within(canvasElement.querySelector<HTMLElement>('[data-step-main]')!);
    const field = main().getAllByRole('textbox')[0];
    await userEvent.clear(field);
    await userEvent.type(field, '18');
    await userEvent.click(canvas.getByRole('radio', { name: 'spec' }));
    await waitFor(() => expect(viewDrawn(canvasElement)).toBe('out:root'));
    await userEvent.click(canvas.getByRole('link', { name: /Budgets/ }));
    await waitFor(() => expect(main().getAllByRole('textbox')[0]).toHaveValue('$18.00'));
    await settled(canvasElement);
  },
};
