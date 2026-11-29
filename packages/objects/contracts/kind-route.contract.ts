/**
 * Which endpoint of the `Api` a general verb calls for a kind (objects, src/kind-route.ts, `kindRouteOf`): the MCP port's `get`, `apply`,
 * `delete`, `label` and `copy` tools take a resource and a scope, and the endpoint is found among the routes discovery reads off the `Api`
 * (`routeOf`), each beside the endpoint it is (`<group>.<endpoint>`), never in a table kept by hand, so a kind added to the `Api` is
 * reached by every general verb the day its routes are served, as `kubectl` reaches a resource through discovery.
 *
 * Each verb is one shape of route, in Kubernetes' words: `list` a GET of the collection, `get` a GET of one, `apply` a PUT of one, `delete`
 * a DELETE of one, `label` a POST of one's `labels` sub-resource and `copy` a POST of one's `copy` sub-resource. The scope says where:
 * `namespace` asks within one namespace, and reaches the route under `/api/namespaces/:namespace/` of a kind a namespace holds, or the
 * route of a kind none holds (a Factory, a Subscription); `all` asks outside a namespace: across every namespace for a list, by its
 * store-wide name for one (a Run, a Card), the store's library for a definition. A kind is namespaced exactly when a route of its plural
 * is, as discovery says it (`resourcesOf`). The endpoint found is the first that fits in the routes' order, the `Api`'s. Refused where none
 * fits, saying why: no route serves the plural (`unserved`), none of the plural is of the verb's shape (`verb`), or none of that shape is
 * in the scope (`scope`).
 *
 * Rewritten from run 447o's contract, whose answer was an index the code found with `map` and `filter`, four of its laws left bounded:
 * the answer is the endpoint, found by `find`, and whether the kind is namespaced is read once per law (`namespacedKind`) and handed to
 * `fitsIn`, never asked again inside a quantifier over the routes.
 */
import { type Implementation, spec } from '@emyann/tsverify';
import type { ApiRoute } from './discovery.contract.ts';

/** A general verb, as it reaches a kind's route: `get` reads one by its name, `list` the collection. */
export type KindVerb = 'list' | 'get' | 'apply' | 'delete' | 'label' | 'copy';

/** Where a general verb asks: within one namespace, or outside one. */
export type KindScope = 'namespace' | 'all';

/** What a general verb asks of a kind: the verb, the kind's plural, and the scope. */
export type KindAsk = { readonly verb: KindVerb; readonly plural: string; readonly scope: KindScope };

/** A route of the `Api` as discovery reads it, beside the endpoint that serves it, `<group>.<endpoint>`. */
export type KindRouteEntry = ApiRoute & { readonly endpoint: string };

/** Why no route fits an ask: no route serves the plural, none of it is of the verb's shape, or none of that shape is in the scope. */
export type KindRouteRefusal = 'unserved' | 'verb' | 'scope';

/** The endpoint found, or the refusal. */
export type KindRoute =
  | { readonly kind: 'route'; readonly endpoint: string }
  | { readonly kind: 'refused'; readonly reason: KindRouteRefusal };

/** The shape of the route each verb calls: its method, whether a name follows the plural, and its sub-resource, null for the kind's own. */
const SHAPES: Readonly<Record<KindVerb, { readonly method: ApiRoute['method']; readonly item: boolean; readonly sub: string | null }>> = {
  list: { method: 'GET', item: false, sub: null },
  get: { method: 'GET', item: true, sub: null },
  apply: { method: 'PUT', item: true, sub: null },
  delete: { method: 'DELETE', item: true, sub: null },
  label: { method: 'POST', item: true, sub: 'labels' },
  copy: { method: 'POST', item: true, sub: 'copy' },
};

/** Whether `t` is the shape of route `verb` calls, whatever its plural and scope. */
const shaped = (t: ApiRoute, verb: KindVerb) => {
  const shape = SHAPES[verb];
  return t.method === shape.method && t.item === shape.item && t.sub === shape.sub;
};

/** Whether a namespace holds the kind of `plural`: a route of it is served under one. */
const namespacedKind = (routes: readonly KindRouteEntry[], plural: string) => routes.some((t) => t.plural === plural && t.namespaced);

/**
 * Whether `t` is a route `ask` may call, the kind namespaced or not (`namespaced`): of its plural, of its verb's shape, and in its scope,
 * outside a namespace for `all`, and for `namespace` under one exactly when the kind is namespaced.
 */
const fitsIn = (t: ApiRoute, ask: KindAsk, namespaced: boolean) =>
  t.plural === ask.plural && shaped(t, ask.verb) && (ask.scope === 'all' ? !t.namespaced : t.namespaced === namespaced);

/** Whether some route fits `ask`, the kind namespaced or not. */
const someFits = (routes: readonly KindRouteEntry[], ask: KindAsk, namespaced: boolean) => routes.some((t) => fitsIn(t, ask, namespaced));

/** The endpoint of the first route that fits `ask`, the kind namespaced or not; undefined where none does. */
const firstFitting = (routes: readonly KindRouteEntry[], ask: KindAsk, namespaced: boolean) =>
  routes.find((t) => fitsIn(t, ask, namespaced))?.endpoint;

/** Whether `endpoint` is that of a route that fits `ask`, the kind namespaced or not. */
const endpointFits = (routes: readonly KindRouteEntry[], ask: KindAsk, namespaced: boolean, endpoint: string) =>
  routes.some((t) => t.endpoint === endpoint && fitsIn(t, ask, namespaced));

const kindRouteOfSpec = spec<(routes: readonly KindRouteEntry[], ask: KindAsk) => KindRoute>({
  ensures: {
    foundFits: {
      description: 'An endpoint found serves a route of the plural asked, of the shape its verb calls, in the scope asked',
      condition: ({ input: [routes, ask], output }) =>
        output.kind !== 'route' || endpointFits(routes, ask, namespacedKind(routes, ask.plural), output.endpoint),
    },
    foundFirst: {
      description: "An endpoint found is the first that fits in the Api's order, so two routes of one shape never make the answer a guess",
      condition: ({ input: [routes, ask], output }) =>
        output.kind !== 'route' || output.endpoint === firstFitting(routes, ask, namespacedKind(routes, ask.plural)),
    },
    refusedOnlyWhereNoneFits: {
      description: 'An ask is refused exactly when no route fits it',
      condition: ({ input: [routes, ask], output }) =>
        (output.kind === 'refused') === !someFits(routes, ask, namespacedKind(routes, ask.plural)),
    },
    unservedWhereNoRouteOfThePlural: {
      description: 'A refusal says unserved exactly when no route serves the plural',
      condition: ({ input: [routes, ask], output }) =>
        output.kind !== 'refused' || (output.reason === 'unserved') === !routes.some((t) => t.plural === ask.plural),
    },
    verbWhereThePluralDoesNotDoIt: {
      description: 'A refusal says verb exactly when the plural is served and none of its routes is of the shape the verb calls',
      condition: ({ input: [routes, ask], output }) =>
        output.kind !== 'refused' ||
        (output.reason === 'verb') ===
          (routes.some((t) => t.plural === ask.plural) && !routes.some((t) => t.plural === ask.plural && shaped(t, ask.verb))),
    },
  },
});

/** `kindRouteOf`'s type, which `src/kind-route.ts` takes. */
export type KindRouteOf = Implementation<typeof kindRouteOfSpec>;
