import type { Meta, StoryObj } from '@storybook/react-vite';
import { Instant } from './Instant.tsx';

/** A moment in the page's words, whole on hover. */
const meta: Meta<typeof Instant> = {
  title: 'Look/Instant',
  component: Instant,
  args: { at: '2026-11-12T09:08:53.000Z', about: 'Started', className: 'font-mono' },
};
export default meta;

type Story = StoryObj<typeof Instant>;

/** Today: the time alone. */
export const Today: Story = {};

/** In another year: the day, the year and the time. */
export const AnotherYear: Story = { args: { at: '2025-12-31T16:10:00.000Z' } };
