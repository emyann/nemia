/**
 * The api's one map from a refusal to what it answers (`refusedAs`, src/objects/refused.ts): a refusal of the orchestrator's by its tag
 * as `objects`' class of its reason, a Status at that class's own status (`httpApiStatus`) — the orchestrator's `NotFound` the
 * `NotFound` 404, `AlreadyExists` and
 * `Conflict` 409, `Invalid` 422, `Forbidden` 403 — and the api's own refusal of a session token, `Unauthorized` 401, each with its
 * cause, in its
 * own words; anything else an `InternalError` 500. Hono's routes answer with it (`answerError`, app.ts), a router mounted as app.ts
 * mounts its routers throwing to it, and so do the
 * `Api`'s handlers; a reason the api's own readers refuse with is answered by its class (`declaredAs`), AlreadyExists apart from Conflict.
 */
import './harness.ts';
import { describe, test, vi, type TestContext } from 'vitest';
import assert from 'node:assert/strict';
import { Hono } from 'hono';
import { HTTPException } from 'hono/http-exception';
import { Schema } from 'effect';
import * as objects from 'objects';
import { answerError, app } from '../src/app.ts';
import { AlreadyExists, Conflict, Forbidden, Invalid, NotFound } from 'agent-orchestrator';
import { declaredAs, TokenRefused as Unauthorized } from '../src/objects/refused.ts';
import { WorkflowError } from 'agent-orchestrator/workflow';

/** The status `objects`' class `tag` declares (`httpApiStatus`). */
const declared = (tag: 'NotFound' | 'Conflict' | 'Invalid' | 'Forbidden' | 'Unauthorized') =>
  Schema.resolveAnnotations(objects[tag])?.httpApiStatus;

/** The class of `objects` the orchestrator's refusal `tag` is answered as. */
const classOf = (tag: 'NotFound' | 'AlreadyExists' | 'Conflict' | 'Invalid' | 'Forbidden' | 'Unauthorized') =>
  tag === 'AlreadyExists' ? 'Conflict' : tag;

/** A router that throws `thrown`, mounted on an app that answers with `answerError`, as app.ts mounts its routers and answers. */
const answered = async (thrown: unknown) => {
  const router = new Hono().get('/thrown', () => {
    throw thrown;
  });
  const res = await new Hono().route('/', router).onError(answerError).request('/thrown');
  return { status: res.status, body: await res.json() };
};

/** A run of `answered` with stderr held: what an error that is no refusal says there, and nothing of it on the test's output. */
const quietly = async <T>(t: TestContext, run: () => Promise<T>) => {
  const said = vi.spyOn(console, 'error');
  return { answer: await run(), said: said.mock.calls.length };
};

test('REFUSED: an orchestrator Invalid thrown in a mounted router answers a Status: 422, reason Invalid, its message', async () => {
  const message = 'WF_MAX_RUNS=two is not a count.';
  assert.deepEqual(await answered(new Invalid({ message })), {
    status: 422,
    body: { kind: 'Status', apiVersion: 'nemia/v1', status: 'Failure', code: 422, reason: 'Invalid', message },
  });
});

test('REFUSED: each kind thrown in a mounted router is answered its status and reason, in its words alone', async () => {
  const cases: Array<[unknown, number, string, string, object?]> = [
    [
      new NotFound({ message: "no such run: r-nope  (try 'nemia get runs')" }),
      404,
      'NotFound',
      "no such run: r-nope  (try 'nemia get runs')",
    ],
    [new Conflict({ message: 'the step is still running.' }), 409, 'Conflict', 'the step is still running.'],
    [
      new WorkflowError([{ reason: 'FieldValueInvalid', message: 'dev/implement.md: `gate` is set twice.' }]),
      422,
      'Invalid',
      'dev/implement.md: `gate` is set twice.',
      { causes: [{ reason: 'FieldValueInvalid', message: 'dev/implement.md: `gate` is set twice.' }] },
    ],
  ];
  for (const [thrown, status, reason, message, details] of cases) {
    const { body, status: answeredStatus } = await answered(thrown);
    assert.deepEqual(
      [answeredStatus, body],
      [status, { kind: 'Status', apiVersion: 'nemia/v1', status: 'Failure', code: status, reason, message, ...(details && { details }) }],
      message,
    );
  }
});

describe('answerError: what each thrown thing is answered with, a refusal by its kind and anything else a 500', () => {
  test("every kind of refusal is answered at the status objects' class of its name declares, and no other", async () => {
    const kinds = [
      new NotFound({ message: 'm' }),
      new AlreadyExists({ message: 'a' }),
      new Conflict({ message: 'c' }),
      new Invalid({ message: 'i' }),
      new Forbidden({ message: 'f', details: { causes: [{ reason: 'Escalates' }] } }),
      new Unauthorized({ message: 'u', reason: 'UnknownToken' }),
    ];
    for (const thrown of kinds) assert.equal((await answered(thrown)).status, declared(classOf(thrown._tag)), thrown._tag);
    assert.deepEqual(
      kinds.map((k) => declared(classOf(k._tag))),
      [404, 409, 409, 422, 403, 401],
    );
  });
  test("a reason the api's own readers refuse with is answered by its class, keeping the reason: AlreadyExists is a 409 that says so", () => {
    const kinds = [objects.BadRequest, objects.NotFound, objects.Conflict, objects.Invalid, objects.NotAcceptable, objects.ReadFailed];
    const expected = [
      ['BadRequest', 400],
      ['NotFound', 404],
      ['Conflict', 409],
      ['AlreadyExists', 409],
      ['Invalid', 422],
      ['NotAcceptable', 406],
      ['ReadFailed', 502],
    ] as const;
    for (const [reason, status] of expected) {
      const refused = declaredAs(kinds, { reason, message: 'e', details: { causes: [{ reason: 'FieldValueInvalid', field: 'query.x' }] } });
      assert.equal(Schema.resolveAnnotations(refused.constructor as typeof objects.NotFound)?.httpApiStatus, status, reason);
      assert.equal(refused.reason, reason);
      assert.deepEqual(refused.details?.causes, [{ reason: 'FieldValueInvalid', field: 'query.x' }]);
    }
    assert.throws(
      () => declaredAs([objects.NotFound], { reason: 'Invalid', message: 'e' }),
      'a reason its endpoint declares no class of is a fault',
    );
  });
  test('a caller refused is answered by its kind, its cause beside its words: Forbidden 403, Unauthorized 401', async () => {
    const causes = [{ reason: 'OwnerCredential' }, { reason: 'FieldValueInvalid', field: 'spec.x' }] as const;
    const forbidden = await answered(new Forbidden({ message: 'f', details: { causes: [...causes] } }));
    assert.equal(forbidden.status, 403);
    assert.deepEqual((forbidden.body as { details?: { causes?: unknown } }).details?.causes, causes);
    const unauthorized = await answered(new Unauthorized({ message: 'u', reason: 'SessionEnded', exposed: true }));
    assert.equal(unauthorized.status, 401);
    const details = (unauthorized.body as { details?: { causes?: { reason: string }[]; exposed?: boolean } }).details;
    assert.deepEqual([details?.causes?.[0]?.reason, details?.exposed], ['SessionEnded', true]);
  });
  test('an AlreadyExists is answered 409 with the reason AlreadyExists and its details as given', async () => {
    const details = { kind: 'Factory', name: 'dev' } as const;
    const { status, body } = await answered(new AlreadyExists({ message: 'a', details }));
    assert.equal(status, 409);
    assert.deepEqual(
      [(body as { reason?: unknown }).reason, (body as { code?: unknown }).code, (body as { details?: unknown }).details],
      ['AlreadyExists', 409, details],
    );
  });
  test('a Conflict that names the steps holding what is asked of is answered 409 with them, as `details.users`', async () => {
    const thrown = new Conflict({ message: 'agents/reviewer.md is named by a step beside it.', details: { users: ['dev/review'] } });
    const { status, body } = await answered(thrown);
    assert.equal(status, 409);
    assert.deepEqual((body as { details?: unknown }).details, { users: ['dev/review'] });
  });
  test('REFUSED: an Error carrying exitCode 2 by hand is no refusal — a 500, said on stderr — and so is any other error; an HTTPException answers its own', async (t) => {
    const byHand = await quietly(t, () => answered(Object.assign(new Error('refused by hand.'), { exitCode: 2 })));
    assert.deepEqual(byHand, {
      answer: {
        status: 500,
        body: {
          kind: 'Status',
          apiVersion: 'nemia/v1',
          status: 'Failure',
          code: 500,
          reason: 'InternalError',
          message: 'refused by hand.',
        },
      },
      said: 1,
    });
    const broken = await quietly(t, () => answered(new TypeError('x is undefined')));
    assert.deepEqual(broken.answer, {
      status: 500,
      body: { kind: 'Status', apiVersion: 'nemia/v1', status: 'Failure', code: 500, reason: 'InternalError', message: 'x is undefined' },
    });
    const own = await new Hono()
      .get('/thrown', () => {
        throw new HTTPException(418, { message: 'a teapot' });
      })
      .onError(answerError)
      .request('/thrown');
    assert.deepEqual([own.status, await own.text()], [418, 'a teapot']);
  });
  test("the api's own app answers with it: a card written whole that is not there is the package's NotFound, a 404 NotFound in its words", async () => {
    const res = await app.request('/api/namespaces/default/cards/no-such-card', {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ metadata: {}, spec: { body: 'An idea' } }),
    });
    assert.equal(res.status, 404);
    const { remedies, ...about } = ((await res.json()) as objects.Status).details ?? {};
    assert.deepEqual(about, { kind: 'Card', name: 'no-such-card' });
    assert.ok(
      remedies?.some((way) => 'acts' in way && way.acts[0]?.command === 'inbox add'),
      'served with its ways out',
    );
  });
});
