/**
 * The roles and bindings the Roles page reads (`GET /api/namespaces/{factory}/roles`, `…/rolebindings`, `/api/clusterroles`,
 * `/api/clusterrolebindings`) and the calls no role granted (`GET /api/ungrantedcalls`, or a factory's), and what a press on an
 * ungranted call writes: the person's own role and binding, since no agent may. Read through the objects' client; read on each visit of
 * the page and after a write, never polled.
 */
import { queryOptions } from '@tanstack/react-query';
import type { RoleRule } from 'objects';
import { clusterRoleBindings, clusterRoles, roleBindings, roles, ungrantedCalls } from './objects.ts';
import { ungrantedOrder, type GrantOffer, type HeldRole, type RoleAt, type UngrantedCall } from '../roles.ts';

/** The key every read of a role or a binding is under, which a write invalidates. */
export const ACCESS_KEY = ['access'] as const;

/**
 * The Roles of the factory `factory`, as the api serves them.
 * @param factory The factory's name.
 */
export const rolesQuery = (factory: string) =>
  queryOptions({
    retry: false,
    queryKey: [...ACCESS_KEY, 'roles', factory],
    queryFn: async () => (await roles.list(factory)).items,
  });

/**
 * The RoleBindings of the factory `factory`, as the api serves them.
 * @param factory The factory's name.
 */
export const roleBindingsQuery = (factory: string) =>
  queryOptions({
    retry: false,
    queryKey: [...ACCESS_KEY, 'rolebindings', factory],
    queryFn: async () => (await roleBindings.list(factory)).items,
  });

/** The ClusterRoles, the built-in view, edit and admin among them, as the api serves them. */
export const clusterRolesQuery = queryOptions({
  retry: false,
  queryKey: [...ACCESS_KEY, 'clusterroles'],
  queryFn: async () => (await clusterRoles.list()).items,
});

/** The ClusterRoleBindings, as the api serves them. */
export const clusterRoleBindingsQuery = queryOptions({
  retry: false,
  queryKey: [...ACCESS_KEY, 'clusterrolebindings'],
  queryFn: async () => (await clusterRoleBindings.list()).items,
});

/**
 * The calls no role granted, counted by caller, place and call, most first: those whose request reached the factory `factory`, or every
 * one where none is named.
 * @param factory The factory's name, or undefined for the store.
 */
export const ungrantedQuery = (factory?: string) =>
  queryOptions({
    retry: false,
    queryKey: [...ACCESS_KEY, 'ungrantedcalls', factory ?? null],
    queryFn: async () =>
      (await (factory === undefined ? ungrantedCalls.listAll() : ungrantedCalls.list(factory))).items
        .map((item) => item.status)
        .sort(ungrantedOrder),
  });

/**
 * The rule that grants `call`: its resource and its verb, over every name.
 * @param call The call no role granted.
 */
const ruleOf = (call: UngrantedCall) => ({ resources: [call.resource], resourceNames: [], verbs: [call.verb] }) satisfies RoleRule;

/**
 * Adds the rule that grants `call` to the role at `at`, which is written whole with its rules and the new one; answers the role as it then
 * reads. Rejects with the api's refusal in full.
 * @param held Every role read, among them the one at `at`.
 * @param at The role to add the rule to.
 * @param asked The call no role granted.
 */
export const addRuleTo = (held: readonly HeldRole[], at: RoleAt, asked: UngrantedCall) => {
  const role = held.find((one) => one.kind === at.kind && one.name === at.name && one.namespace === at.namespace);
  if (role === undefined) return Promise.reject(new Error(`The role ${at.name} is not read: reload the page, then add the rule.`));
  const spec = { rules: [...role.rules, ruleOf(asked)] };
  return (at.namespace === null ? clusterRoles.put(at.name, spec) : roles.put(at.namespace, at.name, spec)).then(() => undefined);
};

/**
 * Writes a new role holding the rule that grants `call`, then a binding of it to the subject: a Role and RoleBinding in a factory, or a
 * ClusterRole and ClusterRoleBinding store-wide. Rejects with the api's refusal in full, the role
 * left written where only the binding was refused.
 * @param offer The create offer: where to write the role and the binding, their name and whom the binding names.
 * @param asked The call no role granted.
 */
export const createGrant = async (offer: Extract<GrantOffer, { kind: 'create' }>, asked: UngrantedCall) => {
  const spec = { rules: [ruleOf(asked)] };
  const { role, binding, subject } = offer;
  if (role.namespace === null) {
    await clusterRoles.put(role.name, spec);
    await clusterRoleBindings.put(binding, { roleRef: { kind: 'ClusterRole', name: role.name }, subjects: [subject] });
    return;
  }
  await roles.put(role.namespace, role.name, spec);
  await roleBindings.put(role.namespace, binding, { roleRef: { kind: 'Role', name: role.name }, subjects: [subject] });
};
