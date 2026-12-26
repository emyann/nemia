import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, waitFor } from 'storybook/test';
import { settled } from '../../../../.storybook/play';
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

/** A thing asked for by its name, as a link to it does: the chip that holds it is shown, though the first chip wears its name too. */
export const AskedByItsThing: Story = {
  args: { place: 'findings' },
  parameters: { at: `${stepAt('review')}?chip=thing:findings` },
  play: async ({ canvasElement }) => {
    await expect(viewDrawn(canvasElement)).toBe('out:field:findings');
    await expect(canvasElement.querySelector('[data-step-main]')).toHaveTextContent('A pinned run is removed with the rest.');
  },
};
