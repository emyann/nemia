/**
 * `?dryRun=All` on the four PUTs of access control: every check of the real write runs (the built-in name, the escalation rule, a role
 * that is not written, the door's name and Schema), so a broken object answers the real write's status, reason and details, and a good one
 * answers the object as it would be written; either way the store is unchanged. Statuses and refusal words are asserted, never a sentence.
 *
 * On the stand-ins: the runtime's test engine and the test place.
 */
import { PERSON_TOKEN, causeOf, detailsOf, userToken } from './harness.ts';
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { testEngine } from 'agent-runtime/testing';
import { testPlace } from 'agent-orchestrator/testing';
import { appOver, eachTest } from './placed.ts';

const stand = eachTest(testPlace);
const standIn = eachTest(testEngine);
const app = eachTest(() => appOver(standIn(), stand()));

const BOARD = {
  'content-type': 'application/json',
  'sec-fetch-site': 'same-origin',
  origin: 'http://localhost:5173',
  host: '127.0.0.1:8787',
};

const send = (method: string, url: string, bearer: string, body?: unknown) =>
  app().request(url, {
    method,
    headers: { ...BOARD, authorization: `Bearer ${bearer}` },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });

const GET_RUNS = { rules: [{ resources: ['runs'], resourceNames: [], verbs: ['get'] }] };
const DELETE_RUNS = { rules: [{ resources: ['runs'], resourceNames: [], verbs: ['delete'] }] };
const toRole = (kind: 'Role' | 'ClusterRole', name: string) => ({
  roleRef: { kind, name },
  subjects: [{ kind: 'User', name: 'dry-someone' }],
});

/** What a request answered that a client switches on: the status, and the reason and details of its Status. */
const answered = async (res: Response) => {
  const body: unknown = await res.json();
  return { status: res.status, reason: causeOf(body)?.reason, details: detailsOf(body) };
};

/** Sends the request dry and then for real: the two answers, which a broken object makes the same, and the store between them read. */
const both = async (url: string, bearer: string, body: unknown) => {
  const before = await answered(await send('GET', url, PERSON_TOKEN));
  const dry = await send('PUT', `${url}?dryRun=All`, bearer, body);
  const afterDry = await answered(await send('GET', url, PERSON_TOKEN));
  const real = await send('PUT', url, bearer, body);
  return { dry: await answered(dry), real: await answered(real), before, afterDry };
};

const refusedAs = async (url: string, bearer: string, body: unknown, status: number, reason?: string) => {
  const { dry, real, before, afterDry } = await both(url, bearer, body);
  assert.equal(real.status, status, url);
  if (reason !== undefined) assert.equal(real.reason, reason, url);
  assert.deepEqual(dry, real, url);
  assert.deepEqual(afterDry, before, url);
};

const refusedAlike = async (url: string, bearer: string, body: unknown, status: number, reason?: string) => {
  await refusedAs(url, bearer, body, status, reason);
  const read = (await send('GET', url, PERSON_TOKEN)).status;
  assert.ok(read === 404 || (status === 422 && read === 422), url);
};

const BINDER_ROLE = {
  rules: [{ resources: ['roles', 'clusterroles', 'rolebindings', 'clusterrolebindings'], resourceNames: [], verbs: ['update'] }],
};

/** A token of a user whose only grant is to update access control, so it holds no rule it could write. */
const binderToken = async (name: string) => {
  assert.equal((await send('PUT', `/api/clusterroles/${name}`, PERSON_TOKEN, BINDER_ROLE)).status, 200);
  assert.equal((await send('PUT', `/api/clusterrolebindings/${name}`, PERSON_TOKEN, toRole('ClusterRole', name))).status, 200);
  return userToken(`${name}-token`, 'dry-someone', undefined);
};

test("a Role dry-run of an object the door or the escalation rule refuses answers the write's refusal, and writes nothing", async () => {
  await refusedAlike('/api/namespaces/default/roles/reader.md', PERSON_TOKEN, GET_RUNS, 422);
  const binder = userToken('dry-role-binder', 'dry-role-binder', undefined);
  assert.equal((await send('PUT', '/api/clusterroles/dry-role-binder', PERSON_TOKEN, BINDER_ROLE)).status, 200);
  assert.equal(
    (
      await send('PUT', '/api/clusterrolebindings/dry-role-binder', PERSON_TOKEN, {
        roleRef: { kind: 'ClusterRole', name: 'dry-role-binder' },
        subjects: [{ kind: 'User', name: 'dry-role-binder' }],
      })
    ).status,
    200,
  );
  await refusedAlike('/api/namespaces/default/roles/dry-wide', binder, DELETE_RUNS, 403, 'Escalates');
});

test('a ClusterRole dry-run over a built-in name is refused as the write is, and writes nothing', async () => {
  await refusedAs('/api/clusterroles/view', PERSON_TOKEN, GET_RUNS, 422);
});

test('a RoleBinding dry-run to a role not written, or of a built-in name, is refused as the write is', async () => {
  await refusedAlike('/api/namespaces/default/rolebindings/dry-to-absent', PERSON_TOKEN, toRole('Role', 'dry-absent'), 422);
  await refusedAs('/api/namespaces/default/rolebindings/system:stats-review', PERSON_TOKEN, toRole('ClusterRole', 'view'), 422);
});

test("a ClusterRoleBinding dry-run of a built-in name, past the binder's rules, or to a role not written is refused as the write is", async () => {
  await refusedAs('/api/clusterrolebindings/system:owner', PERSON_TOKEN, toRole('ClusterRole', 'admin'), 422);
  const binder = await binderToken('dry-cluster-binder');
  await refusedAlike('/api/clusterrolebindings/dry-grab', binder, toRole('ClusterRole', 'admin'), 403, 'Escalates');
  await refusedAlike('/api/clusterrolebindings/dry-to-absent', PERSON_TOKEN, toRole('ClusterRole', 'dry-absent'), 422);
});

test('a dry-run of a good object answers the object it would write, and writes nothing', async () => {
  const cases = [
    ['/api/namespaces/default/roles/dry-good', 'Role', GET_RUNS],
    ['/api/clusterroles/dry-good', 'ClusterRole', GET_RUNS],
    ['/api/namespaces/default/rolebindings/dry-good', 'RoleBinding', toRole('ClusterRole', 'view')],
    ['/api/clusterrolebindings/dry-good', 'ClusterRoleBinding', toRole('ClusterRole', 'view')],
  ] as const;
  for (const [url, kind, spec] of cases) {
    const res = await send('PUT', `${url}?dryRun=All`, PERSON_TOKEN, spec);
    assert.equal(res.status, 200, url);
    const object = (await res.json()) as { kind: string; metadata: { name: string }; spec: unknown };
    assert.equal(object.kind, kind);
    assert.equal(object.metadata.name, 'dry-good');
    assert.deepEqual(object.spec, spec);
    assert.equal((await send('GET', url, PERSON_TOKEN)).status, 404, url);
  }
});

test('a dry-run over a role written answers the new spec, and the old one stands', async () => {
  const url = '/api/namespaces/default/roles/dry-over';
  assert.equal((await send('PUT', url, PERSON_TOKEN, GET_RUNS)).status, 200);
  const res = await send('PUT', `${url}?dryRun=All`, PERSON_TOKEN, DELETE_RUNS);
  assert.equal(res.status, 200);
  assert.deepEqual(((await res.json()) as { spec: unknown }).spec, DELETE_RUNS);
  assert.deepEqual(((await (await send('GET', url, PERSON_TOKEN)).json()) as { spec: unknown }).spec, GET_RUNS);
});
