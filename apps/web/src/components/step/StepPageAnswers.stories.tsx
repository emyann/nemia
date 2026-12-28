import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, within } from 'storybook/test';
import { atRest } from 'ui/stories/play';
import { fits, stepAt, viewDrawn, WholePage, type PageArgs } from '../../../.storybook/stepWhole';

/** A step's page while its gate waits on the viewer: the closeout is answered there too, and the gate holds the same answer. */
const meta: Meta<PageArgs> = {
  title: 'Run/StepPageAnswers',
  parameters: { at: stepAt('design') },
  args: { place: 'closeoutAnswers', width: 1152, viewer: 'owner' },
  render: (args) => <WholePage {...args} />,
};
export default meta;

type Story = StoryObj<typeof meta>;

const amountIn = (root: HTMLElement) =>
  within(root.querySelector<HTMLElement>('[data-step-main]')!).getByRole('textbox', { name: 'The budget of implement, in dollars' });

/** An amount typed in the closeout is in the gate's field, which its one press sends. */
export const Budgets: Story = {
  play: async ({ canvas, canvasElement, userEvent }) => {
    await userEvent.clear(amountIn(canvasElement));
    await userEvent.type(amountIn(canvasElement), '9');
    await expect(viewDrawn(canvasElement)).not.toBe('gate');
    await userEvent.click(canvas.getByRole('link', { name: /^Budgets/ }));
    await expect(viewDrawn(canvasElement)).toBe('gate');
    await expect(amountIn(canvasElement)).toHaveValue('$9.00');
    await userEvent.click(canvasElement.querySelector('[data-plate-side="out"] [data-chip]')!);
    await expect(amountIn(canvasElement)).toHaveValue('$9.00');
    await fits(canvasElement);
    atRest();
  },
};

/** The same in a phone's column. */
export const BudgetsNarrow: Story = { ...Budgets, args: { width: 360 } };
