/**
 * `POST …/runs/:name/exec`: who may ask, where, and that a caller who goes leaves no line running. Which folder and which caller are let
 * through is proved (`contracts/exec-refusal.contract.ts` of agent-orchestrator), and the wall is held on real processes there
 * (`walled-install.boundary.test.ts`); this holds what the route hands the judgement, one case each, on the runtime's test engine and the
 * test place.
 */
import { causeOf, root, userToken } from './harness.ts';
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { Effect } from 'effect';
import { scratch } from 'test-kit/scratch';
import { testEngine, until } from 'agent-runtime/testing';
import { keepSteps, plantRun, testPlace } from 'agent-orchestrator/testing';
import { TokenDoor, tokenDoorAt } from 'agent-orchestrator';
import { appOver, beforeEachTest, eachTest, engineFor } from './placed.ts';

const stand = eachTest(testPlace);
const standIn = eachTest(testEngine);
const app = eachTest(() => appOver(standIn(), stand()));

const REPO = fs.realpathSync(scratch('nemia-api-exec-'));
const R = 'r-exec';
/** Another run's worktree, a repository of its own where the test place looks. */
const OTHERS = path.join(fs.realpathSync(root), 'worktrees', 'r-other', 'run');
fs.mkdirSync(OTHERS, { recursive: true });
plantRun(
  root,
  R,
  JSON.stringify({
    id: R,
    repo: REPO,
    workspace: REPO,
    baseRef: 'abc123',
    branch: 'main',
    isolate: true,
    brief: 'Be asked for a line',
    workflowDir: path.join(root, 'no-such-workflow'),
    createdAt: '2026-09-14T06:00:00.000Z',
    stepsFiles: keepSteps(root, [{ name: 'implement', after: [], body: 'implement it.' }]),
    steps: { implement: { taskId: 't-implement' } },
  }),
);
beforeEachTest(() => {
  stand().world.repository(REPO, { 'README.md': 'x' });
  Effect.runSync(engineFor(standIn()).file({ id: 't-implement', brief: 'Do it.', cwd: REPO, harness: 'claude' }));
  standIn().settle('t-implement', 'working');
});

const PERSON = { 'content-type': 'application/json', authorization: `Bearer ${userToken('exec-person', 'owner')}` };
const SESSION = {
  ...PERSON,
  authorization: `Bearer ${Effect.runSync(
    Effect.flatMap(TokenDoor, (door) =>
      door.tokens.mint({
        agent: 'implementer',
        holds: 'agent',
        factory: 'default',
        run: R,
        workflow: 'build',
        step: 'implement',
        attempt: 1,
        task: 't-implement',
      }),
    ).pipe(Effect.provide(tokenDoorAt(root))),
  )}`,
};

/** `true` asked in the run, with `more` of the body, by `headers`' holder. */
const asked = async (headers: Record<string, string>, more: object = {}, init: RequestInit = {}) =>
  app().request(`/api/namespaces/default/runs/${R}/exec`, {
    ...init,
    method: 'POST',
    headers,
    body: JSON.stringify({ command: 'true', ...more }),
  });

/** The lines the engine was handed, the latest last. */
const lines = () => [...standIn().tasks.values()].filter((t) => t.spec.harness === 'check');
const latest = () => lines().at(-1);

describe('a line asked in a run', () => {
  test("REFUSED: a session's token asks, and nothing is filed", async () => {
    const res = await asked(SESSION);
    assert.equal(res.status, 403);
    assert.equal(lines().length, 0);
  });

  test("REFUSED: an agent's token of the run's own factory names a Secret, a person's a key with no value or no variable, and nothing is filed", async () => {
    const naming = (as: string) => ({ env: { [as]: { valueFrom: { secretKeyRef: { name: 'github', key: 'unset' } } } } });
    assert.equal((await asked(SESSION, naming('TOKEN'))).status, 403);
    const unset = await asked(PERSON, naming('TOKEN'));
    assert.deepEqual([unset.status, causeOf(await unset.json())?.reason], [409, 'SecretAwaited']);
    assert.equal((await asked(PERSON, naming('NOT A NAME'))).status, 422);
    assert.equal(lines().length, 0);
  });

  test("REFUSED: another run's worktree is named", async () => {
    const res = await asked(PERSON, { workdir: OTHERS });
    assert.equal(res.status, 422);
    assert.equal(causeOf(await res.json())?.reason, 'OutsideRun');
    assert.equal(lines().length, 0);
  });

  test("REFUSED: another run's worktree of the same repository, where the run's own is not", async () => {
    const cutFor = (run: string) => {
      const at = path.join(fs.realpathSync(root), 'worktrees', run, 'lane');
      const made = stand().place.askNow('make', { repo: REPO, at, run, leaf: 'lane', from: 'main', also: [] });
      assert.ok('answer' in made, JSON.stringify(made));
      return at;
    };
    const others = await asked(PERSON, { workdir: cutFor('r-another') });
    assert.equal(others.status, 422);
    assert.equal(causeOf(await others.json())?.reason, 'OutsideRun');
    const own = cutFor(R);
    const res = await asked(PERSON, { workdir: own });
    assert.equal(res.status, 200);
    const line = latest();
    assert.ok(line);
    assert.equal(line.spec.cwd, own);
    standIn().settle(line.spec.id, 'succeeded');
    await res.text();
  });

  test('its output and its end are streamed, and a second line is refused in a folder where one is at work', async () => {
    const res = await asked(PERSON);
    assert.equal(res.status, 200);
    const first = latest();
    assert.ok(first, 'one line is filed');
    assert.equal(first.spec.cwd, REPO);

    const second = await asked(PERSON);
    assert.equal(second.status, 409);
    assert.equal(causeOf(await second.json())?.reason, 'Busy');
    fs.mkdirSync(path.join(REPO, 'packages'), { recursive: true });
    const under = await asked(PERSON, { workdir: path.join(REPO, 'packages') });
    assert.deepEqual([under.status, causeOf(await under.json())?.reason], [409, 'Busy'], 'nor in a folder of it, which is the same tree');

    standIn().settle(first.spec.id, 'failed', { exitCode: 3, printed: { stderr: 'no good' } });
    const said = await res.text();
    assert.match(said, /event: output\ndata: {"stream":"stderr","text":"no good"}/);
    assert.match(said, /event: ended\ndata: {"reason":"Exited","exitCode":3}/);
  });

  test('a line refused a write in the checkout is told, after its own words, that one that commits runs in a worktree; any other is not', async () => {
    const refused = "fatal: Unable to create 'index.lock': Read-only file system";
    const saidOf = async (printed: string) => {
      const res = await asked(PERSON);
      standIn().settle(latest()!.spec.id, 'failed', { exitCode: 128, printed: { stderr: printed } });
      return await res.text();
    };
    assert.match(await saidOf(refused), /Read-only file system[\s\S]*--workdir[\s\S]*event: ended/);
    assert.doesNotMatch(await saidOf('no good'), /--workdir/);
  });

  test('a caller that closes its connection leaves no line at work', async (t) => {
    const res = await asked(PERSON);
    const line = latest();
    assert.ok(line, 'one line is filed');
    standIn().settle(line.spec.id, 'working', { printed: { stdout: 'begun' } });
    const reader = res.body?.getReader();
    await reader?.read();
    await reader?.cancel();
    await until(
      t,
      async () => latest()?.stopRequested === true,
      () => 'the line is stopped',
    );
  });
});
