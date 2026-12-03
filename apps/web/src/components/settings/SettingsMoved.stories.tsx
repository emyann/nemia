import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, within } from 'storybook/test';
import { SettingsMoved } from './SettingsMoved';

/** The note at the end of Settings that says where Nemia's settings went. */
const meta: Meta<typeof SettingsMoved> = { title: 'Store/SettingsMoved', component: SettingsMoved, args: {} };
export default meta;

type Story = StoryObj<typeof SettingsMoved>;

/** The note, its link leading to her page. */
export const Default: Story = {
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getByRole('link', { name: "Nemia's own page" })).toHaveAttribute('href', '/nemia');
  },
};
