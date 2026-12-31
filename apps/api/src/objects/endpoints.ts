/**
 * The endpoints of `objects`' `Api`, read off it once, each as the pattern of the paths it serves: what the mount (serve.ts) serves on
 * one line of app.ts, `.all(MOUNT, …)`, told apart again by path. A request's route is its endpoint's path (`endpointOf`), as a route of
 * Hono's is its pattern, so a request's span and line (request/request.ts) and its reads (`POLL_READS`, layer.ts) are said under
 * `/api/runs`, never under the mount's wildcard nor the path asked; and a list is told by its endpoint's success (`listAt`, serve.ts).
 *
 * It imports `objects` alone, so the request's middleware and the layer read it without the mount's handlers.
 */
import { SchemaAST } from 'effect';
import { Api } from 'objects';

/** What app.ts mounts the `Api`'s web handler on: every path under `/api/` no Hono route before it answered. */
export const MOUNT = '/api/*';

/**
 * An endpoint of the `Api`: its method, its path as declared (`/api/runs/:name`), the pattern of the paths it serves, its success kinds.
 */
export type Endpoint = {
  /** The endpoint's name, `<group>.<endpoint>`, as `REQUEST_ATTRIBUTES` keys it. */
  readonly name: string;
  readonly method: string;
  readonly path: string;
  readonly pattern: RegExp;
  readonly kinds: readonly string[];
  /** Whether its query takes `watch`: a list whose does not is read again, never followed. */
  readonly watched: boolean;
  /** Whether it previews itself under `?dryRun=All`. */
  readonly previewQuery: boolean;
  /** The key of its body that, true, makes the request a preview; none where its body has no such key. */
  readonly previewKey: string | undefined;
};

/** The `kind` a schema answers, where it is a literal: `RunList` for a list of runs; each member's for a union. */
// oxlint-disable-next-line landmines-types/no-explicit-return-types -- it returns its own call, whose type inference cannot give
const kindsOf = (ast: SchemaAST.AST): string[] => {
  if (SchemaAST.isUnion(ast)) return ast.types.flatMap(kindsOf);
  if (!SchemaAST.isObjects(ast)) return [];
  const kind = ast.propertySignatures.find((p) => p.name === 'kind')?.type;
  return kind !== undefined && SchemaAST.isLiteral(kind) && typeof kind.literal === 'string' ? [kind.literal] : [];
};

/** The keys of a body that, true, ask an endpoint to say what it would do and write nothing. */
const PREVIEW_KEYS: readonly string[] = ['dryRun', 'preview'];

/** The keys of `schema`'s object, each member's where it is a union of them; none where there is no schema or it is no object. */
const keysOf = (schema: { readonly ast: SchemaAST.AST } | undefined) => {
  if (schema === undefined) return [];
  const members = SchemaAST.isUnion(schema.ast) ? schema.ast.types : [schema.ast];
  return members.flatMap((ast) => (SchemaAST.isObjects(ast) ? ast.propertySignatures.map((p) => String(p.name)) : []));
};

/** A path of the `Api` as a pattern of the paths it serves: each `:name` one segment, captured under its name. */
const patternOf = (path: string) => new RegExp(`^${path.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/:([A-Za-z]+)/g, '(?<$1>[^/]+)')}$`);

/** How many names a path leaves to the request: a path that names a segment (`/api/runs/watch`) is matched before one that takes any. */
const namesIn = (path: string) => path.match(/:[A-Za-z]+/g)?.length ?? 0;

/** Every endpoint of the `Api`, the fewest names first, so a request matches the most specific path that serves it. */
export const ENDPOINTS: readonly Endpoint[] = Object.values(Api.groups)
  .flatMap((group) => Object.entries(group.endpoints).map(([name, endpoint]) => ({ name: `${group.identifier}.${name}`, endpoint })))
  .map(({ name, endpoint }) => ({
    name,
    method: endpoint.method,
    path: endpoint.path,
    pattern: patternOf(endpoint.path),
    kinds: [...endpoint.success].flatMap((schema) => kindsOf(schema.ast)),
    watched: keysOf(endpoint.query).includes('watch'),
    previewQuery: keysOf(endpoint.query).includes('dryRun'),
    previewKey: [...endpoint.payload.values()].flatMap(({ schemas }) => schemas.flatMap(keysOf)).find((key) => PREVIEW_KEYS.includes(key)),
  }))
  .sort((a, b) => namesIn(a.path) - namesIn(b.path));

/**
 * The endpoint that serves `method` on `path` (its query left off), or none where no endpoint of the `Api` does.
 * @param method The request's HTTP method.
 * @param path The request's path, its query left off.
 */
export const endpointOf = (method: string, path: string) =>
  ENDPOINTS.find((endpoint) => endpoint.method === method && endpoint.pattern.test(path));

/**
 * The parameters `path` carries for `endpoint`, each by its name in the endpoint's path, decoded.
 * @param endpoint The endpoint that serves the path.
 * @param path The request's path, its query left off.
 */
export const endpointParams = (endpoint: Endpoint, path: string) =>
  Object.fromEntries(
    Object.entries(endpoint.pattern.exec(path)?.groups ?? {}).flatMap(([key, value]) => {
      try {
        return [[key, decodeURIComponent(value)]];
      } catch {
        return [[key, value]];
      }
    }),
  ) satisfies Record<string, string>;

/**
 * A request's route as its pattern, from the routes Hono matched it to (`matched`, in the order they were registered, the middleware's
 * wildcard left out): the first route before the mount, which answered it or handed it on; else its endpoint's path, where only the
 * mount (`MOUNT`, which matches every path under `/api/`) did; none where neither did.
 * @param matched The routes Hono matched the request to, in the order they were registered.
 * @param method The request's HTTP method: a HEAD is read as a GET.
 * @param path The request's path.
 */
export const routeAt = (matched: readonly string[], method: string, path: string) => {
  const route = matched.find((one) => one !== MOUNT);
  if (route !== undefined || !matched.includes(MOUNT)) return route;
  return endpointOf(method === 'HEAD' ? 'GET' : method, path)?.path;
};
