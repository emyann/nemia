import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, waitFor, within } from 'storybook/test';
import { atRest } from '../../../.storybook/play';
import { BUILTIN, FACTORY_ROLES, HELD_ROLES } from '../../../.storybook/fixtures/roles';
import { heldRoleOf } from '@/lib/roles';
import { RoleRules } from './RoleRules';

/** The roles on the Roles page: the built-in view, edit and admin, a factory's Role and the person's own, each with its rules folded. */
const meta: Meta<typeof RoleRules> = {
  title: 'Store/RoleRules',
  component: RoleRules,
  args: { roles: HELD_ROLES },
  render: (args) => (
    <div style={{ width: 960 }}>
      <RoleRules {...args} />
    </div>
  ),
};
export default meta;

type Story = StoryObj<typeof RoleRules>;

/** The built-in roles, each marked built-in and its rules folded: a closed fold draws no rule. */
export const Builtin: Story = {
  args: { roles: BUILTIN.map(heldRoleOf) },
  play: async ({ canvasElement, userEvent }) => {
    const table = within(canvasElement);
    await expect(canvasElement.querySelectorAll('[data-role-builtin]')).toHaveLength(3);
    await expect(canvasElement.querySelectorAll('[data-rule]'), 'a closed fold draws no rule').toHaveLength(0);
    const edit = canvasElement.querySelector<HTMLElement>('[data-role="edit"]')!;
    await userEvent.click(within(edit).getByRole('button', { name: /rules?/ }));
    const retry = await within(edit).findByText(/create runs\/retry/);
    await expect(retry.closest('[data-rule-resource]')?.querySelector('[data-rule-commands]')).toHaveTextContent('retry');
    await expect(table.getAllByText('store-wide').length).toBeGreaterThan(0);
    atRest();
  },
};

/** A factory's Role, a rule limited to the own run and one that names its names, its fold open. */
export const Written: Story = {
  args: { roles: FACTORY_ROLES.map(heldRoleOf) },
  play: async ({ canvasElement, userEvent }) => {
    const role = canvasElement.querySelector<HTMLElement>('[data-role="reviewer"]')!;
    await expect(role.querySelector('[data-role-builtin]')).toBeNull();
    await userEvent.click(within(role).getByRole('button', { name: /rules?/ }));
    await waitFor(() => expect(within(role).getByText(/own run only/)).toBeVisible());
    await expect(within(role).getByText(/named critic/)).toBeVisible();
    atRest();
  },
};

/** No role is read. */
export const None: Story = {
  args: { roles: [] },
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelectorAll('tbody tr[data-role]')).toHaveLength(0);
  },
};
