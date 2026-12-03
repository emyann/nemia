/**
 * The bindings that could hold a caller's request (`boundGrantsFor`), each with the rules of the role it names: what the pure
 * judgement (`grantOf`) is handed. Read through the Role door, the roles' one door.
 */
import { Effect } from 'effect';
import type { RoleRule } from 'objects';
import type { BoundGrant } from '../../contracts/role-grant.contract.ts';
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
