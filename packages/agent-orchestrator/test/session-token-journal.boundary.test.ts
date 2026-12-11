/**
 * A session's token is never written where the runtime keeps a task: on the real runtime store, over the rows of the store's database, a
 * step's session and its check are each filed and spawned, and the token the engine gave each at its spawn
 * (`SpawnRequest.secretEnv`) is the token their task's record names, and is in no file under the store, the database among them.
 *
 * The runtime is the real one, its journal the rows of the scratch store (`taskStoreOps`), the harness a recorder that keeps what each
 * spawn was handed and works until the test signs it.
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { Effect } from 'effect';
import { Engine, type Sighting, type SpawnRequest } from 'agent-runtime';
import { scratch } from 'test-kit/scratch';
import { asyncOps, plainEngine, type AsyncRunner } from './promised.ts';
import { runGiven, runOver } from './placed.ts';
import { testPlace } from '../place/memory/index.ts';
import { runWith as runEngine, taskStoreOps } from '../src/runtime-client.ts';
import { taskDocsOf, taskIdsOf } from '../testing.ts';
import { startRun } from '../src/runner.ts';
import { freshWorkingSet } from '../src/tick/working-set.verb.ts';
import { tickRun } from '../src/tick/tick.verb.ts';
import { SESSION_SECRET, SESSION_TOKEN } from '../src/filed/filed.ts';
import { readToken, sessionSecrets } from '../src/token/token.store.ts';
import type { Env } from '../src/config/config.store.ts';

const ROOT = scratch('wf-token-journal-');
fs.mkdirSync(path.join(ROOT, 'runs'), { recursive: true });
const ENV: Env = { ...process.env, WF_ROOT: ROOT, WF_MAX_CONCURRENT: '10000', WF_MAX_RUNS: undefined };
const made = testPlace();
const runWith = runOver(runEngine, () => made.layer, ENV);
const runPlaced = runGiven(() => made.layer, ENV);

/** Every file under `dir`, by its path. */
const filesUnder = (dir: string) =>
  fs
    .readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((e) => e.isFile())
    .map((e) => path.join(e.parentPath, e.name));

describe("a step's session and its check are given their token at their spawn, and no file of the store holds it", () => {
  test("the token each was spawned with is its task's record, and is in no journal, feed or file of the store", async () => {
    const repo = fs.mkdtempSync(path.join(ROOT, 'repo-'));
    made.world.repository(repo, { 'a.txt': 'one\n' });
    const dir = fs.mkdtempSync(path.join(ROOT, 'wf-'));
    fs.writeFileSync(path.join(dir, 'WORKFLOW.md'), '---\ndescription: A test workflow.\n---\n');
    fs.writeFileSync(path.join(dir, 'implement.md'), '---\nkind: step\nplace: git\ncheck: npm test\n---\nimplement it\n');

    const spawned: SpawnRequest[] = [];
    const sessions = new Map<string, Sighting>();
    const runner: AsyncRunner = {
      async spawn(r) {
        spawned.push(r);
        sessions.set(r.name, { sessionId: `s-${spawned.length}`, nativeId: `n-${spawned.length}`, state: 'working', busy: true });
      },
      async observe() {
        return new Map(sessions);
      },
      async stop() {},
      async logs() {
        return '';
      },
      async say() {},
    };
    const ops = asyncOps(runner);
    const e = plainEngine(
      Engine.layer({
        root: path.join(ROOT, 'engine'),
        journal: taskStoreOps(ROOT),
        harnesses: { claude: ops, codex: ops, check: ops },
        defaultHarness: 'claude',
        secrets: sessionSecrets(ROOT),
      }),
    );
    const workingSet = freshWorkingSet();
    const pass = () => runWith(e, tickRun({ repo: ROOT, workingSet, verifyRest: true }));
    const sign = async () => {
      for (const [name, s] of sessions) {
        if (s.state !== 'working') continue;
        const [, task, attempt] = /^ae\/(.+)\/(\d+)$/.exec(name)!;
        const { state } = await Effect.runPromise(e.view(task));
        const began = Date.parse(state.attempts.find((a) => a.n === Number(attempt))?.startedAt ?? '');
        sessions.set(name, {
          ...s,
          state: 'completed',
          busy: false,
          closeout: { payload: { outcome: 'done', summary: 'did it', artifacts: [], needs: null }, at: began + 1 },
        });
      }
    };

    await runPlaced(startRun({ brief: 'add a flag', repo, workflowDir: dir }));
    for (let k = 0; k < 8 && !spawned.some((r) => r.name.includes('-check')); k++) {
      await pass();
      await sign();
    }
    const given = spawned.filter((r) => r.config?.secretEnv?.[SESSION_TOKEN] !== undefined);
    assert.ok(given.length >= 2, 'the session and its check were each spawned with a token');
    const everything = filesUnder(ROOT).map((f) => fs.readFileSync(f, 'utf8'));
    const taskIds = given.map((r) => r.resource?.task ?? '');
    for (const task of taskIds) {
      const journal = taskDocsOf(ROOT, task).join('\n');
      assert.ok(journal.includes(SESSION_SECRET), "the task's rows name the secret, never the token");
    }
    for (const r of given) {
      const task = r.resource?.task ?? '';
      const token = r.secretEnv?.[SESSION_TOKEN] ?? '';
      assert.equal(r.config?.secretEnv?.[SESSION_TOKEN], SESSION_SECRET, 'the task names the secret, never the token');
      assert.equal(token, sessionSecrets(ROOT)(SESSION_SECRET, task), 'the runner was handed the token the store derives for the task');
      assert.equal(readToken(ROOT, token)?.task, task, "the token is its task's record");
      for (const id of taskIdsOf(ROOT))
        assert.equal(
          taskDocsOf(ROOT, id).some((doc) => doc.includes(token)),
          false,
          `no row of ${id} holds the token, read as the rows hold it and not as bytes of a page`,
        );
      assert.deepEqual(
        everything.filter((text) => text.includes(token)),
        [],
        'no file under the store, the database among them, holds it',
      );
    }
  });
});
