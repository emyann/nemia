/**
 * The discovery group's handler (`objects`' `Api`, `GET /api`): every resource the api serves, read off the `Api` itself, so it cannot
 * drift from what is served. Each endpoint's path is read as a route by `objects` (`routeOf`), and the resources those routes and
 * `KINDS` with their plurals (`RESOURCE_PLURALS`) make are its too (`resourcesOf`, proved by its contract); this adds each
 * resource's singular, its kind in lower case, and the list's envelope. Computed once: the `Api` does not change while the api runs.
 * `?resource=` answers one of them alone with its fields (`fieldRowsOf`), or a field of it and those under it.
 */
import { Effect } from 'effect';
import {
  API_VERSION,
  Api,
  type APIResourceList,
  type FieldRow,
  fieldRowsOf,
  KINDS,
  kindRoutesOf,
  NotFound,
  RESOURCE_PLURALS,
  resourcesOf,
} from 'objects';
import { readsBounded } from '../objects/answer-bound.ts';

/** Every route of the `Api` discovery reads: each endpoint's method and path, those `routeOf` reads as a resource's. */
const routes = kindRoutesOf(Api, Object.values(RESOURCE_PLURALS));

/** What `GET /api` answers where no resource is asked: every one, without its fields. */
export const discovered: APIResourceList = {
  apiVersion: API_VERSION,
  kind: 'APIResourceList',
  groupVersion: API_VERSION,
  resources: resourcesOf(
    routes,
    KINDS.map((kind) => ({ kind, plural: RESOURCE_PLURALS[kind] })),
  ).flatMap((resource) => {
    const kind = KINDS.find((k) => k === resource.kind);
    return kind === undefined ? [] : [{ ...resource, kind, singularName: kind.toLowerCase() }];
  }),
};

/** The refusal of a field `path` that `kind` has not, naming the fields there are under the deepest field of the path it has. */
const noField = (word: string, path: string, rows: readonly FieldRow[]) => {
  const parents = path.split('.').map((_, i, words) => words.slice(0, words.length - 1 - i).join('.'));
  const at = parents.find((parent) => rows.some((row) => row.path === parent)) ?? '';
  const there = rows.filter((row) => row.parent === at).map((row) => row.path);
  return new NotFound({
    message: `${word} has no field ${path}. The fields there are ${there.join(', ') || 'none'}: ask one as resource, ${word}.${there[0] ?? 'spec'}`,
  });
};

/** The one resource `asked` names, by its plural or singular with a field after it or none, alone with its fields at and under it. */
const explained = (asked: string) => {
  const [word = '', ...fields] = asked.split('.');
  const named = word.toLowerCase();
  const resource = discovered.resources.find((r) => !r.name.includes('/') && (r.name === named || r.singularName === named));
  if (resource === undefined) {
    const names = discovered.resources.filter((r) => !r.name.includes('/')).map((r) => r.name);
    return Effect.fail(new NotFound({ message: `the api serves no resource ${word}: ask one of ${names.join(', ')}` }));
  }
  const path = fields.join('.');
  const rows = fieldRowsOf(resource.kind);
  const under = rows.filter((row) => path === '' || row.path === path || row.path.startsWith(`${path}.`));
  if (under.length === 0) return Effect.fail(noField(resource.name, path, rows));
  const served = under.map(({ parent: _parent, ...field }) => field);
  return Effect.succeed({ ...discovered, resources: [{ ...resource, fields: served }] } satisfies APIResourceList);
};

export const discoveryHandlers = readsBounded(Api, 'discovery', (handlers) =>
  handlers.handle('resources', ({ query: { resource } }) => (resource === undefined ? Effect.succeed(discovered) : explained(resource))),
);
