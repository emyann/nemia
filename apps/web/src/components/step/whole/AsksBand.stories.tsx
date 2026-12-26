import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect } from 'storybook/test';
import type { PAGES } from '../../../../.storybook/fixtures/stepWhole';
import { Region, stepAt } from '../../../../.storybook/stepWhole';
import { AsksBand } from './AsksBand';

/** What a story draws: the place the step stands in, and the width of the region. */
type Args = { place: keyof typeof PAGES; width: number };

/** What a step asks of a person beside a gate. */
const meta: Meta<Args> = {
  title: 'Run/StepAsksBand',
  args: { place: 'stopped', width: 336 },
  parameters: { at: stepAt('design') },
  render: (args) => <Region {...args} draw={(at) => <AsksBand {...at} asked={false} />} />,
};
export default meta;

type Story = StoryObj<typeof meta>;

/** A step that stopped to ask, with no gate: the form that answers it. */
export const Asks: Story = {
  play: async ({ canvas }) => expect(canvas.getByRole('region', { name: 'What design asks of you' })).toBeVisible(),
};

/** Its answer sent and not picked up yet: that alone, and no form. */
export const Sent: Story = {
  args: { place: 'sent' },
  play: async ({ canvas, canvasElement }) => {
    await expect(canvasElement.querySelector('[data-asks-band]')).not.toBeEmptyDOMElement();
    await expect(canvas.queryByRole('button'), 'nothing is left to press').toBeNull();
    await expect(canvas.queryByRole('region', { name: 'What design asks of you' })).toBeNull();
  },
};
