/**
 * The dialog that binds a role of a factory to a user: the role, picked among those the viewer may hand on, and the user, one there is or
 * a name typed. It writes the binding named as the role is (`bindRole`), as a gate's Hand on does.
 */
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { CutComboBox, CutSelect, FormFields } from '@/components/look';
import { Body } from 'ui/ds';
import { bindRole, usersQuery } from '@/lib/api/roles';
import type { HeldBinding, HeldRole } from '@/lib/roles';
import { RoleDialog, RoleForm, useRoleWrite, type RoleWrite } from './RoleDialog';

/** What Bind asks: the role handed to the user. */
type Asked = { role: HeldRole; user: string };

/** The users the binding named as `role` is gives it to; none where that binding grants a role of the other kind. */
const holdersOf = (role: HeldRole | undefined, bindings: readonly HeldBinding[]) =>
  bindings
    .filter(
      (one) => one.kind === 'RoleBinding' && one.name === role?.name && one.roleRef.name === role.name && one.roleRef.kind === role.kind,
    )
    .flatMap((one) => one.subjects.flatMap((subject) => (subject.kind === 'User' ? [subject.name] : [])));

/**
 * The form: the role and the user, Bind once both are given and the user does not hold it by that binding yet, and Cancel. `owner`
 * holds the built-in admin and is never taken off a binding here, so is never put on one.
 */
function BindForm({ roles, bindings, write }: { roles: readonly HeldRole[]; bindings: readonly HeldBinding[]; write: RoleWrite<Asked> }) {
  const [picked, setPicked] = useState('');
  const [user, setUser] = useState('');
  const known = useQuery(usersQuery);
  const typed = user.trim();
  const role = roles.find(({ name }) => name === picked);
  const holders = holdersOf(role, bindings);
  const held = typed === 'owner' ? 'admin' : !write.pending && holders.includes(typed) ? picked : null;
  const off = role === undefined || typed === '' || held !== null;
  const suggestions = (known.data ?? [])
    .filter((name) => name !== 'owner' && !holders.includes(name) && name.includes(typed))
    .map((name) => ({ id: name, label: name }));
  const send = () => {
    if (!off && !write.pending) write.send({ role, user: typed });
  };
  return (
    <RoleForm label="Bind a role" data-bind-role write={write} not="Not bound" verb="Bind" isDisabled={off} onSend={send}>
      <FormFields columns={2}>
        <CutSelect label="Role" choices={roles.map(({ name }) => ({ id: name, label: name }))} value={picked} onChange={setPicked} />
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
      {held !== null && (
        <Body size="small" component="p" role="status" className="m-0 break-words">
          {typed} holds {held}
        </Body>
      )}
    </RoleForm>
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
  const write = useRoleWrite(({ role, user }: Asked) => bindRole(factory, role.name, user, 'on', role.kind), onClose);
  return (
    <RoleDialog title="Bind a role" isOpen={isOpen} pending={write.pending} onClose={write.close}>
      <BindForm roles={roles} bindings={bindings} write={write} />
    </RoleDialog>
  );
}
