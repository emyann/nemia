import type { Decorator } from '@storybook/react-vite';
import { FormsFloat } from '@/components/look';

/** Draws a story's form as the floating surface it opens in does, where the story draws the form alone: its buttons at the right. */
export const floating: Decorator = (Story) => (
  <FormsFloat>
    <Story />
  </FormsFloat>
);
