/**
 * The runtime itself over an in-memory journal, with a harness a test signs by hand (`heldEngine`): what the tests of tasks held open
 * walk a run on, since the engine's stand-in neither closes nor answers a task. Test-only.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { Effect } from 'effect';
import { Engine as EngineService, nameFor, type Sighting, type SpawnRequest } from 'agent-runtime';
import { asyncOps, asyncStore, plainEngine, secretsStandIn, type AsyncJournal, type AsyncRunner } from './promised.ts';
import type { runOver } from './placed.ts';
import { runRecord } from '../testing.ts';
import { advanceRun } from '../src/runner.ts';

/** A test's runner over an engine, given its place and its store. */
type RunWith = ReturnType<typeof runOver>;

/** The engine's store, in memory, as its own tests keep one, noting in `starts` when each attempt began, by its session's name. */
const memoryJournal = (starts: Map<string, number>) => {
  const tasks = new Map<string, Parameters<AsyncJournal['append']>[1][]>();
  const feed: Awaited<ReturnType<AsyncJournal['feed']>>['entries'] = [];
  return {
    async append(taskId, event) {
      tasks.set(taskId, [...(tasks.get(taskId) ?? []), event]);
      feed.push({ taskId, event });
      if (event.kind === 'starting') starts.set(nameFor(taskId, event.attempt), Date.parse(event.at));
    },
    async read(taskId) {
      return [...(tasks.get(taskId) ?? [])];
    },
    async list() {
      return [...tasks.keys()].sort();
    },
    async feed(after) {
      return { entries: feed.slice(after), cursor: feed.length };
    },
  } satisfies AsyncJournal;
};

/**
 * The runtime, with a harness the test signs by hand: every session it is asked to start works until `sign` ends attempt `n` of a task with
 * a closeout, stamped a millisecond after the journal says the attempt began, and with what it cost, as a job prints it; each has
 * its own native id (`native-<n>`), so a turn that continues one says which. A session ends in a harness's own words (`done`,
 * `stopped`), as a runner written in Promises may still report them: the runtime reads them as A2A's. A name in `refusing` is a spawn the
 * harness refuses, as it refuses a start that ran nothing: the attempt ends `unstartable`. A check's harness keeps streams, as the
 * runtime's command harness does, and none was printed. `pass` is what the daemon does: the engine's tick, then the run's.
 * @param root The test's store, which the engine's folder is made in and the run's record read from.
 * @param runWith The test's runner over an engine, given its place and its store (`runOver`).
 */
export const heldEngine = (root: string, runWith: RunWith) => {
  const sessions = new Map<string, Sighting>();
  const spawned: SpawnRequest[] = [];
  const refusing = new Set<string>();
  const starts = new Map<string, number>();
  const runner: AsyncRunner = {
    async spawn(r) {
      if (refusing.has(r.name)) throw Object.assign(new Error(`${r.name}: refused`), { refused: true });
      spawned.push(r);
      sessions.set(r.name, { sessionId: `s-${spawned.length}`, nativeId: `native-${spawned.length}`, state: 'working', busy: true });
    },
    async observe() {
      return new Map(sessions);
    },
    async stop(id) {
      for (const [name, s] of sessions) if (s.sessionId === id) sessions.set(name, { ...s, state: 'canceled', busy: false });
    },
    async logs() {
      return '';
    },
  };
  const e = plainEngine(
    EngineService.layer({
      secrets: secretsStandIn,
      root: fs.mkdtempSync(path.join(root, 'engine-')),
      journal: asyncStore(memoryJournal(starts)),
      harnesses: { claude: asyncOps(runner), codex: asyncOps(runner), check: asyncOps({ ...runner, output: async () => undefined }) },
      defaultHarness: 'claude',
    }),
  );
  const sign = (taskId: string, n: number, closeout: object, usage?: Sighting['usage']) => {
    const name = nameFor(taskId, n);
    assert.ok(sessions.has(name), `${name} was never started: ${[...sessions.keys()].join(', ')}`);
    sessions.set(name, {
      ...sessions.get(name)!,
      state: 'completed',
      busy: false,
      closeout: { payload: closeout, at: starts.get(name)! + 1 },
      ...(usage ? { usage } : {}),
    });
  };
  const pass = async (id: string) => {
    await Effect.runPromise(e.tick());
    return runWith(e, advanceRun(runRecord(root, id)));
  };
  return { e, sign, pass, spawned, sessions, refusing };
};
