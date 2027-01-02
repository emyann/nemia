/**
 * The run's named actions as endpoints of `objects`' one `Api` (src/objects/runs.ts), each served in the run's namespace: its body decoded
 * by its Schema in `objects` (`RunRetry`, `RunApprove`, …) and handed, with the keys of its path, to the orchestrator's typed entry.
 *
 * First, the statuses each answers on its namespaced path: its success, a run or a step it lacks and a run addressed in another namespace
 * (404), the command's `Conflict` (409) and its check (422); a former `mode` still answered with a `hint`. Then a body its Schema refuses,
 * a 400 naming the key; then the Hono routes they replace answer 404, and `GET /api/runs` is no array — a `Table` where one is asked.
 *
 * On the stand-ins: the runtime's test engine, each step's task filed and left where this file says, and the test place, under the run
 * records this file seeds. The successes of a removal, a prune and a start, which need a try, git worktrees or a workflow folder, are
 * `routes.test.ts`'s, `prune.test.ts`'s and `workflows.test.ts`'s, on the same paths.
 *
 * Last, who acted: each write keeps the actor of the token its request presented — the person under its name, an agent by its standing
 * token or by its session — and the run serves it where the write is read; a card sent on (the Card's `resend`) calls off the run that
 * waited on it as who sent it.
 *
 * And who may answer a gate that names a role: whoever a binding hands it to as the bindings stand at the answer, and the owner; never a
 * user for holding `admin`.
 */
import { causeOf, root, userToken } from '../../test/harness.ts';
import { afterEach, beforeAll, describe, test, vi } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { Effect } from 'effect';
import { testEngine } from 'agent-runtime/testing';
import { askText, cardText, keepSteps, markerText, plantAsk, plantRun, testPlace, plantCard } from 'agent-orchestrator/testing';
import { type Decidable, TABLE_ACCEPT } from 'objects';
import { TokenDoor, tokenDoorAt } from 'agent-orchestrator';
import { appOver, eachTest, engineFor } from '../../test/placed.ts';
import { OBJECT_BODY_LIMIT } from './serve.ts';
import { objectOf } from '../../test/run-reads.ts';

const stand = eachTest(testPlace);
const standIn = eachTest(testEngine);
const engine = () => engineFor(standIn());
const app = eachTest(() => appOver(standIn(), stand()));

const T0 = Date.parse('2026-11-05T06:00:00.000Z');
const at = (s: number) => new Date(T0 + s * 1000).toISOString();
const write = (file: string, text: string) => {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text);
};

/** A Claude Code task filed and left in `phase`, signed `closeout` where it ended. */
const task = (taskId: string, phase: Parameters<ReturnType<typeof testEngine>['settle']>[1], closeout?: object) => {
  Effect.runSync(engine().file({ id: taskId, brief: 'Do it.', cwd: '/code/app', harness: 'claude' }));
  standIn().settle(taskId, phase, closeout ? { exitCode: 0, closeout } : undefined);
};

const DONE = { outcome: 'done', summary: 'Planned it.', needs: null, artifacts: [] };
const BLOCKED = { outcome: 'blocked', summary: 'Half of it.', needs: 'Which database?', artifacts: [] };

/** The workflow folder the runs were started from, each step a file of it, so a refresh has a revision to read. */
const FLOW = path.join(root, 'ra-flow');
for (const name of ['plan', 'implement', 'nudged', 'talk', 'review'])
  write(path.join(FLOW, `${name}.md`), `---\nkind: step\nplace: git\n---\n${name} it.\n`);

/** The `gate: { files }` of a step whose gate asks about files, none for one that asks about none. */
const gateFilesOf = (files: readonly unknown[] | undefined) =>
  files === undefined ? {} : { gateFiles: { paths: ['docs/**'], changes: ['modified'] } };

/** A file a gate lists, as a record is planted with it: modified where its path stands alone. */
type Listed = string | { path: string; change: 'removed' | 'added' };

/** What a pass read for a gate that asks about `files`. */
const filesRead = (taskId: string | null, files: readonly Listed[]) => ({
  taskId,
  base: 'abc123',
  head: 'def456',
  owed: files.map((file) =>
    typeof file === 'string'
      ? { path: file, change: 'modified', content: `100644:${file}` }
      : { ...file, content: file.change === 'removed' ? null : `100644:${file.path}` },
  ),
  asked: JSON.stringify([['docs/**'], ['modified']]),
});

/**
 * A run's record: its steps, each its task or none, `gate: true` on `gated`'s, in `factory` where one is named, started from the inbox card
 * `card` where one is named, and `loop`'s step looping back to the step it names, after it.
 */
const record = (
  id: string,
  steps: Record<string, string | null>,
  more: {
    gated?: string;
    role?: string;
    files?: readonly Listed[];
    factory?: string;
    card?: string;
    loop?: { step: string; to: string };
  } = {},
) =>
  plantRun(
    root,
    id,
    JSON.stringify({
      id,
      repo: '/code/app',
      workspace: '/code/app',
      baseRef: 'abc123',
      branch: 'main',
      isolate: true,
      brief: 'Act on it',
      workflowDir: FLOW,
      createdAt: at(0),
      stepsFiles: keepSteps(
        root,
        Object.keys(steps).map((name) => ({
          name,
          after: more.role !== undefined && name !== more.gated ? [more.gated ?? ''] : [],
          body: `${name} it.`,
          ...(name === more.gated
            ? { gate: true, ...(more.role === undefined ? {} : { gateRole: more.role }), ...gateFilesOf(more.files) }
            : {}),
          ...(name === more.loop?.step ? { after: [more.loop.to], loop: more.loop.to } : {}),
        })),
      ),
      steps: Object.fromEntries(
        Object.entries(steps).map(([name, taskId]) => [
          name,
          { taskId, ...(name === more.gated && more.files !== undefined ? { gateFiles: filesRead(taskId, more.files) } : {}) },
        ]),
      ),
      ...(more.factory ? { factory: more.factory } : {}),
      ...(more.card ? { from: { inbox: more.card } } : {}),
    }),
  );

const R = 'ra-run';
const OTHER = 'ra-other';
const MILL = 'ra-mill';
const seed = () => {
  task('t-ra-plan', 'succeeded', DONE);
  task('t-ra-implement', 'succeeded', BLOCKED);
  task('t-ra-nudged', 'succeeded', BLOCKED);
  task('t-ra-talk', 'working');
  task('t-ra-other', 'working');
  task('t-ra-mill', 'working');
};
record(R, { plan: 't-ra-plan', implement: 't-ra-implement', nudged: 't-ra-nudged', talk: 't-ra-talk', review: null }, { gated: 'plan' });
record(OTHER, { implement: 't-ra-other' });
record(MILL, { implement: 't-ra-mill' }, { factory: 'mill' });

/** What the board sends, through vite's proxy: JSON, same-origin, and Host rewritten to the api's. */
const BOARD = {
  'content-type': 'application/json',
  'sec-fetch-site': 'same-origin',
  origin: 'http://localhost:5173',
  host: '127.0.0.1:8787',
};

/** `method` on `address` with `body` (none for a delete), sent with `headers`. */
const send = (method: string, address: string, body?: unknown, headers: Record<string, string> = BOARD) =>
  app().request(address, {
    method,
    headers,
    ...(body === undefined ? {} : { body: typeof body === 'string' ? body : JSON.stringify(body) }),
  });

/** The path of the run `id` in `namespace`. */
const run = (id = R, namespace = 'default') => `/api/namespaces/${namespace}/runs/${id}`;

/** The status `res` answered, and its body read as JSON. */
const answered = async (res: Response) => ({ status: res.status, body: (await res.json()) as Record<string, unknown> });

describe("each action answers its status on the run's namespaced path, and refuses as its command does", () => {
  beforeAll(() => {
    seed();
  });
  test('retry, approve and say are accepted, 202, each with what its command answers', async () => {
    const retried = await answered(
      await send('POST', `${run()}/steps/implement/retry`, { mode: 'continue', message: 'The one in compose.' }),
    );
    assert.equal(retried.status, 202, JSON.stringify(retried.body));
    assert.equal(typeof retried.body.file, 'string', 'the ask written');
    const approved = await answered(await send('POST', `${run()}/steps/plan/approve`, { message: 'Go.' }));
    assert.equal(approved.status, 202, JSON.stringify(approved.body));
    const approval = approved.body;
    assert.deepEqual([approval.step, approval.message], ['plan', 'Go.']);
    const said = await answered(await send('POST', `${run()}/steps/talk/say`, { text: 'Widen the scope.' }));
    assert.equal(said.status, 202, JSON.stringify(said.body));
    assert.equal(said.body.text, 'Widen the scope.');
  });
  test('a former mode is still taken, and answered with a hint naming the spelling to send now', async () => {
    const nudged = await answered(await send('POST', `${run()}/steps/nudged/retry`, { mode: 'nudge' }));
    assert.equal(nudged.status, 202, JSON.stringify(nudged.body));
    assert.match(String(nudged.body.hint), /continue/, 'the hint names the spelling to send now');
  });
  test("REFUSED: a refresh of a run already on its workflow's newest revision is its Conflict, 409 — routes.test.ts's merge of the base its 202", async () => {
    const refreshed = await answered(await send('POST', `${run()}/refresh`, {}));
    assert.equal(refreshed.status, 409, JSON.stringify(refreshed.body));
    assert.equal(refreshed.body.reason, 'Conflict');
  });
  test("labels, hold and its lift answer 200, a run of a factory's in its own namespace", async () => {
    const labelled = await answered(await send('POST', `${run(MILL, 'mill')}/labels`, { labels: ['team=core'] }));
    assert.equal(labelled.status, 200, JSON.stringify(labelled.body));
    const held = await answered(await send('POST', `${run()}/hold`, { until: [OTHER], why: 'After the other.' }));
    assert.equal(held.status, 200, JSON.stringify(held.body));
    assert.deepEqual([held.body.id, held.body.lifted], [R, false]);
    const lifted = await answered(await send('DELETE', `${run()}/hold`));
    assert.equal(lifted.status, 200, JSON.stringify(lifted.body));
    assert.deepEqual([lifted.body.id, lifted.body.lifted], [R, true]);
  });
  test('an assignee put and given back answer 200, and a second put while one stands, or a give-back of none, is its Conflict, 409', async () => {
    const put = await answered(await send('POST', `${run(OTHER)}/assignee`, { to: 'ann', why: 'Reading it.', for: '2h' }));
    assert.equal(put.status, 200, JSON.stringify(put.body));
    assert.deepEqual([put.body.id, put.body.ended, (put.body.assignee as { name?: string }).name], [OTHER, false, 'ann']);
    const again = await answered(await send('POST', `${run(OTHER)}/assignee`, {}));
    assert.equal(again.status, 409, JSON.stringify(again.body));
    const back = await answered(await send('DELETE', `${run(OTHER)}/assignee`));
    assert.equal(back.status, 200, JSON.stringify(back.body));
    assert.deepEqual([back.body.id, back.body.ended], [OTHER, true]);
    const none = await answered(await send('DELETE', `${run(OTHER)}/assignee`));
    assert.equal(none.status, 409, JSON.stringify(none.body));
    const wrong = await answered(await send('POST', `${run(OTHER)}/assignee`, { for: 'ten' }));
    assert.equal(wrong.status, 422, JSON.stringify(wrong.body));
  });
  test('REFUSED: a run or a step the store lacks, and a run addressed in another namespace, are each 404', async () => {
    for (const [method, address, body] of [
      ['POST', `${run('ra-none')}/steps/plan/approve`, {}],
      ['POST', `${run()}/steps/nope/approve`, {}],
      ['POST', `${run(R, 'mill')}/hold`, { until: [OTHER] }],
      ['POST', `${run(MILL)}/labels`, { labels: ['team=core'] }],
      ['DELETE', `${run(R, 'elsewhere')}/hold`, undefined],
      ['DELETE', run('ra-none'), undefined],
      ['POST', `${run(R, 'mill')}/steps/talk/say`, { text: 'Hello.' }],
    ] as const) {
      const res = await answered(await send(method, address, body));
      assert.equal(res.status, 404, `${method} ${address}: ${JSON.stringify(res.body)}`);
      assert.equal(typeof res.body.message, 'string');
    }
  });
  test("REFUSED: the command's Conflict is a 409 — an approval of a step at no gate, the removal of a run that is no try", async () => {
    const approve = await answered(await send('POST', `${run()}/steps/review/approve`, {}));
    assert.equal(approve.status, 409, JSON.stringify(approve.body));
    const removal = await answered(await send('DELETE', run(OTHER)));
    assert.equal(removal.status, 409, JSON.stringify(removal.body));
  });
  test("REFUSED: the command's check is a 422 — a hold put by no one, a run's labels with none", async () => {
    const hold = await answered(await send('POST', `${run()}/hold`, { until: [OTHER], by: ' ' }));
    assert.equal(hold.status, 422, JSON.stringify(hold.body));
    const labels = await answered(await send('POST', `${run()}/labels`, { labels: [] }));
    assert.equal(labels.status, 422, JSON.stringify(labels.body));
  });
  test("a key the action's Schema does not hold is no part of it: `off` sent to a hold puts it, never lifts it; a body that is no JSON is a 400", async () => {
    const off = await answered(await send('POST', `${run()}/hold`, { until: [OTHER], off: true }));
    assert.equal(off.status, 200, JSON.stringify(off.body));
    assert.deepEqual([off.body.id, off.body.lifted], [R, false], 'the hold put, its lift a DELETE alone');
    const notJson = await answered(await send('POST', `${run()}/steps/talk/say`, 'Widen it.'));
    assert.equal(notJson.status, 400, JSON.stringify(notJson.body));
  });
  test('REFUSED: a start of a workflow the store lacks is a 404 — a `card` beside it a 400 naming it, refused before the workflow is looked for', async () => {
    const briefless = await answered(await send('POST', '/api/namespaces/default/runs', { workflow: 'no-such-workflow' }));
    assert.ok([404, 422].includes(briefless.status), JSON.stringify(briefless.body));
    const carded = await answered(
      await send('POST', '/api/namespaces/default/runs', { workflow: 'no-such-workflow', card: 'c', brief: 'b' }),
    );
    assert.equal(carded.status, 400, JSON.stringify(carded.body));
    assert.equal(
      (carded.body as { details?: { causes?: { reason?: string; field?: string }[]; users?: string[]; exposed?: boolean } }).details
        ?.causes?.[0]?.field,
      'payload.card',
      "the key refused: a card is started at the Card's own path",
    );
  });
});

test("REFUSED: a body its action's Schema refuses is a 400 naming the key, before any command runs — nothing written", async () => {
  seed();
  const holdBefore = markerText(root, R, 'hold') ?? null;
  for (const [method, address, body, key] of [
    ['POST', `${run()}/steps/implement/retry`, { mode: 'sideways' }, 'mode'],
    ['POST', `${run()}/refresh`, { base: 'yes' }, 'base'],
    ['POST', `${run()}/steps/talk/say`, {}, 'text'],
    ['POST', `${run()}/hold`, { until: 'x' }, 'until'],
    ['POST', `${run()}/prune`, { artifacts: 'x' }, 'artifacts'],
    ['POST', `${run()}/labels`, { labels: 'x' }, 'labels'],
    ['POST', '/api/namespaces/default/runs', { workflow: '' }, 'workflow'],
  ] as const) {
    const res = await answered(await send(method, address, body));
    assert.equal(res.status, 400, `${method} ${address}: ${JSON.stringify(res.body)}`);
    assert.ok(
      String(causeOf(res.body)?.field).startsWith(`payload.${key}`),
      `${address} names payload.${key}: ${JSON.stringify(res.body)}`,
    );
  }
  assert.equal(markerText(root, R, 'hold') ?? null, holdBefore, 'the hold as it was');
});

test('the routes the actions replace are gone: a write on /api/runs/:runId/… and POST /api/runs answer 404, and GET /api/runs is no array', async () => {
  for (const [method, address] of [
    ['POST', `/api/runs/${R}/hold`],
    ['DELETE', `/api/runs/${R}/hold`],
    ['POST', `/api/runs/${R}/steps/plan/approve`],
    ['POST', `/api/runs/${R}/steps/implement/retry`],
    ['POST', `/api/runs/${R}/refresh`],
    ['DELETE', `/api/runs/${R}`],
    ['POST', '/api/runs'],
  ] as const) {
    const res = await send(method, address, method === 'DELETE' ? undefined : {});
    assert.equal(res.status, 404, `${method} ${address}`);
  }
  const listed = await (await app().request('/api/runs')).json();
  assert.equal(Array.isArray(listed), false, 'no array');
  assert.equal((listed as { kind?: unknown }).kind, 'RunList');
});

test('a run list asked for as a Table answers one, a row for each run with its name', async () => {
  seed();
  for (const address of ['/api/runs', '/api/namespaces/default/runs']) {
    const table = (await (await app().request(address, { headers: { accept: TABLE_ACCEPT } })).json()) as {
      kind?: unknown;
      columnDefinitions?: { name: string }[];
      rows?: { cells: unknown[]; object: { metadata: { name: string } } }[];
    };
    assert.equal(table.kind, 'Table', address);
    assert.equal(table.columnDefinitions?.[0]?.name, 'Name', `${address}: its first column the run's name`);
    const names = (table.rows ?? []).map((row) => row.object.metadata.name);
    assert.ok(names.includes(R), `${address}: ${R} among ${names.join(', ')}`);
    for (const row of table.rows ?? []) assert.equal(row.cells.length, table.columnDefinitions?.length, `${address}: a cell per column`);
  }
});

test("REFUSED: a run's action whose body is over the limit is a 413, as every object's write is, never a body that is no JSON", async () => {
  const body = JSON.stringify({ workflow: 'flow', brief: 'x'.repeat(Number(OBJECT_BODY_LIMIT)) });
  for (const route of ['/api/namespaces/default/runs', `/api/namespaces/default/runs/${R}/hold`]) {
    const res = await app().request(route, { method: 'POST', headers: { 'content-type': 'application/json' }, body });
    assert.equal(res.status, 413, route);
    assert.equal(typeof ((await res.json()) as { message?: unknown }).message, 'string', `${route}: the 413 says why`);
  }
});

/** A token the person minted for the agent `operator`, store-wide and holding admin, which alone answers, named `ops`. */
const operatorToken = () => userToken('ops', 'operator', 'admin');

/** The token of the session of `step` of run `id`, its task `task`, as the store mints it when it files the try. */
const sessionToken = (id: string, step: string, task: string) =>
  Effect.runSync(
    Effect.gen(function* () {
      return yield* (yield* TokenDoor).tokens.mint({
        agent: 'reviewer',
        holds: 'agent',
        factory: 'default',
        run: id,
        workflow: null,
        step,
        attempt: 1,
        task,
      });
    }).pipe(Effect.provide(tokenDoorAt(root))),
  );

describe('each write keeps who acted, by the token its request presented, and the run serves it where the write is read', () => {
  beforeAll(() => {
    seed();
  });
  const status = async (id: string) => (await objectOf(app(), id)).status;
  const person = { kind: 'user', user: 'owner', token: 'harness' } as const;
  test("the person's approval at a gate, under the token the seat presents: answered and served on the step's gate", async () => {
    task('t-by-plan', 'succeeded', DONE);
    record('ra-by-person', { plan: 't-by-plan', implement: null }, { gated: 'plan' });
    const approved = await answered(await send('POST', `${run('ra-by-person')}/steps/plan/approve`, { message: 'Go.' }));
    assert.equal(approved.status, 202, JSON.stringify(approved.body));
    assert.deepEqual(approved.body.actor, person, 'the approval answered with who gave it');
    const gate = (await status('ra-by-person')).steps.find((s) => s.name === 'plan')?.gate;
    assert.deepEqual(gate?.approval?.actor, person, "and served on the step's gate");
  });
  test('a step sent back keeps whose decision it was; a retry with no words that says it is refused, and writes nothing', async () => {
    task('t-decided', 'succeeded', DONE);
    record('ra-decided', { plan: 't-decided', implement: null }, { gated: 'plan' });
    const retry = (body: object) => send('POST', `${run('ra-decided')}/steps/plan/retry`, { mode: 'continue', ...body });
    const nothing = await answered(await retry({ decided: { how: 'own' } }));
    assert.equal(nothing.status, 422, JSON.stringify(nothing.body));
    const cause = causeOf(nothing.body);
    assert.deepEqual([cause?.reason, cause?.field], ['FieldValueInvalid', 'payload.decided']);
    assert.equal(askText(root, 'ra-decided', 'retry-plan-2'), undefined);
    const back = await answered(await retry({ message: 'Smaller.', decided: { how: 'relayed', of: 'ann' } }));
    assert.equal(back.status, 202, JSON.stringify(back.body));
    assert.deepEqual(back.body.decided, { how: 'relayed', of: 'ann' });
  });
  test("an agent's standing token, let through by the person's rule: the approval names the agent and its token", async () => {
    const rules = path.join(root, 'auto', 'operator.json');
    write(
      rules,
      JSON.stringify({ since: at(0), rules: [{ id: 'plans', answer: 'approve', steps: ['plan'], when: [], from: 'proposed' }] }),
    );
    try {
      task('t-by-agent-plan', 'succeeded', DONE);
      record('ra-by-agent', { plan: 't-by-agent-plan', implement: null }, { gated: 'plan' });
      const asOperator = { ...BOARD, authorization: `Bearer ${operatorToken()}` };
      const approved = await answered(await send('POST', `${run('ra-by-agent')}/steps/plan/approve`, { message: 'Go.' }, asOperator));
      assert.equal(approved.status, 202, JSON.stringify(approved.body));
      const gate = (await status('ra-by-agent')).steps.find((s) => s.name === 'plan')?.gate;
      assert.deepEqual(gate?.approval?.actor, { kind: 'user', user: 'operator', token: 'ops' });
    } finally {
      fs.rmSync(rules, { force: true });
    }
  });
  test("a session's token: a hold keeps its free-text `by` and, beside it, the session's agent, run and step", async () => {
    task('t-by-session', 'working');
    record('ra-by-session', { review: 't-by-session' });
    const asSession = { ...BOARD, authorization: `Bearer ${sessionToken('ra-by-session', 'review', 't-by-session')}` };
    const held = await answered(await send('POST', `${run(OTHER)}/hold`, { until: [MILL], by: 'ann' }, asSession));
    assert.equal(held.status, 200, JSON.stringify(held.body));
    const session = { kind: 'agent', agent: 'reviewer', run: 'ra-by-session', step: 'review' };
    const hold = held.body.hold as { by?: string; actor?: unknown };
    assert.deepEqual([hold.by, hold.actor], ['ann', session], 'the hold answered with both');
    assert.deepEqual((await status(OTHER)).holding?.actor, session, "and served on the run's holding");
    assert.equal((await send('DELETE', `${run(OTHER)}/hold`)).status, 200);
  });
  test("an assignee put with no `to` is named by no one but its caller: no name made up, the person's actor kept, and served on the run", async () => {
    record('ra-by-assign', { implement: null });
    const put = await answered(await send('POST', `${run('ra-by-assign')}/assignee`, {}));
    assert.equal(put.status, 200, JSON.stringify(put.body));
    const assignee = put.body.assignee as { name?: string; actor?: unknown };
    assert.deepEqual([assignee.name, assignee.actor], [undefined, person], 'answered with the caller, and no name');
    const served = (await status('ra-by-assign')).assignee;
    assert.deepEqual([served?.name, served?.actor], [undefined, person], 'and served on the run');
    assert.equal((await send('DELETE', `${run('ra-by-assign')}/assignee`)).status, 200);
  });
  test('a card sent on calls off the run that waited on it, as who sent it, answered and served on the run', async () => {
    task('t-by-resent', 'succeeded', BLOCKED);
    record('ra-by-resent', { implement: 't-by-resent' }, { card: 'resend-me' });
    plantCard(root, 'resend-me', 'Do it elsewhere.\n');
    const sent = await answered(await send('POST', '/api/namespaces/default/cards/resend-me/resend', { workflow: 'deliver' }));
    assert.equal(sent.status, 201, JSON.stringify(sent.body));
    assert.equal(sent.body.cancelled, 'ra-by-resent', 'the run that waited is called off');
    assert.ok(cardText(root, 'ra-by-resent-resent') !== null, 'the card is filed');
    const called = await status('ra-by-resent');
    assert.equal(typeof called.cancelledAt, 'string', 'the next read judges it called off');
    assert.deepEqual(called.cancelledBy, person, 'kept as who sent the card on');
  });
  test('a try taken back (`off`) keeps who took it back, answered, and is set aside with it, never deleted', async () => {
    task('t-by-back', 'succeeded', BLOCKED);
    record('ra-by-back', { implement: 't-by-back' });
    const asked = await answered(
      await send('POST', `${run('ra-by-back')}/steps/implement/retry`, { mode: 'continue', message: 'Postgres.' }),
    );
    assert.equal(asked.status, 202, JSON.stringify(asked.body));
    const back = await answered(await send('POST', `${run('ra-by-back')}/steps/implement/retry`, { off: true }));
    assert.equal(back.status, 202, JSON.stringify(back.body));
    const takenBack = back.body.takenBack as { at?: string; actor?: unknown } | undefined;
    assert.deepEqual([back.body.try, takenBack?.actor, typeof takenBack?.at], [2, person, 'string'], 'answered with who took it back');
    assert.equal(askText(root, 'ra-by-back', 'retry-implement-2'), undefined, 'nothing waits at its key');
    const kept = JSON.parse(askText(root, 'ra-by-back', 'done/retry-implement-2') ?? '{}') as {
      message?: string;
      takenBack?: { actor?: unknown };
    };
    assert.deepEqual([kept.message, kept.takenBack?.actor], ['Postgres.', person], 'set aside with its words and who');
  });
  test('a merge of the base taken back (`base` and `off`) keeps who took it back, answered, and is set aside with it', async () => {
    task('t-by-merge-implement', 'succeeded', DONE);
    task('t-by-merge-review', 'succeeded', DONE);
    record(
      'ra-by-merge',
      { implement: 't-by-merge-implement', review: 't-by-merge-review' },
      { loop: { step: 'review', to: 'implement' } },
    );
    const merge = { loop: 'review', round: 1, onto: 'main', sha: 'a'.repeat(40), at: at(1) };
    plantAsk(root, 'ra-by-merge', 'merge-implement-2', JSON.stringify(merge));
    const back = await answered(await send('POST', `${run('ra-by-merge')}/refresh`, { step: 'review', base: true, off: true }));
    assert.equal(back.status, 202, JSON.stringify(back.body));
    const takenBack = back.body.takenBack as { actor?: unknown } | undefined;
    assert.deepEqual(
      [back.body.step, back.body.target, back.body.sha, takenBack?.actor],
      ['review', 'implement', merge.sha, person],
      'answered with the merge and who took it back',
    );
    assert.equal(askText(root, 'ra-by-merge', 'merge-implement-2'), undefined, 'nothing waits at its key');
    assert.deepEqual(
      JSON.parse(askText(root, 'ra-by-merge', 'done/merge-implement-2') ?? '{}').takenBack?.actor,
      person,
      'set aside with who',
    );
  });
  test("a cancel keeps who called the run off, answered and served on the run's status", async () => {
    task('t-by-called', 'working');
    record('ra-by-called', { implement: 't-by-called' });
    const cancelled = await answered(await send('POST', `${run('ra-by-called')}/cancel`, {}));
    assert.equal(cancelled.status, 200, JSON.stringify(cancelled.body));
    assert.deepEqual(cancelled.body.actor, person, 'the cancel answered with who called it off');
    const called = await status('ra-by-called');
    assert.equal(typeof called.cancelledAt, 'string');
    assert.deepEqual(called.cancelledBy, person, "and served on the run's status beside its time");
  });
});

describe('a gate that names a role is answered by whoever holds the role as the answer comes, and by the owner', () => {
  const admin = userToken('ra-gate-admin', 'ra-gate-admin', 'admin');
  const signer = userToken('ra-gate-signer', 'ra-gate-signer');
  const as = (token: string) => ({ ...BOARD, authorization: `Bearer ${token}` });
  const binding = '/api/namespaces/default/rolebindings/ra-signers';
  const answer = (id: string, body: object, token?: string, how = 'approve') =>
    send('POST', `${run(id)}/steps/plan/${how}`, body, token === undefined ? BOARD : as(token));
  const gateOf = async (id: string) => (await objectOf(app(), id)).status.steps.find((s) => s.name === 'plan')?.gate;
  const waiting = (id: string, role?: string) => {
    task(`t-${id}`, 'succeeded', DONE);
    record(id, { plan: `t-${id}`, implement: null }, { gated: 'plan', ...(role === undefined ? {} : { role }) });
  };
  const refused = async (res: Response) => {
    const text = await res.text();
    const [status, body] = [res.status, JSON.parse(text || JSON.stringify({ empty: res.status })) as Record<string, unknown>];
    assert.deepEqual([status, causeOf(body)?.reason], [403, 'Ungranted'], JSON.stringify(body));
  };
  const bind = async () => {
    const rules = [
      { resources: ['runs/approve', 'runs/retry'], resourceNames: [], verbs: ['create'] },
      { resources: ['gates/answer'], resourceNames: ['signer'], verbs: ['create'] },
    ];
    const role = await send('PUT', '/api/namespaces/default/roles/signer', { rules });
    assert.equal(role.status, 200, await role.text());
    const spec = { roleRef: { kind: 'Role', name: 'signer' }, subjects: [{ kind: 'User', name: 'ra-gate-signer' }] };
    const bound = await send('PUT', binding, spec);
    assert.equal(bound.status, 200, await bound.text());
  };

  test('REFUSED: a user holding admin approves, takes back and sends back nothing at it, and takes back no send-back', async () => {
    waiting('ra-signed', 'signer');
    await refused(await answer('ra-signed', { message: 'Go.' }, admin));
    await refused(await answer('ra-signed', { mode: 'continue', message: 'Again.' }, admin, 'retry'));
    assert.deepEqual([askText(root, 'ra-signed', 'approve-plan-1'), askText(root, 'ra-signed', 'retry-plan-2')], [undefined, undefined]);
    assert.equal((await answer('ra-signed', { mode: 'continue', message: 'Again.' }, undefined, 'retry')).status, 202);
    await refused(await answer('ra-signed', { off: true }, admin, 'retry'));
    assert.ok(askText(root, 'ra-signed', 'retry-plan-2'), 'the send-back still stands');
    assert.equal((await answer('ra-signed', { off: true }, undefined, 'retry')).status, 202);
    assert.equal((await answer('ra-signed', { message: 'Go.' })).status, 202, 'the owner is taken with nobody bound');
    await refused(await answer('ra-signed', { off: true }, admin));
    assert.equal((await gateOf('ra-signed'))?.approval?.actor?.user, 'owner', 'the approval still stands');
  });

  test('at a gate that lists files, a caller without the role accepts, declines, sends back and takes back nothing, and a holder is taken', async () => {
    const id = 'ra-files-signed';
    task(`t-${id}`, 'succeeded', DONE);
    record(id, { plan: `t-${id}`, implement: null }, { gated: 'plan', role: 'signer', files: ['docs/a.md', 'docs/b.md'] });
    const accept = { files: ['docs/a.md', 'docs/b.md'].map((file) => ({ path: file, answer: 'accept' })) };
    const decline = { files: [{ path: 'docs/b.md', answer: 'decline', message: 'no' }] };
    await refused(await answer(id, accept, admin));
    await refused(await answer(id, decline, admin));
    await refused(await answer(id, { mode: 'continue', message: 'Again.' }, admin, 'retry'));
    assert.deepEqual([askText(root, id, 'approve-plan-1'), askText(root, id, 'retry-plan-2')], [undefined, undefined]);
    await bind();
    const back = await answered(await answer(id, decline, signer));
    assert.deepEqual([back.status, back.body.sentBack], [202, { step: 'plan', try: 2 }]);
    assert.equal(askText(root, id, 'approve-plan-1'), undefined, 'a file declined approves nothing');
    await refused(await answer(id, { off: true }, admin));
    await refused(await answer(id, { off: true }, admin, 'retry'));
    assert.equal((await answer(id, { off: true }, signer)).status, 202);
    assert.equal(askText(root, id, 'retry-plan-2'), undefined);
    assert.equal((await answer(id, accept, signer)).status, 202);
    assert.equal((await send('DELETE', binding)).status, 200);
  });

  test('REFUSED: a caller without the role takes back no send-back of a loop that a gate of files asked, by any verb that takes it back', async () => {
    const id = 'ra-files-merge';
    for (const step of ['plan', 'implement', 'review']) task(`t-${id}-${step}`, 'succeeded', DONE);
    record(
      id,
      { plan: `t-${id}-plan`, implement: `t-${id}-implement`, review: `t-${id}-review` },
      { gated: 'plan', role: 'signer', files: ['docs/a.md'], loop: { step: 'review', to: 'implement' } },
    );
    const files = { gate: 'plan', accepted: [] };
    plantAsk(
      root,
      id,
      'merge-implement-2',
      JSON.stringify({ loop: 'review', round: 1, onto: 'main', sha: 'a'.repeat(40), at: at(1), message: 'no', files }),
    );
    const refresh = (token?: string) =>
      send('POST', `${run(id)}/refresh`, { step: 'review', base: true, off: true }, token === undefined ? BOARD : as(token));
    await refused(await refresh(admin));
    await refused(await answer(id, { off: true }, admin));
    await refused(await send('POST', `${run(id)}/steps/implement/retry`, { off: true }, as(admin)));
    assert.ok(askText(root, id, 'merge-implement-2'), 'the send-back still stands');
    assert.equal((await refresh()).status, 202, 'the owner takes it back');
  });

  test('the run and its decision list the files a gate asks about, each marked once the approval that stands accepts it', async () => {
    const id = 'ra-files-served';
    task(`t-${id}`, 'succeeded', DONE);
    record(id, { plan: `t-${id}`, implement: null }, { gated: 'plan', files: ['docs/a.md'] });
    const read = `/api/runs/${id}/steps/plan/gate/files/docs%2Fa.md`;
    const at = { before: `${read}?at=abc123`, after: `${read}?at=def456` };
    const item = { path: 'docs/a.md', change: 'modified', content: '100644:docs/a.md', kind: 'text', ...at };
    const files = (accepted: boolean) => ({ base: 'abc123', head: 'def456', items: [{ ...item, accepted }], message: null });
    assert.deepEqual((await gateOf(id))?.files, files(false));
    const decided = await answered(await send('GET', `/api/runs/${id}/decision`));
    assert.deepEqual(
      (decided.body as unknown as Decidable).gateFiles,
      [{ step: 'plan', files: files(false) }],
      JSON.stringify(decided.body),
    );
    assert.equal((await answer(id, {})).status, 202, 'approving whole is a yes to each file');
    assert.deepEqual((await gateOf(id))?.files, files(true));
  });

  test('a removed file is listed with nothing to read after it, and an added one with nothing before', async () => {
    const id = 'ra-files-ends';
    task(`t-${id}`, 'succeeded', DONE);
    const ends = [
      { path: 'docs/gone.png', change: 'removed' },
      { path: 'docs/new.png', change: 'added' },
    ] as const;
    record(id, { plan: `t-${id}`, implement: null }, { gated: 'plan', files: ends });
    assert.deepEqual(
      (await gateOf(id))?.files?.items.map((f) => [f.kind, f.before !== null, f.after !== null]),
      [
        ['image', true, false],
        ['image', false, true],
      ],
    );
  });

  test('REFUSED: answers that name no listed file, a content it no longer has, or a no beside what belongs to a yes, writing nothing', async () => {
    const id = 'ra-files-refused';
    task(`t-${id}`, 'succeeded', DONE);
    record(id, { plan: `t-${id}`, implement: null }, { gated: 'plan', files: ['docs/a.md'] });
    const no = { path: 'docs/a.md', answer: 'decline', message: 'no' };
    for (const body of [
      { files: [{ path: 'docs/z.md', answer: 'accept' }] },
      { files: [{ path: 'docs/a.md', answer: 'accept', content: '100644:older' }] },
      { files: [{ path: 'docs/a.md', answer: 'decline' }] },
      { files: [no], budgets: [{ step: 'implement', usd: 5 }] },
      { files: [no], declined: [{ node: 'file', name: 'card' }] },
    ]) {
      const res = await answered(await answer(id, body));
      assert.deepEqual([res.status, causeOf(res.body)?.field], [422, 'payload.files'], JSON.stringify(res.body));
    }
    assert.deepEqual([askText(root, id, 'approve-plan-1'), askText(root, id, 'retry-plan-2')], [undefined, undefined]);
    waiting('ra-files-none');
    assert.equal((await answer('ra-files-none', { files: [no] })).status, 422, 'a gate that asks about no file takes no answer of one');
  });

  test('a user bound to the role is taken and recorded, served among its holders, and refused once unbound, on one waiting run', async () => {
    waiting('ra-handed', 'signer');
    const before = await gateOf('ra-handed');
    assert.deepEqual(before?.role, { name: 'signer', holders: [{ kind: 'User', name: 'owner' }] });
    await bind();
    assert.deepEqual((await gateOf('ra-handed'))?.role?.holders, [
      { kind: 'User', name: 'ra-gate-signer' },
      { kind: 'User', name: 'owner' },
    ]);
    assert.equal((await answer('ra-handed', { message: 'Go.' }, signer)).status, 202);
    assert.equal((await gateOf('ra-handed'))?.approval?.actor?.user, 'ra-gate-signer');
    assert.equal((await answer('ra-handed', { off: true }, signer)).status, 202);
    const listed = (await (await send('GET', '/api/namespaces/default/runs')).json()) as {
      items: { metadata: { name: string }; status: { steps?: { name: string; gate?: { role?: object } }[] } }[];
    };
    const item = listed.items.find((one) => one.metadata.name === 'ra-handed');
    assert.deepEqual(item?.status.steps?.find((s) => s.name === 'plan')?.gate?.role, { name: 'signer' }, 'a list names the role alone');
    assert.equal((await send('DELETE', binding)).status, 200);
    const again = await answer('ra-handed', { message: 'Go.' }, signer);
    assert.equal(again.status, 403, 'unbound, they reach the gate no more');
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  test('a user bound with an end is taken before it and refused from it on as who never held the role, with no write between; the owner is not', async () => {
    const lent = userToken('ra-gate-lent', 'ra-gate-lent', 'edit');
    waiting('ra-lent', 'signer');
    await bind();
    const end = Date.parse('2099-01-01T06:00:00.000Z');
    const expiresAt = new Date(end).toISOString();
    const subjects = ['ra-gate-lent', 'owner'].map((name) => ({ kind: 'User', name, expiresAt }));
    assert.equal((await send('PUT', binding, { roleRef: { kind: 'Role', name: 'signer' }, subjects })).status, 200);
    const holders = async () => (await gateOf('ra-lent'))?.role?.holders;
    vi.useFakeTimers({ toFake: ['Date'], now: end - 1000 });
    assert.deepEqual(await holders(), [
      { kind: 'User', name: 'ra-gate-lent', expiresAt },
      { kind: 'User', name: 'owner' },
    ]);
    assert.equal((await answer('ra-lent', { message: 'Go.' }, lent)).status, 202);
    assert.equal((await answer('ra-lent', { off: true }, lent)).status, 202);
    vi.setSystemTime(end);
    await refused(await answer('ra-lent', { message: 'Go.' }, lent));
    assert.deepEqual(await holders(), [{ kind: 'User', name: 'owner' }]);
    assert.equal((await answer('ra-lent', { message: 'Go.' })).status, 202, 'the owner’s built-in hold never ends');
  });

  const handed = (users: readonly string[], token?: string) =>
    send(
      'PUT',
      '/api/namespaces/default/rolebindings/warden',
      { roleRef: { kind: 'Role', name: 'warden' }, subjects: users.map((name) => ({ kind: 'User', name })) },
      token === undefined ? BOARD : as(token),
    );
  const namedBy = async () => {
    const read = await answered(await send('GET', '/api/namespaces/default/rolebindings/warden'));
    return (read.body.spec as { subjects: { name: string }[] }).subjects.map((subject) => subject.name);
  };
  const writeWarden = async () => {
    const rules = [
      { resources: ['runs/approve', 'runs/retry'], resourceNames: [], verbs: ['create'] },
      { resources: ['gates/answer'], resourceNames: ['warden'], verbs: ['create'] },
      { resources: ['rolebindings'], resourceNames: ['warden'], verbs: ['get', 'update'] },
    ];
    const role = await send('PUT', '/api/namespaces/default/roles/warden', { rules });
    assert.equal(role.status, 200, await role.text());
  };

  test('a holder who is not the owner hands the role on and takes it back: the new holder is taken and recorded, then refused', async () => {
    const giver = userToken('ra-gate-giver', 'ra-gate-giver');
    const taker = userToken('ra-gate-taker', 'ra-gate-taker');
    waiting('ra-handover', 'warden');
    await writeWarden();
    assert.equal((await handed(['ra-gate-giver'])).status, 200);
    assert.equal((await answer('ra-handover', { message: 'Go.' }, taker)).status, 403, 'not theirs yet');
    const given = await handed(['ra-gate-giver', 'ra-gate-taker'], giver);
    assert.equal(given.status, 200, await given.text());
    assert.equal((await answer('ra-handover', { message: 'Go.' }, taker)).status, 202);
    assert.equal((await gateOf('ra-handover'))?.approval?.actor?.user, 'ra-gate-taker', 'the answer reads as who gave it');
    assert.equal((await answer('ra-handover', { off: true }, taker)).status, 202);
    assert.equal((await handed(['ra-gate-giver'], giver)).status, 200);
    assert.equal((await answer('ra-handover', { message: 'Go.' }, taker)).status, 403, 'taken back, the next answer is refused');
  });

  test('REFUSED: a user holding admin, and not the role, hands it to nobody and takes it from nobody', async () => {
    await writeWarden();
    assert.equal((await handed(['ra-gate-giver'])).status, 200);
    for (const users of [['ra-gate-giver', 'ra-gate-admin'], []]) {
      const res = await answered(await handed(users, admin));
      assert.deepEqual([res.status, causeOf(res.body)?.reason], [403, 'Escalates'], JSON.stringify(res.body));
    }
    assert.deepEqual(await namedBy(), ['ra-gate-giver'], 'the binding reads as it was');
  });

  test('a gate that names no role is answered by whoever the roles let approve', async () => {
    waiting('ra-plain');
    assert.equal((await answer('ra-plain', { message: 'Go.' }, admin)).status, 202);
    assert.equal((await gateOf('ra-plain'))?.role, undefined);
  });
});
