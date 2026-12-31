/**
 * A user is a name a token proves, and the owner is one: a token of `operator`, bound only to `view`, reads and is refused 403
 * (`ungranted`) a write its binding does not grant, and who-am-I (`GET /api/selfsubjectreview`, a read no role judges) answers its name;
 * the owner's token is granted by the built-in binding `system:owner`, which cannot be written nor removed; and a caller grants no more
 * than it holds: an admin user mints and binds, never a credential of the owner's, a session is refused a token wider than itself, and a
 * user is refused a binding past its own rules. Statuses and refusal words are asserted, never a sentence.
 *
 * On the stand-ins: the runtime's test engine and the test place.
 */
import { PERSON_TOKEN, root, userToken } from './harness.ts';
import { afterEach, test, vi } from 'vitest';
import assert from 'node:assert/strict';
import { testEngine } from 'agent-runtime/testing';
import { Effect } from 'effect';
import { TokenDoor, tokenDoorAt } from 'agent-orchestrator';
import { testPlace } from 'agent-orchestrator/testing';
import type { SelfSubjectAccessReview, SelfSubjectReview, TokenList, UserList } from 'objects';
import { appOver, eachTest, engineFor } from './placed.ts';

const stand = eachTest(testPlace);
const standIn = eachTest(testEngine);
const app = eachTest(() => appOver(standIn(), stand()));

afterEach(() => {
  vi.useRealTimers();
});

const BOARD = {
  'content-type': 'application/json',
  'sec-fetch-site': 'same-origin',
  origin: 'http://localhost:5173',
  host: '127.0.0.1:8787',
};

/** A token of the user `operator`, bound to the built-in `view` and nothing else. */
const OPERATOR = userToken('users-operator', 'operator', 'view');

/** A request as a client sends one, presenting `bearer`. */
const send = (method: string, url: string, bearer: string, body?: unknown) =>
  app().request(url, {
    method,
    headers: { ...BOARD, authorization: `Bearer ${bearer}` },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });

const reasonOf = async (res: Response) =>
  ((await res.json()) as { details?: { causes?: { reason?: string; field?: string }[]; users?: string[]; exposed?: boolean } }).details
    ?.causes?.[0]?.reason;

/** The details of the refusal `res` answers. */
const detailsOf = async (res: Response) =>
  ((await res.json()) as { details?: { kind?: string; name?: string; causes?: { reason?: string; field?: string }[] } }).details;

test('who-am-I answers the user the token signs in, in the group of every caller', async () => {
  for (const [bearer, username] of [
    [OPERATOR, 'operator'],
    [PERSON_TOKEN, 'owner'],
  ] as const) {
    const res = await send('GET', '/api/selfsubjectreview', bearer);
    assert.equal(res.status, 200, username);
    const review = (await res.json()) as SelfSubjectReview;
    assert.equal(review.status.userInfo.username, username);
    assert.deepEqual(review.status.userInfo.groups, ['system:authenticated']);
  }
});

test('a token of operator, bound to view, reads and is refused a write its binding does not grant', async () => {
  assert.equal((await send('GET', '/api/runs', OPERATOR)).status, 200);
  const write = await send('POST', '/api/namespaces/default/cards', OPERATOR, { body: 'a note on tides' });
  assert.equal(write.status, 403);
  assert.equal(await reasonOf(write), 'Ungranted');
});

test('REFUSED 403 ungranted: a user bound to view mints no token and lists none', async () => {
  const mint = await send('POST', '/api/tokens', OPERATOR, { name: 'users-by-operator', user: 'operator' });
  assert.equal(mint.status, 403);
  assert.equal(await reasonOf(mint), 'Ungranted');
  const list = await send('GET', '/api/tokens', OPERATOR);
  assert.equal(list.status, 403);
  assert.equal(await reasonOf(list), 'Ungranted');
});

test('the owner lists the users: owner under the admin role and the one that answers every gate, and the user a token signs in with that token by name, never its value', async () => {
  const minted = await send('POST', '/api/tokens', PERSON_TOKEN, { name: 'users-listed-token', user: 'users-listed' });
  assert.equal(minted.status, 201);
  const secret = ((await minted.json()) as { token: string }).token;
  const res = await send('GET', '/api/users', PERSON_TOKEN);
  assert.equal(res.status, 200);
  const text = await res.text();
  assert.equal(text.includes(secret), false);
  const list = JSON.parse(text) as UserList;
  const owner = list.items.find((item) => item.metadata.name === 'owner');
  assert.deepEqual(owner?.status.roles, [
    { kind: 'ClusterRole', name: 'admin' },
    { kind: 'ClusterRole', name: 'system:gates' },
  ]);
  const listed = list.items.find((item) => item.metadata.name === 'users-listed');
  assert.deepEqual(
    listed?.status.tokens.map((t) => t.name),
    ['users-listed-token'],
  );
  assert.deepEqual(listed?.status.roles, []);
  const one = await send('GET', '/api/users/users-listed', PERSON_TOKEN);
  assert.equal(one.status, 200);
  const table = await app().request('/api/users', {
    headers: { ...BOARD, authorization: `Bearer ${PERSON_TOKEN}`, accept: 'application/json;as=Table;g=meta.k8s.io;v=v1' },
  });
  assert.equal(((await table.json()) as { kind: string }).kind, 'Table');
});

test('REFUSED: no user of that name is 404, and a user bound to view is refused 403 ungranted the list and a read', async () => {
  assert.equal((await send('GET', '/api/users/users-nobody', PERSON_TOKEN)).status, 404);
  for (const url of ['/api/users', '/api/users/owner']) {
    const res = await send('GET', url, OPERATOR);
    assert.equal(res.status, 403, url);
    assert.equal(await reasonOf(res), 'Ungranted', url);
  }
});

/** A token of the user `users-admin`, bound to the built-in `admin`. */
const ADMIN = userToken('users-admin', 'users-admin', 'admin');

test('an admin user mints a token for a user who holds less, binds a role it holds, and is refused a credential of the owner and its retirement', async () => {
  const minted = await send('POST', '/api/tokens', ADMIN, { name: 'users-for-viewer', user: 'users-viewer' });
  assert.equal(minted.status, 201);
  const spec = { roleRef: { kind: 'ClusterRole', name: 'view' }, subjects: [{ kind: 'User', name: 'users-viewer' }] };
  assert.equal((await send('PUT', '/api/clusterrolebindings/users-viewer-view', ADMIN, spec)).status, 200);
  const owner = await send('POST', '/api/tokens', ADMIN, { name: 'users-for-owner', user: 'owner' });
  assert.equal(owner.status, 403);
  assert.deepEqual(await detailsOf(owner), { kind: 'User', name: 'owner', causes: [{ reason: 'OwnerCredential' }] });
  assert.equal((await send('POST', '/api/tokens', PERSON_TOKEN, { name: 'users-owner-kept', user: 'owner' })).status, 201);
  const retired = await send('DELETE', '/api/tokens/users-owner-kept', ADMIN);
  assert.equal(retired.status, 403);
  assert.deepEqual(await detailsOf(retired), {
    kind: 'User',
    name: 'owner',
    causes: [{ reason: 'OwnerCredential', field: 'tokens[users-owner-kept]' }],
  });
});

test('REFUSED 403 escalates: a user who writes bindings but holds no admin binds none, and an edit user is ungranted', async () => {
  const rules = { rules: [{ resources: ['clusterrolebindings'], resourceNames: [], verbs: ['update'] }] };
  assert.equal((await send('PUT', '/api/clusterroles/users-binder', PERSON_TOKEN, rules)).status, 200);
  const binds = { roleRef: { kind: 'ClusterRole', name: 'users-binder' }, subjects: [{ kind: 'User', name: 'users-binder' }] };
  assert.equal((await send('PUT', '/api/clusterrolebindings/users-binder', PERSON_TOKEN, binds)).status, 200);
  const binder = userToken('users-binder-token', 'users-binder');
  const toAdmin = { roleRef: { kind: 'ClusterRole', name: 'admin' }, subjects: [{ kind: 'User', name: 'users-binder' }] };
  const refused = await send('PUT', '/api/clusterrolebindings/users-grab', binder, toAdmin);
  assert.equal(refused.status, 403);
  assert.equal(await reasonOf(refused), 'Escalates');
  const editor = userToken('users-editor-token', 'users-editor', 'edit');
  const ungranted = await send('PUT', '/api/clusterrolebindings/users-grab', editor, toAdmin);
  assert.equal(await reasonOf(ungranted), 'Ungranted');
});

test('REFUSED 422: a binding to a role that is not written is refused, so the subjects are never chosen before the role is', async () => {
  const bindsOnly = { rules: [{ resources: ['clusterrolebindings'], resourceNames: [], verbs: ['update'] }] };
  assert.equal((await send('PUT', '/api/clusterroles/users-absent-binder', PERSON_TOKEN, bindsOnly)).status, 200);
  const grant = { roleRef: { kind: 'ClusterRole', name: 'users-absent-binder' }, subjects: [{ kind: 'User', name: 'users-absent' }] };
  assert.equal((await send('PUT', '/api/clusterrolebindings/users-absent-binder', PERSON_TOKEN, grant)).status, 200);
  const binder = userToken('users-absent-token', 'users-absent');
  const toAbsent = { roleRef: { kind: 'ClusterRole', name: 'users-not-written' }, subjects: [{ kind: 'User', name: 'users-absent' }] };
  const refused = await send('PUT', '/api/clusterrolebindings/users-to-absent', binder, toAbsent);
  assert.equal(refused.status, 422);
  assert.equal((await send('GET', '/api/clusterrolebindings/users-to-absent', PERSON_TOKEN)).status, 404);
});

test("a step's session that holds a write role is refused a token minted wider than itself, and answered one no wider", async () => {
  const task = 't-users-session';
  const session = Effect.runSync(
    Effect.gen(function* () {
      return yield* (yield* TokenDoor).tokens.mint({
        agent: 'nemia',
        holds: 'agent',
        factory: null,
        run: null,
        workflow: null,
        step: null,
        attempt: 1,
        task,
      });
    }).pipe(Effect.provide(tokenDoorAt(root))),
  );
  Effect.runSync(engineFor(standIn()).file({ id: task, brief: 'Be on.', cwd: root, harness: 'claude' }));
  standIn().settle(task, 'working');
  const minter = { rules: [{ resources: ['tokens'], resourceNames: [], verbs: ['create'] }] };
  assert.equal((await send('PUT', '/api/clusterroles/users-minter', PERSON_TOKEN, minter)).status, 200);
  const held = (name: string, subject: unknown) => ({ roleRef: { kind: 'ClusterRole', name }, subjects: [subject] });
  const binds = [
    ['users-minter-session', held('users-minter', { kind: 'Agent', name: 'nemia' })],
    ['users-minter-narrow', held('users-minter', { kind: 'User', name: 'users-narrow' })],
    ['users-admin-wide', held('admin', { kind: 'User', name: 'users-wide' })],
  ] as const;
  for (const [name, spec] of binds)
    assert.equal((await send('PUT', `/api/clusterrolebindings/${name}`, PERSON_TOKEN, spec)).status, 200, name);
  const wide = await send('POST', '/api/tokens', session, { name: 'users-wide-token', user: 'users-wide' });
  assert.equal(wide.status, 403);
  assert.equal(await reasonOf(wide), 'Escalates');
  const narrow = await send('POST', '/api/tokens', session, { name: 'users-narrow-token', user: 'users-narrow' });
  assert.equal(narrow.status, 201);
});

test('REFUSED: the built-in binding system:owner is written by no one and removed by no one', async () => {
  const spec = { roleRef: { kind: 'ClusterRole', name: 'view' }, subjects: [{ kind: 'User', name: 'operator' }] };
  assert.equal((await send('PUT', '/api/clusterrolebindings/system:owner', PERSON_TOKEN, spec)).status, 422);
  assert.equal((await send('DELETE', '/api/clusterrolebindings/system:owner', PERSON_TOKEN, {})).status, 422);
});

test('the built-in binding system:owner is listed, binding admin to the user owner', async () => {
  const res = await send('GET', '/api/clusterrolebindings/system:owner', PERSON_TOKEN);
  assert.equal(res.status, 200);
  const binding = (await res.json()) as { spec: { roleRef: { name: string }; subjects: Array<{ kind: string; name: string }> } };
  assert.equal(binding.spec.roleRef.name, 'admin');
  assert.deepEqual(binding.spec.subjects, [{ kind: 'User', name: 'owner' }]);
});

test('REFUSED: an admin user takes no role a gate names: it writes, replaces and removes no access that answers one, and mints no holder a token', async () => {
  const answers = [{ resources: ['gates/answer'], resourceNames: ['signer'], verbs: ['create'] }];
  const roles = '/api/namespaces/default/roles';
  const bindings = '/api/namespaces/default/rolebindings';
  const to = (user: string, role = 'users-signer') => ({ roleRef: { kind: 'Role', name: role }, subjects: [{ kind: 'User', name: user }] });
  assert.equal((await send('PUT', `${roles}/users-signer`, PERSON_TOKEN, { rules: answers })).status, 200);
  assert.equal((await send('PUT', '/api/clusterroles/users-signer', PERSON_TOKEN, { rules: answers })).status, 200);
  assert.equal((await send('PUT', `${bindings}/users-signers`, PERSON_TOKEN, to('users-holder'))).status, 200);
  const cluster = (name: string) => ({ ...to('users-admin'), roleRef: { kind: 'ClusterRole', name } });
  const viewed = { roleRef: { kind: 'ClusterRole', name: 'view' }, subjects: [{ kind: 'User', name: 'users-holder' }] };
  for (const [method, url, body] of [
    ['POST', '/api/tokens', { name: 'users-for-holder', user: 'users-holder' }],
    ['PUT', `${bindings}/users-self`, to('users-admin')],
    ['PUT', '/api/clusterrolebindings/users-self', cluster('users-signer')],
    ['PUT', '/api/clusterrolebindings/users-self', cluster('system:gates')],
    ['PUT', `${roles}/users-other`, { rules: answers }],
    ['PUT', '/api/clusterroles/users-other', { rules: answers }],
    ['PUT', `${bindings}/users-signers`, viewed],
    ['PUT', `${roles}/users-signer`, { rules: [] }],
    ['DELETE', `${bindings}/users-signers`, undefined],
    ['DELETE', `${roles}/users-signer`, undefined],
    ['DELETE', '/api/clusterroles/users-signer', undefined],
  ] as const) {
    const res = await send(method, url, ADMIN, body);
    assert.equal(res.status, 403, `${method} ${url}`);
    assert.equal(await reasonOf(res), 'Escalates', `${method} ${url}`);
  }
  assert.equal((await send('PUT', `${bindings}/users-plain`, ADMIN, viewed)).status, 200);
  assert.equal((await send('DELETE', `${bindings}/users-plain`, ADMIN)).status, 200, 'any other binding is theirs to remove');
  const holder = userToken('users-holder-token', 'users-holder', 'admin');
  assert.equal((await send('PUT', `${bindings}/users-next`, holder, to('users-heir'))).status, 200, 'a holder hands it on');
  assert.equal((await send('DELETE', `${bindings}/users-signers`, PERSON_TOKEN)).status, 200, 'and the owner takes it back');
});

test('a holder until an end hands the role on until then at the latest, and the users list names the role until then alone', async () => {
  const relay = '/api/namespaces/default/rolebindings/users-relay';
  const rules = [{ resources: ['gates/answer'], resourceNames: ['relay'], verbs: ['create'] }];
  const six = Date.parse('2099-01-01T06:00:00.000Z');
  const at = (ms: number) => new Date(ms).toISOString();
  const [five, seven] = [at(six - 3_600_000), at(six + 3_600_000)];
  const user = (name: string, expiresAt?: string) => ({ kind: 'User', name, ...(expiresAt === undefined ? {} : { expiresAt }) });
  const naming = (...subjects: object[]) => ({ roleRef: { kind: 'Role', name: 'users-relay' }, subjects });
  const kim = userToken('users-relay-kim', 'users-relay-kim', 'admin');
  const [owner, held] = [user('owner'), user('users-relay-kim', at(six))];
  assert.equal((await send('PUT', '/api/namespaces/default/roles/users-relay', PERSON_TOKEN, { rules })).status, 200);
  assert.equal((await send('PUT', relay, PERSON_TOKEN, naming(owner, held))).status, 200);
  const always = '/api/namespaces/default/rolebindings/users-relay-always';
  assert.equal((await send('PUT', always, PERSON_TOKEN, naming(user('users-relay-lee')))).status, 200);
  const token = { name: 'users-relay-lee', user: 'users-relay-lee' };
  for (const [method, url, body] of [
    ['PUT', relay, naming(owner, held, user('users-relay-sam'))],
    ['PUT', relay, naming(owner, held, user('users-relay-sam', seven))],
    ['PUT', relay, naming(owner, user('users-relay-kim'))],
    ['PUT', '/api/namespaces/default/roles/users-relay-other', { rules }],
    ['POST', '/api/tokens', token],
    ['POST', '/api/tokens', { ...token, expiresAt: seven }],
  ] as const) {
    const res = await send(method, url, kim, body);
    assert.equal(res.status, 403, JSON.stringify(body));
    assert.equal(await reasonOf(res), 'Escalates', JSON.stringify(body));
  }
  for (const body of [
    naming(owner, held, user('users-relay-sam', five)),
    naming(owner, held, user('users-relay-sam', at(six))),
    naming(owner, held),
  ])
    assert.equal((await send('PUT', relay, kim, body)).status, 200, JSON.stringify(body));
  assert.equal((await send('POST', '/api/tokens', kim, { ...token, expiresAt: at(six) })).status, 201);
  const roles = async () => {
    const list = (await (await send('GET', '/api/users', PERSON_TOKEN)).json()) as UserList;
    return list.items.find((item) => item.metadata.name === 'users-relay-kim')?.status.roles.map((role) => role.name);
  };
  assert.deepEqual(await roles(), ['admin', 'users-relay']);
  const onToken = async () => {
    const list = (await (await send('GET', '/api/tokens', PERSON_TOKEN)).json()) as TokenList;
    return list.tokens.find((one) => one.name === 'users-relay-kim')?.userRoles.map((role) => role.name);
  };
  const mayAnswer = async () => {
    const asked = {
      resourceAttributes: [{ verb: 'create', resource: 'gates', subresource: 'answer', name: 'relay', namespace: 'default' }],
    };
    const res = await send('POST', '/api/selfsubjectaccessreviews', kim, { spec: asked });
    return ((await res.json()) as SelfSubjectAccessReview).status.decisions[0]?.allowed;
  };
  assert.deepEqual([await onToken(), await mayAnswer()], [['admin', 'users-relay'], true]);
  vi.useFakeTimers({ toFake: ['Date'], now: six });
  assert.deepEqual([await roles(), await onToken(), await mayAnswer()], [['admin'], ['admin'], false]);
  const late = await send('PUT', relay, kim, naming(owner, held, user('users-relay-sam', seven)));
  assert.deepEqual([late.status, await reasonOf(late)], [403, 'Escalates'], 'once ended, there is nothing to hand on');
});
