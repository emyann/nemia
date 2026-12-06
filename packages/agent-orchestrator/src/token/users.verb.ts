/**
 * The one-time move of the standing tokens of before users (`usersMoved`), run at the daemon's start (`up`), before the credential is
 * put in
 * place: a token with no holder, or the person's, signs in the user `owner`; an agent's, which held roles (or, older, `narrowed`:
 * `read` is the
 * built-in `view`, any other `edit`), signs in a user named after its agent, bound to the same roles by a ClusterRoleBinding (a store-wide
 * token) or a RoleBinding in its factory. Where one agent holds tokens that differ in factory or roles, one user would hold the union of
 * both, so each of them signs in the user `<agent>.<token>` instead and widens nothing. Each moves through its own door, the Role door for
 * bindings (written first, under names that repeat, so a crash between the two writes repeats nothing) and the Token door for the record
 * (`standing.moved`). Level-triggered: a start moves every record still of the old shape, and none is read afterwards.
 */
import { Effect } from 'effect';
import { OWNER_USER, type RoleRef } from 'objects';
import { RoleDoor } from '../role/role.store.ts';
import { TokenDoor, type UnmovedRecord } from './caller.verb.ts';

/** What an old record's holder said of the roles and factory of an agent's token: the holder's agent, its factory, and the roles it
 * held. */
type OldAgent = { readonly agent: string; readonly factory: string | null; readonly roles: readonly RoleRef[] };

/** A record's holder read as an agent's token, or undefined where it names none or the person. */
function agentOf(record: UnmovedRecord) {
  const holder = record.holder;
  if (typeof holder !== 'object' || holder === null || Reflect.get(holder, 'kind') !== 'agent') return undefined;
  const agent = Reflect.get(holder, 'agent');
  if (typeof agent !== 'string') return undefined;
  const factory = Reflect.get(holder, 'factory');
  const roles: unknown = Reflect.get(holder, 'roles');
  const held: RoleRef[] = Array.isArray(roles)
    ? roles.flatMap((role: unknown) => {
        const kind: unknown = typeof role === 'object' && role !== null ? Reflect.get(role, 'kind') : undefined;
        const name: unknown = typeof role === 'object' && role !== null ? Reflect.get(role, 'name') : undefined;
        return (kind === 'Role' || kind === 'ClusterRole') && typeof name === 'string' ? [{ kind, name }] : [];
      })
    : [{ kind: 'ClusterRole', name: Reflect.get(holder, 'narrowed') === 'read' ? 'view' : 'edit' }];
  return { agent, factory: typeof factory === 'string' ? factory : null, roles: held };
}

/** What two agent tokens share when they hold the same factory and the same roles. */
const shapeOf = (old: OldAgent) =>
  JSON.stringify([old.factory, old.roles.map((role) => `${role.kind}/${role.name}`).sort((a, b) => a.localeCompare(b))]);

/**
 * The binding name a user's role is kept under: `user-<user>-<role>`, in lower case.
 * @param user The user the binding names.
 * @param role The role it binds.
 */
const bindingNameOf = (user: string, role: RoleRef) => `user-${user}-${role.name}`.toLowerCase();

/**
 * Writes the binding of `role` to `user`, unless one of its name is kept: a ClusterRoleBinding where the token was store-wide, a
 * RoleBinding in its factory otherwise.
 * @param user The user the binding names.
 * @param role The role it binds.
 * @param factory The factory of the old token, or null for a store-wide one.
 */
const bound = Effect.fnUntraced(function* (user: string, role: RoleRef, factory: string | null) {
  const roles = yield* RoleDoor;
  const name = bindingNameOf(user, role);
  const subjects = [{ kind: 'User', name: user }] as const;
  const since = new Date().toISOString();
  if (factory === null) {
    if ((yield* roles.clusterBindings.read(null, name)) !== undefined) return;
    yield* roles.clusterBindings.write({
      namespace: null,
      name,
      since,
      spec: { roleRef: { kind: 'ClusterRole', name: role.name }, subjects },
      origin: 'user',
    });
    return;
  }
  if ((yield* roles.bindings.read(factory, name)) !== undefined) return;
  yield* roles.bindings.write({ namespace: factory, name, since, spec: { roleRef: role, subjects }, origin: 'user' });
});

/**
 * Whether an agent's user is not its own name: the name `owner` is the owner's, which an agent of that name must never become, and an
 * agent whose tokens differ in factory or roles would otherwise hold their union.
 * @param agent The agent's name.
 * @param shapes The shapes of each agent's tokens, by agent.
 */
const needsOwnUser = (agent: string, shapes: ReadonlyMap<string, ReadonlySet<string>>) =>
  agent === OWNER_USER || (shapes.get(agent)?.size ?? 0) > 1;

/**
 * Moves each standing token of before users to a user, writing its bindings first. Answers the names of the tokens it moved.
 */
export const usersMoved = Effect.fnUntraced(function* () {
  const tokens = yield* TokenDoor;
  const old = yield* tokens.standing.unmoved();
  const shapes = new Map<string, Set<string>>();
  for (const record of old) {
    const agent = agentOf(record);
    if (agent !== undefined) shapes.set(agent.agent, (shapes.get(agent.agent) ?? new Set<string>()).add(shapeOf(agent)));
  }
  const moved: string[] = [];
  for (const record of old) {
    const agent = agentOf(record);
    const user = agent === undefined ? OWNER_USER : needsOwnUser(agent.agent, shapes) ? `${agent.agent}.${record.name}` : agent.agent;
    for (const role of agent?.roles ?? []) yield* bound(user, role, agent?.factory ?? null);
    yield* tokens.standing.moved(record.name, user, OWNER_USER);
    moved.push(record.name);
  }
  return moved;
});
