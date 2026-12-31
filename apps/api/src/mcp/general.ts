/**
 * The call of a general tool (`get`, `delete`, `label`, `copy`; `apply`, which reads before it writes, is apply.ts's): the endpoint is
 * found at call time, for the kind the call names, among the routes discovery reads off the `Api` (`kindRoutesOf`, `kindRouteOf`, proved
 * by its contract), as `nemia get` finds it at a shell, and the call is that endpoint's own tool, handed to the port's `called` like any
 * other, so its path, its bounds, its page and its answer, and every middleware, refusal and permission check of the app, apply unchanged
 * (port.ts). A call the Api has no route for is refused before any request, naming the fix.
 */
import { Predicate } from 'effect';
import {
  Api,
  DEFAULT_NAMESPACE,
  deletedKindOf,
  deleteSwitchesOf,
  factoryDeleteQuery,
  PRODUCT_FATES,
  RESOURCE_PLURALS,
  type KindRoute,
  kindRouteOf,
  kindRoutesOf,
  type KindScope,
  routeToolOf,
  runDeleteQuery,
} from 'objects';
import { fileKeysOf } from './files.ts';
import type { CalledTool, PortGeneralTool } from './tools.ts';

/** Every route of a kind the `Api` serves, each beside the endpoint it is, read once: the `Api` does not change while the api runs. */
export const ROUTES = kindRoutesOf(Api, Object.values(RESOURCE_PLURALS));

/** The tool of each endpoint a general call has found, built on its first call. */
const ROUTE_TOOLS = new Map<string, CalledTool>();

/**
 * The tool that calls `endpoint` of the `Api`, as a link to it would (`routeToolOf`), made once.
 * @param endpoint The endpoint, as `<group>.<endpoint>`.
 */
export function routeToolFor(endpoint: string) {
  const made = ROUTE_TOOLS.get(endpoint);
  if (made !== undefined) return made;
  const { said: _said, keys: _keys, ...words } = routeToolOf(Api, endpoint);
  const tool: CalledTool = { ...words, fileKeys: fileKeysOf(words.inputSchema) };
  ROUTE_TOOLS.set(endpoint, tool);
  return tool;
}

/** What a general call becomes: the tool that calls the endpoint found, with its arguments, or why none is. */
export type GeneralCall =
  | { readonly kind: 'call'; readonly tool: CalledTool; readonly args: Readonly<Record<string, unknown>> }
  | { readonly kind: 'refused'; readonly message: string };

/** The refusal of a call that found no route: what it asked, and the fix. */
const refusedWith = (tool: PortGeneralTool, resource: string, route: Extract<KindRoute, { kind: 'refused' }>) =>
  ({
    kind: 'refused',
    message:
      route.reason === 'unserved'
        ? `${tool.name} found no resource ${resource}: call explain to list the resources the api serves, and give one of their names as resource`
        : route.reason === 'verb'
          ? `${resource} does not take ${tool.name}: call explain with resource ${resource} to see what it takes, and use the tool of the verb that does`
          : `${tool.name} found no ${resource} route for the scope given: give namespace to ask within one, or allNamespaces to ask outside a namespace, as explain with resource ${resource} says it is held`,
  }) satisfies GeneralCall;

/**
 * A text argument, or none where it is absent, null or empty.
 * @param value The argument, as given.
 */
export const textOf = (value: unknown) => (typeof value === 'string' && value !== '' ? value : undefined);

/**
 * The scopes a call asks, in order: a call that gives `allNamespaces` asks outside a namespace; one that names a namespace, or lists,
 * asks within one; one that names none, a list or one object, asks outside a namespace first, as `nemia get` does, and within `default`
 * where the kind has no read outside one.
 */
const scopesOf = (args: Readonly<Record<string, unknown>>) =>
  (args.allNamespaces === true
    ? ['all']
    : textOf(args.namespace) !== undefined
      ? ['namespace']
      : ['all', 'namespace']) satisfies readonly KindScope[] as readonly KindScope[];

/** The keys of `get` that a list of cards alone takes. */
const CARDS_ONLY = ['search', 'orderBy'] as const;

/**
 * The refusal of a `get` given a key its endpoint does not take, one a list of cards alone takes, the `keys` of one run's read or the
 * `include` of one factory's, or none where the endpoint takes each it was given.
 */
const untakenOf = (queryKeys: readonly string[], args: Readonly<Record<string, unknown>>) => {
  const refused = (key: string) => args[key] !== undefined && args[key] !== null && !queryKeys.includes(key);
  if (refused('keys')) return "get takes keys for one run by its name alone: give resource runs and the run's name, or leave keys out";
  if (refused('include'))
    return "get takes include for one factory by its name alone: give resource factories and the factory's name, or leave include out";
  const untaken = CARDS_ONLY.filter(refused);
  return untaken.length === 0
    ? undefined
    : `get takes ${untaken.join(' and ')} on a list of cards alone: give resource cards and no name, or leave ${untaken.length === 1 ? 'it' : 'them'} out`;
};

/** The words of a delete's refusal, by why its choices may not be given. */
const SWITCHES_REFUSED = {
  'runs-only': 'delete takes deleteBranches and forceUnmerged on a run alone: give resource runs, or leave them out',
  'factories-only': 'delete takes cancelRuns on a factory alone: give resource factories, or leave it out',
  'no-products': 'delete takes products on a run or a factory alone: give resource runs or factories, or leave it out',
  'forced-alone': 'delete takes forceUnmerged beside deleteBranches alone: give deleteBranches: true too, or leave it out',
} as const;

/**
 * A delete's arguments as its endpoint takes them: its choices judged (`deleteSwitchesOf`), and sent in the query of a run's delete,
 * beside `whole` (`runDeleteQuery`), or of a factory's (`factoryDeleteQuery`); the words of the refusal where they may not be given, or
 * one is not a value it takes.
 */
function deleteArgs(resource: string, { deleteBranches, forceUnmerged, products, cancelRuns, ...args }: Readonly<Record<string, unknown>>) {
  for (const [key, value] of Object.entries({ deleteBranches, forceUnmerged, cancelRuns }))
    if (value !== undefined && typeof value !== 'boolean')
      return `delete takes ${key} as true or false: ${JSON.stringify(value)} is neither`;
  const fate = PRODUCT_FATES.find((one) => one === products) ?? null;
  if (products !== undefined && fate === null)
    return `delete takes products as ${PRODUCT_FATES.join(' or ')}: ${JSON.stringify(products)} is neither`;
  const kind = deletedKindOf(resource === RESOURCE_PLURALS.Run ? 'Run' : resource === RESOURCE_PLURALS.Factory ? 'Factory' : resource);
  const switches = {
    deleteBranches: deleteBranches === true,
    forceUnmerged: forceUnmerged === true,
    products: fate,
    cancelRuns: cancelRuns === true,
  };
  const judged = deleteSwitchesOf(kind, switches);
  if (judged !== 'taken') return SWITCHES_REFUSED[judged];
  if (kind === 'Run') return { ...args, ...runDeleteQuery(switches) };
  return kind === 'Factory' ? { ...args, ...factoryDeleteQuery(switches) } : args;
}

/**
 * The tool of `endpoint` with the call's own arguments: its path's `namespace` given where it takes one, `resource` and
 * `allNamespaces` dropped; refused where a `get` gives a key the endpoint does not take.
 */
function routedCall(tool: PortGeneralTool, endpoint: string, args: Readonly<Record<string, unknown>>) {
  try {
    const routeTool = routeToolFor(endpoint);
    const { resource: _resource, allNamespaces: _all, namespace: _namespace, ...rest } = args;
    const untaken = tool.verb === 'get' ? untakenOf(routeTool.queryKeys, args) : undefined;
    if (untaken !== undefined) return { kind: 'refused', message: untaken } satisfies GeneralCall;
    const namespaced = routeTool.pathKeys.includes('namespace');
    return {
      kind: 'call',
      tool: { ...routeTool, name: tool.name },
      args: namespaced ? { ...rest, namespace: textOf(args.namespace) ?? DEFAULT_NAMESPACE } : rest,
    } satisfies GeneralCall;
  } catch (err) {
    return {
      kind: 'refused',
      message: `${tool.name} cannot call ${endpoint}: ${Predicate.isError(err) ? err.message : String(err)}`,
    } satisfies GeneralCall;
  }
}

/**
 * The call a general tool's arguments make: the resource's endpoint found among the routes of the `Api` for what `args` ask, and the
 * endpoint's own arguments. A call that names a namespace asks within it, one that gives `allNamespaces` outside a namespace; a call that
 * gives neither lists in `default`, and asks for one object outside a namespace first (a run's or a card's own name, the library, a
 * subscription), else in `default`, as `nemia get` does. The endpoint's arguments are the call's without `resource` and
 * `allNamespaces`, and with `namespace` where its path takes one; a run's delete forgets it whole, always.
 * @param tool The general tool called.
 * @param args The call's arguments, by key.
 */
export function generalCallOf(tool: PortGeneralTool, args: Readonly<Record<string, unknown>>) {
  const resource = textOf(args.resource);
  if (resource === undefined)
    return {
      kind: 'refused',
      message: `${tool.name} needs resource: give the plural of a kind, as explain lists them`,
    } satisfies GeneralCall;
  const name = textOf(args.name);
  if (name === undefined && tool.verb !== 'get')
    return { kind: 'refused', message: `${tool.name} needs name: give the name of the object to ${tool.name}` } satisfies GeneralCall;
  const sent = tool.verb === 'delete' ? deleteArgs(resource, args) : args;
  if (typeof sent === 'string') return { kind: 'refused', message: sent } satisfies GeneralCall;
  const verb = tool.verb === 'get' && name === undefined ? 'list' : tool.verb;
  let refused: Extract<KindRoute, { kind: 'refused' }> | undefined;
  for (const scope of scopesOf(args)) {
    const route = kindRouteOf(ROUTES, { verb, plural: resource, scope });
    if (route.kind === 'route') return routedCall(tool, route.endpoint, sent);
    refused = refused?.reason === 'unserved' || refused?.reason === 'verb' ? refused : route;
  }
  return refusedWith(tool, resource, refused ?? { kind: 'refused', reason: 'scope' });
}
