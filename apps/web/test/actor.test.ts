/**
 * Who made a write, on the board (`Actor`, `ui/parts`): one line in objects' words of the actor (`actorWords`), a glyph of the
 * person or an agent beside it, drawn under a gate's approval, a try's answer in its part's Said and a hold, and nothing where the
 * served object carries no actor (a record written before actors were said). And the Tokens page's words of a token (src/lib/tokens.ts)
 * and its reads (src/lib/api/tokens.ts): `GET /api/tokens` decoded, `DELETE /api/tokens/{name}` sent, an agent's 403 rejected as the
 * refusal it is. `npm run e2e` reads them on the pages (`700-tokens.ts`, `710-actor.ts`).
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import './tsx.ts';
import { at, routedWith, runWith, textsOf, threeTries } from './markup.fixture.ts';
import { apiAnswers } from './network.ts';
import { refusal } from '../.storybook/fixtures/refusal';

const { createElement } = await import('react');
const { renderToStaticMarkup } = await import('react-dom/server');
const { actorWords } = await import('objects');
const { Actor } = await import('ui/parts');
const { Approved } = await import('../src/components/gate/Gate.tsx');
const { PartSaid } = await import('../src/components/step/part/PartSaid.tsx');
const { RunWait } = await import('../src/components/run/RunWait.tsx');
const { retireToken, tokensQuery } = await import('../src/lib/api/tokens.ts');
const { ReadRefusal, WriteRefusal } = await import('../src/lib/api/read.ts');

/** The actors a write can carry: the person on a token, the person in-process, an agent by its token, a session. */
const ACTORS = [
  { kind: 'user', user: 'owner', token: 'laptop' },
  { kind: 'user', user: 'owner' },
  { kind: 'user', user: 'operator', token: 'ops' },
  { kind: 'agent', agent: 'review', run: 'r-1', step: 'plan' },
] as const;

/** The actor lines of `html`: each one's kind and its words. */
const actorsIn = (html: string) =>
  [...html.matchAll(/<span [^>]*?data-actor="(\w+)"[^>]*>([\s\S]*?)<\/span><\/span>/g)].map((m) => [
    m[1],
    textsOf(m[2]).join(' '),
  ]) satisfies Array<[string, string]>;

test("an actor is drawn in objects' words, its kind marked, whole on hover; none is drawn where the object carries none", () => {
  for (const actor of ACTORS) {
    const html = renderToStaticMarkup(createElement(Actor, { actor }));
    assert.deepEqual(actorsIn(html), [[actor.kind, actorWords(actor)]], JSON.stringify(actor));
    assert.match(html, new RegExp(`title="Made by ${actorWords(actor).replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')}"`));
  }
  assert.equal(renderToStaticMarkup(createElement(Actor, { actor: undefined })), '', 'an older record: nothing drawn');
});

test("a gate's approval says who approved it, and an approval of an older record says no one", () => {
  const approval = { try: 1, at, message: null, actor: ACTORS[0] };
  const html = renderToStaticMarkup(createElement(Approved, { run: 'r-1', step: 'plan', approval }));
  assert.deepEqual(actorsIn(html), [['user', 'owner, on laptop']]);
  const older = renderToStaticMarkup(createElement(Approved, { run: 'r-1', step: 'plan', approval: { try: 1, at, message: null } }));
  assert.deepEqual(actorsIn(older), []);
});

test("a try's answer says who answered it, in its part's Said for the try shown, and no one where its try says none", () => {
  const tries = threeTries.map((t) => ({
    ...t,
    answer: t.try === 3 ? null : 'Fix the test.',
    ...(t.try === 2 ? { answeredBy: ACTORS[3] } : {}),
  }));
  const step = { ...runWith(null).steps[0], tries };
  const said = { kind: 'closeout', outcome: 'done', summary: 's', account: null, needs: null } as const;
  const saidOf = (shown: number) => renderToStaticMarkup(createElement(PartSaid, { step: { ...step, shown }, said }));
  assert.deepEqual(actorsIn(saidOf(2)), [['agent', 'review, of r-1/plan']], 'try 2 shown: its answer and who gave it');
  assert.deepEqual(actorsIn(saidOf(1)), [], 'try 1 shown: answered by no one said');
});

/** Whose decision each answer of `html` is said to be. */
const decisionsIn = (html: string) => [...html.matchAll(/data-decided="(\w+)"/g)].map((m) => m[1]) satisfies string[];

test("an approval and a try's answer each hand on their own statement of whose decision it was, and an older record reads unsaid", () => {
  const relayed = { how: 'relayed', of: 'ann' } as const;
  const approved = (decided: object) =>
    renderToStaticMarkup(
      createElement(Approved, { run: 'r-1', step: 'plan', approval: { try: 1, at, message: null, actor: ACTORS[0], ...decided } }),
    );
  assert.deepEqual(decisionsIn(approved({ decided: relayed })), ['relayed']);
  assert.deepEqual(decisionsIn(approved({})), ['unsaid']);
  const tries = threeTries.map((t) => ({
    ...t,
    answer: t.try === 3 ? null : 'Fix the test.',
    ...(t.try === 2 ? { answeredBy: ACTORS[3], decided: relayed } : {}),
    ...(t.try === 1 ? { answeredBy: ACTORS[0] } : {}),
  }));
  const step = { ...runWith(null).steps[0], tries };
  const said = { kind: 'closeout', outcome: 'done', summary: 's', account: null, needs: null } as const;
  const saidOf = (shown: number) => renderToStaticMarkup(createElement(PartSaid, { step: { ...step, shown }, said }));
  assert.deepEqual(decisionsIn(saidOf(2)), ['relayed']);
  assert.deepEqual(decisionsIn(saidOf(1)), ['unsaid']);
});

test('a hold says who put it, where its file says', async () => {
  const wait = {
    runs: [{ run: 'a-1', missing: false }],
    word: 'held until a-1 succeeds',
    blockers: [],
    message: 'nemia hold r-1 --off',
    waitingOnYou: false,
  };
  const held = await routedWith(createElement(RunWait, { label: 'Held', wait, actor: ACTORS[2] }));
  assert.deepEqual(actorsIn(held), [['user', 'operator, on ops']]);
  assert.deepEqual(actorsIn(await routedWith(createElement(RunWait, { label: 'Held', wait }))), []);
});

/** What a request was sent as: its method and its path. */
type Sent = { method: string; path: string };

/** Every request answered `body` as JSON with `status` for the length of the test; what each was sent as is kept in the list returned. */
function answering(t: { onTestFinished: (fn: () => void) => void }, body: unknown, status = 200) {
  const sent: Sent[] = [];
  apiAnswers(async (input, init) => {
    sent.push({ method: init?.method ?? 'GET', path: String(input) });
    return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
  });
  return sent satisfies Sent[];
}

const LISTED = {
  name: 'ops',
  user: 'operator',
  mintedBy: 'owner',
  userRoles: [{ kind: 'ClusterRole', name: 'view' }],
  createdAt: at,
  expired: false,
} as const;

test('the tokens are read by GET /api/tokens, decoded as objects says them', async (t) => {
  const sent = answering(t, {
    tokens: [LISTED, { name: 'laptop', user: 'owner', mintedBy: 'owner', userRoles: [], createdAt: at, expired: false }],
  });
  const list = await tokensQuery.queryFn!({} as never);
  assert.deepEqual(
    list.tokens.map((token) => token.name),
    ['ops', 'laptop'],
  );
  assert.deepEqual(sent, [{ method: 'GET', path: '/api/tokens' }]);
});

test('REFUSED: an agent reading the tokens is refused 403, rejected as the read refusal it is', async (t) => {
  answering(t, refusal(403, 'no role grants listing tokens', 'Ungranted'), 403);
  await assert.rejects(
    async () => tokensQuery.queryFn!({} as never),
    (err: unknown) => err instanceof ReadRefusal && err.status === 403,
  );
});

test('a token is retired by DELETE /api/tokens/{name}, and a refusal rejects as a write refused', async (t) => {
  const sent = answering(t, LISTED);
  assert.equal((await retireToken('ops')).name, 'ops');
  assert.deepEqual(sent, [{ method: 'DELETE', path: '/api/tokens/ops' }]);
  answering(t, refusal(404, 'no token is kept under gone', 'FieldValueNotFound'), 404);
  await assert.rejects(retireToken('gone'), (err: unknown) => err instanceof WriteRefusal && err.status === 404);
});
