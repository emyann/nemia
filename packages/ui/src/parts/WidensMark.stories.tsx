import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect } from 'storybook/test';
import { WidensMark } from './WidensMark.tsx';

/** The mark of a change that widens access: yellow while its proposal waits on the person, grey once it is judged. */
const meta: Meta<typeof WidensMark> = {
  title: 'Look/WidensMark',
  component: WidensMark,
};
export default meta;

type Story = StoryObj<typeof WidensMark>;

/** Waiting on the person: yellow. */
export const Waiting: Story = {
  args: { hue: 'yours' },
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-widens]')?.getAttribute('data-meaning')).toBe('yours');
  },
};

/** Judged: grey, since yellow says only what waits on the person. */
export const Judged: Story = {
  args: { hue: 'grey' },
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-widens]')?.getAttribute('data-meaning')).toBe('grey');
  },
};
