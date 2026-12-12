import type { Meta, StoryObj } from '@storybook/react-vite';
import { StatsChecks } from './StatsChecks';

/** The Checks tab of a factory's Stats page while it is being built: it says so, and reads nothing. */
const meta: Meta<typeof StatsChecks> = {
  title: 'Pages/StatsChecks',
  component: StatsChecks,
  args: { factory: 'nemia', range: 7, span: { from: '2026-12-05', to: '2026-12-11' }, row: undefined },
};
export default meta;

/** The coming state. */
export const Coming: StoryObj<typeof StatsChecks> = {};
