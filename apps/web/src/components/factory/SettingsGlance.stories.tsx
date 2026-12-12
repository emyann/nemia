import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, within } from 'storybook/test';
import { SettingsGlance } from './SettingsGlance';
import { programs, settingsFactory } from '../../../.storybook/fixtures/settings';

/** The status line under a factory's name: Template, Programs, Nemia and Access, each a label over its value. */
const meta: Meta<typeof SettingsGlance> = {
  title: 'Factory/SettingsGlance',
  component: SettingsGlance,
  args: { factory: settingsFactory(), programs: programs(false), nemiaOn: true },
  render: (args) => (
    <div className="@container/page" style={{ width: 720 }}>
      <SettingsGlance {...args} />
    </div>
  ),
};
export default meta;

type Story = StoryObj<typeof meta>;

/** A templated factory with a program running. */
export const WithTemplate: Story = {
  play: async ({ canvasElement }) => {
    const page = within(canvasElement);
    for (const label of ['Template', 'Programs', 'Nemia', 'Access'])
      await expect(page.getByRole('link', { name: new RegExp(label) })).toBeVisible();
    await expect(page.getByText('1 running')).toBeVisible();
  },
};

/** An upgrade waiting and a program Down. */
export const Upgrading: Story = {
  args: {
    factory: settingsFactory({ upgrade: { from: '3.10.0', to: '3.11.0', conflicts: [] }, access: 'refuse' }),
    programs: programs(true),
    nemiaOn: false,
  },
  play: async ({ canvasElement }) => {
    const page = within(canvasElement);
    await expect(page.getByText('Upgrading to 3.11.0')).toBeVisible();
    await expect(page.getByText('1 down')).toBeVisible();
    await expect(page.getByText('Enforce')).toBeVisible();
  },
};

/** No template: no Template and no Programs. */
export const WithoutTemplate: Story = {
  args: { factory: settingsFactory({ template: null }), programs: undefined },
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).queryByRole('link', { name: /Template/ })).toBeNull();
  },
};
