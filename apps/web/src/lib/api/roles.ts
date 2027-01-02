/**
 * The roles and bindings the Roles page reads (`GET /api/namespaces/{factory}/roles`, `…/rolebindings`, `/api/clusterroles`,
 * `/api/clusterrolebindings`) and the calls no role granted (`GET /api/ungrantedcalls`, or a factory's), and what a press on an ungranted
 * call writes: the person's own role and binding, since no agent may. And what hands a gate's role over: the binding named as the role is,
 * the users there are, and the one write (`bindRole`). And what the page's own actions write besides: a user taken off a binding by its
 * name (`takeBack`), and a new role (`createRole`), each in a factory or, where the factory is null, for the whole store. And whether the
 * caller may do calls it is about to be offered (`mayQuery`). Read through the objects' client; read on each visit of the page and after a
 * write, never polled.
 */
import { queryOptions } from '@tanstack/react-query';
import { Effect } from 'effect';
import {
  type AccessDecision,
  type BindWay,
  type ResourceAttributes,
  REVIEWED_MOST,
  type RoleBindingSpec,
  roleBindOf,
  type RoleRule,
  SelfSubjectAccessReview,
  UserList,
} from 'objects';
import type { MaySay } from '../../../contracts/fix-stand.contract.ts';
import { call, clusterRoleBindings, clusterRoles, listed, read, roleBindings, roles, ungrantedCalls } from './objects.ts';
import { everyPage, ReadRefusal } from './read.ts';
import type { GrantOffer, HeldRole, RoleAt, UngrantedCall } from '../roles.ts';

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

/** `asked`, null where the api has no such object. */
const orNone = <A>(asked: Promise<A>) =>
  asked.catch((err: unknown) => {
    if (err instanceof ReadRefusal && err.status === 404) return null;
    throw err;
  });

/**
 * The RoleBinding `name` of the factory `factory`, null where there is none.
 * @param factory The factory's name.
 * @param name The binding's name, a role's own where `bindRole` wrote it.
 */
export const roleBindingQuery = (factory: string, name: string) =>
  queryOptions({
    retry: false,
    queryKey: [...ACCESS_KEY, 'rolebindings', factory, name],
    queryFn: () => orNone(roleBindings.get(factory, name)),
  });

/** The users there are, by name, each one a standing token signs in or a binding names: refused to a caller whose roles do not grant it. */
export const usersQuery = queryOptions({
  retry: false,
  queryKey: [...ACCESS_KEY, 'users'],
  queryFn: async () => {
    const page = everyPage((asked) => call((c) => c.users.listAll({ query: asked }).pipe(Effect.flatMap(listed)), read(UserList)));
    return (await page).items.map((user) => user.metadata.name);
  },
});

/** The binding `name` of `factory`, or the whole store's, as it stands: null where there is none. */
const standingOf = async (factory: string | null, name: string) => {
  const found = factory === null ? await orNone(clusterRoleBindings.get(name)) : await orNone(roleBindings.get(factory, name));
  return found?.spec ?? null;
};

/** Writes the binding `name` of `factory`, or the whole store's, which grants a ClusterRole always. */
const writeBinding = async (factory: string | null, name: string, { roleRef, subjects }: RoleBindingSpec) => {
  if (factory === null) await clusterRoleBindings.put(name, { roleRef: { kind: 'ClusterRole', name: roleRef.name }, subjects });
  else await roleBindings.put(factory, name, { roleRef, subjects });
};

/**
 * What a first binding of `role` names: the factory's Role of that name, else the ClusterRole, else a Role, which the api refuses. For the
 * whole store, a ClusterRole.
 */
const kindOf = async (factory: string | null, role: string) => {
  if (factory === null) return 'ClusterRole';
  if ((await orNone(roles.get(factory, role))) !== null) return 'Role';
  return (await orNone(clusterRoles.get(role))) === null ? 'Role' : 'ClusterRole';
};

/**
 * Hands the role `role` to a user in a factory, or in every one, until an end where one is given, or takes it back, as the command line's
 * `bind` does: the binding named as the role is is read again, what to write is `roleBindOf`'s, and it is written whole. Writes nothing
 * where the user holds it already until that end. Rejects with the api's refusal in full, or in words where the binding does not name the
 * user, or grants another role or one of another kind than `kind`.
 * @param factory The factory the role is handed over in, null for the whole store.
 * @param role The role's name.
 * @param user The user's name.
 * @param way Whether the user is handed the role (`on`) or it is taken back (`off`).
 * @param expiresAt When the hold given ends, an ISO 8601 time; null where it lasts until taken back, and for `off`.
 * @param kind Whether the role is a Role of the factory or a ClusterRole, where the caller knows; else the standing binding's kind, or the
 * one a first binding names.
 */
export const bindRole = async (
  factory: string | null,
  role: string,
  user: string,
  way: BindWay,
  expiresAt: string | null,
  kind?: HeldRole['kind'],
) => {
  const standing = await standingOf(factory, role);
  const granted = standing?.roleRef;
  const act = roleBindOf(way, role, kind ?? granted?.kind ?? (await kindOf(factory, role)), user, standing, expiresAt);
  if (granted && (act.kind === 'another' || granted.kind !== (kind ?? granted.kind)))
    throw new Error(`The binding ${role} grants ${[granted.kind, granted.name].join(' ')}: give it another name`);
  if (act.kind === 'unheld') throw new Error(`Another binding gives ${user} the role: see Roles`);
  if (act.kind === 'write') await writeBinding(factory, role, act.spec);
};

/**
 * Takes the user `user` off the binding `binding`, whatever role it grants, the rest of it kept: it is read again first and written whole.
 * Writes nothing where it names the user no more. Rejects with the api's refusal in full.
 * @param factory The factory the binding is in, null for a ClusterRoleBinding.
 * @param binding The binding's own name.
 * @param user The user's name.
 */
export const takeBack = async (factory: string | null, binding: string, user: string) => {
  const standing = await standingOf(factory, binding);
  if (standing === null) return;
  const act = roleBindOf('off', standing.roleRef.name, standing.roleRef.kind, user, standing, null);
  if (act.kind === 'write') await writeBinding(factory, binding, act.spec);
};

/**
 * Writes the new role `name` of a factory, or of the store. A write replaces a role whole, so the names are read again just before it and
 * refused, in words, where a role has it by then. Rejects with the api's refusal in full.
 * @param factory The factory the role is written in, null for a ClusterRole.
 * @param name The role's name.
 * @param rules What it grants.
 */
export const createRole = async (factory: string | null, name: string, rules: readonly RoleRule[]) => {
  const held =
    factory === null
      ? (await clusterRoles.list()).items.map((role) => role.metadata.name)
      : (await roles.list(factory)).items.map((role) => role.metadata.name);
  if (held.includes(name)) throw new Error(`A role ${name} exists: give this one another name`);
  await (factory === null ? clusterRoles.put(name, { rules }) : roles.put(factory, name, { rules }));
};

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
 * The calls no role granted, counted by caller, place and call (the page orders them): those whose request reached the factory
 * `factory`, or every one where none is named.
 * @param factory The factory's name, or undefined for the store.
 */
export const ungrantedQuery = (factory?: string) =>
  queryOptions({
    retry: false,
    queryKey: [...ACCESS_KEY, 'ungrantedcalls', factory ?? null],
    queryFn: async () =>
      (await (factory === undefined ? ungrantedCalls.listAll() : ungrantedCalls.list(factory))).items.map((item) => item.status),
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

/** What the roles say of one call: whether the caller may do it, and where they may not, the names of the roles that would let them. */
export type CallMay = { readonly may: MaySay; readonly roles: readonly string[] };

/** What a decision of the api's says; one it could not read the roles for refuses nobody. */
const mayOf = ({ allowed, reason, roles: allowing }: AccessDecision) =>
  ({
    may: allowed ? 'yes' : reason === 'Unread' ? 'unread' : 'no',
    roles: [...new Set(allowing.map((role) => role.name))],
  }) satisfies CallMay as CallMay;

/**
 * The key an answer of `mayQuery` is found by: the call asked about, whole, as one text.
 * @param asked The call asked about.
 */
export const mayKey = (asked: ResourceAttributes) => JSON.stringify(asked);

/** What one review answers of `asked`, at most `REVIEWED_MOST` calls, each by its key. */
const reviewed = async (asked: readonly ResourceAttributes[]) => {
  const { status } = await call((c) => c.auth.canI({ payload: { spec: { resourceAttributes: asked } } }), read(SelfSubjectAccessReview));
  return asked.flatMap((one, at) => {
    const decision = status.decisions[at];
    return decision === undefined ? [] : [[mayKey(one), mayOf(decision)] as const];
  });
};

/**
 * Whether the caller may do each of `calls`, by `mayKey`: one review for them all, each asked once, and another for every
 * `REVIEWED_MOST` past the first. Never asked again where it fails: the call itself is the authority.
 * @param calls The calls the page is about to offer.
 */
export const mayQuery = (calls: readonly ResourceAttributes[]) => {
  const asked = [...new Map(calls.map((one) => [mayKey(one), one])).values()];
  return queryOptions({
    retry: false,
    enabled: asked.length > 0,
    queryKey: [...ACCESS_KEY, 'may', asked],
    queryFn: async () => {
      const pages = Array.from({ length: Math.ceil(asked.length / REVIEWED_MOST) }, (_, at) =>
        asked.slice(at * REVIEWED_MOST, (at + 1) * REVIEWED_MOST),
      );
      return Object.fromEntries((await Promise.all(pages.map(reviewed))).flat()) satisfies Record<string, CallMay>;
    },
  });
};
