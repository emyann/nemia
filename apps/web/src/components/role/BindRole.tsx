/**
 * The dialog that binds a role to a user in a factory, or for the whole store, whose reach it says: the role, picked among those the viewer
 * may hand on, and the user, one there is or a name typed, and when it ends. It writes the binding named as the role is (`bindRole`), as a
 * gate's Hand on does.
 */
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { SuggestField, CutDialog, SelectField, FormFields } from '@/components/look';
import { Body } from 'ui/ds';
import { useNow } from 'ui/parts';
import { bindRole, usersQuery } from '@/lib/api/roles';
import { endsAt, NO_END } from '@/lib/ends';
import type { HeldBinding, HeldRole } from '@/lib/roles';
import { EndsField } from './EndsField';
import { RoleForm, useRoleWrite, type RoleWrite } from './RoleForm';

/** What Bind asks: the role handed to the user, until `expiresAt`, null for no end. */
type Asked = { role: HeldRole; user: string; expiresAt: string | null };

/**
 * The users the binding named as `role` is, in `factory` or for the whole store, gives it to, each with the end of their hold; none where
 * that binding grants a role of the other kind.
 */
const holdersOf = (factory: string | null, role: HeldRole | undefined, bindings: readonly HeldBinding[]) =>
  bindings
    .filter(
      (one) => one.namespace === factory && one.name === role?.name && one.roleRef.name === role.name && one.roleRef.kind === role.kind,
    )
    .flatMap((one) => one.subjects.flatMap((subject) => (subject.kind === 'User' ? [subject] : [])));

/**
 * The form: the role and the user, Bind once both are given, and Cancel. A user who holds it by that binding
 * with no end is given it again only until one. `owner`
 * holds the built-in admin and is never taken off a binding here, so is never put on one.
 */
function BindForm({
  factory,
  roles,
  bindings,
  write,
}: {
  factory: string | null;
  roles: readonly HeldRole[];
  bindings: readonly HeldBinding[];
  write: RoleWrite<Asked>;
}) {
  const [picked, setPicked] = useState('');
  const [user, setUser] = useState('');
  const [ends, setEnds] = useState(NO_END);
  const now = useNow(30_000);
  const known = useQuery(usersQuery);
  const typed = user.trim();
  const role = roles.find(({ name }) => name === picked);
  const holders = holdersOf(factory, role, bindings);
  const endless = ends.when === 'never' && holders.some((one) => one.name === typed && one.expiresAt === undefined);
  const held = typed === 'owner' ? 'admin' : !write.pending && endless ? picked : null;
  const off = role === undefined || typed === '' || held !== null || endsAt(ends, now) === undefined;
  const suggestions = (known.data ?? [])
    .filter((name) => name !== 'owner' && !holders.some((one) => one.name === name) && name.includes(typed))
    .map((name) => ({ id: name, label: name }));
  const send = () => {
    const expiresAt = endsAt(ends, Date.now());
    if (!off && !write.pending && expiresAt !== undefined) write.send({ role, user: typed, expiresAt });
  };
  return (
    <RoleForm label="Bind a role" data-bind-role write={write} not="Not bound" verb="Bind" isDisabled={off} onSend={send}>
      <FormFields columns={2}>
        <SelectField label="Role" choices={roles.map(({ name }) => ({ id: name, label: name }))} value={picked} onChange={setPicked} />
        <SuggestField
          label="User"
          text={user}
          onText={setUser}
          suggestions={suggestions}
          reading={known.isPending}
          onPick={setUser}
          onSubmit={send}
        />
      </FormFields>
      <EndsField ends={ends} onEnds={setEnds} />
      {factory === null && (
        <Body size="small" component="p" data-bind-reach className="m-0 break-words">
          Reaches every factory, those made later too.
        </Body>
      )}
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
  /** The factory the role is bound in, null for the whole store. */
  factory: string | null;
  /** The roles offered, those the viewer may hand on. */
  roles: readonly HeldRole[];
  bindings: readonly HeldBinding[];
  isOpen: boolean;
  onClose: () => void;
}) {
  const write = useRoleWrite(({ role, user, expiresAt }: Asked) => bindRole(factory, role.name, user, 'on', expiresAt, role.kind), onClose);
  return (
    <CutDialog kind="yours" title="Bind a role" fromYours isOpen={isOpen} pending={write.pending} onClose={write.close}>
      <BindForm factory={factory} roles={roles} bindings={bindings} write={write} />
    </CutDialog>
  );
}
