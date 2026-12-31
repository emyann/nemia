/**
 * What the api says it serves (`GET /api`), Kubernetes' discovery for the one group version Nemia has: an `APIResourceList` of
 * `nemia/v1`, each resource a kind under its plural or a sub-resource of one (`runs/hold`), whether a namespace holds it, and its verbs.
 * One group version, so `/api` answers its resources directly rather than a list of group versions. Read off the `Api`'s own paths: each
 * route read off its path (`routeOf`, whose rows test/discovery.test.ts holds), and the resources those routes and the kinds served make
 * (`resourcesOf`, proved by contracts/discovery.contract.ts), one per kind under its plural and one per `<plural>/<sub>`, their verbs in
 * Kubernetes' words. The parser is pure.
 */
import { Schema, SchemaAST } from 'effect';
import type { ApiRoute, KindPlural, ResourcesOf, RouteMethod } from '../contracts/discovery.contract.ts';
import { API_VERSION } from './meta.ts';
import { KINDS, RESOURCE_VERBS, type ResourceVerb } from './words.ts';

export type { ApiRoute, KindPlural, Resource, RouteMethod } from '../contracts/discovery.contract.ts';

/** One field of a kind, as `explain` says it: its path, its type, whether it is required, and what it means. */
export const ServedField = Schema.Struct({
  path: Schema.String.annotate({ description: "The field's path from the object's root, dot-separated (spec.from)." }),
  type: Schema.String.annotate({ description: 'Its type: string, []string, map[string]string, Object, or several joined by |.' }),
  required: Schema.Boolean.annotate({ description: 'Whether the object that holds it must carry it.' }),
  description: Schema.NullOr(Schema.String).annotate({ description: 'What it means; null where nothing says.' }),
}).annotate({ description: "One field of a resource's object." });
export type ServedField = typeof ServedField.Type;

/**
 * One resource the api serves: its name (a plural, or `<plural>/<sub>`), its singular, its scope, its kind and its verbs, and its fields
 * where it is asked alone.
 */
export const APIResource = Schema.Struct({
  name: Schema.String.annotate({ description: 'The resource: a kind under its plural (runs), or a sub-resource of one (runs/hold).' }),
  singularName: Schema.String.annotate({ description: "The kind's singular, in lower case (run)." }),
  namespaced: Schema.Boolean.annotate({ description: 'Whether a namespace holds it (`/api/namespaces/<namespace>/<plural>`).' }),
  kind: Schema.Literals(KINDS).annotate({ description: 'The kind of object it serves.' }),
  verbs: Schema.Array(Schema.Literals(RESOURCE_VERBS)).annotate({
    description: "What can be done to it, in Kubernetes' words (get, list, create…).",
  }),
  fields: Schema.optionalKey(
    Schema.Array(ServedField).annotate({
      description: 'Its fields, at and under the one asked; present only where ?resource= names one resource.',
    }),
  ),
});
export type APIResource = typeof APIResource.Type;

/** Every resource the api serves of `nemia/v1`. */
export const APIResourceList = Schema.Struct({
  apiVersion: Schema.Literal(API_VERSION).annotate({ description: `The version the list is served under, ${API_VERSION}.` }),
  kind: Schema.Literal('APIResourceList').annotate({ description: 'What the object is: the list of resources the api serves.' }),
  groupVersion: Schema.Literal(API_VERSION).annotate({ description: `The one group version Nemia has, ${API_VERSION}.` }),
  resources: Schema.Array(APIResource).annotate({
    description: 'Every resource the api serves of it, each with its scope, kind and verbs.',
  }),
});
export type APIResourceList = typeof APIResourceList.Type;

/** The methods discovery reads a route of, each a verb of Kubernetes'. */
const ROUTE_METHODS: readonly RouteMethod[] = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'];

/** Whether a path's segment is a name the route is given (`:name`), not a word of it. */
const isParam = (segment: string) => segment.startsWith(':');

/**
 * The route `method` and `path` (the `Api`'s, with `:param` segments) read as: its plural, the first word after `/api/` or after
 * `/api/namespaces/:namespace/`; whether a name follows it; and the words after it, its names left out, joined by `/`. Null where the
 * method is none discovery reads, the path is not under `/api/`, or a segment is empty or the plural is a name.
 * @param method The route's HTTP method.
 * @param path The route's path, as the Api spells it.
 */
export const routeOf = (method: string, path: string) => {
  const routeMethod = ROUTE_METHODS.find((m) => m === method);
  if (routeMethod === undefined || !path.startsWith('/api/')) return null;
  const segments = path.slice('/api/'.length).split('/');
  if (segments.some((s) => s === '')) return null;
  const namespaced = segments.length > 2 && segments[0] === 'namespaces' && segments[1] !== undefined && isParam(segments[1]);
  const [plural, ...rest] = namespaced ? segments.slice(2) : segments;
  if (plural === undefined || isParam(plural)) return null;
  const words = rest.filter((s) => !isParam(s));
  return {
    method: routeMethod,
    plural,
    namespaced,
    item: rest[0] !== undefined && isParam(rest[0]),
    sub: words.length === 0 ? null : words.join('/'),
  };
};

/**
 * Whether the query of a list takes `watch`, so that a client can follow the list: one whose query declares none is read again instead.
 * @param query The query's schema, as its endpoint declares it; undefined where it takes none.
 */
export const takesWatch = (query: { readonly ast: SchemaAST.AST } | undefined) =>
  query !== undefined && SchemaAST.isObjects(query.ast) && query.ast.propertySignatures.some((key) => key.name === 'watch');

/** An endpoint of an `Api` as `kindRoutesOf` reads it: its method, its path, its query and its own name. */
type RoutedEndpoint = {
  readonly method: string;
  readonly path: string;
  readonly identifier: string;
  readonly query?: Parameters<typeof takesWatch>[0];
};

/** What an `Api` is read as here: its groups, each its endpoints. */
type RoutedApi = {
  readonly groups: Readonly<
    Record<string, { readonly identifier: string; readonly endpoints: Readonly<Record<string, RoutedEndpoint>> }>
  >;
};

/** Whether `route`, whose endpoint takes `query`, lists a kind that no client can watch. */
const isUnwatched = (route: ApiRoute, query: RoutedEndpoint['query']) =>
  route.method === 'GET' && !route.item && route.sub === null && !takesWatch(query);

/**
 * Every route of `api` that `routeOf` reads under the plural of a kind, in the `Api`'s order, each beside the endpoint it is,
 * `<group>.<endpoint>`: the one reading of the `Api`'s routes, which discovery lists as resources and the MCP port's general verbs find a
 * kind's endpoint among (`kindRouteOf`). A route of a plural no kind has (a probe, a token, a folder list) is no kind's, and is left out.
 * @param api The Api whose endpoints are read.
 * @param plurals The plural of each kind the api serves (`RESOURCE_PLURALS`).
 */
export const kindRoutesOf = (api: RoutedApi, plurals: readonly string[]) =>
  Object.values(api.groups).flatMap((group) =>
    Object.values(group.endpoints).flatMap((endpoint) => {
      const route = routeOf(endpoint.method, endpoint.path);
      return route === null || !plurals.includes(route.plural)
        ? []
        : [
            {
              ...route,
              ...(isUnwatched(route, endpoint.query) ? { unwatched: true as const } : {}),
              endpoint: `${group.identifier}.${endpoint.identifier}`,
            },
          ];
    }),
  );

/** Every verb, in the order discovery names them. */
const VERBS: readonly ResourceVerb[] = RESOURCE_VERBS;

/** The verb a method is, said of one object: what a sub-resource's route does, and a kind's route of one by its name. */
const verbOfMethod = (method: RouteMethod) =>
  method === 'GET' ? 'get' : method === 'POST' ? 'create' : method === 'PUT' ? 'update' : method === 'PATCH' ? 'patch' : 'delete';

/**
 * Whether `route` does `verb` of the resource it names: a sub-resource's route its method's verb alone; a kind's route of the
 * collection `list`, and `watch` unless no client can watch it (`unwatched`), where it is a `GET`, `create` where it is a `POST`; and of
 * one by its name its method's verb, but `create`, which is the collection's.
 */
const routeDoes = (route: ApiRoute, verb: ResourceVerb) => {
  if (route.sub !== null) return verbOfMethod(route.method) === verb;
  if (!route.item) {
    if (route.method !== 'GET') return route.method === 'POST' && verb === 'create';
    return verb === 'list' || (verb === 'watch' && route.unwatched !== true);
  }
  return route.method !== 'POST' && verbOfMethod(route.method) === verb;
};

/** The verbs the routes of `kind`'s plural with sub-resource `sub` (null for the kind itself) do, in the order discovery names them. */
const verbsOf = (routes: readonly ApiRoute[], kind: KindPlural, sub: string | null) =>
  VERBS.flatMap((v) => (routes.some((t) => t.plural === kind.plural && t.sub === sub && routeDoes(t, v)) ? [v] : []));

/** Whether a route of `kind`'s plural is under a namespace, which makes the kind and each of its sub-resources namespaced. */
const namespacedOf = (routes: readonly ApiRoute[], kind: KindPlural) => routes.some((t) => t.plural === kind.plural && t.namespaced);

/** The sub-resource the route at `i` of `routes` is the first of, where a kind has its plural; null for any other route. */
const subResourceAt = (routes: readonly ApiRoute[], kinds: readonly KindPlural[], t: ApiRoute, i: number) => {
  const kind = kinds.find((k) => k.plural === t.plural);
  return kind === undefined || t.sub === null || routes.slice(0, i).some((u) => u.plural === t.plural && u.sub === t.sub)
    ? null
    : { name: kind.plural + '/' + t.sub, kind: kind.kind, namespaced: namespacedOf(routes, kind), verbs: verbsOf(routes, kind, t.sub) };
};

/**
 * What discovery lists of `routes` for `kinds`: each kind under its plural, in their order, then each sub-resource a kind's routes serve,
 * at its first route; a route whose plural no kind has is listed by none.
 * @param routes Every route of the Api, as routeOf reads them, in order.
 * @param kinds The kinds the api serves, each with its plural, in the order listed.
 */
export const resourcesOf: ResourcesOf = (routes, kinds) =>
  [
    ...kinds.map((kind) => ({
      name: kind.plural,
      kind: kind.kind,
      namespaced: namespacedOf(routes, kind),
      verbs: verbsOf(routes, kind, null),
    })),
    ...routes.map((t, i) => subResourceAt(routes, kinds, t, i)),
  ].filter((r) => r !== null);
