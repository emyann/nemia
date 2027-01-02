/**
 * What one pass of the tick reads, counted on a store of runs not at rest: each task's view once a pass (`reportedEngine`), the cap's slots
 * once a pass (`passRead`), each run another waits on once a
 * pass (`Parents`), one `standing` for each repository, place and base branch (`passStanding`), and a run's asks folder listed once a read
 * (`readAsks`, `runRecord`). Identities on the reads, never a time.
 *
 * The store: on one repository, three runs whose ending ended failed, a run whose ending works in the checkout, two whose approved endings
 * wait for it, two runs started `--after` the first of those and a run held until it, a run at its third try, and ten finished runs. The
 * engine is a board settled by hand that counts each task it is asked to view or list, and each write naming one, and reports every task
 * not settled on its pass, as the runtime does.
 *
 * The tests share the store, in order: a test that adds to it comes after those that only read it.
 *
 * The store is the file's own, at `ROOT`, given as `ENV`. `WF_VERIFY_REST=1` verifies the informer's answers and the open flags against
 * the records; each pass here is handed a fresh memo, so none is.
 */
import {
  acceptAsk,
  approvalAsk,
  askNames,
  chatDropped,
  chatPlanted,
  plantAsk,
  plantMarker,
  readAsks,
  retryAsk,
  roundAsk,
  runRecord,
  runsNow,
  standingPlanted,
} from '../testing.ts';
import { settingsOf, type Env } from '../src/config/config.store.ts';
import { keepOnce } from '../src/nemia/keep.verb.ts';
import { describe, test, type TestContext, vi } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync, StatementSync } from 'node:sqlite';
import { execFileSync } from 'node:child_process';
import { Effect } from 'effect';
import type { TaskPhase } from '../src/run.ts';
import { promised } from './promised.ts';
import { scratch } from 'test-kit/scratch';
import { TEAM, TEAM_DEV } from './team.ts';
import { columnsListed, plantedGit } from './planted-git.ts';
import { runGiven, runOver } from './placed.ts';
import { steeredClock } from './steered.ts';
import { until, WAITED } from 'agent-runtime/testing';
import { placeOver, placeSplit, unreadBy } from './place-over.ts';
import { gitPlace } from '../place/git/place.ts';
import {
  advanceRun,
  cancelRun,
  hold,
  retryRun,
  runWith as runEngine,
  gitPlaceLayer,
  builtinGitPlace,
  release,
  startRun,
  tickRun,
} from '../src/runner.ts';
import { passRead } from '../src/cap/cap.verb.ts';
import { passRevisions } from '../src/revisions/pin.verb.ts';
import { StoreRoot } from '../src/config/root.store.ts';
import { reportedEngine } from '../src/views/views.verb.ts';
import { metered } from '../src/meter/tally.store.ts';
import { freshAtRest, passParents, type AtRest } from '../src/views/views.verb.ts';
import { releasedThrough } from '../src/inbox/card-look.verb.ts';
import { freshWorkingSet } from '../src/tick/working-set.verb.ts';
import { keyspaceFile } from '../src/keyspace/keyspace.store.ts';
import { readStanding } from '../src/standing/standing.store.ts';
import { runsListed } from '../src/list/list.verb.ts';
import { onYouWords, shownNote, shownStatus, standingLine } from '../src/list/list.ts';
import { toDecideWords } from '../src/ending/ending.ts';
import { NOTHING_READ, standingReader, standingSnapshot } from '../src/standing/standing.verb.ts';
import { PlaceService } from '../src/place/place.store.ts';

const ROOT = scratch('wf-pass-reads-');
fs.mkdirSync(path.join(ROOT, 'runs'), { recursive: true });

const ENV: Env = { ...process.env, WF_ROOT: ROOT, WF_VERIFY_REST: '1', WF_MAX_RUNS: '40', WF_MAX_CONCURRENT: undefined };
const runWith = runOver(runEngine, gitPlaceLayer, ENV);
const runPlaced = runGiven(gitPlaceLayer, ENV);
const files = runsNow(ROOT);
/** A pass's reader of what a resolve reads, made at this file's store. */
const aPassRevisions = () => Effect.runSync(passRevisions().pipe(Effect.provideService(StoreRoot, ROOT)));

const SIGNED = { outcome: 'done', summary: 'did the work', artifacts: [], needs: null };
const SHIP_MD = fs.readFileSync(path.join(TEAM_DEV, 'ship.md'), 'utf8');
fs.cpSync(path.join(TEAM, 'agents'), path.join(ROOT, 'agents'), { recursive: true });
fs.cpSync(path.join(TEAM, 'skills'), path.join(ROOT, 'skills'), { recursive: true });

const git = (cwd: string, ...args: string[]) =>
  execFileSync('git', ['-c', 'user.email=t@t', '-c', 'user.name=t', ...args], { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });

/** A repository with one file committed on main. */
const aRepo = () => {
  const repo = fs.mkdtempSync(path.join(ROOT, 'repo-'));
  git(repo, 'init', '-q', '-b', 'main');
  fs.writeFileSync(path.join(repo, 'add.ts'), 'export const add = (a, b) => a + b;\n');
  git(repo, 'add', '-A');
  git(repo, 'commit', '-q', '-m', 'base');
  return repo;
};

/** `implement → ship`, the team's `dev/ship.md` its ending, after implement. */
const shipFolder = (() => {
  const dir = fs.mkdtempSync(path.join(ROOT, 'wf-ship-'));
  fs.writeFileSync(path.join(dir, 'WORKFLOW.md'), '---\ndescription: A test workflow.\n---\n');
  fs.writeFileSync(path.join(dir, 'implement.md'), '---\nkind: step\nplace: git\n---\nimplement it\n');
  fs.writeFileSync(path.join(dir, 'ship.md'), SHIP_MD.replace(/^after: review$/m, 'after: implement'));
  return dir;
})();

/** One step, `implement`. */
const oneStep = (() => {
  const dir = fs.mkdtempSync(path.join(ROOT, 'wf-one-'));
  fs.writeFileSync(path.join(dir, 'WORKFLOW.md'), '---\ndescription: A test workflow.\n---\n');
  fs.writeFileSync(path.join(dir, 'implement.md'), '---\nkind: step\nplace: git\n---\nimplement it\n');
  return dir;
})();

/** Whether a task's phase is one it has settled in. */
const settledPhase = (p: TaskPhase) => ['succeeded', 'failed', 'stopped'].includes(p);

/**
 * An engine board a test settles by hand, which counts each task it is asked to view or list (`reads`), each write that names one
 * (`writes`) and each `list` (`lists`). Its pass reports every task not settled, as the runtime's does, and those are not reads.
 */
const board = () => {
  const tasks = new Map<string, { spec: { id: string; brief: string }; phase: TaskPhase; closeout?: unknown }>();
  const reads = new Map<string, number>();
  const writes = new Map<string, number>();
  const lists = { calls: 0 };
  const viewed = new Map<string, number>();
  const listed = new Map<string, number>();
  const counted = (into: Map<string, number>, id: string) => into.set(id, (into.get(id) ?? 0) + 1);
  const viewOf = (id: string) => {
    const t = tasks.get(id);
    return {
      id,
      phase: t?.phase ?? 'unknown',
      sessionId: t ? 's' : null,
      state: {
        brief: t?.spec.brief ?? '',
        settled: t && settledPhase(t.phase) ? t.phase : null,
        stopRequested: false,
        said: [],
        attempts:
          !t || t.phase === 'pending'
            ? []
            : [{ n: 1, ended: null, nativeId: `native-${id}`, closeout: t.closeout, exitCode: null, usage: null }],
      },
    };
  };
  const e = {
    tick: async () => ({
      tasks: tasks.size,
      actions: [],
      running: {},
      views: [...tasks].filter(([, t]) => !settledPhase(t.phase)).map(([id]) => viewOf(id)),
    }),
    view: async (id: string) => {
      counted(reads, id);
      counted(viewed, id);
      return viewOf(id);
    },
    list: async (ids: readonly string[]) => {
      lists.calls++;
      for (const id of ids) {
        counted(reads, id);
        counted(listed, id);
      }
      return { views: ids.filter((id) => tasks.has(id)).map(viewOf), unreadable: [] };
    },
    file: async (spec: { id: string; brief: string }) => {
      counted(writes, spec.id);
      tasks.set(spec.id, { spec, phase: 'pending' });
      return spec.id;
    },
    admit: async (ids: readonly string[]) => {
      for (const id of ids) counted(writes, id);
      return [];
    },
    stop: async (id: string) => void counted(writes, id),
    close: async (id: string) => void counted(writes, id),
    answer: async (id: string) => void counted(writes, id),
    logs: async () => '(no output yet)',
    output: async () => '',
    feed: async () => ({ entries: [], cursor: 0 }),
  };
  const settle = (id: string, phase: TaskPhase, closeout?: unknown) => Object.assign(tasks.get(id)!, { phase, closeout });
  return { e: promised(e), reads, viewed, listed, writes, lists, settle, tasks };
};

/** A run of `implement → ship` on `repo`, implement committed and signed, its ending filed. */
const withImplementDone = async (b: ReturnType<typeof board>, repo: string) => {
  const run = await runPlaced(startRun({ brief: 'add sub', repo, workflowDir: shipFolder }));
  await runWith(b.e, advanceRun(runRecord(ROOT, run.id)));
  const work = runRecord(ROOT, run.id).steps.implement;
  fs.appendFileSync(path.join(work.workspace!, 'add.ts'), `export const sub${run.id.slice(-4)} = 1;\n`);
  git(work.workspace!, 'add', '-A');
  git(work.workspace!, 'commit', '-q', '-m', 'add sub');
  b.settle(`${run.id}-implement`, 'succeeded', SIGNED);
  await runWith(b.e, advanceRun(runRecord(ROOT, run.id)));
  return runRecord(ROOT, run.id);
};

/** A run of one step on `repo`, filed and settled `phase`. */
const settledOne = async (b: ReturnType<typeof board>, repo: string, phase: TaskPhase) => {
  const run = await runPlaced(startRun({ brief: 'one', repo, workflowDir: oneStep }));
  await runWith(b.e, advanceRun(runRecord(ROOT, run.id)));
  b.settle(`${run.id}-implement`, phase, phase === 'succeeded' ? SIGNED : undefined);
  await runWith(b.e, advanceRun(runRecord(ROOT, run.id)));
  return runRecord(ROOT, run.id);
};

/** Two runs started `--after` `parent`, and one held until it. */
const waitingOn = async (b: ReturnType<typeof board>, repo: string, parent: string) => {
  for (let i = 0; i < 2; i++) await runPlaced(startRun({ brief: `after ${i}`, repo, workflowDir: oneStep, after: [parent] }));
  const held = await runPlaced(startRun({ brief: 'held', repo, workflowDir: oneStep }));
  await runWith(b.e, hold(held.id, [parent]));
};

/** The store of runs not at rest the header names, on one repository and one board. */
const store = async () => {
  const b = board();
  const repo = aRepo();
  for (let i = 0; i < 3; i++) {
    const failed = await withImplementDone(b, repo);
    assert.ok(failed.steps.ship?.taskId, 'its ending is filed once implement has signed off');
    b.settle(`${failed.id}-ship`, 'failed');
    await runWith(b.e, advanceRun(runRecord(ROOT, failed.id)));
  }
  const working = await withImplementDone(b, repo);
  assert.ok(working.steps.ship?.taskId, 'its ending is filed once implement has signed off');
  const waiting = await withImplementDone(b, repo);
  const second = await withImplementDone(b, repo);
  await waitingOn(b, repo, waiting.id);
  const trying = await settledOne(b, repo, 'failed');
  for (const n of [2, 3]) {
    await runWith(b.e, retryRun(trying.id, 'implement', { mode: 'fresh' }));
    await runWith(b.e, advanceRun(runRecord(ROOT, trying.id)));
    if (n === 2) b.settle(runRecord(ROOT, trying.id).steps.implement.taskId!, 'failed');
  }
  for (let i = 0; i < 10; i++) await settledOne(b, repo, 'succeeded');
  return { b, repo, waiting, second };
};

/** The one store every test reads, built on first use: a board settles only the tasks it filed, so each test's store is the same. */
let built: ReturnType<typeof store> | undefined;
const theStore = () => (built ??= store());

/** One pass of the tick over the store, metered, a fresh working set given so every run is judged in full. */
const onePass = async (b: ReturnType<typeof board>) => {
  b.reads.clear();
  b.writes.clear();
  const { value, tallies } = await metered(() => runWith(b.e, tickRun({ workingSet: freshWorkingSet() })));
  assert.ok(tallies, 'the pass was metered');
  return { pass: value, tallies };
};

/** The rows of each table below, a claim each, told by the table's one test after its last row. */
type Rows = Array<[string, (t: TestContext) => void | Promise<void>]>;
const row = (rows: Rows, name: string, claim: (t: TestContext) => void | Promise<void>) => rows.push([name, claim]);
/** A table's rows, each a subtest of `t`. */
const told = (rows: Rows) => async () => {
  for (const [name, claim] of rows) test(name, claim);
};
const ONCE: Rows = [];
const GIT: Rows = [];
const VIEWS: Rows = [];
const STANDING: Rows = [];

row(ONCE, "a pass reads each task's view once, and once more after a write of the pass names it", async () => {
  const { b } = await theStore();
  await onePass(b);
  assert.ok(b.reads.size > 15, `the pass read the store's tasks (${b.reads.size})`);
  const over = [...b.reads].filter(([id, n]) => n > 1 + (b.writes.get(id) ?? 0));
  assert.deepEqual(over, [], 'no task is read twice with no write of the pass naming it between');
});

row(ONCE, "the cap's slots are read once for the pass, however many claims ask", async () => {
  const { b } = await theStore();
  const read = passRead(ROOT, b.e, files.runs.list(), settingsOf(ENV), NOTHING_READ, aPassRevisions(), []);
  b.lists.calls = 0;
  const first = await Effect.runPromise(read.slots);
  const second = await Effect.runPromise(read.slots);
  assert.equal(b.lists.calls, 1, 'one look at the tasks');
  assert.equal(second, first, 'the same slots, not read again');
});

row(ONCE, 'a pass resolves one workflow folder once, however many runs wait on it', async () => {
  const { b, repo, waiting } = await theStore();
  const unfiled = () => files.runs.list().filter((r) => !r.steps.implement?.taskId && !r.cancelledAt).length;
  const { tallies: before } = await onePass(b);
  assert.ok(before.kinds.revisions.calls > 0, 'the pass resolved the kinds of the runs that have filed nothing');
  const was = unfiled();
  for (let i = 0; i < 6; i++)
    await runPlaced(startRun({ brief: `on the one folder ${i}`, repo, workflowDir: oneStep, after: [waiting.id] }));
  assert.equal(unfiled() - was, 6, 'six more runs wait on the one folder, each having filed nothing');
  const { tallies: after } = await onePass(b);
  assert.equal(
    after.kinds.revisions.calls,
    before.kinds.revisions.calls,
    'and the folder is loaded, digested and numbered once between them: a resolve is shared by every run on one folder, never paid per run',
  );
});

row(ONCE, 'a one-off verb, handed no pass, resolves the folder for itself', async () => {
  const { b, repo } = await theStore();
  const run = await runPlaced(startRun({ brief: 'resolved for itself', repo, workflowDir: oneStep }));
  const { tallies } = await metered(() => runWith(b.e, advanceRun(runRecord(ROOT, run.id))));
  assert.ok(tallies, 'the verb was metered');
  assert.ok(
    tallies.kinds.revisions.calls > 0,
    'nemia start, nemia refresh and advanceRun read the world themselves: a pass is what shares one read, and a verb is no pass',
  );
});

describe("a pass reads once what its runs share: each view, the cap's slots, a workflow folder", told(ONCE));

row(GIT, 'a pass spends no git process more for more runs waiting on runs of the same repository', async () => {
  const { b, repo, waiting, second } = await theStore();
  const runs = () => files.runs.list().length;
  const was = runs();
  const { tallies: before } = await onePass(b);
  await waitingOn(b, repo, waiting.id);
  await waitingOn(b, repo, second.id);
  const added = runs() - was;
  const { tallies: after } = await onePass(b);
  assert.ok(before.kinds.place.spawned > 0, 'the pass asked the place');
  assert.equal(after.kinds.place.spawned, before.kinds.place.spawned, 'over one listing of branches per repository');
  assert.equal(
    after.records - before.records,
    added + 2,
    'each run added is read once to be advanced; the one they newly wait on is read once to advance them and once for the batch that records their status, which shares one read of it: reads grow with the runs, never with the git processes',
  );
});

row(
  GIT,
  "a pass's one standing for the repository asks of a finished run, a pruned one, a pruned run handed to one not started and one held until",
  async () => {
    const { b, repo } = await theStore();
    const done = await settledOne(b, repo, 'succeeded');
    const pruned = await settledOne(b, repo, 'succeeded');
    const handed = await settledOne(b, repo, 'succeeded');
    const until = await withImplementDone(b, repo);
    await runPlaced(startRun({ brief: 'handed one', repo, workflowDir: oneStep, context: [handed.id] }));
    const held = await runPlaced(startRun({ brief: 'held until one', repo, workflowDir: oneStep }));
    await runWith(b.e, hold(held.id, [until.id]));
    for (const r of [handed, until, pruned])
      plantMarker(ROOT, r.id, 'pruned', JSON.stringify({ at: new Date().toISOString(), worktrees: [] }));
    await onePass(b);
    const { value: git, tallies } = await metered(() => runWith(b.e, standingSnapshot().pipe(Effect.map(standingReader))));
    for (const r of [done, handed, until, pruned]) {
      const branch = r.steps.implement.branch!;
      assert.equal(git.unread(runRecord(ROOT, r.id) as never, branch), undefined, `${r.id}'s ${branch} answered off the pass`);
    }
    assert.equal(
      Object.values(tallies!.kinds).reduce((n, k) => n + k.spawned, 0),
      0,
      'read off the store',
    );
  },
);

row(
  GIT,
  'nemia get runs reads where branches stand off the store and starts no process; with none, it says not read, never a verdict',
  async () => {
    const { b } = await theStore();
    await onePass(b);
    const spawned = async () => {
      const { value, tallies } = await metered(() => runWith(b.e, runsListed()));
      return { value, spawned: Object.values(tallies!.kinds).reduce((n, k) => n + k.spawned, 0) };
    };
    assert.equal((await spawned()).spawned, 0, 'read off the snapshot');
    standingPlanted(ROOT);
    const { value, spawned: none } = await spawned();
    assert.equal(none, 0, 'no snapshot, and still no process');
    assert.deepEqual(value.standing, { none: true }, 'where the branches stand is not read');
    assert.match(standingLine(value.standing, value.daemon, Date.now()) ?? '', /where branches stand: not read/);
    const said = JSON.stringify([
      standingLine(value.standing, value.daemon, Date.now()),
      ...value.runs.map(({ run, listed, result }) =>
        'said' in listed
          ? listed
          : {
              steps: listed.steps.map((step) => [shownStatus(step), shownNote(step)]),
              onYou: onYouWords(listed),
              waiting: listed.waiting,
              holding: listed.holding,
              toDecide: listed.toDecide && toDecideWords(run, listed.toDecide),
              result,
            },
      ),
    ]);
    for (const verdict of ['landed', ' is on ', 'ahead of', 'is gone'])
      assert.ok(!said.includes(verdict), `nemia get runs says ${verdict}`);
  },
);

row(GIT, "a run's asks are listed once a read, and each file in them read once", async () => {
  const { waiting } = await theStore();
  const id = waiting.id;
  const at = new Date().toISOString();
  plantAsk(ROOT, id, approvalAsk('implement', 1), JSON.stringify({ at, message: 'go on' }));
  plantAsk(ROOT, id, acceptAsk('implement', 1), JSON.stringify({ at, message: 'good enough' }));
  plantAsk(ROOT, id, retryAsk('implement', 2), JSON.stringify({ mode: 'fresh', at }));
  plantAsk(ROOT, id, roundAsk('implement', 2), JSON.stringify({ at }));
  const files = askNames(ROOT, id)
    .filter((n) => !n.startsWith('done/'))
    .filter((f) => /^(approve|accept|retry|round)-/.test(f)).length;
  assert.equal(files, 4, 'an approval, an acceptance, a retry and a round');
  const asks = (await metered(async () => readAsks(ROOT, id))).tallies!.kinds.asks;
  assert.deepEqual({ calls: asks.calls, reads: asks.reads }, { calls: 1, reads: files }, 'one walk of the folder, each file read once');
  const record = (await metered(async () => runRecord(ROOT, id))).tallies!.kinds.asks;
  assert.deepEqual({ calls: record.calls, reads: record.reads }, { calls: 1, reads: 2 }, 'the approval and the acceptance, off one walk');
});

describe(
  "a pass asks git and a run's asks once: no process more for more runs waiting, one standing a repository, nemia get runs none, each ask file once",
  told(GIT),
);

/**
 * An engine that answers a view of any task, records each task it is asked to view or list, holds a view of `slow` until let go, and
 * answers a filing, an answer and a forget with nothing.
 */
const askedEngine = () => {
  const asked: string[] = [];
  const held: { go?: () => void } = {};
  const view = async (id: string) => {
    asked.push(id);
    if (id === 'slow') await new Promise<void>((go) => (held.go = go));
    return { id } as never;
  };
  const list = async (ids: string[]) => {
    asked.push(...ids);
    if (ids.includes('slow')) await new Promise<void>((go) => (held.go = go));
    return { views: ids.map((id) => ({ id })), unreadable: [] };
  };
  const wrote = async () => undefined;
  return { e: promised({ view, list, file: wrote, answer: wrote, forget: wrote }), asked, held };
};

row(
  VIEWS,
  'a view kept for the pass is read again once a write names its task, and the views of the tasks it does not name are kept',
  async () => {
    const { e: engine, asked } = askedEngine();
    const e = reportedEngine(engine, []);
    await Effect.runPromise(e.view('t-1'));
    await Effect.runPromise(e.list(['t-1', 't-2']));
    await Effect.runPromise(e.view('t-2'));
    assert.deepEqual(asked, ['t-1', 't-2'], 'each read once');
    await Effect.runPromise(e.file({ id: 't-1' } as never));
    await Effect.runPromise(e.list(['t-1', 't-2']));
    assert.deepEqual(asked, ['t-1', 't-2', 't-1'], 'the task filed is read again, and the other kept');
    await Effect.runPromise(e.answer('t-2', 'yes'));
    await Effect.runPromise(e.view('t-2'));
    assert.deepEqual(asked, ['t-1', 't-2', 't-1', 't-2'], 'the task answered is read again');
  },
);

row(VIEWS, 'a view the engine was still reading when a write of the pass went through is not kept', async () => {
  const { e: engine, asked, held } = askedEngine();
  const e = reportedEngine(engine, []);
  const slow = Effect.runPromise(e.view('slow'));
  await Effect.runPromise(e.file({ id: 'other' } as never));
  held.go?.();
  await slow;
  const again = Effect.runPromise(e.view('slow'));
  held.go?.();
  await again;
  assert.deepEqual(asked, ['slow', 'slow'], 'read again: what it read may be from before the write');
});

row(VIEWS, 'a view kept for the pass that a write drops while a list is in flight is read again, never left out of the list', async () => {
  const { e: engine, asked, held } = askedEngine();
  const e = reportedEngine(engine, []);
  await Effect.runPromise(e.view('kept'));
  const list = { answered: false };
  const listed = Effect.runPromise(e.list(['kept', 'slow'])).finally(() => (list.answered = true));
  const release = async () => {
    while (held.go === undefined && !list.answered) await new Promise((r) => setImmediate(r));
    const go = held.go;
    held.go = undefined;
    go?.();
  };
  while (held.go === undefined) await new Promise((r) => setImmediate(r));
  await Effect.runPromise(e.file({ id: 'kept' } as never));
  await release();
  await release();
  const { views } = await listed;
  assert.deepEqual(
    views.map((v) => v.id),
    ['kept', 'slow'],
    'every task handed in is answered',
  );
  assert.deepEqual(asked, ['kept', 'slow', 'kept', 'slow'], 'the kept task read again, after the write, with the read in flight across it');
});

row(VIEWS, 'a forget drops the views of the tasks it forgets, and keeps the others the pass read', async () => {
  const { e: engine, asked } = askedEngine();
  const e = reportedEngine(engine, []);
  await Effect.runPromise(e.view('a'));
  await Effect.runPromise(e.view('b'));
  await Effect.runPromise(e.forget(['a'], { yes: true }));
  await Effect.runPromise(e.view('a'));
  await Effect.runPromise(e.view('b'));
  assert.deepEqual(asked, ['a', 'b', 'a'], 'the task forgotten is read again, and the other kept');
});

describe('the views a pass keeps (reportedEngine): read again once a write or a forget names their task, and only then', told(VIEWS));

/** The place the package ships, its `standing` not heard, in `said`. */
const standingUnread = (said: string) => PlaceService.layer(placeOver(builtinGitPlace, { standing: () => unreadBy('standing', said) }));

row(
  STANDING,
  'a pass asks one standing for each repository, place and base branch: a run on a second base branch adds exactly one',
  async () => {
    const { b, repo } = await theStore();
    const { tallies: before } = await onePass(b);
    assert.deepEqual(
      Effect.runSync(readStanding(ROOT))?.places.map((p) => [p.repo, p.base]),
      [[path.resolve(repo), 'main']],
    );
    git(repo, 'switch', '-q', '-c', 'other');
    try {
      await settledOne(b, repo, 'succeeded');
    } finally {
      git(repo, 'switch', '-q', 'main');
    }
    const { tallies: after } = await onePass(b);
    assert.deepEqual(
      Effect.runSync(readStanding(ROOT))
        ?.places.map((p) => p.base)
        .sort(),
      ['main', 'other'],
    );
    assert.equal(after.kinds.place.spawned, before.kinds.place.spawned + 1, 'one process more, for the second base');
  },
);

row(
  STANDING,
  'a run waits on one whose standing is unread as on any other: the wait reads none of it, and it is filed once its parent is released',
  async () => {
    const { b, repo } = await theStore();
    const parent = await withImplementDone(b, repo);
    const child = await runPlaced(startRun({ brief: 'after it', repo, workflowDir: oneStep, after: [parent.id] }));
    git(repo, 'merge', '-q', '--no-ff', '-m', 'merge it', parent.steps.implement.branch!);
    const unread = standingUnread('the standing broke');
    const held = await runWith(b.e, tickRun({ workingSet: freshWorkingSet() }).pipe(Effect.provide(unread)));
    assert.equal(
      runRecord(ROOT, child.id).steps.implement.taskId ?? undefined,
      undefined,
      'nothing of it filed while its parent has not succeeded, its standing unread or not',
    );
    assert.deepEqual(held.runs.find((r) => r.run.id === child.id)?.waiting, [{ run: parent.id }]);
    const places = Effect.runSync(readStanding(ROOT))?.places ?? [];
    assert.ok(places.length > 0 && places.every((p) => 'unread' in p), JSON.stringify(places));
    await runWith(b.e, release(parent.id));
    await runWith(b.e, tickRun({ workingSet: freshWorkingSet() }));
    assert.ok(runRecord(ROOT, child.id).steps.implement.taskId, 'filed once its parent is released');
    assert.equal(
      runRecord(ROOT, child.id).baseRef,
      git(repo, 'rev-parse', 'main').trim(),
      'cut from the base as the pass read it, the merge on it',
    );
  },
);

row(
  STANDING,
  'a pass whose branches did not move writes no row of where they stand, and a pass touches no file of what it keeps',
  async () => {
    const { b } = await theStore();
    await onePass(b);
    const before = Effect.runSync(readStanding(ROOT));
    const db = new DatabaseSync(keyspaceFile(ROOT));
    const kept = [
      'standing.json',
      'tick-recent.json',
      'tick.json',
      '.tick.json',
      'tick-stats.json',
      '.tick-stats.json',
      'programs.json',
      'schedules',
    ];
    const names = [...kept, 'nemia/chat'].map((name) => path.join(ROOT, name));
    const touched: string[] = [];
    const spies = (
      ['readFileSync', 'writeFileSync', 'openSync', 'renameSync', 'existsSync', 'statSync', 'lstatSync', 'readdirSync'] as const
    ).map((name) => vi.spyOn(fs, name));
    try {
      db.exec("CREATE TRIGGER held BEFORE INSERT ON standing_places BEGIN SELECT RAISE(ABORT, 'a row was written'); END");
      await onePass(b);
      assert.ok((await runWith(b.e, tickRun({ workingSet: freshWorkingSet() }))).cost, 'and a pass that keeps what it cost');
      for (const spy of spies)
        for (const at of spy.mock.calls.flat()) if (typeof at === 'string' && names.some((name) => at.startsWith(name))) touched.push(at);
    } finally {
      for (const spy of spies) spy.mockRestore();
      db.exec('DROP TRIGGER IF EXISTS held');
      db.close();
    }
    const after = Effect.runSync(readStanding(ROOT));
    assert.deepEqual([touched, after?.places], [[], before?.places]);
    assert.ok((after?.at ?? '') > (before?.at ?? ''), 'and when they were read moved on');
  },
);

row(
  STANDING,
  "a pass reads nothing of Nemia's chat, and a beat of her keeper reads all of it in one query, however long it is",
  async () => {
    const { b } = await theStore();
    const spies = (['all', 'get', 'iterate'] as const).map((name) => vi.spyOn(StatementSync.prototype, name));
    const asked = async (work: () => Promise<unknown>) => {
      for (const spy of spies) spy.mockClear();
      await work();
      return spies.flatMap((spy) => spy.mock.contexts).filter((of) => /\bchat_(lines|reads)\b/.test((of as StatementSync).sourceSQL))
        .length;
    };
    const words = (from: number, to: number) =>
      Array.from({ length: to - from }, (_, i) => ({ id: `o${from + i}`, at: '2026-10-15T12:00:00.000Z', text: 'said' }));
    const marksOf = (outbox: ReturnType<typeof words>) => outbox.map(({ id, at }) => ({ id, said: at, attempt: 1 }));
    const beat = () => asked(() => runWith(b.e, keepOnce()));
    const seen: number[] = [];
    try {
      chatPlanted(ROOT, { outbox: words(0, 2), delivered: marksOf(words(0, 2)) });
      seen.push(await asked(() => onePass(b)), await beat());
      chatPlanted(ROOT, { outbox: words(2, 60), delivered: marksOf(words(2, 60)) });
      seen.push(await asked(() => onePass(b)), await beat());
    } finally {
      for (const spy of spies) spy.mockRestore();
      chatDropped(ROOT);
    }
    assert.deepEqual(seen, [0, 1, 0, 1]);
  },
);

row(
  STANDING,
  'a step that left its work uncommitted is handed off on the pass that finishes its run, and the tip that pass keeps is the hand-off',
  async () => {
    const { b, repo } = await theStore();
    const run = await runPlaced(startRun({ brief: 'left uncommitted', repo, workflowDir: oneStep }));
    await runWith(b.e, advanceRun(runRecord(ROOT, run.id)));
    const work = runRecord(ROOT, run.id).steps.implement;
    fs.writeFileSync(path.join(work.workspace!, 'left.ts'), 'export const left = 1;\n');
    b.settle(`${run.id}-implement`, 'succeeded', SIGNED);
    await runWith(b.e, tickRun({ workingSet: freshWorkingSet() }));
    const tip = git(repo, 'rev-parse', work.branch!).trim();
    assert.notEqual(tip, runRecord(ROOT, run.id).baseRef, 'the hand-off committed the work on its branch');
    assert.deepEqual(runRecord(ROOT, run.id).tips, { [work.branch!]: tip }, 'the tip kept is the one git has after the hand-off');
  },
);

row(
  STANDING,
  'REFUSED: a run filed on a pass whose standing read no head of its base keeps the base it was started on, its parent released',
  async () => {
    const { b, repo } = await theStore();
    const parent = await withImplementDone(b, repo);
    const child = await runPlaced(startRun({ brief: 'after it, no head', repo, workflowDir: oneStep, after: [parent.id] }));
    git(repo, 'merge', '-q', '--no-ff', '-m', 'merge it', parent.steps.implement.branch!);
    await runWith(b.e, release(parent.id));
    const headless = PlaceService.layer(
      placeOver(builtinGitPlace, {
        standing: (request) => {
          const read = builtinGitPlace.askNow('standing', request);
          if (!('answer' in read)) return read;
          const { main: _base, ...tips } = read.answer.tips;
          return { answer: { ...read.answer, tips } };
        },
      }),
    );
    await runWith(b.e, tickRun({ workingSet: freshWorkingSet() }).pipe(Effect.provide(headless)));
    assert.ok(runRecord(ROOT, child.id).steps.implement.taskId, 'filed: its parent was released');
    assert.notEqual(git(repo, 'rev-parse', 'main').trim(), child.baseRef, 'the base moved past where the child was started');
    assert.equal(
      runRecord(ROOT, child.id).baseRef,
      child.baseRef,
      'and the child keeps the base it was started on: the pass read no head of it',
    );
  },
);

describe(
  "a pass's standing, one for each repository, place and base branch, and what a pass does where it is unread or refused",
  told(STANDING),
);

test(
  'REFUSED at the shipped deadline: a standing whose git never answers is stopped at 15 s, and its repository reads unread on that pass',
  WAITED,
  async (t) => {
    const { b } = await theStore();
    const bin = scratch('wf-pass-reads-hung-');
    fs.writeFileSync(path.join(bin, 'git'), '#!/bin/sh\nexec sleep 600\n', { mode: 0o755 });
    const deaf = gitPlace({ env: { ...process.env, PATH: `${bin}${path.delimiter}${process.env.PATH ?? ''}` } });
    const hung = PlaceService.layer(placeSplit(builtinGitPlace, deaf, ['standing']));
    const clock = steeredClock();
    let ended = false;
    const pass = runWith(b.e, tickRun({ workingSet: freshWorkingSet() }).pipe(Effect.provide(hung), Effect.provide(clock.layer))).then(
      () => void (ended = true),
    );
    const drained = async () => {
      if (ended) return;
      await clock.adjust(1_000);
      return drained();
    };
    t.onTestFinished(drained);
    await until(t, () => clock.asked.length > 0, 'the standing is asked under its deadline', { bell: clock.bell });
    assert.deepEqual([...new Set(clock.asked)], [15_000], 'the deadline is the shipped fifteen seconds, for each repository');
    await clock.adjust(14_999);
    assert.deepEqual([clock.woken, ended], [[], false], 'a millisecond before the deadline, the pass still waits on its git');
    await clock.adjust(1);
    assert.ok(clock.woken.includes(15_000), 'at 15 s the deadline fires');
    await until(t, () => ended || clock.adjust(20).then(() => ended), 'the pass ends once its git is stopped', { everyMs: 5 });
    await pass;
    const places = Effect.runSync(readStanding(ROOT))?.places ?? [];
    assert.ok(places.length > 0, 'the pass read a repository');
    for (const p of places)
      assert.match('unread' in p ? p.unread : 'answered', /^the place was not heard: it gave no answer within 15 s, its deadline/);
  },
);

test("a pass where no branch moved asks no distance from a run's base: a kept memo lists base's alone, a restart each base once", async () => {
  const { b, repo } = await theStore();
  await settledOne(b, repo, 'succeeded');
  git(repo, 'commit', '-q', '--allow-empty', '-m', 'main moves on');
  await settledOne(b, repo, 'succeeded');
  await onePass(b);
  const planted = plantedGit(process.env);
  const was = process.env.PATH;
  process.env.PATH = planted.env.PATH;
  try {
    const columns = async (memo: ReturnType<typeof freshWorkingSet>) => {
      const before = planted.said().length;
      await runWith(b.e, tickRun({ workingSet: memo }));
      return columnsListed(planted.said().slice(before))
        .filter((n) => n > 0)
        .sort((a, b) => a - b);
    };
    const kept = freshWorkingSet();
    const cold = await columns(kept);
    const read = Effect.runSync(readStanding(ROOT))?.places;
    assert.ok(cold.length > 0 && cold.every((n) => n > 1), `base's column and one for each base of the runs: ${cold}`);
    assert.ok(Math.max(...cold) > 2, `the runs on main were cut at more than one base: ${cold}`);
    assert.deepEqual(
      await columns(kept),
      cold.map(() => 1),
      "nothing moved: base's column alone, for each standing",
    );
    assert.deepEqual(Effect.runSync(readStanding(ROOT))?.places, read, 'and the same reading');
    assert.deepEqual(await columns(freshWorkingSet()), cold, 'a restart asks each base once');
  } finally {
    process.env.PATH = was;
  }
});

const KEPT: Rows = [];
const QUIET: Env = { ...ENV, WF_VERIFY_REST: '0' };
const runQuiet = runOver(runEngine, gitPlaceLayer, QUIET);
const pruned = () => JSON.stringify({ at: new Date().toISOString(), worktrees: [] });

/** A failed run, and a run started `--after` it that stays queued: the parent is a finished run another waits on. */
const waitedOnFailed = async (b: ReturnType<typeof board>) => {
  const repo = aRepo();
  const parent = await settledOne(b, repo, 'failed');
  const child = await runPlaced(startRun({ brief: 'after the failed one', repo, workflowDir: oneStep, after: [parent.id] }));
  return { parent, child, task: `${parent.id}-implement` };
};

/** The landing read of `id` over a pass's parents that share `rest`, and the views of its task the board answered while it read. */
const releasedOver = async (b: ReturnType<typeof board>, rest: AtRest, id: string, task: string, verify = false, run = runQuiet) => {
  b.viewed.clear();
  const released = await run(b.e, releasedThrough(b.e, passParents(rest, verify))(id));
  return { released, viewed: b.viewed.get(task) ?? 0 };
};

row(KEPT, "passes over a queued run keep the finished parent's read, and read it again once the parent's stamp moves", async () => {
  const { b } = await theStore();
  const repo = aRepo();
  const parent = await settledOne(b, repo, 'succeeded');
  const going = await runPlaced(startRun({ brief: 'still going', repo, workflowDir: oneStep }));
  await runWith(b.e, advanceRun(runRecord(ROOT, going.id)));
  b.tasks.get(`${going.id}-implement`)!.phase = 'running';
  await runPlaced(startRun({ brief: 'after both', repo, workflowDir: oneStep, after: [parent.id, going.id] }));
  const ws = freshWorkingSet();
  const kept = async () => {
    await runQuiet(b.e, tickRun({ workingSet: ws }));
    return ws.rest.parents.get(parent.id)?.value;
  };
  const first = await kept();
  assert.ok(first !== undefined, 'the passes keep the parent a queued run waits on');
  assert.equal(await kept(), first, 'the next pass answers from what it kept, its stamp holding');
  assert.equal(await kept(), first, 'and the one after');
  plantMarker(ROOT, parent.id, 'pruned', pruned());
  const moved = await kept();
  assert.ok(moved !== undefined && moved !== first, 'its stamp moved: the next pass read it again');
});

row(KEPT, 'a parent whose run is still going is read on every pass, and never kept', async () => {
  const { b } = await theStore();
  const repo = aRepo();
  const run = await runPlaced(startRun({ brief: 'going', repo, workflowDir: oneStep }));
  await runWith(b.e, advanceRun(runRecord(ROOT, run.id)));
  b.tasks.get(`${run.id}-implement`)!.phase = 'running';
  const rest = freshAtRest();
  for (let pass = 0; pass < 2; pass++) await releasedOver(b, rest, run.id, `${run.id}-implement`);
  assert.equal(rest.parents.size, 0, 'a run not ended is read again');
});

row(KEPT, 'a pass keeps the parents it reads in the working set, and a parent nothing asks for any more is swept', async () => {
  const { b } = await theStore();
  const { parent, child } = await waitedOnFailed(b);
  const ws = freshWorkingSet();
  await runQuiet(b.e, tickRun({ workingSet: ws }));
  assert.ok(!ws.runs.has(parent.id), 'the parent has ended, and left the set');
  await runQuiet(b.e, tickRun({ workingSet: ws }));
  assert.ok(ws.rest.parents.has(parent.id), 'the pass kept the parent a run waits on');
  await runQuiet(b.e, cancelRun(child.id));
  await runQuiet(b.e, tickRun({ workingSet: ws }));
  await runQuiet(b.e, tickRun({ workingSet: ws }));
  assert.ok(!ws.rest.parents.has(parent.id), 'nothing asked for it since: it is swept');
});

row(KEPT, 'WF_VERIFY_REST: a parent kept and moved by the engine alone, with no write to its row, dies naming it', async () => {
  const { b } = await theStore();
  const { parent, task } = await waitedOnFailed(b);
  const rest = freshAtRest();
  await releasedOver(b, rest, parent.id, task, true, runWith);
  assert.ok(rest.parents.has(parent.id), 'the parent is kept');
  b.settle(task, 'succeeded', SIGNED);
  const refused = await releasedOver(b, rest, parent.id, task, true, runWith).then(
    () => undefined,
    (error: unknown) => String(error),
  );
  assert.ok(refused?.includes(parent.id), 'the read died, and names the parent');
});

describe('what a daemon keeps across passes of the runs at rest', told(KEPT));
