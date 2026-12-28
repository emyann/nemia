/**
 * The dialog that binds a role of a factory to a user: the role, picked among those the viewer may hand on, and the user, one there is or
 * a name typed. It writes the binding named as the role is (`bindRole`), as a gate's Hand on and `nemia bind` do.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { CutComboBox, CutSelect, Form, FormFields } from '@/components/look';
import { Body, Button } from '@/components/ui/ds';
import { ACCESS_KEY, bindRole, usersQuery } from '@/lib/api/roles';
import type { HeldBinding, HeldRole } from '@/lib/roles';
import { NotWritten } from './RoleBindings';
import { RoleDialog } from './RoleDialog';

/** What Bind asks: the role handed to the user. */
type Asked = { role: string; user: string };

/** The users the binding named as `role` is gives it to. */
const holdersOf = (role: string, bindings: readonly HeldBinding[]) =>
  bindings
    .filter((one) => one.kind === 'RoleBinding' && one.name === role && one.roleRef.name === role)
    .flatMap((one) => one.subjects.flatMap((subject) => (subject.kind === 'User' ? [subject.name] : [])));

/** The form: the role and the user, Bind once both are given and the user does not hold it by that binding yet, and Cancel. */
function BindForm({
  roles,
  bindings,
  pending,
  error,
  onBind,
  onCancel,
}: {
  roles: readonly HeldRole[];
  bindings: readonly HeldBinding[];
  pending: boolean;
  error: Error | null;
  onBind: (asked: Asked) => void;
  onCancel: () => void;
}) {
  const [role, setRole] = useState('');
  const [user, setUser] = useState('');
  const known = useQuery(usersQuery);
  const typed = user.trim();
  const holders = holdersOf(role, bindings);
  const held = holders.includes(typed);
  const off = role === '' || typed === '' || held;
  const suggestions = (known.data ?? [])
    .filter((name) => name !== 'owner' && !holders.includes(name) && name.includes(typed))
    .map((name) => ({ id: name, label: name }));
  const send = () => {
    if (!off && !pending) onBind({ role, user: typed });
  };
  return (
    <Form
      label="Bind a role"
      data-bind-role
      refusal={error && <NotWritten error={error} not="Not bound" />}
      action={{
        label: 'Bind',
        onSend: send,
        pending,
        isDisabled: off,
        beside: (
          <Button variant="outlined" isDisabled={pending} onPress={onCancel}>
            Cancel
          </Button>
        ),
      }}
    >
      <FormFields columns={2}>
        <CutSelect label="Role" choices={roles.map(({ name }) => ({ id: name, label: name }))} value={role} onChange={setRole} />
        <CutComboBox
          label="User"
          text={user}
          onText={setUser}
          suggestions={suggestions}
          reading={known.isPending}
          onPick={setUser}
          onSubmit={send}
        />
      </FormFields>
      {held && (
        <Body size="small" component="p" role="status" className="m-0 break-words">
          {typed} holds {role}
        </Body>
      )}
    </Form>
  );
}

/**
 * Bind a role, open over the page: it closes once the page has read the new holder, and stays with what was typed where the write is
 * refused.
 */
export function BindRole({
  factory,
  roles,
  bindings,
  isOpen,
  onClose,
}: {
  factory: string;
  /** The roles offered, those the viewer may hand on. */
  roles: readonly HeldRole[];
  bindings: readonly HeldBinding[];
  isOpen: boolean;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const bind = useMutation({
    mutationFn: ({ role, user }: Asked) => bindRole(factory, role, user, 'on'),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ACCESS_KEY });
      onClose();
    },
  });
  const close = () => {
    bind.reset();
    onClose();
  };
  return (
    <RoleDialog title="Bind a role" isOpen={isOpen} pending={bind.isPending} onClose={close}>
      <BindForm
        roles={roles}
        bindings={bindings}
        pending={bind.isPending}
        error={bind.error}
        onBind={(asked) => bind.mutate(asked)}
        onCancel={close}
      />
    </RoleDialog>
  );
}
