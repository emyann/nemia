import { QueryClientProvider } from '@tanstack/react-query';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, within } from 'storybook/test';
import { SettingsWaits } from './SettingsWaits';
import { seeded } from '../../../.storybook/fixtures/proposals';
import { mayRestart, programs, settingsFactory } from '../../../.storybook/fixtures/settings';

/** What waits on the person above a factory's tabs. */
const meta: Meta<typeof SettingsWaits> = {
  title: 'Factory/SettingsWaits',
  component: SettingsWaits,
  args: { factory: settingsFactory(), programs: programs(true), rulesError: null },
  render: (args) => (
    <QueryClientProvider client={seeded([mayRestart(programs(true).filter(({ status }) => status?.phase === 'Down'))])}>
      <div className="@container/page" style={{ width: 720 }}>
        <SettingsWaits {...args} />
      </div>
    </QueryClientProvider>
  ),
};
export default meta;

type Story = StoryObj<typeof meta>;

/** A program Down, with its own message and Restart. */
export const ProgramDown: Story = {
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getByText('base-ci exited 1: gh is not logged in')).toBeVisible();
    await expect(within(canvasElement).getByRole('button', { name: 'Restart base-ci' })).toBeVisible();
  },
};

/** The factory's own file that does not read. */
export const FileDoesNotRead: Story = {
  args: { factory: settingsFactory({ error: 'factory.yaml line 4: workflows must be a list' }), programs: [] },
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-wait="error"]')).not.toBeNull();
  },
};
