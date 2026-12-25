/** The rules behind a binding: the role it names, read through the Role door. */
import { Effect } from 'effect';
import { builtinClusterRoles } from './builtin.ts';
import type { RoleDoorShape } from './role.store.ts';

/**
 * The rules of the role a binding names: a Role of the binding's namespace, or a ClusterRole, a built-in one before a stored one; undefined
 * where there is no such role. The one lookup every reader of a binding's role takes (a grant's rules, a write's escalation, a proposal's).
 * @param door The Role door.
 * @param namespace The binding's namespace, or null for a ClusterRoleBinding.
 * @param roleRef The role the binding names.
 */
export const rulesOfRoleRef = (
  door: RoleDoorShape,
  namespace: string | null,
  roleRef: { readonly kind: 'Role' | 'ClusterRole'; readonly name: string },
) =>
  Effect.gen(function* () {
    if (roleRef.kind === 'Role') return (yield* door.roles.read(namespace, roleRef.name))?.spec.rules;
    const built = builtinClusterRoles(new Date(0).toISOString()).find((role) => role.metadata.name === roleRef.name);
    if (built !== undefined) return built.spec.rules;
    return (yield* door.clusterRoles.read(null, roleRef.name))?.spec.rules;
  });
