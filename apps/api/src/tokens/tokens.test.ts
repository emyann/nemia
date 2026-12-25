/**
 * The tokens group (`objects`' `TokensGroup`, tokens.ts), judged by roles: a token of the owner's mints a token for the owner and one
 * for another user, with an expiry where asked; lists them by name, user and the roles bound to the user, never a token or its digest; and
 * retires one, which the gate then refuses. An admin user's token reaches each route but a credential of the owner's (`OwnerCredential`),
 * a session's is refused 403 `ungranted` on each, a request with none 401 `TokenRequired`, and a user that is no name 422.
 * Statuses, refusal words and the answers' keys are asserted, never a sentence.
 *
 * On the stand-ins: the runtime's test engine, a session's task filed on it and left working (its token live), and the test place; the
 * tokens the test presents minted through the package's `TokenDoor` under the harness's store.
 */
import { NO_TOKEN, root, userToken } from '../../test/harness.ts';
import { test } from 'vitest';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { Effect } from 'effect';
import { testEngine } from 'agent-runtime/testing';
import { standingTokenNames, testPlace } from 'agent-orchestrator/testing';
import { TokenDoor, tokenDoorAt } from 'agent-orchestrator';
import type { Token, TokenList, TokenMinted } from 'objects';
import { appOver, eachTest, engineFor } from '../../test/placed.ts';

const stand = eachTest(testPlace);
const standIn = eachTest(testEngine);
const app = eachTest(() => appOver(standIn(), stand()));

/** A standing token minted through the token door over the harness's store, under `name`, of `user` (the owner where left out). */
const minted = (name: string, user: string = 'owner', expiresAt?: string) =>
  Effect.runSync(
    Effect.gen(function* () {
      return yield* (yield* TokenDoor).standing.mint(name, user, 'owner', undefined, expiresAt);
    }).pipe(Effect.provide(tokenDoorAt(root))),
  );

/** A token of the owner's. */
const personToken = minted('tokens-laptop');

/** A standing token of the user `operator`, bound to admin store-wide, so its roles grant the calls the group refuses it. */
const agentToken = userToken('tokens-ops', 'operator', 'admin');

const TASK = 't-tokens-session';

/** A session's token, of no run, live while `TASK` is filed and unsettled. */
const sessionToken = Effect.runSync(
  Effect.gen(function* () {
    return yield* (yield* TokenDoor).tokens.mint({
      agent: 'nemia',
      holds: 'agent',
      factory: null,
      run: null,
      workflow: null,
      step: null,
      attempt: 1,
      task: TASK,
    });
  }).pipe(Effect.provide(tokenDoorAt(root))),
);

/** The session's task filed on the stand-in and left working: its token is live. */
const sessionRunning = () => {
  Effect.runSync(engineFor(standIn()).file({ id: TASK, brief: 'Be on.', cwd: root, harness: 'claude' }));
  standIn().settle(TASK, 'working');
};

/** A request of `method` to `url`, as a client sends one: JSON, presenting `bearer`, or no token at all where it is `null`. */
const send = (method: 'GET' | 'POST' | 'DELETE', url: string, bearer: string | null, body?: unknown) =>
  app().request(url, {
    method,
    headers: { 'content-type': 'application/json', ...(bearer === null ? NO_TOKEN : { authorization: `Bearer ${bearer}` }) },
    ...(method === 'POST' ? { body: JSON.stringify(body ?? {}) } : {}),
  });

/** The refusal word an answer carries. */
const reasonOf = async (res: Response) =>
  ((await res.json()) as { details?: { causes?: { reason?: string; field?: string }[]; users?: string[]; exposed?: boolean } }).details
    ?.causes?.[0]?.reason;

test('the owner mints a token for itself and one for another user, each answered once', async () => {
  const mine = await send('POST', '/api/tokens', personToken, { name: 'tokens-phone', user: 'owner' });
  assert.equal(mine.status, 201);
  const phone = (await mine.json()) as TokenMinted;
  assert.equal(phone.name, 'tokens-phone');
  assert.equal(phone.user, 'owner');
  assert.equal(phone.mintedBy, 'owner');
  assert.equal(typeof phone.token, 'string');
  assert.ok(phone.token.length > 0, 'the token itself, this once');
  assert.equal((await send('GET', '/api/runs', phone.token)).status, 200, 'the api takes the token it minted');

  const theirs = await send('POST', '/api/tokens', personToken, { name: 'tokens-mill-review', user: 'review' });
  assert.equal(theirs.status, 201);
  const { token, createdAt, ...held } = (await theirs.json()) as TokenMinted;
  assert.deepEqual(held, { name: 'tokens-mill-review', user: 'review', mintedBy: 'owner', userRoles: [], expired: false });
  assert.equal(typeof token, 'string');
  assert.equal(typeof createdAt, 'string');
  assert.equal((await send('GET', '/api/runs', token)).status, 403, 'a user no binding names holds nothing');
});

test('a mint with an expiry answers it, not yet expired', async () => {
  const soon = '2099-01-01T00:00:00.000Z';
  const res = await send('POST', '/api/tokens', personToken, { name: 'tokens-self', user: 'owner', expiresAt: soon });
  assert.equal(res.status, 201);
  const made = (await res.json()) as TokenMinted;
  assert.equal(made.expiresAt, soon);
  assert.equal(made.expired, false);
  assert.equal((await send('GET', '/api/runs', made.token)).status, 200, 'live before its expiry');
});

test('the list says a token whose expiry has passed is expired, and one with none is not', async () => {
  minted('tokens-lapsed', 'owner', '2020-01-01T00:00:00.000Z');
  const { tokens } = (await (await send('GET', '/api/tokens', personToken)).json()) as TokenList;
  const byName = new Map<string, Token>(tokens.map((t) => [t.name, t]));
  assert.equal(byName.get('tokens-lapsed')?.expired, true);
  assert.equal(byName.get('tokens-lapsed')?.expiresAt, '2020-01-01T00:00:00.000Z');
  assert.equal(byName.get('tokens-laptop')?.expired, false);
  assert.equal(byName.get('tokens-laptop')?.expiresAt, undefined);
});

test('REFUSED 422: an expiry in the past or one that is no time, nothing minted', async () => {
  for (const [name, expiresAt] of [
    ['tokens-past-alone', '2020-01-01T00:00:00.000Z'],
    ['tokens-soon-alone', 'tomorrow'],
  ] as const) {
    const res = await send('POST', '/api/tokens', personToken, { name, user: 'owner', expiresAt });
    assert.equal(res.status, 422, expiresAt);
  }
  const { tokens } = (await (await send('GET', '/api/tokens', personToken)).json()) as TokenList;
  assert.ok(!tokens.some((t) => t.name.endsWith('-alone')), 'nothing minted');
});

test('the list names each standing token by its user and the roles bound to it, never a token nor its digest', async () => {
  const listed = await send('GET', '/api/tokens', personToken);
  assert.equal(listed.status, 200);
  const text = await listed.clone().text();
  const { tokens } = (await listed.json()) as TokenList;
  const byName = new Map<string, Token>(tokens.map((t) => [t.name, t]));
  assert.equal(byName.get('tokens-laptop')?.user, 'owner');
  assert.deepEqual(byName.get('tokens-laptop')?.userRoles, [
    { kind: 'ClusterRole', name: 'admin' },
    { kind: 'ClusterRole', name: 'system:gates' },
  ]);
  assert.equal(byName.get('tokens-ops')?.user, 'operator');
  assert.deepEqual(byName.get('tokens-ops')?.userRoles, [{ kind: 'ClusterRole', name: 'admin' }]);
  for (const t of tokens) assert.ok(!('token' in t), `${t.name}: no token in the list`);
  const digests = [personToken, agentToken].map((token) => crypto.createHash('sha256').update(token).digest('hex'));
  assert.ok(standingTokenNames(root).length > 0, 'the store keeps records to read');
  for (const secret of [personToken, agentToken, ...digests]) assert.ok(!text.includes(secret), 'no token, no digest');
});

test('a token retired is refused by the gate from then on, and gone from the list; one never kept is 404', async () => {
  const doomed = minted('tokens-doomed');
  assert.equal((await send('GET', '/api/runs', doomed)).status, 200, 'live before it is retired');
  const retired = await send('DELETE', '/api/tokens/tokens-doomed', personToken);
  assert.equal(retired.status, 200);
  assert.equal(((await retired.json()) as Token).name, 'tokens-doomed');
  const refused = await send('GET', '/api/runs', doomed);
  assert.equal(refused.status, 401);
  assert.equal(await reasonOf(refused), 'UnknownToken');
  const { tokens } = (await (await send('GET', '/api/tokens', personToken)).json()) as TokenList;
  assert.ok(!tokens.some((t) => t.name === 'tokens-doomed'), 'gone from the list');
  assert.equal((await send('DELETE', '/api/tokens/tokens-never-kept', personToken)).status, 404);
});

test("REFUSED 403: an admin user's token reaches no credential of the owner's (OwnerCredential), a session's, no role granting it, is ungranted on each route; nothing minted or retired", async () => {
  sessionRunning();
  for (const [bearer, whose, listed, writes] of [
    [agentToken, "an admin user's token", 200, 'OwnerCredential'],
    [sessionToken, "a session's token", 403, 'Ungranted'],
  ] as const) {
    for (const [method, url, body, reason] of [
      ['GET', '/api/tokens', undefined, listed === 200 ? undefined : 'Ungranted'],
      ['POST', '/api/tokens', { name: 'tokens-by-an-agent', user: 'owner' }, writes],
      ['DELETE', '/api/tokens/tokens-laptop', undefined, writes],
    ] as const) {
      const res = await send(method, url, bearer, body);
      assert.equal(res.status, reason === undefined ? 200 : 403, `${whose}: ${method} ${url}`);
      if (reason !== undefined) assert.equal(await reasonOf(res), reason, `${whose}: ${method} ${url}`);
    }
  }
  const { tokens } = (await (await send('GET', '/api/tokens', personToken)).json()) as TokenList;
  assert.ok(!tokens.some((t) => t.name === 'tokens-by-an-agent'), 'nothing minted');
  assert.ok(
    tokens.some((t) => t.name === 'tokens-laptop'),
    'nothing retired',
  );
});

test('REFUSED 401 TokenRequired: each route of the group asked with no token', async () => {
  for (const [method, url] of [
    ['GET', '/api/tokens'],
    ['POST', '/api/tokens'],
    ['DELETE', '/api/tokens/tokens-laptop'],
  ] as const) {
    const res = await send(method, url, null, { name: 'tokens-by-nobody', user: 'owner' });
    assert.equal(res.status, 401, `${method} ${url}`);
    assert.equal(await reasonOf(res), 'TokenRequired', `${method} ${url}`);
  }
});

test('REFUSED 422: a mint for a user that is no name, or one with a system: prefix, nothing minted', async () => {
  for (const body of [
    { name: 'tokens-empty-alone', user: '' },
    { name: 'tokens-system-alone', user: 'system:masters' },
    { name: 'tokens-spaced-alone', user: 'a b' },
  ]) {
    const res = await send('POST', '/api/tokens', personToken, body);
    assert.ok([422, 400].includes(res.status), JSON.stringify(body));
  }
  const { tokens } = (await (await send('GET', '/api/tokens', personToken)).json()) as TokenList;
  assert.ok(!tokens.some((t) => t.name.endsWith('-alone')), 'nothing minted');
});
