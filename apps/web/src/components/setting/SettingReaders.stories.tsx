import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, within } from 'storybook/test';
import { SETTINGS, SettingsGround } from '../../../.storybook/fixtures/factorySettings';
import { SettingReaders } from './SettingReaders';

/** What each story is given: the setting whose readers are drawn, and whether every file of the factory was read. */
type Args = { name: string; unread: boolean };

/** Who reads a setting, said over its field: each reader a link, nothing, or not known. */
const meta: Meta<Args> = {
  title: 'Factory/Setting readers',
  args: { name: 'heat', unread: false },
  render: ({ name, unread }) => (
    <SettingsGround read={unread ? { ...SETTINGS, unread: [{ file: 'nemia.yaml', message: 'line 4 does not parse.' }] } : SETTINGS}>
      {(read) => <SettingReaders read={read} readers={read.settings.find((one) => one.name === name)?.readers ?? []} />}
    </SettingsGround>
  ),
};
export default meta;
type Story = StoryObj<typeof meta>;

/** Shared by two workflows and a program: how many read it, then each, a step leading to its page. */
export const Shared: Story = {
  play: async ({ canvasElement }) => {
    await expect(canvasElement).toHaveTextContent('Read by 3');
    await expect(within(canvasElement).getByRole('link', { name: 'cast/pour' })).toHaveAttribute(
      'href',
      '/factories/nemia/workflows/repo/cast/pour',
    );
    await expect(within(canvasElement).getByRole('link', { name: 'ship/load' })).toHaveAttribute(
      'href',
      '/factories/nemia/workflows/repo/ship/load',
    );
    await expect(canvasElement).toHaveTextContent('program watch');
  },
};

/** Nothing reads it, every file having been read. */
export const Unused: Story = {
  args: { name: 'shift' },
  play: async ({ canvasElement }) => {
    await expect(canvasElement).toHaveTextContent('Nothing reads it.');
  },
};

/** No reader found, and a file that could not be read: it may read it, and the row does not say that nothing does. */
export const FileUnread: Story = {
  args: { name: 'shift', unread: true },
  play: async ({ canvasElement }) => {
    await expect(canvasElement).not.toHaveTextContent('Nothing reads it.');
    await expect(canvasElement.querySelector('[data-setting-unread]')).toHaveTextContent('line 4 does not parse.');
  },
};
