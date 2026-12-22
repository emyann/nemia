import { QueryClientProvider } from '@tanstack/react-query';
import type { Meta, StoryObj } from '@storybook/react-vite';
import type { Wall } from 'objects';
import { expect, within } from 'storybook/test';
import { wallQuery } from '@/lib/api/wall';
import { seeded } from '../../../.storybook/fixtures/proposals';
import { BARE, WALLED_WITH_A_WORD } from '../../../.storybook/fixtures/wall';
import { WallMark } from './WallMark';

/** The mark on the ground of the machine bar, over the wall as the api answered it. */
const meta: Meta<{ wall: Wall }> = {
  title: 'Frame/WallMark',
  args: { wall: BARE },
  render: ({ wall }) => (
    <QueryClientProvider client={seeded([[wallQuery.queryKey, wall]])}>
      <div data-ground style={{ width: 120, height: 32, display: 'flex', alignItems: 'center' }}>
        <WallMark />
      </div>
    </QueryClientProvider>
  ),
};
export default meta;

/** Sessions run bare: the word, a link to the wall's row on Setup. */
export const Bare: StoryObj<{ wall: Wall }> = {
  play: async ({ canvasElement }) => {
    const mark = within(canvasElement).getByRole('link', { name: 'Bare: sessions run with no wall' });
    await expect(mark).toHaveAttribute('href', '/setup#wall');
  },
};

/** The machine walls its sessions, though a word stands: no mark. */
export const Walled: StoryObj<{ wall: Wall }> = {
  args: { wall: WALLED_WITH_A_WORD },
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-ground]')).toBeEmptyDOMElement();
  },
};
