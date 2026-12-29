/**
 * A standing token is held to the roles it holds, whatever its factory's access mode (`callVerdictOf`, agent-orchestrator): in a factory
 * at `record`, a token that holds `view` is answered a read and refused 403 (`Forbidden`, reason `ungranted`) a write its roles do not
 * grant; a token that holds `edit` is not refused it; the token's refused call is recorded nowhere (the Ungranted records offer
 * RoleBindings, which would not grant a token); and a session's ungranted call in its own factory is still answered and recorded. A user
 * bound to `admin` answers what waits on a person where no binding names Nemia anywhere, and the record names the user. A session
 * writes into a factory other than its own only where a role grants it, though that factory's mode only records; its write into its own
 * factory and its read of the other are answered as before. Nemia's store-wide session is held to the binding that names her in a
 * factory: `edit` writes there, and neither answers there nor writes in another; `admin` answers. A program at `refuse` reads what a
 * Role of its factory grants it: its events, a run and a step's closeout named by the run alone, its settings; and nothing past the
 * Role, nor in another factory. Each answer is checked by its status and reason, never its words.
 *
 * On the stand-ins: the runtime's test engine, its task `t-implement` at work so the session's token is live, and the test place, under
 * the run record this file seeds.
 */
import { PERSON_TOKEN, root, userToken } from './harness.ts';
import { test } from 'vitest';
import assert from 'node:assert/strict';
import path from 'node:path';
import { Effect } from 'effect';
import { testEngine } from 'agent-runtime/testing';
import { askText, keepSteps, plantFactory, plantRun, retryAsk, testPlace, ungrantedCount } from 'agent-orchestrator/testing';
import { RoleDoor, StoreRoot, TokenDoor, tokenDoorAt } from 'agent-orchestrator';
import { appOver, beforeEachTest, eachTest, engineFor } from './placed.ts';

const stand = eachTest(testPlace);
const standIn = eachTest(testEngine);
const app = eachTest(() => appOver(standIn(), stand()));

const R = 'r-token-roles';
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

const BOARD = {
  'content-type': 'application/json',
  'sec-fetch-site': 'same-origin',
  origin: 'http://localhost:5173',
  host: '127.0.0.1:8787',
};

/** A token the person minted for `operator`, store-wide, holding the built-in ClusterRole `role`. */
const tokenHolding = (name: string, role: string) => userToken(name, name, role);
const VIEWER = { ...BOARD, authorization: `Bearer ${tokenHolding('roles-viewer', 'view')}` };
const EDITOR = { ...BOARD, authorization: `Bearer ${tokenHolding('roles-editor', 'edit')}` };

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
const AS_SESSION = { ...BOARD, authorization: `Bearer ${session}` };

const CARDS = '/api/namespaces/default/cards';
const file = (headers: Record<string, string>) =>
  app().request(CARDS, { method: 'POST', headers, body: JSON.stringify({ body: 'a note on tides' }) });
const reasonOf = async (res: Response) =>
  ((await res.json()) as { details?: { causes?: { reason?: string; field?: string }[]; users?: string[]; exposed?: boolean } }).details
    ?.causes?.[0]?.reason;
const recorded = () => ungrantedCount(root);

test('in a factory at record, a token holding view is answered a read and refused a write its roles do not grant, and nothing is recorded', async () => {
  const read = await app().request('/api/namespaces/default/runs', { headers: VIEWER });
  assert.equal(read.status, 200);
  const write = await file(VIEWER);
  assert.equal(write.status, 403);
  assert.equal(await reasonOf(write), 'Ungranted');
  assert.equal(recorded(), 0, 'a token’s refused call is kept nowhere');
});

test('the same write by a token holding edit is not refused', async () => {
  const res = await file(EDITOR);
  assert.notEqual(res.status, 403, await res.clone().text());
});

test('a session’s ungranted call in the same factory is still answered, and recorded', async () => {
  const res = await app().request('/api/namespaces/default/runs', { headers: AS_SESSION });
  assert.equal(res.status, 200);
  assert.equal(recorded(), 1);
});

/**
 * A session of `agent` in the factory `factory` (null: store-wide, as Nemia's), its task `task` filed and at work so its token reads
 * live.
 */
const sessionOf = (agent: string, factory: string | null, task: string) => {
  Effect.runSync(engineFor(standIn()).file({ id: task, brief: 'Do it.', cwd: '/code/app', harness: 'claude' }));
  standIn().settle(task, 'working');
  return Effect.runSync(
    Effect.gen(function* () {
      return yield* (yield* TokenDoor).tokens.mint({
        agent,
        holds: 'agent',
        asks: true,
        factory,
        run: null,
        workflow: null,
        step: null,
        attempt: 1,
        task,
      });
    }).pipe(Effect.provide(tokenDoorAt(root))),
  );
};

/** A RoleBinding named `name` in the factory `factory` that gives the agent `agent` the built-in ClusterRole `role` there. */
const bindAgent = (factory: string, name: string, agent: string, role: string) =>
  Effect.runSync(
    Effect.gen(function* () {
      yield* (yield* RoleDoor).bindings.write({
        namespace: factory,
        name,
        since: '2026-09-14T06:00:00.000Z',
        spec: { roleRef: { kind: 'ClusterRole', name: role }, subjects: [{ kind: 'Agent', name: agent }] },
      });
    }).pipe(Effect.provideService(StoreRoot, root)),
  );

/** A run of `plan → implement` of the factory `factory`, started `--gate plan`, whose plan finished: it waits at its gate. */
const gatedRunIn = (id: string, factory: string) => {
  const task = `${id}-plan`;
  Effect.runSync(engineFor(standIn()).file({ id: task, brief: 'Plan it.', cwd: '/code/app', harness: 'claude' }));
  standIn().settle(task, 'succeeded', { exitCode: 0, closeout: { outcome: 'done', summary: 'Done.', needs: null, artifacts: [] } });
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
      brief: 'Wait at the gate',
      workflowDir: path.join(root, 'no-such-workflow'),
      createdAt: '2026-09-14T06:00:00.000Z',
      factory,
      stepsFiles: keepSteps(root, [
        { name: 'plan', after: [], body: 'Plan it.' },
        { name: 'implement', after: ['plan'], body: 'Implement it.' },
      ]),
      steps: { plan: { taskId: task, branch: `wf/${id}/plan` }, implement: { taskId: null } },
      gates: ['plan'],
    }),
  );
};

const CHIEF = { ...BOARD, authorization: `Bearer ${tokenHolding('roles-chief', 'admin')}` };
const post = (url: string, headers: Record<string, string>, body: unknown) =>
  app().request(url, { method: 'POST', headers, body: JSON.stringify(body) });
const noteIn = (factory: string, headers: Record<string, string>) =>
  app().request(`/api/namespaces/${factory}/cards`, { method: 'POST', headers, body: JSON.stringify({ body: 'a note on tides' }) });

test('a user bound to admin retries a step waiting at its gate in a factory where no binding names Nemia, and the record names the user', async () => {
  gatedRunIn('r-admin-retry', 'a');
  const res = await post('/api/namespaces/a/runs/r-admin-retry/steps/plan/retry', CHIEF, { mode: 'continue', message: 'Go again.' });
  assert.equal(res.status, 202, await res.clone().text());
  const written = JSON.parse(askText(root, 'r-admin-retry', retryAsk('plan', 2)) ?? '{}') as { actor?: unknown };
  assert.ok(JSON.stringify(written.actor).includes('roles-chief'), 'the ask names the user who answered');
  const editor = await post('/api/namespaces/a/runs/r-admin-retry/steps/plan/retry', EDITOR, { mode: 'continue', message: 'Go again.' });
  assert.deepEqual([editor.status, await reasonOf(editor)], [403, 'Ungranted'], 'edit does not answer');
});

test('a step session of a factory with no binding writes into another factory, both at record, and is refused; its write in its own and its read of the other are answered', async () => {
  const headers = { ...BOARD, authorization: `Bearer ${sessionOf('implementer', 'a', 't-outside')}` };
  const outside = await noteIn('b', headers);
  assert.deepEqual([outside.status, await reasonOf(outside)], [403, 'Ungranted']);
  const own = await noteIn('a', headers);
  assert.notEqual(own.status, 403, await own.clone().text());
  const read = await app().request('/api/namespaces/b/runs', { headers });
  assert.notEqual(read.status, 403, await read.clone().text());
});

test('Nemia, store-wide, with edit in a: writes in a, is refused an answer in a and a write in b; with admin in a, the answer is granted', async () => {
  const her = { ...BOARD, authorization: `Bearer ${sessionOf('nemia', null, 't-nemia')}` };
  gatedRunIn('r-nemia-retry', 'a');
  bindAgent('a', 'nemia', 'nemia', 'edit');
  const wrote = await noteIn('a', her);
  assert.notEqual(wrote.status, 403, await wrote.clone().text());
  const retry = () => post('/api/namespaces/a/runs/r-nemia-retry/steps/plan/retry', her, { mode: 'continue', message: 'Go again.' });
  const refused = await retry();
  assert.deepEqual([refused.status, await reasonOf(refused)], [403, 'Ungranted']);
  const elsewhere = await noteIn('b', her);
  assert.deepEqual([elsewhere.status, await reasonOf(elsewhere)], [403, 'Ungranted']);
  bindAgent('a', 'nemia', 'nemia', 'admin');
  const answered = await retry();
  assert.equal(answered.status, 202, await answered.clone().text());
});

/** A read as `url` with the token `token`, as the status and, where it is refused, the reason. */
const readAs = async (token: string, url: string) => {
  const res = await app().request(url, { headers: { ...BOARD, authorization: `Bearer ${token}` } });
  return res.status === 403 ? await reasonOf(res) : res.status;
};

/** The token of the program `name` of `factory`, its task at work. */
const programTokenOf = (name: string, factory: string) => {
  const task = `program-${factory}-${name}`;
  Effect.runSync(engineFor(standIn()).file({ id: task, brief: 'Listen.', cwd: '/code/app', harness: 'claude' }));
  standIn().settle(task, 'working');
  return Effect.runSync(
    Effect.gen(function* () {
      return yield* (yield* TokenDoor).tokens.mint({
        agent: name,
        holds: 'program',
        factory,
        run: null,
        workflow: null,
        step: null,
        attempt: 1,
        task,
      });
    }).pipe(Effect.provide(tokenDoorAt(root))),
  );
};

/** The factory `name` made at `refuse`. */
const refusing = async (name: string) => {
  plantFactory(root, name, JSON.stringify({ volumes: [], instruction: { store: true } }));
  const set = await app().request(`/api/factories/${name}/access`, {
    method: 'PUT',
    headers: { ...BOARD, authorization: `Bearer ${PERSON_TOKEN}` },
    body: JSON.stringify({ mode: 'refuse' }),
  });
  assert.equal(set.status, 200, await set.clone().text());
};

test('at refuse, a program reads its events, a run and a step’s closeout named by the run alone, and its settings, as its Role grants, and nothing past it', async () => {
  await refusing('mill');
  await refusing('forge');
  gatedRunIn('r-mill', 'mill');
  gatedRunIn('r-forge', 'forge');
  Effect.runSync(
    Effect.gen(function* () {
      const { roles, bindings } = yield* RoleDoor;
      const since = '2026-09-14T06:00:00.000Z';
      yield* roles.write({
        namespace: 'mill',
        name: 'listener',
        since,
        spec: {
          rules: [
            { verbs: ['get', 'list', 'watch'], resources: ['events'], resourceNames: [] },
            { verbs: ['get'], resources: ['runs', 'runs/steps', 'factories'], resourceNames: [] },
          ],
        },
      });
      yield* bindings.write({
        namespace: 'mill',
        name: 'listener',
        since,
        spec: { roleRef: { kind: 'Role', name: 'listener' }, subjects: [{ kind: 'Program', name: 'teller' }] },
      });
    }).pipe(Effect.provideService(StoreRoot, root)),
  );
  const teller = programTokenOf('teller', 'mill');
  const granted = [
    '/api/namespaces/mill/events',
    '/api/namespaces/mill/runs/r-mill',
    '/api/runs/r-mill',
    '/api/runs/r-mill/steps/plan',
    '/api/factories/mill?include=settings',
  ];
  for (const url of granted) assert.equal(await readAs(teller, url), 200, url);
  const refused = [
    '/api/runs/r-mill/steps/plan/log',
    '/api/runs/r-mill/record',
    '/api/namespaces/forge/events',
    '/api/runs/r-forge',
    '/api/runs/r-forge/steps/plan',
    '/api/factories/forge',
  ];
  for (const url of refused) assert.equal(await readAs(teller, url), 'Ungranted', url);
  const unbound = programTokenOf('other', 'mill');
  const stranger = programTokenOf('teller', 'forge');
  for (const token of [unbound, stranger]) assert.equal(await readAs(token, '/api/runs/r-mill/steps/plan'), 'Ungranted');
});
