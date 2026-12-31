/**
 * The files steps left, over HTTP: the list over two factories narrowed by each selector, as objects and as a `Table`, that nobody watches;
 * one read, its bytes under its own name, and its removal by whoever may delete its run and nobody else, on the record under their name.
 *
 * On the stand-ins: the runtime's test engine, whose tasks are settled by hand, and the test place, over the runs this file plants.
 */
import { causeOf, detailsOf, root, userToken } from '../../test/harness.ts';
import { test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { Effect } from 'effect';
import { testEngine } from 'agent-runtime/testing';
import { RoleDoor, StoreRoot } from 'agent-orchestrator';
import { keepSteps, plantFactory, plantRun, plantRunStatus, RunId, runDoorAt, testPlace } from 'agent-orchestrator/testing';
import {
  type AuditEventList,
  type Product,
  type ProductList,
  type Run,
  type SelfSubjectAccessReview,
  type Table,
  TABLE_ACCEPT,
} from 'objects';
import { appOver, eachTest, engineFor } from '../../test/placed.ts';

const stand = eachTest(testPlace);
const standIn = eachTest(testEngine);
const app = eachTest(() => appOver(standIn(), stand()));
const AT = '2026-12-30T10:00:00.000Z';
const YARD = 'products-yard';
plantFactory(root, YARD, JSON.stringify({ volumes: [], createdAt: AT }));

const send = (method: string, url: string, token?: string, headers: Readonly<Record<string, string>> = {}, body?: unknown) =>
  app().request(url, {
    method,
    headers: {
      'content-type': 'application/json',
      'sec-fetch-site': 'same-origin',
      origin: 'http://localhost:5173',
      host: '127.0.0.1:8787',
      ...headers,
      ...(token === undefined ? {} : { authorization: `Bearer ${token}` }),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });

const read = async <T>(url: string, headers?: Readonly<Record<string, string>>) => {
  const res = await send('GET', url, undefined, headers);
  assert.equal(res.status, 200, `${url}: ${await res.clone().text()}`);
  return (await res.json()) as T;
};

/** A run of `factory` whose step `write` signed off and left `files`, listed; over unless `open`. */
const left = async (
  id: string,
  files: Readonly<Record<string, string>>,
  { factory, open = false }: { factory?: string; open?: boolean } = {},
) => {
  Effect.runSync(engineFor(standIn()).file({ id: `${id}-write`, brief: 'Write it.', cwd: root, harness: 'codex' }));
  standIn().settle(`${id}-write`, 'succeeded', {
    startedAt: AT,
    spawnedAt: AT,
    endedAt: AT,
    exitCode: 0,
    closeout: { outcome: 'done', summary: 'Wrote it.', needs: null, artifacts: [] },
  });
  const folder = path.join(root, 'runs', id, 'artifacts', 'write');
  fs.mkdirSync(folder, { recursive: true });
  for (const [name, text] of Object.entries(files)) fs.writeFileSync(path.join(folder, name), text);
  plantRun(
    root,
    id,
    JSON.stringify({
      id,
      place: { kind: 'folder' },
      workspace: path.join(root, 'runs', id, 'work'),
      brief: 'Leave files.',
      createdAt: AT,
      ...(factory === undefined ? {} : { factory }),
      workflowDir: path.join(root, 'no-such-workflow'),
      stepsFiles: keepSteps(root, [{ name: 'write', after: [], body: 'Write it.', harness: 'codex', workspace: 'folder' }]),
      steps: { write: { taskId: `${id}-write`, handedOff: `${id}-write` } },
    }),
  );
  await read(`/api/runs/${id}/steps/write?include=files`);
  const run = await read<Run>(`/api/runs/${id}`);
  const { metadata, spec, status } = run;
  plantRunStatus(root, id, JSON.stringify({ metadata, spec, status: { ...status, state: open ? 'waiting' : 'finished' } }));
  if (!open)
    await runDoorAt(root, ({ runs }) => Effect.flatMap(runs.stamps(), (stamps) => runs.close(RunId.read(id), stamps.get(id) ?? '')));
  return folder;
};

const of = (id: string) => `fieldSelector=${encodeURIComponent(`spec.run=${id}`)}`;

/** The one product of the run `id` at `file`. */
const product = async (id: string, file: string) => {
  const found = (await read<ProductList>(`/api/products?${of(id)}`)).items.find((one) => one.spec.path === file);
  assert.ok(found, `${file} of ${id} is listed`);
  return found;
};

const addressOf = ({ metadata: { name, namespace } }: Product) => `/api/namespaces/${namespace}/products/${name}`;

test('the files of two factories are one list, narrowed by each selector, a page at a time, and printed with what they come to', async () => {
  await left('p-default', { 'a.md': 'one', 'b.md': 'two!' });
  await left('p-yard', { 'c.md': 'three' }, { factory: YARD });
  const paths = async (url: string) => (await read<ProductList>(url)).items.map((one) => one.spec.path);
  assert.deepEqual(await paths('/api/products'), ['c.md', 'a.md', 'b.md']);
  assert.deepEqual(await paths(`/api/namespaces/${YARD}/products`), ['c.md']);
  assert.deepEqual(await paths(`/api/products?${of('p-default')}`), ['a.md', 'b.md']);
  assert.deepEqual(await paths('/api/products?fieldSelector=spec.step%3Dwrite,status.state%3Dlost'), []);
  const first = await read<ProductList>('/api/namespaces/default/products?limit=1');
  assert.deepEqual([first.metadata.remainingItemCount, first.metadata.totals.kept], [1, { files: 2, bytes: 7 }]);
  assert.deepEqual(await paths(`/api/namespaces/default/products?limit=1&continue=${first.metadata.continue}`), ['b.md']);
  const table = await read<Table>('/api/products', { accept: TABLE_ACCEPT });
  assert.equal(table.rows.length, 3);
  assert.match(table.metadata.summary ?? '', /3 kept, 12 B/);
  const refused = await send('GET', '/api/products?fieldSelector=spec.path%3Da');
  assert.deepEqual([refused.status, causeOf(await refused.json())?.field], [422, 'query.fieldSelector']);
});

test('REFUSED 400: a watch of a list that takes none, which discovery does not offer', async () => {
  for (const url of ['/api/products', '/api/namespaces/default/products']) {
    const res = await send('GET', `${url}?watch=true`);
    assert.equal(res.status, 400);
    assert.deepEqual(causeOf(await res.json()), { reason: 'FieldValueNotSupported', field: 'query.watch' });
  }
  const { resources } = await read<{ resources: { name: string; verbs: string[] }[] }>('/api');
  const { verbs = [] } = resources.find((one) => one.name === 'products') ?? {};
  assert.deepEqual([...verbs].sort(), ['delete', 'get', 'list']);
});

test('its bytes are served under its own name, and are gone for good once it is removed, which the list then says', async () => {
  const folder = await left('p-remove', { "it's.md": 'bytes', 'kept.md': 'kept' });
  const one = await product('p-remove', "it's.md");
  const served = await send('GET', `${addressOf(one)}/content`);
  assert.equal(await served.text(), 'bytes');
  assert.equal(served.headers.get('content-disposition'), "inline; filename*=UTF-8''it%27s.md");
  assert.equal(served.headers.get('x-content-type-options'), 'nosniff');

  const alice = userToken('products-alice', 'products-alice', 'admin');
  const removed = await send('DELETE', addressOf(one), alice);
  assert.equal(removed.status, 200, await removed.clone().text());
  assert.deepEqual(((await removed.json()) as Product).status, { state: 'removed', size: 5, owner: 'present' });
  assert.deepEqual(fs.readdirSync(folder), ['kept.md']);
  assert.equal((await product('p-remove', "it's.md")).status.state, 'removed');
  const gone = await send('GET', `${addressOf(one)}/content`);
  assert.equal(gone.status, 410);
  assert.equal(detailsOf(await gone.json())?.state, 'removed');

  const [entry] = (await read<AuditEventList>('/api/auditevents?user=products-alice')).items;
  assert.ok(entry && 'endpoint' in entry);
  assert.deepEqual([entry.endpoint, entry.verb, entry.objectRef?.name], ['products.delete', 'delete', one.metadata.name]);
});

test('REFUSED 409: a file of a run in play stays, whoever asks', async () => {
  const folder = await left('p-play', { 'a.md': 'one' }, { open: true });
  const res = await send('DELETE', addressOf(await product('p-play', 'a.md')));
  assert.equal(res.status, 409, await res.clone().text());
  const { details } = (await res.json()) as { details: { kind: string; name: string; remedies: { acts?: { line: string }[] }[] } };
  assert.deepEqual([details.kind, details.name], ['Run', 'p-play']);
  assert.ok(details.remedies.some((r) => r.acts?.some((act) => act.line === 'nemia cancel p-play')));
  assert.ok(fs.existsSync(path.join(folder, 'a.md')));
});

test('REFUSED 403: a caller who may not delete the run removes none of its files, and one who may delete that run alone removes its own', async () => {
  const folder = await left('p-mine', { 'a.md': 'one' });
  const other = await left('p-other', { 'a.md': 'one' });
  Effect.runSync(
    Effect.gen(function* () {
      const door = yield* RoleDoor;
      const at = { namespace: 'default', name: 'products-one-run', since: AT };
      yield* door.roles.write({ ...at, spec: { rules: [{ resources: ['runs'], resourceNames: ['p-mine'], verbs: ['delete'] }] } });
      const subjects = [{ kind: 'User', name: 'products-bob' }] as const;
      yield* door.bindings.write({ ...at, spec: { roleRef: { kind: 'Role', name: 'products-one-run' }, subjects } });
    }).pipe(Effect.provideService(StoreRoot, root)),
  );
  const bob = userToken('products-bob', 'products-bob');
  const viewer = userToken('products-viewer', 'products-viewer', 'view');
  const [mine, others] = [await product('p-mine', 'a.md'), await product('p-other', 'a.md')];
  const may = async (token: string, { metadata: { name, namespace } }: Product) => {
    const resourceAttributes = [{ verb: 'delete', resource: 'products', name, namespace }];
    const res = await send('POST', '/api/selfsubjectaccessreviews', token, {}, { spec: { resourceAttributes } });
    return ((await res.json()) as SelfSubjectAccessReview).status.decisions[0]?.allowed;
  };
  const asks = [
    [viewer, mine, 403],
    [bob, others, 403],
    [bob, mine, 200],
  ] as const;
  for (const [token, one, status] of asks) {
    assert.equal(await may(token, one), status === 200, 'as nemia auth can-i delete products says');
    const res = await send('DELETE', addressOf(one), token);
    assert.equal(res.status, status, await res.clone().text());
    if (status === 403) assert.equal(causeOf(await res.json())?.reason, 'Ungranted');
  }
  assert.deepEqual([fs.readdirSync(folder), fs.readdirSync(other)], [[], ['a.md']]);
  const elsewhere = await send('DELETE', `/api/namespaces/${YARD}/products/${others.metadata.name}`);
  assert.equal(elsewhere.status, 404, 'a product is found in the factory of its run alone');
});

test('a caller bound in one factory reads a product of it by its name alone, and none of another', async () => {
  await left('p-bound', { 'c.md': 'three' }, { factory: YARD });
  await left('p-unbound', { 'a.md': 'one' });
  Effect.runSync(
    Effect.gen(function* () {
      const door = yield* RoleDoor;
      const subjects = [{ kind: 'User', name: 'products-ann' }] as const;
      const at = { namespace: YARD, name: 'products-yard-view', since: AT };
      yield* door.bindings.write({ ...at, spec: { roleRef: { kind: 'ClusterRole', name: 'view' }, subjects } });
    }).pipe(Effect.provideService(StoreRoot, root)),
  );
  const ann = userToken('products-ann', 'products-ann');
  const [bound, unbound] = [await product('p-bound', 'c.md'), await product('p-unbound', 'a.md')];
  const statuses = [];
  for (const at of [`/api/products/${bound.metadata.name}`, `${addressOf(bound)}/content`, `/api/products/${unbound.metadata.name}`])
    statuses.push((await send('GET', at, ann)).status);
  assert.deepEqual(statuses, [200, 200, 403]);
});
