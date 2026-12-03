/**
 * The bindings that could hold a caller's request (`boundGrantsFor`), each with the rules of the role it names: what the pure
 * judgement (`grantOf`) is handed. Read through the Role door, the roles' one door.
 */
import { Effect } from 'effect';
import type { RoleRef, RoleRule } from 'objects';
import type { BoundGrant } from '../../contracts/role-grant.contract.ts';
import { tokenGrantsOf } from './grant.ts';
import { builtinClusterRoleBindings, builtinClusterRoles } from './builtin.ts';
import { RoleDoor } from './role.store.ts';

/**
 * The bindings of the factory `factory` (none where null: a request in no factory), every ClusterRoleBinding and Nemia's built-in ones
 * (`system:discovery`), each with its role's rules: a Role of the binding's namespace, or a ClusterRole written or built in. A role that
 * is gone gives no rules.
 * @param factory The factory the request acts in, or null where it acts in none.
 */
export const boundGrantsFor = (factory: string | null) =>
  Effect.gen(function* () {
    const door = yield* RoleDoor;
    const builtin = builtinClusterRoles(new Date(0).toISOString());
    const clusterRules = (name: string) =>
      Effect.gen(function* () {
        const built = builtin.find((role) => role.metadata.name === name);
        if (built !== undefined) return built.spec.rules;
        return (yield* door.clusterRoles.read(null, name))?.spec.rules ?? [];
      });
    const grants: BoundGrant[] = [];
    for (const binding of factory === null ? [] : yield* door.bindings.list(factory)) {
      const { roleRef } = binding.spec;
      const rules: readonly RoleRule[] =
        roleRef.kind === 'Role' ? ((yield* door.roles.read(factory, roleRef.name))?.spec.rules ?? []) : yield* clusterRules(roleRef.name);
      grants.push({
        binding: { kind: 'RoleBinding', name: binding.name, namespace: factory },
        subjects: binding.spec.subjects,
        role: roleRef,
        rules,
      });
    }
    for (const binding of yield* door.clusterBindings.list(null)) {
      grants.push({
        binding: { kind: 'ClusterRoleBinding', name: binding.name, namespace: null },
        subjects: binding.spec.subjects,
        role: binding.spec.roleRef,
        rules: yield* clusterRules(binding.spec.roleRef.name),
      });
    }
    for (const binding of builtinClusterRoleBindings(new Date(0).toISOString())) {
      grants.push({
        binding: { kind: 'ClusterRoleBinding', name: binding.metadata.name, namespace: null },
        subjects: binding.spec.subjects,
        role: binding.spec.roleRef,
        rules: yield* clusterRules(binding.spec.roleRef.name),
      });
    }
    return grants;
  });

/**
 * The grants a caller presenting an agent's standing token is judged by (`tokenGrantsOf`): the rules of each role the token holds (a Role
 * of its factory, or a ClusterRole built in or written; a role that is gone gives none) and the bindings of the request's factory that
 * hold every caller.
 * @param factory The factory the request acts in, or null where it acts in none.
 * @param token The token: its name, the agent it was minted for, the factory it is bound to (null: store-wide) and the roles it holds.
 */
export const tokenGrantsFor = (
  factory: string | null,
  token: { readonly name: string; readonly agent: string; readonly factory: string | null; readonly roles: readonly RoleRef[] },
) =>
  Effect.gen(function* () {
    const door = yield* RoleDoor;
    const builtin = builtinClusterRoles(new Date(0).toISOString());
    const held = [];
    for (const role of token.roles) {
      const built = role.kind === 'ClusterRole' ? builtin.find((one) => one.metadata.name === role.name) : undefined;
      const rules: readonly RoleRule[] =
        built !== undefined
          ? built.spec.rules
          : role.kind === 'ClusterRole'
            ? ((yield* door.clusterRoles.read(null, role.name))?.spec.rules ?? [])
            : token.factory === null
              ? []
              : ((yield* door.roles.read(token.factory, role.name))?.spec.rules ?? []);
      held.push({ role, rules });
    }
    return tokenGrantsOf(token, held, yield* boundGrantsFor(factory));
  });
