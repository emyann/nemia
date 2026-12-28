import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, waitFor } from 'storybook/test';
import { settled } from '../../../.storybook/play';
import { COPY_REST_MS } from '@/lib/useCopy';
import { CopyButton } from './CopyButton';

/** The press that copies a line, and says so for a moment. */
const meta: Meta<typeof CopyButton> = {
  title: 'Look/CopyButton',
  component: CopyButton,
  args: { text: 'shop open the-corner', what: 'the command' },
};
export default meta;

type Story = StoryObj<typeof CopyButton>;

/** At rest: it offers to copy. */
export const Resting: Story = {};

/** Just copied: a check in place of its glyph, held here past the moment it lasts. */
export const Copied: Story = {
  beforeEach: () => {
    const later = window.setTimeout.bind(window);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: async () => {} }, configurable: true });
    window.setTimeout = ((run: () => void, ms?: number) => (ms === COPY_REST_MS ? 0 : later(run, ms))) as typeof window.setTimeout;
    return () => {
      window.setTimeout = later;
      Reflect.deleteProperty(navigator, 'clipboard');
    };
  },
  play: async ({ canvas, canvasElement, userEvent }) => {
    await userEvent.click(canvas.getByRole('button', { name: 'Copy: shop open the-corner' }));
    await waitFor(() => expect(canvas.getByTitle('Copied')).toBeVisible());
    await settled(canvasElement);
  },
};
