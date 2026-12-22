/**
 * The call of a general tool (`get`, `apply`, `delete`, `label`, `copy`): the endpoint is found at call time, for the kind the call names,
 * among the routes discovery reads off the `Api` (`kindRoutesOf`, `kindRouteOf`, proved by its contract), as `nemia get` finds it at a
 * shell, and the call is that endpoint's own tool, handed to the port's `called` like any other, so its path, its bounds, its page and its
 * answer, and every middleware, refusal and permission check of the app, apply unchanged (port.ts). A call the Api has no route for is
 * refused before any request, naming the fix.
 */
import { Predicate } from 'effect';
import {
  Api,
  DEFAULT_NAMESPACE,
  DRY_RUN_ALL,
  RESOURCE_PLURALS,
  type KindRoute,
  kindRouteOf,
  kindRoutesOf,
  type KindScope,
  routeToolOf,
} from 'objects';
import { fileKeysOf } from './files.ts';
import type { CalledTool, PortGeneralTool } from './tools.ts';

/** Every route of the `Api`, each beside the endpoint it is, read once: the `Api` does not change while the api runs. */
const ROUTES = kindRoutesOf(Api, Object.values(RESOURCE_PLURALS));

/** The tool of each endpoint a general call has found, built on its first call. */
const ROUTE_TOOLS = new Map<string, CalledTool>();

/** The tool that calls `endpoint` of the `Api`, as a link to it would (`routeToolOf`), made once. */
function routeToolFor(endpoint: string) {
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
          ? `${resource} does not take ${tool.name}: call explain ${resource} to see what it takes, and use the tool of the verb that does`
          : `${tool.name} found no ${resource} route for the scope given: give namespace to ask within one, or allNamespaces to ask outside a namespace, as explain ${resource} says it is held`,
  }) satisfies GeneralCall;

/** A text argument, or none where it is absent, null or empty. */
const textOf = (value: unknown) => (typeof value === 'string' && value !== '' ? value : undefined);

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

/**
 * What an apply call's `dryRun` adds to the endpoint's arguments: the endpoint's own `dryRun: 'All'` where it is `true`, nothing where
 * it is false or left out; a refusal, naming what to write, where it is no boolean or the endpoint takes no dry run, so a check can
 * never write.
 * @param tool The general tool called.
 * @param endpoint The endpoint the call is routed to.
 * @param queryKeys The query keys the endpoint's tool takes.
 * @param dryRun The call's `dryRun`, as given.
 */
function dryRunOf(tool: PortGeneralTool, endpoint: string, queryKeys: readonly string[], dryRun: unknown) {
  if (dryRun === undefined || dryRun === false) return {};
  if (dryRun !== true) return `${tool.name} takes dryRun: true to check the write, or no dryRun: ${JSON.stringify(dryRun)} is neither`;
  if (!queryKeys.includes('dryRun'))
    return `${tool.name} cannot check a write of ${endpoint} without writing it: see what the kind takes with explain, or send the write without dryRun`;
  return { dryRun: DRY_RUN_ALL };
}

/** The tool of `endpoint` with the call's own arguments: its path's `namespace` given where it takes one, `resource` and `allNamespaces`
 * dropped. */
function routedCall(tool: PortGeneralTool, endpoint: string, args: Readonly<Record<string, unknown>>) {
  try {
    const routeTool = routeToolFor(endpoint);
    const { resource: _resource, allNamespaces: _all, namespace: _namespace, dryRun, ...body } = args;
    const checked = tool.verb === 'apply' ? dryRunOf(tool, endpoint, routeTool.queryKeys, dryRun) : undefined;
    if (typeof checked === 'string') return { kind: 'refused', message: checked } satisfies GeneralCall;
    if (tool.verb === 'get' && body.keys !== undefined && !routeTool.queryKeys.includes('keys'))
      return {
        kind: 'refused',
        message: `${tool.name} takes keys for one run by its name alone: leave keys out, or give resource runs and the run's name`,
      } satisfies GeneralCall;
    const rest = tool.verb === 'apply' ? { ...body, ...checked } : { ...body, ...(dryRun === undefined ? {} : { dryRun }) };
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
 * `allNamespaces`, and with `namespace` where its path takes one.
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
  const verb = tool.verb === 'get' && name === undefined ? 'list' : tool.verb;
  let refused: Extract<KindRoute, { kind: 'refused' }> | undefined;
  for (const scope of scopesOf(args)) {
    const route = kindRouteOf(ROUTES, { verb, plural: resource, scope });
    if (route.kind === 'route') return routedCall(tool, route.endpoint, args);
    refused = refused?.reason === 'unserved' || refused?.reason === 'verb' ? refused : route;
  }
  return refusedWith(tool, resource, refused ?? { kind: 'refused', reason: 'scope' });
}
