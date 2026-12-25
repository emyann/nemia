/**
 * The bindings that could hold a caller's request (`boundGrantsFor`), each with the rules of the role it names: what the pure
 * judgement (`grantOf`) is handed. Read through the Role door, the roles' one door.
 */
import { Effect } from 'effect';
import type { RoleRule } from 'objects';
import type { BoundGrant, GrantCaller, GrantRequest } from '../../contracts/role-grant.contract.ts';
import type { GrantedRules } from './escalation.ts';
import { gateRulesOf } from './gate-role.ts';
import { grantOf } from './grant.ts';
import { builtinClusterRoleBindings, builtinClusterRoles, builtinRoleBindings } from './builtin.ts';
import { FactoryDoor } from '../factory/door/factories.store.ts';
import { RoleDoor, type RoleDoorShape } from './role.store.ts';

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

/**
 * What the Role or the RoleBinding `name` of `factory` lets its holders answer as the store holds it now: its gate rules alone
 * (`gateRulesOf`), at the factory's scope; none where nothing is written by that name. What a write over it, or its removal, takes away.
 * @param kind The object's kind.
 * @param factory The factory whose namespace holds the object.
 * @param name The object's name.
 */
export const gatesHeldBy = (kind: 'Role' | 'RoleBinding', factory: string, name: string) =>
  Effect.gen(function* () {
    const door = yield* RoleDoor;
    const binding = kind === 'RoleBinding' ? yield* door.bindings.read(factory, name) : undefined;
    const rules =
      kind === 'Role'
        ? (yield* door.roles.read(factory, name))?.spec.rules
        : binding && (yield* rulesOfRoleRef(door, factory, binding.spec.roleRef));
    const gates = gateRulesOf(rules ?? []);
    return (gates.length === 0 ? [] : [{ scope: factory, rules: gates }]) satisfies readonly GrantedRules[];
  });

/**
 * The bindings of the factory `factory` (none where null: a request in no factory), every ClusterRoleBinding and Nemia's built-in ones
 * (`system:owner`, `system:gates`, `system:discovery`, and in the factory its `system:stats-review`), each with its role's rules: a Role of the binding's
 * namespace, or a ClusterRole written or
 * built in. A role that
 * is gone gives no rules.
 * @param factory The factory the request acts in, or null where it acts in none.
 */
export const boundGrantsFor = (factory: string | null) =>
  Effect.gen(function* () {
    const door = yield* RoleDoor;
    const clusterRules = (name: string) => Effect.map(rulesOfRoleRef(door, null, { kind: 'ClusterRole', name }), (rules) => rules ?? []);
    const grants: BoundGrant[] = [];
    for (const binding of factory === null ? [] : yield* door.bindings.list(factory)) {
      const { roleRef } = binding.spec;
      const rules: readonly RoleRule[] = (yield* rulesOfRoleRef(door, factory, roleRef)) ?? [];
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
    if (factory !== null) grants.push(...(yield* builtinFactoryGrants([factory], clusterRules)));
    return grants;
  });

/**
 * The grants Nemia's built-in RoleBindings make in each of `factories`, their roles' rules read by `rulesOf`, each role once.
 */
const builtinFactoryGrants = <E, R>(factories: readonly string[], rulesOf: (name: string) => Effect.Effect<readonly RoleRule[], E, R>) =>
  Effect.gen(function* () {
    const bindings = factories.flatMap((factory) => builtinRoleBindings(factory, new Date(0).toISOString()));
    const rules = new Map<string, readonly RoleRule[]>();
    for (const name of new Set(bindings.map((binding) => binding.spec.roleRef.name))) rules.set(name, yield* rulesOf(name));
    return bindings.map(
      ({ metadata, spec }) =>
        ({
          binding: { kind: 'RoleBinding', name: metadata.name, namespace: metadata.namespace },
          subjects: spec.subjects,
          role: spec.roleRef,
          rules: rules.get(spec.roleRef.name) ?? [],
        }) satisfies BoundGrant,
    );
  });

/**
 * Every binding of the store, each with its role's rules: every factory's RoleBindings (a Role of the binding's namespace, or a
 * ClusterRole), every ClusterRoleBinding and Nemia's built-in ones. What a decision across factories is handed (`escalationOf`, the MCP
 * port's listing).
 */
export const boundGrantsEverywhere = Effect.gen(function* () {
  const door = yield* RoleDoor;
  const at = new Date(0).toISOString();
  const clusterRules = (name: string) => Effect.map(rulesOfRoleRef(door, null, { kind: 'ClusterRole', name }), (rules) => rules ?? []);
  const grants: BoundGrant[] = [];
  for (const binding of yield* door.bindings.every()) {
    const { roleRef } = binding.spec;
    const rules: readonly RoleRule[] = (yield* rulesOfRoleRef(door, binding.namespace, roleRef)) ?? [];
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
  const factories = yield* (yield* FactoryDoor).factories.listed();
  grants.push(
    ...(yield* builtinFactoryGrants(
      factories.map((factory) => factory.name),
      clusterRules,
    )),
  );
  return grants;
});

/**
 * The grants Nemia's built-in ClusterRoleBindings make (`system:owner`, `system:gates`, `system:discovery`), each with its role's rules:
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
