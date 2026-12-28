import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, waitFor, within } from 'storybook/test';
import { settled } from 'ui/stories/play';
import { stepAt, viewDrawn, WholePage, type PageArgs } from '../../../../.storybook/stepWhole';

/** The main view of a step's page on the page's own views, which no chip opens. */
const meta: Meta<PageArgs> = {
  title: 'Run/StepMain',
  args: { place: 'closeout', width: 1152, viewer: 'owner' },
  parameters: { at: stepAt('design') },
  render: (args) => <WholePage {...args} />,
};
export default meta;

type Story = StoryObj<typeof meta>;

/** The page's own views, each opened from the head: what the step was told, and its full report with its account open. */
export const FullReport: Story = {
  play: async ({ canvas, canvasElement, userEvent }) => {
    await userEvent.click(canvas.getByRole('link', { name: 'Instructions' }));
    await waitFor(() => expect(viewDrawn(canvasElement)).toBe('told'));
    await expect(canvas.queryAllByRole('radio', { checked: true }), 'no chip is on').toHaveLength(0);
    await userEvent.click(canvas.getByRole('link', { name: 'Its full report' }));
    await waitFor(() => expect(viewDrawn(canvasElement)).toBe('report'));
    await expect(canvas.getByText(/transcripts nobody opened/)).toBeVisible();
    await settled(canvasElement);
  },
};

/** What the step was told, from the head's own link. */
export const Instructions: Story = { args: { place: 'closeout' }, parameters: { at: `${stepAt('design')}?chip=told` } };

/** A thing asked for by its name, as a link to it does: the chip that holds it is shown, and the first is called report beside it. */
export const AskedByItsThing: Story = {
  args: { place: 'findings' },
  parameters: { at: `${stepAt('review')}?chip=thing:findings` },
  play: async ({ canvasElement }) => {
    await expect(viewDrawn(canvasElement)).toBe('out:field:findings');
    await expect(canvasElement.querySelector('[data-step-main]')).toHaveTextContent('A pinned run is removed with the rest.');
  },
};

/** What the gate asks beside its questions: an amount typed there is kept while another chip is shown. */
export const AmountsAtItsGate: Story = {
  args: { place: 'gate' },
  parameters: { at: `${stepAt('design')}?chip=gate` },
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
