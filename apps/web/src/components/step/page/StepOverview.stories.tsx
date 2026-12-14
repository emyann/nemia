import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn } from 'storybook/test';
import { StepOverview } from './StepOverview';
import { PLACE, REVIEW, StepGround } from '../../../../.storybook/fixtures/stepPage';

/** A step's Overview: the five layers, the checks chain, the keys, and an aside of its agent, file and newest runs. */
const meta: Meta<typeof StepOverview> = {
  title: 'Pages/StepPage/StepOverview',
  component: StepOverview,
  args: { page: REVIEW, place: PLACE, lines: 6, onFile: fn() },
  render: (args) => (
    <StepGround width={1100}>
      <StepOverview {...args} />
    </StepGround>
  ),
};
export default meta;

type Story = StoryObj<typeof StepOverview>;

/** The layers in order, the checks in order with the condition marked, and the file's press opens the File tab. */
export const Told: Story = {
  play: async ({ canvasElement, args, userEvent }) => {
    await expect([...canvasElement.querySelectorAll('[data-layer]')].map((row) => row.getAttribute('data-layer'))).toEqual([
      'instructions',
      'custom',
      'folder',
      'factory',
      'policy',
    ]);
    await expect(canvasElement.querySelector('[data-check="ci"] [data-waits]'), 'ci waits on its condition').not.toBeNull();
    await userEvent.click(canvasElement.querySelector<HTMLElement>('[data-open-file]')!);
    await expect(args.onFile).toHaveBeenCalled();
  },
};
