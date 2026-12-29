/**
 * Whether a caller may do a call, asked before it (`POST /api/selfsubjectaccessreviews`): the read and the real call side by side, for the
 * owner, a user whose role has one rule, a user with no role and a session at each access mode. Asking keeps nothing, a store whose roles
 * do not read is never answered yes, and a refused call is told the roles that would allow it, a role the caller may not read only as
 * left out. Answers are read by status, reason and role, never by words.
 *
 * On the stand-ins: the runtime's test engine, its task `t-implement` at work so the session's token is live, and the test place, under
 * the run record this file seeds.
 */
import { causeOf, PERSON_TOKEN, root, userToken } from './harness.ts';
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import path from 'node:path';
import { Effect } from 'effect';
import { testEngine } from 'agent-runtime/testing';
import { keepSteps, plantAccess, plantRun, testPlace, ungrantedCount } from 'agent-orchestrator/testing';
import { RoleDoor, StoreRoot, TokenDoor, tokenDoorAt } from 'agent-orchestrator';
import type { AuditEventList, ResourceAttributes, SelfSubjectAccessReview } from 'objects';
import { appOver, beforeEachTest, eachTest, engineFor } from './placed.ts';

const stand = eachTest(testPlace);
const standIn = eachTest(testEngine);
const app = eachTest(() => appOver(standIn(), stand()));

const R = 'r-access-review';
beforeEachTest(() => {
  Effect.runSync(engineFor(standIn()).file({ id: 't-implement', brief: 'Do it.', cwd: '/code/app', harness: 'claude' }));
  standIn().settle('t-implement', 'working');
});
plantRun(
  root,
  R,
  JSON.stringify({
    id: R,
    repo: '/code/app',
    workspace: '/code/app',
    baseRef: 'abc123',
    branch: 'main',
    isolate: true,
    brief: 'Be judged',
    workflowDir: path.join(root, 'no-such-workflow'),
    createdAt: '2026-09-14T06:00:00.000Z',
    stepsFiles: keepSteps(root, [{ name: 'implement', after: [], body: 'implement it.' }]),
    steps: { implement: { taskId: 't-implement' } },
  }),
);

const session = Effect.runSync(
  Effect.gen(function* () {
    return yield* (yield* TokenDoor).tokens.mint({
      agent: 'implementer',
      holds: 'agent',
      factory: 'default',
      run: R,
      workflow: 'build',
      step: 'implement',
      attempt: 1,
      task: 't-implement',
    });
  }).pipe(Effect.provide(tokenDoorAt(root))),
);

/** The Role `name` of the factory `default`, holding one rule, and the user `user` bound to it. */
const boundRole = (name: string, user: string, rule: { resources: string[]; resourceNames: string[]; verbs: ['get'] | ['create'] }) =>
  Effect.runSync(
    Effect.gen(function* () {
      const door = yield* RoleDoor;
      const at = { namespace: 'default', name, since: '2026-12-03T00:00:00.000Z' };
      yield* door.roles.write({ ...at, spec: { rules: [rule] } });
      yield* door.bindings.write({ ...at, spec: { roleRef: { kind: 'Role', name }, subjects: [{ kind: 'User', name: user }] } });
    }).pipe(Effect.provideService(StoreRoot, root)),
  );
boundRole('one-card', 'narrow', { resources: ['cards'], resourceNames: ['mine'], verbs: ['get'] });
boundRole('signer', 'sam', { resources: ['gates/answer'], resourceNames: ['signer'], verbs: ['create'] });
boundRole('step-reader', 'reader', { resources: ['runs/steps'], resourceNames: [], verbs: ['get'] });

const READER = userToken('review-reader', 'reader');
const NARROW = userToken('review-narrow', 'narrow');
const NOBODY = userToken('review-nobody', 'nobody');
const SIGNER = userToken('review-signer', 'sam');

const send = (method: string, url: string, token: string, body?: unknown) =>
  app().request(url, {
    method,
    headers: {
      'content-type': 'application/json',
      'sec-fetch-site': 'same-origin',
      origin: 'http://localhost:5173',
      host: '127.0.0.1:8787',
      authorization: `Bearer ${token}`,
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });

const ask = (token: string, resourceAttributes: readonly unknown[]) =>
  send('POST', '/api/selfsubjectaccessreviews', token, { spec: { resourceAttributes } });

const decisionsOf = async (token: string, ...calls: readonly ResourceAttributes[]) => {
  const res = await ask(token, calls);
  assert.equal(res.status, 200, await res.clone().text());
  return ((await res.json()) as SelfSubjectAccessReview).status.decisions;
};

const decisionOf = async (token: string, call: ResourceAttributes) => {
  const [decision] = await decisionsOf(token, call);
  assert.ok(decision !== undefined);
  return decision;
};

const NS = '/api/namespaces/default';

/** Each call, in a role rule's words and as the request that makes it. */
const CALLS: readonly { what: string; asked: ResourceAttributes; method: string; url: string; body?: unknown }[] = [
  { what: 'a read in its factory', asked: { verb: 'list', resource: 'runs', namespace: 'default' }, method: 'GET', url: `${NS}/runs` },
  {
    what: 'a write in its factory',
    asked: { verb: 'create', resource: 'cards', namespace: 'default' },
    method: 'POST',
    url: `${NS}/cards`,
    body: { body: 'a note on tides' },
  },
  {
    what: 'a write in another factory',
    asked: { verb: 'create', resource: 'cards', namespace: 'elsewhere' },
    method: 'POST',
    url: '/api/namespaces/elsewhere/cards',
    body: { body: 'a note on tides' },
  },
  {
    what: 'a call the person keeps',
    asked: { verb: 'delete', resource: 'runs', name: 'r-none', namespace: 'default' },
    method: 'DELETE',
    url: `${NS}/runs/r-none`,
  },
  {
    what: 'a read of the one name a rule grants',
    asked: { verb: 'get', resource: 'cards', name: 'mine', namespace: 'default' },
    method: 'GET',
    url: `${NS}/cards/mine`,
  },
  {
    what: 'a read of another name',
    asked: { verb: 'get', resource: 'cards', name: 'other', namespace: 'default' },
    method: 'GET',
    url: `${NS}/cards/other`,
  },
  {
    what: 'an answer at a gate',
    asked: { verb: 'create', resource: 'runs', subresource: 'approve', name: 'r-none', namespace: 'default' },
    method: 'POST',
    url: `${NS}/runs/r-none/steps/plan/approve`,
    body: { message: 'Go.' },
  },
  {
    what: 'a read of a step, by its run alone',
    asked: { verb: 'get', resource: 'runs', subresource: 'steps', name: R },
    method: 'GET',
    url: `/api/runs/${R}/steps/implement`,
  },
];

const CALLERS = [
  { who: 'the owner', token: PERSON_TOKEN, mode: 'record', allowed: [true, true, true, true, true, true, true, true] },
  {
    who: 'a user whose role has one rule',
    token: NARROW,
    mode: 'record',
    allowed: [false, false, false, false, true, false, false, false],
  },
  { who: 'a user whose role reads steps', token: READER, mode: 'record', allowed: [false, false, false, false, false, false, false, true] },
  { who: 'a user with no role', token: NOBODY, mode: 'record', allowed: [false, false, false, false, false, false, false, false] },
  { who: 'a session at record', token: session, mode: 'record', allowed: [true, true, false, false, true, true, true, true] },
  { who: 'a session at refuse', token: session, mode: 'refuse', allowed: [false, false, false, false, false, false, false, false] },
] as const;

const moded = async (mode: 'record' | 'refuse') => {
  const res = await send('PUT', '/api/factories/default/access', PERSON_TOKEN, { mode });
  assert.equal(res.status, 200, await res.clone().text());
};

describe('the read answers what the call itself gets', () => {
  for (const { who, token, mode, allowed } of CALLERS)
    test(who, async () => {
      await moded(mode);
      const decisions = await decisionsOf(token, ...CALLS.map((call) => call.asked));
      assert.deepEqual(
        decisions.map((decision) => decision.allowed),
        allowed,
      );
      for (const [i, { what, method, url, body }] of CALLS.entries()) {
        const res = await send(method, url, token, body);
        const refused = res.status === 403 && causeOf(await res.clone().json())?.reason === 'Ungranted';
        assert.equal(decisions[i]?.allowed, !refused, `${what}: the call is answered ${res.status}`);
      }
      await moded('record');
    });
});

test('asking keeps nothing among the ungranted calls nor in the record of writes, where the call itself is kept', async () => {
  const written = async () =>
    ((await (await send('GET', '/api/auditevents?limit=500', PERSON_TOKEN)).json()) as AuditEventList).items.length;
  const call = { verb: 'create', resource: 'cards', namespace: 'default' } as const;
  const other = userToken('review-audited', 'audited');
  const [before, events] = [ungrantedCount(root), await written()];
  await decisionsOf(session, { verb: 'get', resource: 'agents', name: 'unasked', namespace: 'default' }, call);
  await decisionsOf(other, call);
  assert.deepEqual([ungrantedCount(root), await written()], [before, events]);
  await send('GET', `${NS}/agents/unasked`, session);
  await send('POST', `${NS}/cards`, session, { body: 'a note on tides' });
  assert.equal(ungrantedCount(root), before + 1, 'the read of an agent is new, the card’s create was kept before');
  assert.ok((await written()) > events);
});

test('a refused call names the roles that would allow it, narrowest first, and an allowed one names none', async () => {
  const create = { verb: 'create', resource: 'cards', namespace: 'default' } as const;
  assert.deepEqual(await decisionOf(NOBODY, create), {
    allowed: false,
    reason: 'NoRole',
    roles: [
      { kind: 'ClusterRole', name: 'edit' },
      { kind: 'ClusterRole', name: 'admin' },
    ],
    incomplete: false,
  });
  assert.deepEqual(await decisionOf(PERSON_TOKEN, create), { allowed: true, reason: 'RoleGrants', roles: [], incomplete: false });
});

test('a role written in the factory is named to who may read it and only said left out to who may not; its holder answers the gate', async () => {
  const gate = { verb: 'create', resource: 'gates', subresource: 'answer', name: 'signer', namespace: 'default' } as const;
  const system = { kind: 'ClusterRole', name: 'system:gates' } as const;
  const admin = await decisionOf(userToken('review-admin', 'chief', 'admin'), gate);
  assert.deepEqual([admin.allowed, admin.roles, admin.incomplete], [false, [system, { kind: 'Role', name: 'signer' }], false]);
  const nobody = await decisionOf(NOBODY, gate);
  assert.deepEqual([nobody.allowed, nobody.roles, nobody.incomplete], [false, [system], true]);
  const approve = { ...gate, resource: 'runs', subresource: 'approve', name: 'r-none' } as const;
  const both = await decisionsOf(SIGNER, gate, approve);
  assert.deepEqual([both[0]?.allowed, both[1]?.allowed], [true, false], 'the gate is one of the two calls an approval needs');
  assert.equal((await decisionOf(session, gate)).reason, 'PersonKeeps', 'no access mode answers a gate');
});

test('who the caller is, is answered beside no call at all', async () => {
  const res = await ask(NARROW, []);
  const { status } = (await res.json()) as SelfSubjectAccessReview;
  assert.deepEqual(status, { userInfo: { username: 'narrow', groups: ['system:authenticated'] }, decisions: [] });
});

test('REFUSED: a resource, a sub-resource and a verb no role rule can name, and more calls than one review answers', async () => {
  const at = 'payload.spec.resourceAttributes';
  const good = { verb: 'get', resource: 'cards' };
  const refused = async (calls: readonly unknown[]) => {
    const res = await ask(NOBODY, calls);
    const cause = causeOf(await res.json());
    return [res.status, cause?.reason, cause?.field];
  };
  assert.deepEqual(await refused([good, { verb: 'get', resource: 'crads' }]), [422, 'FieldValueNotSupported', `${at}[1].resource`]);
  assert.deepEqual(await refused([{ ...good, subresource: 'none' }]), [422, 'FieldValueNotSupported', `${at}[0].subresource`]);
  assert.deepEqual(await refused([{ ...good, verb: 'patch' }]), [422, 'FieldValueNotSupported', `${at}[0].verb`]);
  assert.deepEqual(await refused(Array.from({ length: 51 }, () => good)), [422, 'FieldValueInvalid', at]);
});

test('a call asked of every factory is allowed a session only where each would let it through', async () => {
  const [create, read] = [
    { verb: 'create', resource: 'cards' },
    { verb: 'get', resource: 'cards', name: 'mine' },
  ] as const;
  const reasons = async (token: string) => (await decisionsOf(token, create, read)).map((decision) => decision.reason);
  assert.deepEqual(await reasons(session), ['OutsideFactory', 'FactoryRecords']);
  const elsewhere = await send('POST', '/api/namespaces/elsewhere/cards', session, { body: 'a note on tides' });
  assert.equal(causeOf(await elsewhere.json())?.reason, 'Ungranted', 'the create in another factory is refused');
  assert.deepEqual(await reasons(PERSON_TOKEN), ['RoleGrants', 'RoleGrants']);
});

test('where the roles that would allow a refused call do not read, the refusal keeps its reason and says its list is not whole', async () => {
  plantAccess(root, 'cluster_roles', '', 'unreadable', 'not a role');
  const { evaluationError, ...decision } = await decisionOf(NOBODY, { verb: 'create', resource: 'cards', namespace: 'default' });
  assert.deepEqual(decision, { allowed: false, reason: 'NoRole', roles: [], incomplete: true });
  assert.equal(typeof evaluationError, 'string');
});

test('where the roles do not read, no one is told yes, though the session’s call itself goes through at record', async () => {
  plantAccess(root, 'cluster_role_bindings', '', 'unreadable', 'not a binding');
  const list = { verb: 'list', resource: 'runs', namespace: 'default' } as const;
  for (const token of [NOBODY, session]) {
    const decision = await decisionOf(token, list);
    assert.deepEqual([decision.allowed, decision.reason, decision.roles, decision.incomplete], [false, 'Unread', [], true]);
    assert.equal(typeof decision.evaluationError, 'string');
  }
  assert.equal((await send('GET', `${NS}/runs`, session)).status, 200);
});
