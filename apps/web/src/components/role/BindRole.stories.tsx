import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, waitFor, within } from 'storybook/test';
import {
  ACCESS_BINDINGS,
  ACCESS_ROLES,
  accessStands,
  accessStandsWith,
  acts,
  bindingOf,
  CLUSTER_ROLES,
  ESCALATES,
  FACTORY,
  roleOf,
  written,
} from '../../../.storybook/fixtures/roles';
import { phone } from 'ui/stories/phone';
import { settled, takenForGood } from 'ui/stories/play';
import { heldBindingOf, heldRoleOf, rolesToBind } from '@/lib/roles';
import { BindRole } from './BindRole';

/**
 * The dialog that binds a role to a user, open: at rest, sent, sent with an end, a role's first binding, a user who holds the role,
 * `owner`, a binding in the way, refused, and in a narrow window.
 */
const meta: Meta<typeof BindRole> = {
  title: 'Factory/BindRole',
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
    factory: FACTORY,
    roles: rolesToBind(FACTORY, [...ACCESS_ROLES, ...CLUSTER_ROLES].map(heldRoleOf)),
    bindings: ACCESS_BINDINGS.map(heldBindingOf),
    isOpen: true,
    onClose: fn(),
  },
};
export default meta;

type Story = StoryObj<typeof BindRole>;

/** The dialog, once it has taken the focus for good. */
const opened = async () => {
  const dialog = await within(document.body).findByRole('dialog', { name: 'Bind a role' });
  await takenForGood(dialog);
  return within(dialog);
};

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
    await expect(document.body.querySelector('[data-bind-reach]')).toBeNull();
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

/** The binding named as the role is, which gives it to `kim` with no end. */
const SIGNER = bindingOf('signer', 'signer', [
  { kind: 'User', name: 'owner' },
  { kind: 'User', name: 'kim' },
]);

/** The role's own binding names the user with no end; one asked now is written in its place, the others left. */
export const Until: Story = {
  args: { bindings: [...ACCESS_BINDINGS, SIGNER].map(heldBindingOf) },
  beforeEach: accessStandsWith({ bindings: [SIGNER] }),
  play: async ({ args }) => {
    const dialog = await filled('signer', 'kim');
    await userEvent.click(dialog.getByRole('button', { name: /Ends/ }));
    await userEvent.click(await within(document.body).findByRole('option', { name: 'After' }));
    await expect(dialog.queryByRole('status')).toBeNull();
    await userEvent.click(dialog.getByRole('button', { name: 'Bind' }));
    await waitFor(() => expect(args.onClose).toHaveBeenCalled());
    const body = written[0]?.body as { subjects: { name: string; expiresAt?: string }[] };
    await expect(body.subjects.filter((one) => one.expiresAt !== undefined).map((one) => one.name)).toEqual(['kim']);
    await settled(document.body);
  },
};

/** A role no binding is named as: the binding is created, granting the role picked, here a ClusterRole, to the user alone. */
export const First: Story = {
  play: async ({ args }) => {
    await filled('view', 'sam{Enter}');
    await waitFor(() => expect(args.onClose).toHaveBeenCalled());
    await expect(written).toEqual([
      { at: 'rolebindings/view', body: { roleRef: { kind: 'ClusterRole', name: 'view' }, subjects: [{ kind: 'User', name: 'sam' }] } },
    ]);
    await settled(document.body);
  },
};

/** A Role of the factory named as a ClusterRole is, and the binding of that name, which gives the ClusterRole to `kim`. */
const EDIT = roleOf('edit', [{ resources: ['runs'], resourceNames: [], verbs: ['get'] }]);
const EDIT_BOUND = bindingOf('edit', 'edit', [{ kind: 'User', name: 'kim' }], 'ClusterRole');

/** The binding of the role's name grants a ClusterRole of that name: nothing is written, and the dialog says which it grants. */
export const AnotherKind: Story = {
  args: {
    roles: rolesToBind(FACTORY, [...ACCESS_ROLES, EDIT, ...CLUSTER_ROLES].map(heldRoleOf)),
    bindings: [...ACCESS_BINDINGS, EDIT_BOUND].map(heldBindingOf),
  },
  beforeEach: accessStandsWith({ roles: [EDIT], bindings: [EDIT_BOUND] }),
  play: async ({ args }) => {
    const dialog = await filled('edit', 'kim');
    await expect(dialog.queryByRole('status')).toBeNull();
    await userEvent.click(dialog.getByRole('button', { name: 'Bind' }));
    await waitFor(() =>
      expect(
        dialog
          .getAllByRole('alert')
          .map((one) => one.textContent)
          .join(''),
      ).toMatch(/ClusterRole edit/),
    );
    await expect(written).toEqual([]);
    await expect(args.onClose).not.toHaveBeenCalled();
    await settled(document.body);
  },
};

/** `owner` typed, whom the page never takes off a binding: Bind is off, and Enter writes nothing. */
export const Owner: Story = {
  play: async () => {
    const dialog = await filled('signer', 'owner{Enter}');
    await expect(dialog.getByRole('button', { name: 'Bind' })).toBeDisabled();
    await expect(dialog.getByRole('status')).toHaveTextContent('owner holds admin');
    await expect(written).toEqual([]);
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
