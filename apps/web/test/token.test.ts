/**
 * The board's token (src/lib/api/read.ts, session.ts, src/lib/token.ts): a read or a write the api answers 401 with a refusal a pasted
 * token answers (`TokenRequired`, `UnknownToken`) asks this page for a token, whichever read it was, and the token page is drawn in
 * place of every page (`main.tsx`); no other status or reason asks. The pasted token goes to `POST /api/session` as its bearer, and
 * `DELETE /api/session` forgets it; the board never writes the cookie. `npm run e2e` presses the page on a store marked exposed
 * (`650-token.ts`).
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { askToken, onTokenAsked, ReadRefusal, tokenAsked, tokenAskOf, WriteRefusal } from '../src/lib/api/read.ts';
import { versionQuery } from '../src/lib/api/version.ts';
import { signIn, signOut } from '../src/lib/api/session.ts';
import { apiAnswers } from './network.ts';

/** What a request was sent as: its method, its path, and its headers. */
type Sent = { method: string; path: string; headers: Headers };

/** Every request answered `body` as JSON with `status`, for the length of the test; what each was sent as is kept in the list returned. */
function answering(t: { onTestFinished: (fn: () => void) => void }, body: unknown, status = 200) {
  const sent: Sent[] = [];
  apiAnswers(async (input, init) => {
    sent.push({ method: init?.method ?? 'GET', path: String(input), headers: new Headers(init?.headers) });
    return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
  });
  return sent;
}

/** A Status refusing with `reason` as its first cause, as the api answers one. */
const refusal = (reason: string, message?: string, exposed?: unknown) => ({
  kind: 'Status',
  apiVersion: 'nemia/v1',
  status: 'Failure',
  code: 401,
  reason: 'Unauthorized',
  ...(message === undefined ? {} : { message }),
  details: { causes: [{ reason }], ...(exposed === undefined ? {} : { exposed }) },
});

test('tokenAskOf: a 401 whose first cause is TokenRequired or UnknownToken asks for a token; no other answer does', () => {
  assert.deepEqual(tokenAskOf(401, refusal('TokenRequired', 'x', true)), { reason: 'TokenRequired', message: 'x', exposed: true });
  assert.deepEqual(tokenAskOf(401, refusal('UnknownToken', 'y', true)), { reason: 'UnknownToken', message: 'y', exposed: true });
  assert.deepEqual(
    tokenAskOf(401, refusal('UnknownToken', undefined, true)),
    { reason: 'UnknownToken', message: '', exposed: true },
    'no words: none said',
  );
  assert.deepEqual(
    tokenAskOf(401, refusal('TokenRequired', 'x', false)),
    { reason: 'TokenRequired', message: 'x', exposed: false },
    'a store served on this machine alone',
  );
  for (const said of [undefined, 'no', 0])
    assert.equal(
      tokenAskOf(401, refusal('TokenRequired', 'x', said))?.exposed,
      true,
      `exposed ${String(said)}: not said false, so today's words`,
    );
  for (const [status, answer] of [
    [401, refusal('SessionEnded', 'x')],
    [401, refusal('UserTokenRequired', 'x')],
    [401, { message: 'x' }],
    [401, undefined],
    [403, refusal('TokenRequired', 'x')],
    [200, refusal('TokenRequired')],
  ] as const)
    assert.equal(tokenAskOf(status, answer), null, `${status} ${JSON.stringify(answer)}`);
});

test('askToken: every listener is told once a refusal asks, the ask is read back, and a listener let go hears nothing', () => {
  let told = 0;
  const stop = onTokenAsked(() => (told += 1));
  askToken({ reason: 'TokenRequired', message: 'first', exposed: true });
  askToken({ reason: 'TokenRequired', message: 'second', exposed: true });
  assert.deepEqual(tokenAsked(), { reason: 'TokenRequired', message: 'first', exposed: true }, 'the first words of a reason are kept');
  assert.equal(told, 1, 'the same reason again tells no one');
  stop();
  askToken({ reason: 'UnknownToken', message: '', exposed: true });
  assert.equal(tokenAsked()?.reason, 'UnknownToken');
  assert.equal(told, 1, 'a listener let go is not told');
});

test('a read the api refuses 401 TokenRequired asks for a token, and still rejects as the refusal it is', async (t) => {
  answering(t, refusal('TokenRequired', 'this store is marked exposed'), 401);
  let told = 0;
  const stop = onTokenAsked(() => (told += 1));
  t.onTestFinished(stop);
  askToken({ reason: 'UnknownToken', message: '', exposed: true });
  told = 0;
  await assert.rejects(
    async () => versionQuery.queryFn!({} as never),
    (err: unknown) => err instanceof ReadRefusal && err.status === 401,
  );
  assert.deepEqual(
    tokenAsked(),
    { reason: 'TokenRequired', message: 'this store is marked exposed', exposed: true },
    "with the api's words",
  );
  assert.equal(told, 1);
});

test('signIn sends the pasted token as the bearer of POST /api/session, and no cookie of its own', async (t) => {
  const sent = answering(t, { cookie: 'set' });
  assert.deepEqual(await signIn('tok-123'), { cookie: 'set' });
  assert.equal(sent.length, 1);
  assert.equal(sent[0].method, 'POST');
  assert.equal(sent[0].path, '/api/session');
  assert.equal(sent[0].headers.get('authorization'), 'Bearer tok-123');
  assert.equal(sent[0].headers.get('cookie'), null);
  assert.equal(sent[0].headers.get('content-type'), 'application/json');
});

test('signOut sends DELETE /api/session, with no bearer', async (t) => {
  const sent = answering(t, { cookie: 'cleared' });
  assert.deepEqual(await signOut(), { cookie: 'cleared' });
  assert.equal(sent[0].method, 'DELETE');
  assert.equal(sent[0].path, '/api/session');
  assert.equal(sent[0].headers.get('authorization'), null);
});

test('signIn of a token the api does not keep rejects with its 401, so the token page says it was refused', async (t) => {
  answering(t, refusal('UnknownToken', 'no token the store keeps is this one'), 401);
  await assert.rejects(signIn('never-minted'), (err: unknown) => err instanceof WriteRefusal && err.status === 401);
});

test("a refused signIn asks nothing more of the page: its 401 is the pasted token's, not the browser's", async (t) => {
  askToken({ reason: 'TokenRequired', message: 'asked', exposed: true });
  answering(t, refusal('UnknownToken', 'no token the store keeps is this one'), 401);
  await assert.rejects(signIn('never-minted'));
  assert.equal(tokenAsked()?.reason, 'TokenRequired');
});
