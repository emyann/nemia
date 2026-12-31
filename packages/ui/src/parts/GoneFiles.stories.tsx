import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect } from 'storybook/test';
import { GONE } from '../../stories/handed.ts';
import { GoneFiles } from './Files.tsx';

type Args = Parameters<typeof GoneFiles>[0] & { width: number };

/** The files with nothing to open: removed, lost, lost with no size known, and a path no one serves; each word and size whole. */
const meta: Meta<Args> = {
  title: 'Run/GoneFiles',
  args: { files: [...GONE, { path: 'RESPONSE.md' }], width: 960 },
  render: ({ width, files }) => (
    <div style={{ width, maxWidth: '100%', padding: 16 }} data-place>
      <GoneFiles files={files} />
    </div>
  ),
};
export default meta;

type Story = StoryObj<Args>;

/** In a wide column. */
export const Wide: Story = {
  play: async ({ canvasElement }) => {
    const rows = [...canvasElement.querySelectorAll('li')];
    await expect(rows.map((row) => row.dataset['artifact'])).toEqual(['removed', 'lost', 'lost', 'path']);
    await expect(rows[1]).toHaveTextContent(/whole\.logLost · 51\.2 KB$/);
    await expect(rows[2]).toHaveTextContent(/Lost$/);
    await expect(canvasElement.querySelectorAll('[title]')).toHaveLength(rows.length);
    const place = canvasElement.querySelector<HTMLElement>('[data-place]')!;
    await expect(place.scrollWidth).toBeLessThanOrEqual(place.clientWidth);
  },
};

/** In a phone's column: the names give way. */
export const Narrow: Story = { ...Wide, args: { width: 360 } };
