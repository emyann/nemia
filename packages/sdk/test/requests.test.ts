/** Each request of the package is an endpoint of the api, with the query keys it takes, by the document the api serves. */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { OpenApi } from 'effect/http-api';
import { Api } from 'objects';
import { REQUESTS } from '../src/api.ts';

type Asked = Readonly<Record<string, { readonly method: string; readonly path: string; readonly query: readonly string[] }>>;
type Operation = { readonly parameters?: readonly { readonly name: string; readonly in: string }[] };

const PATHS = OpenApi.fromApi(Api).paths as unknown as Readonly<Record<string, Readonly<Record<string, Operation>>>>;

/** Each request that is no endpoint, and each query key its endpoint takes not. */
const strays = (requests: Asked) =>
  Object.entries(requests).flatMap(([name, { method, path, query }]) => {
    const operation = PATHS[path.replace(/:([A-Za-z]+)/g, '{$1}')]?.[method.toLowerCase()];
    if (operation === undefined) return [`${name}: no endpoint`];
    const takes = (operation.parameters ?? []).filter((one) => one.in === 'query').map((one) => one.name);
    return query.filter((key) => !takes.includes(key)).map((key) => `${name}: no query ${key}`);
  });

test('REFUSED: a path, a method or a query key the api has not', () => {
  const planted = {
    path: { ...REQUESTS.runs, path: '/api/namespaces/:namespace/races' },
    method: { ...REQUESTS.run, method: 'POST' },
    query: { ...REQUESTS.events, query: ['since'] },
  };
  assert.deepEqual(strays(planted), ['path: no endpoint', 'method: no endpoint', 'query: no query since']);
});

test('every request is an endpoint of the api', () => {
  assert.deepEqual(strays(REQUESTS), []);
});
