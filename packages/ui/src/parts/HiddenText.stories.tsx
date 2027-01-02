import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect } from 'storybook/test';
import { HiddenText } from './HiddenText.tsx';

/** A text whose hidden characters are drawn as their codes, in the colour and the size of the text around them. */
const meta: Meta<typeof HiddenText> = {
  title: 'Look/HiddenText',
  component: HiddenText,
  args: { text: 'check\u{202E}st.\u{200B}ts' },
  decorators: [(Story) => <p style={{ width: 360, padding: 16 }}>{Story()}</p>],
};
export default meta;

type Story = StoryObj<typeof HiddenText>;

/** A direction-changing character and a zero-width one: each its code, and said aloud as a hidden character. */
export const Codes: Story = {
  play: async ({ canvasElement }) => {
    await expect(canvasElement.textContent).toBe('checkhidden character U+202Est.hidden character U+200Bts');
  },
};

/** A text with nothing hidden is drawn as it is, its emoji whole. */
export const Plain: Story = {
  args: { text: 'check.ts \u{1F469}\u{200D}\u{1F4BB}' },
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-hidden-character]')).toBeNull();
  },
};
