import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, waitFor, within } from 'storybook/test';
import { ACCESS_CLUSTER_BINDINGS, accessStands, ACCESS_ROLES, acts, CLUSTER_ROLES, written } from '../../../.storybook/fixtures/roles';
import { phone } from 'ui/stories/phone';
import { settled, takenForGood } from 'ui/stories/play';
import { heldBindingOf, heldRoleOf, rolesToBind } from '@/lib/roles';
import { BindRole } from './BindRole';

/** The dialog that binds a role to a user for the whole store: sent, and in a narrow window. */
const meta: Meta<typeof BindRole> = {
  title: 'Store/BindRole',
  component: BindRole,
  tags: ['network', 'overlay'],
  parameters: { msw: acts() },
  beforeEach: accessStands,
  render: (args) => (
    <div style={{ minHeight: 'calc(100dvh - 3rem)' }}>
      <BindRole {...args} />
    </div>
  ),
  args: {
    factory: null,
    roles: rolesToBind(null, [...ACCESS_ROLES, ...CLUSTER_ROLES].map(heldRoleOf)),
    bindings: ACCESS_CLUSTER_BINDINGS.map(heldBindingOf),
    isOpen: true,
    onClose: fn(),
  },
};
export default meta;

type Story = StoryObj<typeof BindRole>;

/**
 * The store's roles alone are offered, and the reach is said before Bind is pressed; pressed, the user joins whoever the store's binding
 * of the role names.
 */
export const Sent: Story = {
  play: async ({ args }) => {
    const body = within(document.body);
    const found = await body.findByRole('dialog', { name: 'Bind a role' });
    await takenForGood(found);
    const dialog = within(found);
    await expect(found.querySelector('[data-bind-reach]')).toBeVisible();
    await userEvent.click(dialog.getByRole('button', { name: /Role/ }));
    await waitFor(() => expect(body.getAllByRole('option').map((one) => one.textContent)).toEqual(['view', 'edit', 'admin', 'operator']));
    await userEvent.click(body.getByRole('option', { name: 'operator' }));
    await userEvent.type(dialog.getByRole('combobox', { name: 'User' }), 'sam');
    await userEvent.tab();
    await userEvent.click(dialog.getByRole('button', { name: 'Bind' }));
    await waitFor(() => expect(args.onClose).toHaveBeenCalled());
    await expect(written).toEqual([
      {
        at: 'clusterrolebindings/operator',
        body: {
          roleRef: { kind: 'ClusterRole', name: 'operator' },
          subjects: [
            { kind: 'Agent', name: 'operator' },
            { kind: 'User', name: 'sam' },
          ],
        },
      },
    ]);
    await settled(document.body);
  },
};

/** The same in a phone's window: the fields stack, the line is whole, and nothing is wider than the window. */
export const SentNarrow: Story = {
  ...Sent,
  beforeEach: async () => {
    accessStands();
    return phone();
  },
  play: async (context) => {
    await Sent.play?.(context);
    const line = document.body.querySelector('[data-bind-reach]')!;
    await expect(line.scrollWidth).toBeLessThanOrEqual(line.clientWidth);
    await expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(window.innerWidth);
  },
};
