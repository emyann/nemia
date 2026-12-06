/**
 * The bindings that could hold a caller's request (`boundGrantsFor`), each with the rules of the role it names: what the pure
 * judgement (`grantOf`) is handed. Read through the Role door, the roles' one door.
 */
import { Effect } from 'effect';
import type { RoleRule } from 'objects';
import type { BoundGrant, GrantCaller, GrantRequest } from '../../contracts/role-grant.contract.ts';
import { grantOf } from './grant.ts';
import { builtinClusterRoleBindings, builtinClusterRoles } from './builtin.ts';
import { RoleDoor } from './role.store.ts';

/**
 * The bindings of the factory `factory` (none where null: a request in no factory), every ClusterRoleBinding and Nemia's built-in ones
 * (`system:owner`, `system:discovery`), each with its role's rules: a Role of the binding's namespace, or a ClusterRole written or
 * built in. A role that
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
 * Every binding of the store, each with its role's rules: every factory's RoleBindings (a Role of the binding's namespace, or a
 * ClusterRole), every ClusterRoleBinding and Nemia's built-in ones. What a decision across factories is handed (`escalationOf`, the MCP
 * port's listing).
 */
export const boundGrantsEverywhere = Effect.gen(function* () {
  const door = yield* RoleDoor;
  const at = new Date(0).toISOString();
  const builtin = builtinClusterRoles(at);
  const clusterRules = (name: string) =>
    Effect.gen(function* () {
      const built = builtin.find((role) => role.metadata.name === name);
      if (built !== undefined) return built.spec.rules;
      return (yield* door.clusterRoles.read(null, name))?.spec.rules ?? [];
    });
  const grants: BoundGrant[] = [];
  for (const binding of yield* door.bindings.every()) {
    const { roleRef } = binding.spec;
    const rules: readonly RoleRule[] =
      roleRef.kind === 'Role'
        ? ((yield* door.roles.read(binding.namespace, roleRef.name))?.spec.rules ?? [])
        : yield* clusterRules(roleRef.name);
    grants.push({
      binding: { kind: 'RoleBinding', name: binding.name, namespace: binding.namespace },
      subjects: binding.spec.subjects,
      role: roleRef,
      rules,
    });
  }
  for (const binding of yield* door.clusterBindings.every()) {
    grants.push({
      binding: { kind: 'ClusterRoleBinding', name: binding.name, namespace: null },
      subjects: binding.spec.subjects,
      role: binding.spec.roleRef,
      rules: yield* clusterRules(binding.spec.roleRef.name),
    });
  }
  for (const binding of builtinClusterRoleBindings(at)) {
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
 * The grants Nemia's built-in ClusterRoleBindings make (`system:owner`, `system:discovery`), each with its role's rules:
 * what needs no read of the store. Pure.
 */
export const builtinGrants = () => {
  const roles = builtinClusterRoles(new Date(0).toISOString());
  return builtinClusterRoleBindings(new Date(0).toISOString()).map(
    (binding) =>
      ({
        binding: { kind: 'ClusterRoleBinding', name: binding.metadata.name, namespace: null },
        subjects: binding.spec.subjects,
        role: binding.spec.roleRef,
        rules: roles.find((role) => role.metadata.name === binding.spec.roleRef.name)?.spec.rules ?? [],
      }) satisfies BoundGrant,
  );
};

/**
 * Whether the roles bound to `caller` grant `request` (`grantOf`), and by what: judged first against the built-in bindings alone, which
 * read nothing, so the owner is granted with no read of the store and a failed read locks it out of nothing; the store's bindings are
 * read only where no built-in one grants.
 * @param request The request's attributes.
 * @param caller Who calls.
 */
export const grantAnswered = Effect.fnUntraced(function* (request: GrantRequest, caller: GrantCaller) {
  const built = grantOf(request, caller, builtinGrants());
  if (built.decision === 'granted') return built;
  return grantOf(request, caller, yield* boundGrantsFor(request.factory));
});
