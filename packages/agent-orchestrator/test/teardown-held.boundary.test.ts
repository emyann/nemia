/**
 * What only git shows of a run's teardown (`teardownOnce`), on the shipped git place: a worktree that holds a change, is locked or is on no
 * branch is kept, its row saying why and what its work takes, said once in the log, and torn down once a person saw to it; a run whose
 * branch was deleted on the remote, and never merged, is torn down in its turn, its own branch kept; and a folder run's work folder is
 * kept while a process works in it.
 */
import { secretsStandIn } from './promised.ts';
import { runRecord, markerText } from '../testing.ts';
import { configGiven } from './config-given.ts';
import { test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync, spawn } from 'node:child_process';
import { once } from 'node:events';
import { Effect, Logger, References } from 'effect';
import { clockAt } from './steered.ts';
import { Engine, type Sighting } from 'agent-runtime';
import { asyncOps, asyncStore, plainEngine, type AsyncJournal, type AsyncRunner } from './promised.ts';
import { scratch } from 'test-kit/scratch';
import { runGiven } from './placed.ts';
import type { PlaceRequests, PlaceVerb } from '../src/place/place.ts';
import { storeConfigLayer } from '../src/config/root.store.ts';
import { startRun, runWith as runEngine, gitPlaceLayer, withProposalsPass } from '../src/runner.ts';
import { tickRun } from '../src/tick/tick.verb.ts';
import { PlaceService } from '../src/place/place.store.ts';
import { builtinGitPlace } from '../src/place/builtin.verb.ts';
import { RunDoor } from '../src/runs/runs.store.ts';
import { TEARDOWN_AGAIN } from '../src/teardown/teardown.ts';
import { teardownOnce } from '../src/teardown/teardown.verb.ts';
import type { Env } from '../src/config/config.store.ts';

const ROOT = scratch('wf-teardown-held-');

/** The moment this file began, which every later moment a sweep is given is counted from, and an hour. */
const STARTED = Date.now();
const HOUR = 3_600_000;
fs.mkdirSync(path.join(ROOT, 'runs'), { recursive: true });

const ENV: Env = {
  ...process.env,
  WF_ROOT: ROOT,
  WF_MAX_CONCURRENT: '50',
  WF_VERIFY_REST: '1',
  WF_MAX_RUNS: undefined,
  WF_KEEP_WORKTREES: undefined,
};
const runPlaced = runGiven(gitPlaceLayer, ENV);

type Pass = Awaited<ReturnType<typeof tick>>;

const git = (cwd: string, ...args: string[]) =>
  execFileSync('git', ['-c', 'user.email=t@t', '-c', 'user.name=t', ...args], {
    cwd,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  }).trim();

/** A repository with one commit on main. */
const aRepo = () => {
  const repo = fs.mkdtempSync(path.join(ROOT, 'repo-'));
  git(repo, 'init', '-q', '-b', 'main');
  fs.writeFileSync(path.join(repo, 'README.md'), 'readme\n');
  git(repo, 'add', '-A');
  git(repo, 'commit', '-q', '-m', 'base');
  return repo;
};

/** A workflow of one step, `work`. */
const WORK = fs.mkdtempSync(path.join(ROOT, 'wf-work-'));
fs.writeFileSync(path.join(WORK, 'WORKFLOW.md'), '---\ndescription: A test workflow.\n---\n');
fs.writeFileSync(path.join(WORK, 'work.md'), '---\nkind: step\nplace: git\nharness: codex\n---\nwork it\n');

/** A workflow of one step, `work`, that works in a folder. */
const FOLDER = fs.mkdtempSync(path.join(ROOT, 'wf-folder-'));
fs.writeFileSync(path.join(FOLDER, 'WORKFLOW.md'), '---\ndescription: A test workflow.\n---\n');
fs.writeFileSync(path.join(FOLDER, 'work.md'), '---\nkind: step\nplace: folder\nharness: codex\n---\nwork it\n');

const tasks = new Map<string, unknown[]>();
const starts = new Map<string, number>();
const journal: AsyncJournal = {
  async append(taskId, event) {
    tasks.set(taskId, [...(tasks.get(taskId) ?? []), event]);
    if (event.kind === 'starting') starts.set(`ae/${taskId}/${event.attempt}`, Date.parse(event.at));
  },
  async read(taskId) {
    return [...(tasks.get(taskId) ?? [])] as Awaited<ReturnType<AsyncJournal['read']>>;
  },
  async list() {
    return [...tasks.keys()].sort();
  },
  async feed() {
    return { entries: [], cursor: 0 };
  },
};

const sessions = new Map<string, Sighting>();
const runner: AsyncRunner = {
  async spawn(r) {
    sessions.set(r.name, { sessionId: `s-${sessions.size + 1}`, nativeId: `n-${sessions.size + 1}`, state: 'working', busy: true });
  },
  async observe() {
    return new Map(sessions);
  },
  async stop() {},
  async logs() {
    return '';
  },
};
const e = plainEngine(
  Engine.layer({
    secrets: secretsStandIn,
    root: fs.mkdtempSync(path.join(ROOT, 'engine-')),
    journal: asyncStore(journal),
    harnesses: { claude: asyncOps(runner), codex: asyncOps(runner), check: asyncOps(runner) },
    defaultHarness: 'claude',
  }),
);

/** Whether a session of the run `id` is at work. */
const atWork = (id: string) => [...sessions].some(([name, s]) => name.startsWith(`ae/${id}-`) && s.state === 'working');

/** Each session of the run `id` at work signs off, `done` unless told `blocked`. */
const sign = (id: string, outcome: 'done' | 'blocked' = 'done') => {
  for (const [name, s] of sessions) {
    if (!name.startsWith(`ae/${id}-`) || s.state !== 'working') continue;
    const payload = { outcome, summary: 'did it', artifacts: [], needs: outcome === 'done' ? null : 'a person' };
    sessions.set(name, { ...s, state: 'completed', busy: false, closeout: { payload, at: starts.get(name)! + 1 } });
  }
};

/** What the place was asked, verb by verb, and through which door: `ask`, off the loop, or `askNow`, which holds the process. */
type Asked = Array<{ verb: PlaceVerb; request: PlaceRequests[PlaceVerb]; door: 'ask' | 'askNow' }>;

/** The shipped git place, every question noted in `asked`, with its door, before it is answered. */
const counting = (asked: Asked) =>
  PlaceService.layer({
    declared: builtinGitPlace.declared,
    ask: (verb, request, options) => {
      asked.push({ verb, request, door: 'ask' });
      return builtinGitPlace.ask(verb, request, options);
    },
    askNow: (verb, request, options) => {
      asked.push({ verb, request, door: 'askNow' });
      return builtinGitPlace.askNow(verb, request, options);
    },
  });

const tick = () =>
  runEngine(e, withProposalsPass(tickRun({ repo: ROOT })).pipe(Effect.provide(gitPlaceLayer), Effect.provide(storeConfigLayer(ENV))));

/** Passes until `ok` holds of one, a dozen at most. */
async function ticked(ok: (pass: Pass) => boolean, what: string) {
  for (let k = 0; k < 12; k++) {
    const pass = await tick();
    if (ok(pass)) return pass;
  }
  return assert.fail(`twelve passes, and never: ${what}`);
}

const answerOf = (pass: Pass, id: string) => pass.runs.find((a) => a.run.id === id);

/**
 * One sweep of the store at `time`, after the passes that let each run at rest leave the working set, with what it logged and what it asked
 * of the place: refused here, for every test, when a question went through `askNow`.
 */
async function sweep(time: { now: number }) {
  await tick();
  await tick();
  const asked: Asked = [];
  const logged: string[] = [];
  const keeper = Logger.make(({ message }) => void logged.push((Array.isArray(message) ? message : [message]).join(' ')));
  const done = await runEngine(
    e,
    teardownOnce().pipe(
      Effect.provide(configGiven(ROOT, ENV)),
      Effect.provide(counting(asked)),
      Effect.provide(Logger.layer([keeper])),
      Effect.provideService(References.MinimumLogLevel, 'Info'),
      Effect.provide(clockAt(time)),
    ),
  );
  assert.deepEqual(
    asked.filter((a) => a.door === 'askNow').map((a) => a.verb),
    [],
    'a sweep asks its place nothing that holds the process: every question goes off the loop',
  );
  return { ...done, logged, asked, verbs: asked.map((a) => a.verb) };
}

const lane = (id: string, step = 'work') => runRecord(ROOT, id).steps[step].workspace!;
const whole = (id: string) => fs.existsSync(lane(id)) && markerText(ROOT, id, 'pruned') === undefined;
const gone = (id: string) => !fs.existsSync(path.join(ROOT, 'worktrees', id));

/** A run of `folder` started on `repo`, its `work` at work in its worktree. */
async function started(folder: string, repo = aRepo()) {
  const run = await runPlaced(startRun({ brief: 'do it', repo, workflowDir: folder }));
  return { id: run.id, repo };
}

/** `work` does its work on its branch — a file of the run's own — and signs off; passes until its session is over. */
async function worked(id: string, outcome: 'done' | 'blocked' = 'done') {
  await ticked(() => atWork(id), `${id}'s work at work`);
  const at = lane(id);
  fs.writeFileSync(path.join(at, `${id}.txt`), 'work\n');
  git(at, 'add', '-A');
  git(at, 'commit', '-q', '-m', `work of ${id}`);
  sign(id, outcome);
  return ticked((pass) => !atWork(id) && answerOf(pass, id)?.status !== 'running', `${id} past its work`);
}

/** A one-step run that succeeded, its branch merged into main by hand: finished, with no ending. */
async function merged(repo = aRepo()) {
  const run = await started(WORK, repo);
  await worked(run.id);
  git(repo, 'merge', '-q', '--no-ff', '-m', `merge ${run.id}`, runRecord(ROOT, run.id).steps.work.branch!);
  return run;
}

/** The run door's answer to `ask`, over the test's store. */
const asked = <A, E>(ask: (runs: (typeof RunDoor)['Service']['runs']) => Effect.Effect<A, E>) =>
  runEngine(e, Effect.flatMap(RunDoor, (door) => ask(door.runs)).pipe(Effect.provide(storeConfigLayer(ENV))));

/** What the last look found of each run of `ids`, by its row: where it stands and why. */
const found = async (ids: readonly string[]) => {
  const rows = new Map((await asked((runs) => runs.ended(ids))).map((row) => [row.id, row.found]));
  return ids.map((id) => `${rows.get(id)?.state} ${rows.get(id)?.reason}`);
};

test('REFUSED at shipped defaults: a landed run whose worktree holds a change, is locked, or is on no branch is kept and says so, said once; seen to, it goes', async () => {
  const repo = aRepo();
  const [dirty, locked, detached] = [await merged(repo), await merged(repo), await merged(repo)];
  fs.writeFileSync(path.join(lane(dirty.id), 'left.txt'), 'not committed\n');
  git(repo, 'worktree', 'lock', lane(locked.id));
  git(lane(detached.id), 'checkout', '-q', '--detach');
  fs.writeFileSync(path.join(lane(detached.id), 'more.txt'), 'on no branch\n');
  git(lane(detached.id), 'add', '-A');
  git(lane(detached.id), 'commit', '-q', '-m', 'on no branch');
  const ids = [dirty.id, locked.id, detached.id];
  const time = { now: STARTED + HOUR };
  const logged: string[] = [];
  for (let k = 0; k < 3; k++) {
    const done = await sweep(time);
    assert.deepEqual(done.freed, []);
    logged.push(...done.logged);
    time.now += TEARDOWN_AGAIN;
  }
  assert.deepEqual(ids.map(whole), [true, true, true]);
  assert.deepEqual(await found(ids), ['kept Unsaved', 'kept Locked', 'kept Unsaved']);
  assert.equal(logged.length, 3, `each said once: ${logged.join('\n')}`);
  const unsaved = await asked((runs) => runs.unsaved());
  assert.deepEqual([unsaved.runs, unsaved.bytes > 0], [2, true], 'what nemia doctor counts, a lock left out');

  fs.rmSync(path.join(lane(dirty.id), 'left.txt'));
  git(repo, 'worktree', 'unlock', lane(locked.id));
  assert.deepEqual(new Set((await sweep(time)).freed), new Set([dirty.id, locked.id]));
  assert.deepEqual([gone(dirty.id), gone(locked.id), whole(detached.id)], [true, true, true]);
});

test('a run whose branch was deleted on the remote, never merged, is torn down in its turn, its branch kept', async () => {
  const repo = aRepo();
  const remote = fs.mkdtempSync(path.join(ROOT, 'remote-'));
  git(remote, 'init', '-q', '--bare');
  git(repo, 'remote', 'add', 'origin', remote);
  const { id } = await started(WORK, repo);
  await worked(id);
  const branch = runRecord(ROOT, id).steps.work.branch!;
  git(repo, 'push', '-q', 'origin', branch);
  git(repo, 'push', '-q', 'origin', '--delete', branch);
  const day = 24 * 60 * 60 * 1000;
  await sweep({ now: STARTED + 2.9 * day });
  assert.deepEqual([await found([id]), whole(id)], [['waiting NotDue'], true]);
  assert.deepEqual([(await sweep({ now: STARTED + 3.1 * day })).freed, gone(id)], [[id], true]);
  assert.ok(git(repo, 'rev-parse', branch), 'its branch is in the repository of the server');
});

test('REFUSED: a work folder a process works in is kept and says in use, and goes once the process has ended', async (t) => {
  const { id } = await runPlaced(startRun({ brief: 'do it', workflowDir: FOLDER }));
  await ticked(() => atWork(id), `${id}'s work at work`);
  sign(id);
  await ticked((pass) => !atWork(id) && answerOf(pass, id)?.status !== 'running', `${id} past its work`);
  const { WF_RUN: _run, WF_STEP_FILES: _files, WF_ARTIFACTS: _artifacts, ...env } = process.env;
  const child = spawn(process.execPath, ['-e', "process.stdout.write('ready'); setInterval(() => {}, 1000);"], {
    cwd: lane(id),
    env,
    stdio: ['ignore', 'pipe', 'ignore'],
  });
  t.onTestFinished(() => void child.kill('SIGKILL'));
  await once(child.stdout, 'data');
  const time = { now: STARTED + 3.1 * 24 * HOUR };
  await sweep(time);
  assert.deepEqual([await found([id]), fs.existsSync(lane(id))], [['kept InUse'], true]);
  const exited = once(child, 'exit');
  child.kill('SIGKILL');
  await exited;
  time.now += TEARDOWN_AGAIN;
  await sweep(time);
  assert.equal(fs.existsSync(lane(id)), false);
});
