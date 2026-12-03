/**
 * A standing token is held to the roles it holds, whatever its factory's access mode (`callVerdictOf`, agent-orchestrator): in a factory
 * at `record`, a token that holds `view` is answered a read and refused 403 (`Forbidden`, reason `ungranted`) a write its roles do not
 * grant, though the floor lets the write through; a token that holds `edit` is not refused it; the token's refused call is recorded
 * nowhere (the Ungranted records offer RoleBindings, which would not grant a token); and a session's ungranted call in the same factory is
 * still answered and recorded. Each answer is checked by its status and reason, never its words.
 *
 * On the stand-ins: the runtime's test engine, its task `t-implement` at work so the session's token is live, and the test place, under
 * the run record this file seeds.
 */
import { root } from './harness.ts';
import { test } from 'vitest';
import assert from 'node:assert/strict';
import path from 'node:path';
import { Effect } from 'effect';
import { testEngine } from 'agent-runtime/testing';
import fs from 'node:fs';
import { keysUnder, plantRecord, runKey, testPlace } from 'agent-orchestrator/testing';
import { TokenDoor, tokenDoorAt } from 'agent-orchestrator';
import { appOver, beforeEachTest, eachTest, engineFor } from './placed.ts';

const stand = eachTest(testPlace);
const standIn = eachTest(testEngine);
const app = eachTest(() => appOver(standIn(), stand()));

const R = 'r-token-roles';
beforeEachTest(() => {
  Effect.runSync(engineFor(standIn()).file({ id: 't-implement', brief: 'Do it.', cwd: '/code/app', harness: 'claude' }));
  standIn().settle('t-implement', 'working');
});
plantRecord(
  root,
  runKey(R),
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
    workflow: [{ name: 'implement', after: [], body: 'implement it.' }],
    steps: { implement: { taskId: 't-implement' } },
  }),
);

/** The store at `auto`, as `nemia level auto` writes it, so the floor lets a write in the factory through. */
fs.mkdirSync(path.join(root, 'nemia'), { recursive: true });
fs.writeFileSync(path.join(root, 'nemia', 'level.json'), JSON.stringify({ level: 'auto', since: '2026-09-14T06:00:00.000Z' }));

const BOARD = {
  'content-type': 'application/json',
  'sec-fetch-site': 'same-origin',
  origin: 'http://localhost:5173',
  host: '127.0.0.1:8787',
};

/** A token the person minted for `operator`, store-wide, holding the built-in ClusterRole `role`. */
const tokenHolding = (name: string, role: string) =>
  Effect.runSync(
    Effect.gen(function* () {
      return yield* (yield* TokenDoor).persons.mint(name, {
        kind: 'agent',
        agent: 'operator',
        factory: null,
        roles: [{ kind: 'ClusterRole', name: role }],
      });
    }).pipe(Effect.provide(tokenDoorAt(root))),
  );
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
const reasonOf = async (res: Response) => ((await res.json()) as { reason?: string }).reason;
const recorded = () => keysUnder(root, '/registry/ungranted/').length;

test('in a factory at record, a token holding view is answered a read and refused a write its roles do not grant, and nothing is recorded', async () => {
  const read = await app().request('/api/namespaces/default/runs', { headers: VIEWER });
  assert.equal(read.status, 200);
  const write = await file(VIEWER);
  assert.equal(write.status, 403);
  assert.equal(await reasonOf(write), 'ungranted');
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
