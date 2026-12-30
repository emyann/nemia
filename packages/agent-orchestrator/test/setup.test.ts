/**
 * A run's setup (`src/setup/`): a torn-down run a person asks something of has its worktree made again at the same path from its branch and
 * goes on, each of the four verbs that ask; a run whose worktree cannot be made waits with its reason and starts by itself once it can;
 * and a pass that dies in the middle of a setup leaves the next one, which holds nothing in memory, to finish it. On the test place and
 * the engine's stand-in, with the date moved by hand past the wait between two attempts. What a duty's state is of what is found is proved
 * (`contracts/run-setup.contract.ts`), and what a place does when it is asked (`contracts/worktree-make.contract.ts`): here is the wiring.
 */
import { afterEach, describe, test, vi } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { Effect } from 'effect';
import { scratch } from 'test-kit/scratch';
import { askNames, plantAsk, plantMarker, rewriteRun, runRecord, runsNow } from '../testing.ts';
import type { Place } from '../src/place/place.store.ts';
import { PlaceService } from '../src/place/place.store.ts';
import { RunDoor } from '../src/runs/runs.store.ts';
import { acceptRun, advanceRun, approveRun, mergeRun, prune, retryRun, roundRun, runWith as runEngine, startRun } from '../src/runner.ts';
import { engineOf } from '../src/runtime-client.ts';
import { runObject } from '../src/object/run.verb.ts';
import { StoreRoot } from '../src/config/root.store.ts';
import type { Env } from '../src/config/config.store.ts';
import type { RunsListed } from '../src/list/list.ts';
import { names, refusedFor } from './assessed.ts';
import { placeOver } from './place-over.ts';
import { staged } from './story.ts';
import { listedRow, stepRow, told } from './typed.ts';

const ROOT = scratch('wf-setup-');
const ENV: Env = { ...process.env, WF_ROOT: ROOT, WF_VERIFY_REST: '1', WF_MAX_CONCURRENT: undefined, WF_MAX_RUNS: undefined };
const stage = staged({ runWith: runEngine, main: told, engineOf, env: ENV });
const world = () => stage.place().world;
const SIGNED = { outcome: 'done', summary: 'did it', artifacts: [], needs: null };

/** A repository of the stage's place holding `files` on main. */
const aRepo = (files: Record<string, string> = { 'README.md': 'readme\n' }) => {
  const repo = fs.mkdtempSync(path.join(ROOT, 'repo-'));
  world().repository(repo, files);
  return repo;
};

/** A workflow of `files`, each by its name and its text. */
const folder = (files: Record<string, string>) => {
  const dir = fs.mkdtempSync(path.join(ROOT, 'workflow-'));
  fs.writeFileSync(path.join(dir, 'WORKFLOW.md'), '---\ndescription: A test workflow.\n---\n');
  for (const [name, text] of Object.entries(files)) fs.writeFileSync(path.join(dir, name), text);
  return dir;
};
const ONE = { 'implement.md': '---\nkind: step\nplace: git\n---\nimplement it\n' };
const GATED = { 'implement.md': '---\nkind: step\nplace: git\ngate: true\n---\nimplement it\n' };
const REVIEW = '---\nkind: step\nafter: implement\nplace: git\n---\nreview it\n';
const LOOP = {
  ...ONE,
  'review.md': '---\nkind: step\nafter: implement\nplace: git\noutput: review.schema.json\nloop: implement\nrounds: 1\n---\nreview it\n',
  'review.schema.json': JSON.stringify({
    type: 'object',
    properties: { again: { type: 'boolean' } },
    required: ['again'],
    additionalProperties: false,
  }),
};

/** A pass over run `id`, by the stage's place or by `place`. */
const pass = (id: string, place?: Place) => {
  const advanced = advanceRun(runRecord(ROOT, id));
  return stage.runWith(stage.board().e, place ? advanced.pipe(Effect.provide(PlaceService.layer(place))) : advanced);
};

/** A run of `files` started on `repo`. */
const started = (files: Record<string, string>, repo = aRepo()) =>
  stage.runPlaced(startRun({ brief: 'add a flag', repo, workflowDir: folder(files) }));

/** `implement` of a run of `files` filed, a commit of its own on its branch, ended `phase` and read by a pass. */
const worked = async (files: Record<string, string>, phase: 'succeeded' | 'failed' = 'succeeded') => {
  const repo = aRepo();
  const run = await started(files, repo);
  await pass(run.id);
  const { workspace, branch } = runRecord(ROOT, run.id).steps.implement;
  assert.ok(workspace && branch, 'implement has a worktree on a branch');
  fs.writeFileSync(path.join(workspace, 'fix.ts'), 'export const fixed = true;\n');
  const tip = world().commit(workspace, 'add fix.ts');
  stage.board().settle(run.id + '-implement', phase, phase === 'succeeded' ? SIGNED : undefined);
  await pass(run.id);
  return { id: run.id, repo, workspace, branch, tip };
};

/** Run `id` torn down: its worktrees removed as `nemia prune` removes them, its files too with `artifacts`. */
const tornDown = async (id: string, artifacts = false) => {
  const done = await stage.runWith(stage.board().e, prune(id, { yes: true, unmerged: true, artifacts }));
  assert.equal(done.kind, 'pruned', done.refusal);
};

/** The object of run `id`, as it is served. */
const objectOf = async (id: string) => {
  const object = await stage.runWith(
    stage.board().e,
    Effect.provideService(runObject(runRecord(ROOT, id), { memo: { said: new Map() } }), StoreRoot, ROOT),
  );
  assert.ok('status' in object, JSON.stringify(object));
  return object;
};

/** What the served object of run `id` says of its setup. */
const setupServed = async (id: string) => (await objectOf(id)).status.setup;

/** The served setup of run `id`, each duty by its name. */
const dutiesOf = async (id: string) => {
  const setup = await setupServed(id);
  return Object.fromEntries(setup.map((duty) => [duty.name, duty]));
};

/** The row of `step` in what `nemia get runs` answers of run `id`. */
const rowOf = async (id: string, step: string) => stepRow(listedRow((await stage.main(['ls', id])) as RunsListed, id), step);

/** The stage's place, whose `make` is refused in `words`. */
const refusing = (words: string) => placeOver(stage.place().place, { make: () => ({ refused: words }) });

/** The date moved `ms` on from now, by hand: no wait. */
const later = (ms: number) => {
  const now = Date.now();
  const at = now + ms;
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(at);
};
afterEach(() => void vi.useRealTimers());

/** The longest wait between two attempts, and a second. */
const PAST_THE_WAIT = 5 * 60_000 + 1000;

test('a retry of a torn-down run brings its worktree back at the same path, on its branch with its commits, and goes on there', async () => {
  const { id, repo, workspace, branch, tip } = await worked(ONE, 'failed');
  await tornDown(id);
  assert.ok(!fs.existsSync(workspace), 'its worktree is gone');
  assert.equal((await dutiesOf(id)).worktree?.reason, 'Removed');

  await stage.runWith(stage.board().e, retryRun(id, 'implement', { mode: 'continue' }));
  assert.equal(runRecord(ROOT, id).pruned, undefined, 'the mark is taken back');
  await pass(id);

  assert.equal(fs.readFileSync(path.join(workspace, 'fix.ts'), 'utf8'), 'export const fixed = true;\n');
  assert.equal(world().tip(repo, branch), tip, 'no commit of the branch is lost');
  assert.ok(stage.board().filings.includes(id + '-implement-try2'), stage.board().filings.join(', '));
  assert.equal(stage.board().tasks.get(id + '-implement-try2')?.spec.cwd, workspace);
  assert.deepEqual([(await dutiesOf(id)).worktree?.state, (await dutiesOf(id)).worktree?.reason], ['done', null]);
});

test('a run whose worktree cannot be made waits with its reason, asks nobody, takes no place, and starts by itself once it can', async () => {
  const { id } = await started(ONE);
  const held = await pass(id, refusing('the disk is full'));
  assert.deepEqual([held.filed, held.status, held.inFlight], [[], 'running', false]);
  assert.ok(held.wakeAt !== undefined && held.wakeAt > Date.now() - 1000, 'the next attempt is due at a moment of its own');
  const row = await rowOf(id, 'implement');
  assert.deepEqual([row.reason, 'on' in row && row.on], ['Waiting', 'setup']);
  names(row.message, 'the disk is full');
  const { worktree } = await dutiesOf(id);
  assert.deepEqual([worktree?.required, worktree?.state, worktree?.reason], [true, 'failed', 'MakeFailed']);
  names(worktree?.message, 'the disk is full');

  const asked: string[] = [];
  const counting = placeOver(stage.place().place, {
    make: ({ at }) => {
      asked.push(at);
      return { refused: 'the disk is still full' };
    },
  });
  await pass(id, counting);
  assert.deepEqual(asked, [], 'not asked again before its moment');

  later(PAST_THE_WAIT);
  assert.deepEqual((await pass(id)).filed, ['implement'], 'filed with no ask');
  assert.deepEqual([(await dutiesOf(id)).worktree?.state, runRecord(ROOT, id).setup], ['done', undefined]);
});

test('a pass that dies between the ask and the worktree leaves the next one to finish the setup', async () => {
  const { id, workspace } = await worked(ONE, 'failed');
  await tornDown(id);
  await stage.runWith(stage.board().e, retryRun(id, 'implement', { mode: 'continue' }));
  const dying = placeOver(stage.place().place, {
    make: () => {
      throw new Error('the daemon stopped here');
    },
  });
  await assert.rejects(pass(id, dying));
  assert.ok(!fs.existsSync(workspace));

  assert.deepEqual((await pass(id)).tried, ['implement']);
  assert.ok(fs.existsSync(path.join(workspace, 'fix.ts')));
});

/** A repository whose lockfile parts from its checkout's, so each worktree cut from it is due an install of its own. */
const parting = () => {
  const repo = aRepo({ 'README.md': 'readme\n', 'package-lock.json': '{ this is no lockfile' });
  fs.writeFileSync(path.join(repo, 'package-lock.json'), '{}');
  return repo;
};

/** The installs the board was asked to file, in order. */
const installsFiled = () => stage.board().filings.filter((id) => id.includes('-install.'));

/** The one install filed last. */
const lastInstall = () => {
  const id = installsFiled().at(-1);
  assert.ok(id, `an install was filed: ${stage.board().filings.join(', ')}`);
  return id;
};

test('a step whose worktree is due an install waits for it, walled with no sign-in, and is filed once it ends', async () => {
  const { id } = await started(ONE, parting());
  const held = await pass(id);
  assert.deepEqual([held.filed, held.status], [[], 'running']);
  assert.ok(held.wakeAt !== undefined, 'the pass comes again by itself');
  const install = lastInstall();
  const spec = stage.board().tasks.get(install)?.spec;
  assert.deepEqual([spec?.harness, spec?.cwd], ['check', path.join(ROOT, 'worktrees', id, 'run')]);
  const { config } = spec ?? {};
  assert.deepEqual(config && 'command' in config && config.command, ['npm', 'ci', '--no-audit', '--no-fund']);
  assert.ok(config && !('secretEnv' in config), 'it is given no token');
  const { dependencies } = await dutiesOf(id);
  assert.equal(dependencies?.state, 'pending');
  names(dependencies?.message, install);

  assert.deepEqual((await pass(id)).filed, [], 'nor by a later pass while it is at work');
  assert.deepEqual(installsFiled(), [install], 'and no second one is filed');

  const { cwd } = spec ?? {};
  assert.ok(cwd);
  fs.mkdirSync(path.join(cwd, 'node_modules'));
  stage.board().end(install, 'succeeded', { exitCode: 0 });
  assert.deepEqual((await pass(id)).filed, ['implement']);
  assert.equal((await dutiesOf(id)).dependencies?.state, 'done');
});

/** The install filed last held for memory, as the engine says it of a task its pass left queued. */
const heldForMemory = () => {
  const install = lastInstall();
  stage.board().plantWait(install, { for: 'memory', needBytes: 1.25 * 2 ** 30, roomBytes: 2 ** 29 });
  return install;
};

/** Why each step of run `id` waits to start, as its object is served, by the step's name. */
const queuedIn = async (id: string) => {
  const object = await objectOf(id);
  return Object.fromEntries(object.status.steps.map((step) => [step.name, step.queuedFor]));
};

test('a step whose install waits for memory says so, and says it no more once the install runs or the run is cancelled', async () => {
  const { id } = await started({ ...ONE, 'review.md': REVIEW }, parting());
  await pass(id);
  const install = heldForMemory();
  const wait = { for: 'memory', needBytes: 1.25 * 2 ** 30, roomBytes: 2 ** 29, keptBytes: null };
  for (const when of ['on the pass that filed it', 'and on a later one']) {
    assert.deepEqual(await queuedIn(id), { implement: { task: 'install', wait }, review: null }, when);
    const row = await rowOf(id, 'implement');
    names(row.note, 'install', 'memory', '1.3Gi', '512Mi');
    assert.deepEqual([row.reason, 'on' in row ? row.on : null], ['Waiting', null], 'the board draws it queued');
    await pass(id);
  }
  stage.board().settle(install, 'working');
  assert.equal((await queuedIn(id)).implement, null, 'its install at work waits for no room');

  const other = await started(ONE, parting());
  await pass(other.id);
  heldForMemory();
  await stage.main(['cancel', other.id]);
  assert.equal((await queuedIn(other.id)).implement, null, 'nothing more of a cancelled run is filed');
});

test('a try whose worktree is due an install says what the install waits for', async () => {
  const { id, workspace } = await worked(ONE, 'failed');
  fs.writeFileSync(path.join(workspace, 'package-lock.json'), '{ this is no lockfile');
  await stage.runWith(stage.board().e, retryRun(id, 'implement', { mode: 'fresh' }));
  await pass(id);
  heldForMemory();
  assert.equal((await queuedIn(id)).implement?.task, 'install');
});

test('a pass that dies between filing an install and writing the run down leaves the next one to adopt it', async () => {
  const { id } = await started(ONE, parting());
  const before = runRecord(ROOT, id);
  await pass(id);
  const install = lastInstall();
  rewriteRun(ROOT, { ...runRecord(ROOT, id), installs: before.installs });
  assert.deepEqual((await pass(id)).filed, []);
  assert.deepEqual(installsFiled(), [install]);
  assert.equal(Object.values(runRecord(ROOT, id).installs ?? {})[0]?.task, install);
});

test('a cancelled run has its install stopped', async () => {
  const { id } = await started(ONE, parting());
  await pass(id);
  const install = lastInstall();
  stage.board().settle(install, 'working');
  await stage.main(['cancel', id]);
  await pass(id);
  assert.equal(stage.board().tasks.get(install)?.stopRequested, true);
});

test('a failed install of the dependencies holds nothing: it is told once, the step is filed, and the duty says what failed', async () => {
  const { id } = await started(ONE, parting());
  await pass(id);
  stage.board().end(lastInstall(), 'failed', { exitCode: 1, printed: { stderr: 'npm error the lockfile does not read\n' } });
  assert.deepEqual((await pass(id)).filed, ['implement']);
  const { worktree, dependencies } = await dutiesOf(id);
  assert.equal(worktree?.state, 'done');
  assert.deepEqual([dependencies?.required, dependencies?.state, dependencies?.reason], [false, 'failed', 'MakeFailed']);
  names(dependencies?.message, 'the lockfile does not read');
  await pass(id);
  assert.equal(installsFiled().length, 1, 'and none is filed again while nothing is due in the worktree');
});

test('an install that failed for one step is cleared once another step finds the worktree they share good', async () => {
  const { id } = await started({ ...ONE, 'review.md': REVIEW }, parting());
  await pass(id);
  stage.board().end(lastInstall(), 'failed', { exitCode: 1 });
  await pass(id);
  assert.equal((await dutiesOf(id)).dependencies?.state, 'failed');
  const { workspace } = runRecord(ROOT, id).steps.implement;
  assert.ok(workspace);
  fs.mkdirSync(path.join(workspace, 'node_modules'));
  fs.writeFileSync(path.join(workspace, 'node_modules', '.package-lock.json'), '{}');
  fs.writeFileSync(path.join(workspace, 'package-lock.json'), '{}');
  stage.board().settle(id + '-implement', 'succeeded', SIGNED);
  await pass(id);
  assert.equal(runRecord(ROOT, id).steps.review?.workspace, workspace, 'the second step works in the same worktree');
  assert.deepEqual([(await dutiesOf(id)).dependencies?.state, runRecord(ROOT, id).setup], ['done', undefined]);
});

test('a worktree that could not be made again for one step is cleared once another step has it made', async () => {
  const { id, workspace } = await worked({ ...ONE, 'review.md': REVIEW }, 'failed');
  await tornDown(id);
  const failed = { reason: 'MakeFailed' as const, message: 'the disk is full', at: new Date().toISOString(), count: 1, workspace };
  rewriteRun(ROOT, { ...runRecord(ROOT, id), setup: { worktree: { review: failed } } });
  await stage.runWith(stage.board().e, retryRun(id, 'implement', { mode: 'continue' }));
  assert.equal((await dutiesOf(id)).worktree?.state, 'failed');
  await pass(id);
  assert.ok(fs.existsSync(workspace));
  assert.deepEqual([(await dutiesOf(id)).worktree?.state, runRecord(ROOT, id).setup], ['done', undefined]);
});

test('a run whose steps have a worktree each says one was removed while the other stands', async () => {
  const { id } = await started({ ...ONE, 'docs.md': '---\nkind: step\nplace: git\n---\nwrite the docs\n' });
  await pass(id);
  const { implement, docs } = runRecord(ROOT, id).steps;
  assert.ok(implement?.workspace && docs?.workspace && implement.workspace !== docs.workspace);
  assert.equal((await dutiesOf(id)).worktree?.state, 'done');
  fs.rmSync(docs.workspace, { recursive: true });
  assert.deepEqual([(await dutiesOf(id)).worktree?.state, (await dutiesOf(id)).worktree?.reason], ['pending', 'Removed']);
});

test('a run called off and torn down is told to start a new run, and offered no ask it would refuse', async () => {
  const { id } = await worked(ONE, 'failed');
  await tornDown(id);
  plantMarker(ROOT, id, 'cancelled', new Date().toISOString());
  const { worktree } = await dutiesOf(id);
  names(worktree?.message, 'cancelled', 'nemia start');
  assert.doesNotMatch(worktree?.message ?? '', /retry/);
});

/** What `worked` made, its worktree removed through the place and the run marked pruned, as a prune leaves both. */
const prunedByHand = (made: Awaited<ReturnType<typeof worked>>) => {
  const removed = stage.place().place.askNow('remove', { repo: made.repo, workspaces: [made.workspace], branches: [] });
  assert.ok('answer' in removed && removed.answer.removed.length === 1, JSON.stringify(removed));
  const worktrees = [{ path: made.workspace, bytes: 1 }];
  plantMarker(ROOT, made.id, 'pruned', JSON.stringify({ at: new Date().toISOString(), worktrees }));
  return made;
};

/** `implement` of a run of `files` succeeded, then the run pruned (`prunedByHand`). */
const prunedMidway = async (files: Record<string, string>) => prunedByHand(await worked(files));

test('REFUSED: an ask that is not written leaves the run pruned', async () => {
  const { id } = await prunedMidway({ ...GATED, 'review.md': REVIEW });
  plantAsk(ROOT, id, 'approve-implement-1', 'yes please');
  await assert.rejects(stage.runWith(stage.board().e, approveRun(id, 'implement')), refusedFor('Conflict', 'NotWaiting'));
  assert.ok(runRecord(ROOT, id).pruned, 'the mark goes with the ask, or not at all');
});

describe('each other ask on a torn-down run brings its worktree back and goes on', () => {
  test('an approval', async () => {
    const { id, workspace } = await prunedMidway({ ...GATED, 'review.md': REVIEW });
    await stage.runWith(stage.board().e, approveRun(id, 'implement'));
    assert.deepEqual((await pass(id)).filed, ['review']);
    assert.ok(fs.existsSync(path.join(workspace, 'fix.ts')), 'the step after it inherits the worktree made again');
  });

  test('a round', async () => {
    const { id, workspace } = await worked(LOOP);
    stage.board().settle(id + '-review', 'succeeded', { ...SIGNED, again: true });
    await pass(id);
    await tornDown(id);
    await stage.runWith(stage.board().e, roundRun(id, 'review'));
    assert.deepEqual((await pass(id)).looped, ['review']);
    assert.ok(fs.existsSync(path.join(workspace, 'fix.ts')));
  });

  test('a merge', async () => {
    const { id, repo, workspace } = await worked(LOOP);
    stage.board().settle(id + '-review', 'succeeded', { ...SIGNED, again: false });
    await pass(id);
    await tornDown(id);
    world().branch(repo, 'main', { 'fix.ts': 'export const fixed = false;\n' });
    await stage.runWith(stage.board().e, mergeRun(id));
    assert.deepEqual((await pass(id)).looped, ['review']);
    assert.ok(fs.existsSync(path.join(workspace, 'fix.ts')));
  });
});

describe('REFUSED as raced: an ask of a run pruned between its read and its write is not written, and asked again it is taken', () => {
  type Made = Awaited<ReturnType<typeof worked>>;
  const looped = async (again: boolean) => {
    const made = await worked(LOOP);
    stage.board().settle(made.id + '-review', 'succeeded', { ...SIGNED, again });
    await pass(made.id);
    return made;
  };

  const raced = async <A, E>(made: Made, verb: () => Effect.Effect<A, E, Effect.Services<Parameters<typeof stage.runWith>[1]>>) => {
    const { id } = made;
    const between = Effect.gen(function* () {
      const real = yield* RunDoor;
      const write = (...args: Parameters<typeof real.asks.write>) =>
        Effect.andThen(
          Effect.sync(() => prunedByHand(made)),
          real.asks.write(...args),
        );
      return yield* verb().pipe(Effect.provideService(RunDoor, { ...real, asks: { ...real.asks, write } }));
    });
    const before = askNames(ROOT, id);
    await assert.rejects(stage.runWith(stage.board().e, between), refusedFor('Conflict', 'Raced', { kind: 'Run', name: id }));
    assert.deepEqual(askNames(ROOT, id), before, 'no ask is left under the mark');
    assert.ok(runRecord(ROOT, id).pruned, 'and the mark stands');
    await stage.runWith(stage.board().e, verb());
    assert.equal(runRecord(ROOT, id).pruned, undefined, 'asked again, the ask takes the mark back');
    return pass(id);
  };

  test('a retry', async () => {
    const made = await worked(ONE, 'failed');
    assert.deepEqual((await raced(made, () => retryRun(made.id, 'implement', { mode: 'continue' }))).tried, ['implement']);
  });

  test('an approval', async () => {
    const made = await worked({ ...GATED, 'review.md': REVIEW });
    assert.deepEqual((await raced(made, () => approveRun(made.id, 'implement'))).filed, ['review']);
  });

  test('a round', async () => {
    const made = await looped(true);
    assert.deepEqual((await raced(made, () => roundRun(made.id, 'review'))).looped, ['review']);
  });

  test('an acceptance', async () => {
    const made = await looped(true);
    await raced(made, () => acceptRun(made.id, 'review', 'as it stands'));
  });

  test('a merge', async () => {
    const made = await looped(false);
    world().branch(made.repo, 'main', { 'fix.ts': 'export const fixed = false;\n' });
    assert.deepEqual((await raced(made, () => mergeRun(made.id))).looped, ['review']);
  });
});

test('a torn-down run whose branch is gone says so and files nothing, and goes on by itself once the branch is back', async () => {
  const { id, repo, workspace, branch, tip } = await worked(ONE, 'failed');
  await tornDown(id);
  const { place } = stage.place();
  const removed = place.askNow('remove', { repo, workspaces: [], branches: [branch] });
  assert.ok('answer' in removed && removed.answer.deleted.includes(branch), JSON.stringify(removed));

  await stage.runWith(stage.board().e, retryRun(id, 'implement', { mode: 'continue' }));
  assert.deepEqual((await pass(id)).tried, []);
  const { worktree } = await dutiesOf(id);
  assert.deepEqual([worktree?.state, worktree?.reason], ['failed', 'SourceGone']);
  names(worktree?.message, branch, 'nemia start');

  world().branch(repo, branch, { 'fix.ts': 'export const fixed = true;\n' });
  later(PAST_THE_WAIT);
  assert.deepEqual((await pass(id)).tried, ['implement'], 'the branch put back after ' + tip + ' was lost');
  assert.ok(fs.existsSync(path.join(workspace, 'fix.ts')));
});

test('REFUSED: a run whose files went with its worktrees takes no ask, and its setup says to start a new run', async () => {
  const { id } = await worked(ONE, 'failed');
  fs.mkdirSync(path.join(ROOT, 'runs', id, 'artifacts', 'implement'), { recursive: true });
  await tornDown(id, true);
  await assert.rejects(
    stage.runWith(stage.board().e, retryRun(id, 'implement', { mode: 'continue' })),
    refusedFor('Conflict', 'RunPruned', { kind: 'Run', name: id }),
  );
  names((await dutiesOf(id)).worktree?.message, 'nemia start');
});

test('a run pruned with a step still to file stays pruned: no pass brings a worktree back that nobody asked for', async () => {
  const repo = aRepo();
  const { id } = await started({ ...ONE, 'review.md': REVIEW }, repo);
  await pass(id);
  const { workspace } = runRecord(ROOT, id).steps.implement;
  assert.ok(workspace);
  stage.board().settle(id + '-implement', 'succeeded', SIGNED);
  const removed = stage.place().place.askNow('remove', { repo, workspaces: [workspace], branches: [] });
  assert.ok('answer' in removed && removed.answer.removed.length === 1, JSON.stringify(removed));
  plantMarker(ROOT, id, 'pruned', JSON.stringify({ at: new Date().toISOString(), worktrees: [{ path: workspace, bytes: 1 }] }));
  for (let turn = 0; turn < 2; turn++) {
    const { filed, tried } = await pass(id);
    assert.deepEqual([filed, tried], [[], []]);
  }
  assert.ok(runRecord(ROOT, id).pruned && !fs.existsSync(workspace));
  runsNow(ROOT).runs.prune(id, undefined);
  assert.deepEqual((await pass(id)).filed, ['review'], 'the mark alone held the ready step');
});

test('a run in a folder has the phase with nothing in it, and files as it did', async () => {
  const run = await stage.runPlaced(
    startRun({ brief: 'write it', workflowDir: folder({ 'write.md': '---\nkind: step\nplace: folder\n---\nwrite it\n' }) }),
  );
  assert.deepEqual((await pass(run.id)).filed, ['write']);
  assert.deepEqual(await setupServed(run.id), []);
});
