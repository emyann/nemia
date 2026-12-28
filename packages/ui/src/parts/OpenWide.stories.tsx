import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect } from 'storybook/test';
import { inATab } from '../facts/opens.ts';
import { OpenWide } from './OpenWide.tsx';

/** The press that opens a file in the viewer, a link to where it opens. */
const meta: Meta<typeof OpenWide> = {
  title: 'Look/OpenWide',
  component: OpenWide,
  args: { id: 'orders.md', link: { href: '/?view=orders.md' } },
};
export default meta;

type Story = StoryObj<typeof OpenWide>;

/** Over the page it stands on. */
export const OverThePage: Story = {
  play: async ({ canvas }) => {
    const link = canvas.getByRole('link', { name: 'Open wide' });
    await expect(link).toHaveAttribute('href', '/?view=orders.md');
    await expect(link).not.toHaveAttribute('target');
  },
};

/** In a new tab, where the page is not the file's own. */
export const InANewTab: Story = {
  args: { link: inATab('/runs/r-1?view=orders.md') },
  play: async ({ canvas }) => expect(canvas.getByRole('link', { name: 'Open wide' })).toHaveAttribute('target', '_blank'),
};
