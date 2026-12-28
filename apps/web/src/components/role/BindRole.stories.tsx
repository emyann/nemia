import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, waitFor, within } from 'storybook/test';
import {
  ACCESS_BINDINGS,
  ACCESS_ROLES,
  accessStands,
  acts,
  CLUSTER_ROLES,
  ESCALATES,
  FACTORY,
  written,
} from '../../../.storybook/fixtures/roles';
import { phone } from '../../../.storybook/phone';
import { settled } from '../../../.storybook/play';
import { heldBindingOf, heldRoleOf, rolesToBind } from '@/lib/roles';
import { BindRole } from './BindRole';

/** The dialog that binds a role to a user, open: at rest, sent, a user who holds the role, refused, and in a narrow window. */
const meta: Meta<typeof BindRole> = {
  title: 'Factory/BindRole',
  component: BindRole,
  tags: ['network', 'overlay'],
  parameters: { msw: acts() },
  beforeEach: accessStands,
  render: (args) => (
    <div style={{ minHeight: 752 }}>
      <BindRole {...args} />
    </div>
  ),
  args: {
    factory: FACTORY,
    roles: rolesToBind(FACTORY, [...ACCESS_ROLES, ...CLUSTER_ROLES].map(heldRoleOf)),
    bindings: ACCESS_BINDINGS.map(heldBindingOf),
    isOpen: true,
    onClose: fn(),
  },
};
export default meta;

type Story = StoryObj<typeof BindRole>;

/** The dialog, once it is drawn. */
const opened = async () => within(await within(document.body).findByRole('dialog', { name: 'Bind a role' }));

/** Picks the role `role` and types the user `user`. */
const filled = async (role: string, user: string) => {
  const dialog = await opened();
  await userEvent.click(dialog.getByRole('button', { name: /Role/ }));
  await userEvent.click(await within(document.body).findByRole('option', { name: role }));
  await userEvent.type(dialog.getByRole('combobox', { name: 'User' }), user);
  await userEvent.tab();
  return dialog;
};

/** Nothing given: Bind is off, and the roles are the factory's, then the store's. */
export const AtRest: Story = {
  play: async () => {
    const dialog = await opened();
    await expect(dialog.getByRole('button', { name: 'Bind' })).toBeDisabled();
    await userEvent.click(dialog.getByRole('button', { name: /Role/ }));
    await waitFor(() =>
      expect(
        within(document.body)
          .getAllByRole('option')
          .map((one) => one.textContent),
      ).toEqual(['reviewer', 'signer', 'view', 'edit', 'admin', 'operator']),
    );
    await userEvent.keyboard('{Escape}');
    await settled(document.body);
  },
};

/** A role and a user given and Enter pressed: the user joins whoever the role's binding names, and the dialog closes. */
export const Sent: Story = {
  play: async ({ args }) => {
    await filled('reviewer', 'sam{Enter}');
    await waitFor(() => expect(args.onClose).toHaveBeenCalled());
    await expect(written).toEqual([
      {
        at: 'rolebindings/reviewer',
        body: {
          roleRef: { kind: 'Role', name: 'reviewer' },
          subjects: [
            { kind: 'Agent', name: 'critic' },
            { kind: 'Step', workflow: 'build', name: 'review' },
            { kind: 'User', name: 'sam' },
          ],
        },
      },
    ]);
    await settled(document.body);
  },
};

/** A user the role's own binding names: said, Bind is off, and Enter writes nothing. */
export const Held: Story = {
  args: { bindings: ACCESS_BINDINGS.map((one) => heldBindingOf({ ...one, metadata: { ...one.metadata, name: one.spec.roleRef.name } })) },
  play: async () => {
    const dialog = await filled('signer', 'kim{Enter}');
    await expect(written).toEqual([]);
    await expect(dialog.getByRole('status')).toHaveTextContent('kim holds signer');
    await expect(dialog.getByRole('button', { name: 'Bind' })).toBeDisabled();
    await settled(document.body);
  },
};

/** Refused: the api's words in the dialog, which stays with what was typed. */
export const Refused: Story = {
  parameters: { msw: acts({ refused: ESCALATES }) },
  play: async ({ args }) => {
    const dialog = await filled('signer', 'sam');
    await userEvent.click(dialog.getByRole('button', { name: 'Bind' }));
    await waitFor(() => expect(document.body.querySelector('[data-refused]')).toHaveTextContent(ESCALATES));
    await expect(dialog.getByRole('combobox', { name: 'User' })).toHaveValue('sam');
    await expect(args.onClose).not.toHaveBeenCalled();
    await settled(document.body);
  },
};

/** The same in a phone's window: the fields stack, and nothing is wider than the window. */
export const RefusedNarrow: Story = {
  ...Refused,
  beforeEach: phone,
  play: async (context) => {
    await Refused.play?.(context);
    await expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(window.innerWidth);
  },
};
