/**
 * `nemia delete runs`, told as a person's stories on `story(t)` and the stage (`staged`): a run that landed, freed by the
 * daemon's sweep, its files
 * pruned and then forgotten whole — its tasks on the engine, its record and every file under its id — its branches as asked, and a second
 * `nemia delete runs` that finds no such run; runs `nemia delete runs` refuses, each by name and with its fix, exit 2, then
 * forgets once what held each is
 * gone; and an engine that does not forget at once — a task not settled, a refusal whole or of one task — whose marker the passes finish
 * or warn of. What `nemia delete runs` refuses before anything is read is a table.
 *
 * What `forgetRefusal`, `notForgottenLine` and their neighbours decide is pure, in `src/forget/forget.test.ts`. A pass that read a run
 * before `nemia delete runs` forgot it stays focused in `store.test.ts` (the races there); what the runtime itself counts of
 * what it forgot, and
 * its own words for a harness it lacks, in `forget-runtime.boundary.test.ts`; a worktree held on git in `rm-held`, `rm-signal` and
 * `rm-walk`.
 *
 * The engine's stand-in moves no task by itself: a story settles each one, and a whole-store pass is given an engine pass that reports
 * nothing (`QUIET`) and a `close` that holds a task as it signed, since a stand-in keeps neither. The test's store is its own, at
 * `ROOT`, given as `ENV`, whose `WF_DEFAULT_FACTORY_STARTS` starts runs in repositories no factory holds.

 */
import {
  askNames,
  askText,
  dropRun,
  forgettingText,
  listRuns,
  markCancelled,
  markerText,
  plantAsk,
  plantRun,
  runRecord,
  runsNow,
  runText,
} from '../testing.ts';
import { beforeAll, describe, test, vi } from 'vitest';
import { teardowns } from 'test-kit/checkpoints';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { Effect } from 'effect';
import { ForgetRefused } from 'agent-runtime';
import type { Engine } from '../src/runtime-client.ts';
import type { Run } from '../src/run.ts';
import type { ForgetHow } from '../src/forget/forget.ts';
import { scratch } from 'test-kit/scratch';
import { staged, story, type Board } from './story.ts';
import { leftInCheckout } from './in-place.ts';
import { names, refusedFor } from './assessed.ts';
import { UnloadedFolder } from '../src/steps/steps.ts';
import { UnreadableRecord } from '../src/record/record.store.ts';
import { placeOver, unreadBy } from './place-over.ts';
import { advanceRun, cancelRun, forgetRun, prune, retryRun, runsForgetting, startRun, runWith } from '../src/runner.ts';
import { stepsNow } from './steps-now.ts';

import { execTaskId } from '../src/exec/exec.ts';
import { installTaskId } from '../src/workspace/install.ts';
import { runTasks } from '../src/record/record.ts';
import { LINE_NAME } from '../src/run.ts';
import { tickRun } from '../src/tick/tick.verb.ts';
import { teardownOnce } from '../src/teardown/teardown.verb.ts';
import { PlaceService } from '../src/place/place.store.ts';
import { Invalid } from '../src/refusal/refusal.ts';
import { EngineService, engineOf } from '../src/runtime-client.ts';
import { main } from '../src/cli/main.ts';
import type { Env } from '../src/config/config.store.ts';
import { typed as onHandler } from './typed.ts';
import { forgetTyped, type Typed } from './forgetting.ts';
import { runNamed, runPartNamed } from '../src/runs/run-names.ts';
import { runsDir, runCache } from '../src/store-files/paths.store.ts';
import { COMMAND_WORDS } from 'objects';
import type { Place } from '../src/runner.ts';

const ROOT = scratch('wf-forget-');
fs.mkdirSync(path.join(ROOT, 'runs'), { recursive: true });
const ENV: Env = {
  ...process.env,
  WF_ROOT: ROOT,
  WF_VERIFY_REST: '1',
  WF_DEFAULT_FACTORY_STARTS: '1',
  WF_MAX_CONCURRENT: undefined,
  WF_MAX_RUNS: undefined,
  WF_KEEP_WORKTREES: undefined,
};
/** A run's steps read now, at this test's store. */
const stepsOf = (run: Parameters<typeof stepsNow>[0]) => stepsNow(run, ROOT);
const files = runsNow(ROOT);
/**
 * A command line as a person types it: a verb the client holds (`objects`' `COMMAND_WORDS`) run on its entry's handler (`typed`), as the
 * api runs it; any other through this CLI's `main`.
 */
const typedOrMain = (argv: string[], e?: Engine, _demand?: unknown, place?: Place, env?: Env) =>
  (COMMAND_WORDS.some((w) => w.name === argv[0] || w.name.startsWith(`${argv[0]} `))
    ? onHandler(argv, e, undefined, place, env)
    : main(argv, e, undefined, place, env)) satisfies Promise<unknown>;
const stage = staged({ runWith, main: typedOrMain, engineOf, env: ENV });
const world = () => stage.place().world;

const SIGNED = { outcome: 'done', summary: 'did it', artifacts: [], needs: null };
const BLOCKED = { outcome: 'blocked', summary: 'two flags could be meant', artifacts: [], needs: 'which flag: --dry-run or --force?' };

/** What the engine's own pass answers here: nothing admitted, nothing started, no view — every task is read off the stand-in. */
const QUIET = { tasks: 0, actions: [], running: {}, views: [] };

/** What a test makes the engine's `forget` refuse, while set: every call whole, in `whole`'s words, or one task by name. */
const refusing: { whole?: string; task?: { taskId: string; message: string } } = {};

/** The boards whose engine was given its pass, its `close` and its refusals. */
const ready = new WeakSet<Board>();

/**
 * The stage's engine, given what a stand-in keeps none of: a pass that reports nothing (`QUIET`), no tally, a `close` that holds the task
 * as it signed (each counted on `closed`), and a `forget` that refuses as `refusing` says before the stand-in's own answers.
 */
const board = () => {
  const b = stage.board();
  if (!ready.has(b)) {
    ready.add(b);
    const forget = b.e.forget;
    Object.assign(b.e, {
      tick: () => Effect.succeed(QUIET),
      tallied: undefined,
      close: (id: string) => Effect.sync(() => void closed.push(id)),
      forget: (taskIds: readonly string[], options?: { yes?: boolean; records?: boolean }) => {
        if (refusing.whole !== undefined) {
          b.forgets.push({
            taskIds: [...taskIds],
            yes: options?.yes === true,
            ...(options?.records ? { records: true } : {}),
          });
          return Effect.fail(new ForgetRefused({ reason: 'BadArgument', message: refusing.whole }));
        }
        if (refusing.task && taskIds.includes(refusing.task.taskId)) {
          b.forgets.push({
            taskIds: [...taskIds],
            yes: options?.yes === true,
            ...(options?.records ? { records: true } : {}),
          });
          return Effect.fail(new ForgetRefused({ reason: 'WrongState', ...refusing.task }));
        }
        return forget(taskIds, options);
      },
    });
  }
  return b;
};
const closed: string[] = [];
const e = () => board().e;

/** A repository of the stage's place with one commit, so `nemia start` has a base to record. */
const aRepo = () => {
  const repo = fs.mkdtempSync(path.join(ROOT, 'repo-'));
  world().repository(repo, { 'README.md': 'readme\n' });
  return repo;
};
/** A workflow folder: `implement`, with whatever frontmatter it is given, and `review` after it. */
const folder = (implementKeys = '') => {
  const dir = fs.mkdtempSync(path.join(ROOT, 'wf-'));
  fs.writeFileSync(path.join(dir, 'WORKFLOW.md'), '---\ndescription: A test workflow.\n---\n');
  fs.writeFileSync(path.join(dir, 'WORKFLOW.md'), '---\ndescription: A test workflow.\n---\n');
  fs.writeFileSync(
    path.join(dir, 'implement.md'),
    `---\nkind: step\nplace: git\n${implementKeys ? `${implementKeys}\n` : ''}---\nimplement it\n`,
  );
  fs.writeFileSync(path.join(dir, 'review.md'), '---\nkind: step\nafter: implement\nplace: git\n---\nreview it\n');
  return dir;
};
/** A workflow of one step, `implement`, with the frontmatter lines it is given: its branch is the run's result. */
const oneStep = (lines = '') => {
  const dir = fs.mkdtempSync(path.join(ROOT, 'one-'));
  fs.writeFileSync(path.join(dir, 'WORKFLOW.md'), '---\ndescription: A test workflow.\n---\n');
  fs.writeFileSync(
    path.join(dir, 'implement.md'),
    `---\nkind: step\n${/^place:/m.test(lines) ? '' : 'place: git\n'}${lines ? `${lines}\n` : ''}---\nimplement it\n`,
  );
  return dir;
};
/** One pass over the run `id` on the stage's engine. */
const pass = (id: string) => stage.runWith(e(), advanceRun(runRecord(ROOT, id)));
/** A whole-store pass of the tick, as the daemon makes it. */
const tick = () => stage.runWith(e(), tickRun({ repo: ROOT }));
const under = (...parts: string[]) => fs.existsSync(path.join(ROOT, ...parts));
const hasBranch = (repo: string, branch: string) => world().tip(repo, branch) !== null;
const markerOf = (id: string) => runPartNamed(id, 'forgetting');

/** Whether the marker `nemia delete runs` keeps of the run `id` stands. */
const stands = (id: string) => forgettingText(ROOT, id) !== undefined;
/** The ids of the tasks the engine has a record of. */
const listed = async () => (await Effect.runPromise(e().list())).views.map((v) => v.id);
/** The directories `repo` has a checkout in under the store's worktrees, as its place lists them. */
const worktreesOf = (repo: string) => {
  const outcome = stage.place().place.askNow('inventory', { repo, under: path.join(ROOT, 'worktrees'), run: 'r', base: 'main' });
  assert.ok('answer' in outcome, `the inventory of ${repo}`);
  return outcome.answer.workspaces.map((w) => w.path) satisfies string[];
};

/**
 * A run another may wait on: started on `repo` with worktrees, its step filed — with `work`, a file committed on its branch, and with
 * `signed` (by default, when there is work) its step signed off.
 */
const aParent = async (repo: string, { work, signed = Boolean(work) }: { work?: string; signed?: boolean } = {}) => {
  const run = await stage.runPlaced(startRun({ brief: 'the parent', repo, workflowDir: oneStep() }));
  await pass(run.id);
  const wt = runRecord(ROOT, run.id).steps.implement.workspace!;
  if (work) {
    fs.writeFileSync(path.join(wt, work), `${work}\n`);
    world().commit(wt, `add ${work}`);
  }
  if (signed) board().settle(`${run.id}-implement`, 'succeeded', SIGNED);
  return { run, wt, branch: runRecord(ROOT, run.id).steps.implement.branch! };
};

/**
 * `nemia <argv>` as a person types it: `rm` and `prune` as the client runs them over the api (`forgetTyped`), any other through the CLI;
 * the lines it printed, what `rm` answered of each run it forgot, and the error it ended with, if it did.
 */
const typed = async (...argv: string[]) => {
  if (argv[0] === 'rm' || argv[0] === 'prune') return forgetTyped((effect) => stage.runWith(e(), effect), ROOT, argv);
  const printed: string[] = [];
  const log = vi.spyOn(console, 'log');
  try {
    await stage.main(argv, e());
    return { printed, forgot: [], refused: [], error: undefined } satisfies Typed;
  } catch (err) {
    return { printed, forgot: [], refused: [], error: err as Error & { exitCode?: number; _tag?: string } } satisfies Typed;
  } finally {
    printed.push(...log.mock.calls.flatMap((a) => [a.join(' ')]));
    log.mockRestore();
  }
};

describe('after a landing: the sweep frees the run, `nemia prune --artifacts --yes` takes its files, `nemia delete runs` forgets the rest of it and its tasks, and a second `nemia delete runs` finds no such run', () => {
  const s = story(test);
  let repo = '';
  let id = '';
  let tasks: string[] = [];
  let kept = '';
  s.test('a run lands: blocked, tried again with a word, signed and checked, merged by hand — three tasks, and at rest', async () => {
    repo = aRepo();
    const run = await stage.runPlaced(startRun({ brief: 'add a flag', repo, workflowDir: oneStep('harness: codex\ncheck: "true"') }));
    id = run.id;
    assert.deepEqual((await pass(id)).filed, ['implement']);
    const wt = runRecord(ROOT, id).steps.implement.workspace!;
    board().settle(`${id}-implement`, 'succeeded', BLOCKED);
    await pass(id);
    await stage.runWith(e(), retryRun(id, 'implement', { mode: 'continue', message: 'the --dry-run flag' }));
    await pass(id);
    fs.writeFileSync(path.join(wt, 'flag.ts'), 'export const dryRun = true;\n');
    world().commit(wt, 'add the flag');
    board().settle(`${id}-implement-try2`, 'succeeded', SIGNED);
    assert.deepEqual((await pass(id)).checked, ['implement']);
    board().settle(`${id}-implement-try2-check`, 'succeeded', undefined, 0);
    assert.equal((await pass(id)).status, 'succeeded');
    tasks = runTasks(runRecord(ROOT, id));
    assert.deepEqual(
      [...tasks].sort(),
      [`${id}-implement`, `${id}-implement-try2`, `${id}-implement-try2-check`],
      'its tries and its check',
    );
    world().stage(repo, runRecord(ROOT, id).steps.implement.branch!);
    world().commit(repo, `merge ${id}`);
    const other = await stage.runPlaced(startRun({ brief: 'another run', repo: aRepo(), workflowDir: oneStep() }));
    await pass(other.id);
    kept = `${other.id}-implement`;
  });
  s.test('the teardown after the pass that found it at rest removes its worktree, and marks the run pruned', async () => {
    const wt = runRecord(ROOT, id).steps.implement.workspace!;
    await tick();
    await tick();
    assert.deepEqual((await stage.runWith(e(), teardownOnce())).freed, [id]);
    assert.ok(!fs.existsSync(wt) && !under('worktrees', id), 'its worktree is gone');
    assert.ok(hasBranch(repo, runRecord(ROOT, id).steps.implement.branch!), 'its branch kept');
    assert.ok(runText(ROOT, id) !== undefined, 'and its record');
  });
  s.test(
    '`nemia prune --artifacts` lists its files and what `nemia delete runs` would forget of the engine, asked dry; `--yes` removes them alone',
    async () => {
      const shot = path.join(ROOT, 'runs', id, 'artifacts', 'implement', 'shot.png');
      fs.mkdirSync(path.dirname(shot), { recursive: true });
      fs.writeFileSync(shot, 'p'.repeat(32 * 1024));
      fs.mkdirSync(path.join(ROOT, 'runs', id, 'inputs'), { recursive: true });
      fs.writeFileSync(path.join(ROOT, 'runs', id, 'inputs', 'kept.md'), 'kept\n');
      const before = board().forgets.length;
      const dry = await typed('prune', id, '--artifacts');
      assert.equal(dry.error, undefined);
      names(dry.printed.join('\n'), `${id}  would remove its files`, path.join(ROOT, 'runs', id, 'artifacts'), '--yes');
      assert.equal(board().forgets.length, before, 'a preview asks the engine nothing: what rm would forget is no longer counted');
      const done = await stage.runWith(e(), prune(id, { artifacts: true, yes: true }));
      assert.deepEqual([done.kind, done.worktrees], ['pruned', []]);
      assert.ok(!under('runs', id, 'artifacts') && under('runs', id, 'inputs', 'kept.md') && runText(ROOT, id) !== undefined);
      assert.ok(runRecord(ROOT, id).pruned?.artifacts, 'the mark says its files went');
      assert.deepEqual(
        tasks.filter((task) => !board().tasks.has(task)),
        [],
        'and the engine keeps every task of it',
      );
    },
  );
  s.test(
    '`nemia delete runs` forgets its tasks — its first try, its second and its check — in one call, its record and every file, keeps its branch, and says so',
    async () => {
      const branch = runRecord(ROOT, id).steps.implement.branch!;
      const before = board().forgets.length;
      const said = await typed('rm', id);
      assert.equal(said.error, undefined);
      assert.deepEqual([said.printed, said.forgot.map((f) => [f.id, f.kind])], [[], [[id, 'forgotten']]], 'one run forgotten, answered');
      const [forgot] = said.forgot;
      assert.ok(forgot.files.includes(runNamed(id)), forgot.files.join(', '));
      assert.deepEqual(forgot.branches, [{ branch, deleted: false, why: 'default' }], 'its branch kept, as no flag asked otherwise');
      assert.equal(forgot.engine?.forgotten.length, 3, 'the engine forgot its 3 tasks');
      assert.deepEqual(board().forgets.slice(before), [{ taskIds: tasks, yes: true, records: true }], 'one call, over its tasks');
      const left = await listed();
      assert.deepEqual(
        tasks.filter((task) => left.includes(task)),
        [],
        'the engine lists none of them',
      );
      assert.ok(left.includes(kept), "another run's task is the engine's still");
      assert.ok(!stands(id), 'no marker is left');
      assert.ok(
        runText(ROOT, id) === undefined && !under('runs', id) && markerText(ROOT, id, 'pruned') === undefined,
        'its record, files and mark are gone',
      );
      assert.ok(hasBranch(repo, branch), 'its branch is kept');
    },
  );
  s.test('a second `nemia delete runs` finds no such run: the NotFound of the api, exit 2, its line saying so', async () => {
    const again = await typed('rm', id);
    assert.equal(again.error?.exitCode, 2);
    names(again.printed.join('\n'), `${id}  no such run — nothing to forget`);
  });
  s.test(
    "`nemia delete runs` deletes a branch merged into its run's base and keeps one that is not; `--force-unmerged` deletes that too; the base and the checkout of a run stored as working there are never touched",
    async () => {
      const at = aRepo();
      const merged = await aParent(at, { work: 'merged.txt' });
      world().stage(at, merged.branch);
      world().commit(at, 'Merge it');
      const unmerged = await aParent(at, { work: 'unmerged.txt' });
      const forced = await aParent(at, { work: 'forced.txt' });
      const one = await typed('rm', merged.run.id, unmerged.run.id, '--delete-branches');
      assert.equal(one.error, undefined);
      assert.deepEqual(
        one.forgot.map((f) => [f.id, f.base, f.branches, f.engine?.forgotten.length]),
        [
          [merged.run.id, 'main', [{ branch: merged.branch, deleted: true, why: 'merged' }], 1],
          [unmerged.run.id, 'main', [{ branch: unmerged.branch, deleted: false, why: 'unmerged' }], 1],
        ],
      );
      assert.deepEqual([hasBranch(at, merged.branch), hasBranch(at, unmerged.branch)], [false, true]);
      const two = await typed('rm', forced.run.id, '--force-unmerged', '--delete-branches');
      assert.deepEqual(
        two.forgot.map((f) => [f.base, f.branches]),
        [['main', [{ branch: forced.branch, deleted: true, why: 'forced' }]]],
      );
      assert.equal(hasBranch(at, forced.branch), false);

      const direct = await stage.runPlaced(startRun({ brief: 'on the base itself', repo: at, workflowDir: oneStep() }));
      await pass(direct.id);
      board().settle(`${direct.id}-implement`, 'succeeded', SIGNED);
      await leftInCheckout(ROOT, direct.id, stage.runPlaced);
      const three = await typed('rm', direct.id, '--delete-branches', '--force-unmerged');
      assert.deepEqual(
        [three.printed, three.forgot.map((f) => [f.id, f.kind, f.removed, f.isolate, f.repo, f.branches])],
        [[], [[direct.id, 'forgotten', [], false, at, []]]],
        'no worktrees, it worked in the repository itself, and no branch of its own',
      );
      assert.ok(three.forgot[0].files.includes(runNamed(direct.id)), three.forgot[0].files.join(', '));
      assert.ok(
        hasBranch(at, 'main') && world().head(at) === world().tip(at, 'main'),
        'the base branch and the repository are where they were',
      );
    },
  );
  s.test(
    'REFUSED: `nemia delete runs` never deletes a branch its hand-off just committed onto — read merged, at its base — and says it kept it',
    async () => {
      const at = aRepo();
      const p = await aParent(at, { signed: true });
      fs.writeFileSync(path.join(p.wt, 'left.txt'), 'left uncommitted\n');
      const forgot = await stage.runWith(e(), forgetRun(p.run.id, { deleteBranches: true }));
      assert.equal(forgot.kind, 'forgotten');
      assert.deepEqual(
        forgot.handedOff.map((h) => h.branch),
        [p.branch],
      );
      assert.ok(hasBranch(at, p.branch), 'the branch with the work the hand-off committed is kept');
      assert.equal(world().changed(at, p.branch).join('\n'), 'left.txt');
      assert.deepEqual(
        forgot.branches.map((b) => [b.branch, b.deleted, b.why]),
        [[p.branch, false, 'unmerged']],
      );
    },
  );
  s.test("`nemia delete runs`'s program, given the engine as a service, answers what its plain face answers", async () => {
    const run = await stage.runPlaced(startRun({ brief: 'forgotten through its program', repo: aRepo(), workflowDir: folder() }));
    await pass(run.id);
    const program = (how: ForgetHow) => stage.runPlaced(forgetRun(run.id, how).pipe(Effect.provide(EngineService.layer(e()))));
    const refused = await program({});
    assert.equal(refused.kind, 'refused', 'a step in flight: nothing is touched');
    assert.deepStrictEqual(refused, await stage.runWith(e(), forgetRun(run.id)));
    const wt = runRecord(ROOT, run.id).steps.implement.workspace!;
    board().settle(`${run.id}-implement`, 'failed');
    await pass(run.id);
    const beside = [installTaskId(run, wt, 1), execTaskId(run.id, 1)];
    for (const id of beside) {
      await Effect.runPromise(e().file({ id, harness: 'command', brief: 'npm ci', cwd: wt }));
      board().settle(id, 'succeeded');
    }
    const installs = { [wt]: { task: beside[0], filed: 1, told: true, because: 'node_modules' } };
    plantRun(ROOT, run.id, JSON.stringify({ ...(JSON.parse(runText(ROOT, run.id) ?? '') as object), installs }));
    fs.mkdirSync(path.join(runCache(ROOT, run.id), 'npm'), { recursive: true });
    const forgot = await program({ deleteBranches: true, forceUnmerged: true });
    assert.deepEqual([forgot.kind, forgot.removed], ['forgotten', [wt]]);
    assert.deepEqual(
      beside.filter((id) => !forgot.engine?.forgotten.includes(id)),
      [],
      'its installs and the lines asked in it go with it',
    );
    assert.equal(fs.existsSync(runCache(ROOT, run.id)), false, 'and the cache they wrote');
    assert.deepEqual(
      forgot.branches.map((f) => [f.branch, f.deleted]),
      [[`wf/${run.id}/${LINE_NAME}`, true]],
      'what it was asked, honoured',
    );
    assert.ok(runText(ROOT, run.id) === undefined && !under('worktrees', run.id));
    assert.deepStrictEqual(await stage.runWith(e(), forgetRun(run.id)), await program({}), 'no record left: both say so the same');
  });
  s.test('a folder run is forgotten with its folders, and its task on the engine', async () => {
    const run = await stage.runPlaced(
      startRun({
        brief: 'a note',
        repo: fs.mkdtempSync(path.join(ROOT, 'plain-')),
        workflowDir: oneStep('harness: codex\nplace: folder\npermissionMode: workspace-write'),
      }),
    );
    await pass(run.id);
    board().settle(`${run.id}-implement`, 'succeeded', SIGNED);
    await pass(run.id);
    assert.equal(runRecord(ROOT, run.id).steps.implement.workspace?.startsWith(path.join(ROOT, 'runs', run.id)), true, 'a folder run');
    const forgot = await stage.runWith(e(), forgetRun(run.id));
    assert.deepEqual([forgot.kind, forgot.folder, forgot.engine?.forgotten], ['forgotten', true, [`${run.id}-implement`]]);
    assert.ok(!(await listed()).includes(`${run.id}-implement`) && !stands(run.id));
  });
  s.test(
    'a run whose tasks the engine no longer knows is forgotten; so is a record that froze no workflow and whose folder is gone; a run with no record is no such run, and what was left under its id removed',
    async () => {
      const legacyDir = fs.mkdtempSync(path.join(ROOT, 'legacy-'));
      fs.writeFileSync(path.join(legacyDir, 'WORKFLOW.md'), '---\ndescription: A test workflow.\n---\n');
      fs.writeFileSync(path.join(legacyDir, 'implement.md'), '---\nkind: step\nplace: git\n---\nimplement it\n');
      const legacy: Run = {
        id: 'legacy-run-9z9z',
        repo: '/repo',
        workspace: '/repo',
        baseRef: 'abc123',
        branch: 'main',
        isolate: false,
        brief: 'add a flag',
        workflowDir: legacyDir,
        steps: { implement: { taskId: 'legacy-run-9z9z-implement' } },
        createdAt: '2026-01-01T00:00:00Z',
      };
      plantRun(ROOT, legacy.id, JSON.stringify(legacy, null, 2));
      fs.rmSync(legacyDir, { recursive: true });
      assert.throws(
        () => stepsOf(runRecord(ROOT, legacy.id)),
        (err: unknown) => err instanceof UnloadedFolder && err.details?.name === legacy.id,
        'it has filed and the record froze nothing: no folder is read for it',
      );
      const said = await typed('rm', legacy.id);
      assert.equal(said.error, undefined);
      assert.deepEqual(
        said.forgot.map((f) => [f.id, f.kind, f.removed]),
        [[legacy.id, 'forgotten', []]],
        'no worktrees',
      );
      assert.ok(said.forgot[0].files.includes(runNamed(legacy.id)), said.forgot[0].files.join(', '));
      names(said.forgot[0].unfrozen, 'no frozen steps');

      const leftDir = path.join(runsDir(ROOT), 'gone-run-3c4d');
      fs.mkdirSync(path.join(leftDir, 'artifacts'), { recursive: true });
      fs.writeFileSync(path.join(leftDir, 'artifacts', 'left.txt'), 'left');
      const leftover = await typed('rm', 'gone-run-3c4d');
      assert.equal(leftover.error?.exitCode, 2);
      assert.equal(leftover.printed.length, 1);
      names(leftover.printed[0], 'gone-run-3c4d  no such run');
      assert.equal(fs.existsSync(leftDir), false, 'and what was left under its id is removed');
    },
  );
  s.test("a run with no record takes no live run's check logs, nor those of a run whose record does not read", async (tt) => {
    const live = await aParent(aRepo());
    const id = live.run.id;
    fs.mkdirSync(path.join(ROOT, 'checks'), { recursive: true });
    fs.writeFileSync(path.join(ROOT, 'checks', `${id}-implement-check.stderr`), "the live run's\n");
    fs.writeFileSync(path.join(ROOT, 'checks', `${id}-implement.closeout.json`), '{}');
    const sibling = await typed('rm', `${id}-implement`);
    assert.equal(sibling.error?.exitCode, 2);
    names(sibling.printed.join('\n'), `${id}-implement  no such run — nothing to forget`);
    assert.ok(under('checks', `${id}-implement-check.stderr`), "the live run's check log stays");
    const torn = 'torn-record-x2';
    plantRun(ROOT, torn, '{ "id": ');
    fs.writeFileSync(path.join(ROOT, 'checks', `${torn}-review-check.stderr`), "a torn run's\n");
    tt.onTestFinished(() => dropRun(ROOT, torn));
    const prefix = await typed('rm', 'torn-record');
    assert.equal(prefix.error?.exitCode, 2);
    names(prefix.printed.join('\n'), 'torn-record  no such run — nothing to forget');
    assert.ok(under('checks', `${torn}-review-check.stderr`), 'nor a run whose record does not read');
    board().settle(`${id}-implement`, 'succeeded', SIGNED);
    await pass(id);
    const forgot = await stage.runWith(e(), forgetRun(id));
    assert.equal(forgot.kind, 'forgotten');
    assert.deepEqual(
      forgot.files.filter((file) => file.startsWith('checks/')),
      [`checks/${id}-implement-check.stderr`, `checks/${id}-implement.closeout.json`],
    );
    assert.ok(!under('checks', `${id}-implement-check.stderr`), 'its own check log goes with it');
    assert.ok(!under('checks', `${id}-implement.closeout.json`), 'and the closeout its check read');
    assert.ok(under('checks', `${torn}-review-check.stderr`), "and no other run's");
    dropRun(ROOT, torn);
  });
  s.test(
    "a run with no record names each of its checks' files it removes, a folder by its slash, and a dangling link of worktrees",
    async () => {
      const id = 'gone-run-5e6f';
      fs.mkdirSync(path.join(ROOT, 'checks', `${id}-review-check.stdout`), { recursive: true });
      fs.writeFileSync(path.join(ROOT, 'checks', `${id}-implement-check.stderr`), 'left');
      const link = path.join(ROOT, 'worktrees', id);
      fs.mkdirSync(path.dirname(link), { recursive: true });
      fs.symlinkSync(path.join(ROOT, 'nowhere'), link);
      const forgot = await stage.runWith(e(), forgetRun(id));
      assert.deepEqual([...forgot.files].sort(), [`checks/${id}-implement-check.stderr`, `checks/${id}-review-check.stdout/`]);
      assert.deepEqual(
        forgot.left.map((l) => [l.path, 'orphaned' in l]),
        [[link, true]],
      );
      assert.deepEqual(
        fs.readdirSync(path.join(ROOT, 'checks')).filter((name) => name.startsWith(id)),
        [],
      );
      fs.unlinkSync(link);
    },
  );
});

describe('`nemia delete runs` refused, then allowed: each run that holds it named on its line with its fix, nothing of it removed, exit 2, a run beside them forgotten; and once what held each is gone, forgotten', () => {
  const s = story(test);
  let repo = '';
  const ids: Record<string, string> = {};
  s.test(
    'REFUSED: a step in flight, a step ready, an unspent ask and a child not started — each on its line, exit 2 — while a run beside them is forgotten',
    async () => {
      repo = aRepo();
      const running = await stage.runPlaced(startRun({ brief: 'still running', repo, workflowDir: folder() }));
      await pass(running.id);
      const readyRun = await stage.runPlaced(startRun({ brief: 'review is ready', repo, workflowDir: folder() }));
      await pass(readyRun.id);
      board().settle(`${readyRun.id}-implement`, 'succeeded', SIGNED);
      const asked = await stage.runPlaced(startRun({ brief: 'a try asked for', repo, workflowDir: folder() }));
      await pass(asked.id);
      board().settle(`${asked.id}-implement`, 'succeeded');
      await stage.runWith(e(), retryRun(asked.id, 'implement', { mode: 'continue' }));
      const parent = await aParent(repo, { work: 'parent.txt', signed: false });
      const child = await stage.runPlaced(startRun({ brief: 'the child', repo, workflowDir: folder(), after: [parent.run.id] }));
      const over = await aParent(repo, { work: 'over.txt' });
      Object.assign(ids, { running: running.id, ready: readyRun.id, asked: asked.id, parent: parent.run.id, child: child.id });

      const { printed, forgot, refused, error } = await typed('rm', running.id, readyRun.id, asked.id, parent.run.id, over.run.id);
      assert.equal(error?.exitCode, 2);
      assert.deepEqual(
        refused.map((r) => r.runId),
        [running.id, readyRun.id, asked.id, parent.run.id],
        'the run forgotten is not among them',
      );
      names(
        printed[0],
        `${running.id}  not forgotten`,
        'implement is pending',
        `nemia cancel ${running.id}`,
        `nemia get runs ${running.id}`,
      );
      names(printed[1], `${readyRun.id}  not forgotten`, 'review is ready to be filed', `nemia cancel ${readyRun.id}`);
      names(printed[2], `${asked.id}  not forgotten`, 'try 2 of implement is due', 'nemia retry --continue', `nemia cancel ${asked.id}`);
      names(printed[3], `${parent.run.id}  not forgotten`, `${child.id} waits on it`, `nemia cancel ${child.id}`);
      assert.deepEqual(
        [printed.length, forgot.map((f) => [f.id, f.kind, f.removed.length])],
        [4, [[over.run.id, 'forgotten', 1]]],
        'four refused on their lines, the run beside them forgotten, its worktree removed',
      );
      for (const id of [running.id, readyRun.id, asked.id, parent.run.id])
        assert.ok(runText(ROOT, id) !== undefined && under('worktrees', id, LINE_NAME), `${id}: record and worktree kept`);
      assert.ok(askText(ROOT, asked.id, 'retry-implement-2') !== undefined, 'and the ask');
      assert.deepEqual(board().stopped, [], 'nothing stopped: cancelling is its own verb');
    },
  );
  s.test(
    "REFUSED at shipped defaults: a run in flight writes no marker, asks the engine to forget nothing, and its task stays the engine's",
    async () => {
      const before = board().forgets.length;
      const forgot = await stage.runWith(e(), forgetRun(ids.running));
      assert.deepEqual([forgot.kind, forgot.engine], ['refused', undefined]);
      assert.equal(board().forgets.length, before, 'no forget asked');
      assert.ok(!stands(ids.running), 'and no marker written');
      assert.ok((await listed()).includes(`${ids.running}-implement`));
    },
  );
  s.test(
    'cancelled, a run whose task a tick still stops waits for it, then is forgotten; cancelled runs file nothing, honour no ask, and strand nothing',
    async () => {
      await stage.runWith(e(), cancelRun(ids.running));
      const pending = (await stage.runWith(e(), forgetRun(ids.running))).refusal;
      names(pending, 'implement is pending', 'cancelled at', `nemia delete runs/${ids.running}`);
      board().settle(`${ids.running}-implement`, 'stopped');
      assert.equal((await stage.runWith(e(), forgetRun(ids.running))).kind, 'forgotten', 'once it has settled, not before');
      for (const id of [ids.ready, ids.asked, ids.child, ids.parent]) await stage.runWith(e(), cancelRun(id));
      board().settle(`${ids.parent}-implement`, 'stopped');
      for (const id of [ids.ready, ids.asked, ids.parent])
        assert.equal(
          (await stage.runWith(e(), forgetRun(id))).kind,
          'forgotten',
          `${id}: a cancelled run files nothing, a child called off strands nothing`,
        );
      assert.ok(
        askNames(ROOT, ids.asked).length === 0 && markerText(ROOT, ids.asked, 'cancelled') === undefined,
        'its ask and its cancellation go with it',
      );
    },
  );
  s.test(
    'REFUSED: a check, or a step, a pass filed and died before writing down is in flight too — on a cancelled run it holds `nemia delete runs` until it settles; a tick stops the step and files nothing',
    async () => {
      const run = await stage.runPlaced(
        startRun({ brief: 'a check nobody wrote down', repo: aRepo(), workflowDir: folder('check: npm test') }),
      );
      await pass(run.id);
      board().settle(`${run.id}-implement`, 'succeeded', SIGNED);
      await Effect.runPromise(e().file({ id: `${run.id}-implement-check`, brief: 'npm test', cwd: '/', harness: 'check' }));
      markCancelled(ROOT, run.id);
      assert.equal(runRecord(ROOT, run.id).steps.implement.check, undefined, 'the check is filed, and the record never says so');
      names(
        (await stage.runWith(e(), forgetRun(run.id))).refusal,
        "implement's check is pending",
        'cancelled at',
        `nemia get runs ${run.id}`,
      );
      assert.ok(runText(ROOT, run.id) !== undefined && under('worktrees', run.id, LINE_NAME));
      board().settle(`${run.id}-implement-check`, 'stopped');
      assert.equal((await stage.runWith(e(), forgetRun(run.id))).kind, 'forgotten');

      const step = await stage.runPlaced(startRun({ brief: 'filed and never written down', repo: aRepo(), workflowDir: folder() }));
      const taskId = `${step.id}-implement`;
      await Effect.runPromise(e().file({ id: taskId, brief: 'implement it', cwd: '/' }));
      markCancelled(ROOT, step.id);
      assert.equal(runRecord(ROOT, step.id).steps.implement.taskId, null, 'the pass that filed it died there: the record never names it');
      names((await stage.runWith(e(), forgetRun(step.id))).refusal, 'implement is pending', 'cancelled at', `nemia delete runs/${step.id}`);
      const stoppedBefore = board().stopped.length;
      const filings = board().filings.length;
      assert.deepEqual((await pass(step.id)).filed, [], 'nothing filed');
      assert.deepEqual([board().stopped.slice(stoppedBefore), board().filings.length], [[taskId], filings], 'and the step stopped');
      board().settle(taskId, 'stopped');
      assert.equal((await stage.runWith(e(), forgetRun(step.id))).kind, 'forgotten');
    },
  );
  s.test(
    "REFUSED: a place whose inventory is not heard refuses `nemia delete runs` as not read — its worktree with the step's work, its branch, its record and cancellation stay, and no task is written down to forget",
    async () => {
      const at = aRepo();
      const p = await aParent(at, { work: 'kept.txt' });
      fs.writeFileSync(path.join(p.wt, 'uncommitted.txt'), 'work\n');
      markCancelled(ROOT, p.run.id);
      const deaf = PlaceService.layer(placeOver(stage.place().place, { inventory: () => unreadBy('inventory', 'the inventory broke') }));
      const forgot = await stage.runWith(e(), forgetRun(p.run.id).pipe(Effect.provide(deaf)));
      assert.equal(forgot.kind, 'refused');
      names(forgot.refusal, at, 'the inventory broke', `nemia delete runs/${p.run.id} again`);
      assert.ok(fs.existsSync(path.join(p.wt, 'uncommitted.txt')) && worktreesOf(at).includes(p.wt), 'the worktree and its work stay');
      assert.ok(hasBranch(at, p.branch), 'the branch stays');
      assert.ok(
        runText(ROOT, p.run.id) !== undefined && markerText(ROOT, p.run.id, 'cancelled') !== undefined,
        'the record and its cancellation stay',
      );
      assert.ok(!under('forgetting', `${p.run.id}.json`), 'no task written down to forget');
      assert.equal((await stage.runWith(e(), forgetRun(p.run.id))).kind, 'forgotten', 'the place reads it, and the run is forgotten');
    },
  );
  s.test(
    'REFUSED: a directory in its worktrees its place does not know holds the run — no forget asked, its marker lifted, its record and task kept — until it is gone',
    async () => {
      const p = await aParent(aRepo(), { work: 'done.txt' });
      const stray = path.join(ROOT, 'worktrees', p.run.id, 'stray');
      fs.mkdirSync(stray, { recursive: true });
      fs.writeFileSync(path.join(stray, 'notes.txt'), 'mine');
      const before = board().forgets.length;
      const forgot = await stage.runWith(e(), forgetRun(p.run.id));
      assert.equal(forgot.kind, 'held', forgot.refusal);
      assert.ok(
        forgot.left.some((l) => l.path === stray && 'unknown' in l),
        JSON.stringify(forgot.left),
      );
      assert.deepEqual([forgot.engine, board().forgets.length], [undefined, before], 'no forget asked');
      assert.ok(!stands(p.run.id), 'its marker lifted');
      assert.ok(
        runText(ROOT, p.run.id) !== undefined && (await listed()).includes(`${p.run.id}-implement`),
        'its record and its task kept',
      );
      fs.rmSync(stray, { recursive: true });
      assert.equal((await stage.runWith(e(), forgetRun(p.run.id))).kind, 'forgotten');
    },
  );
  s.test(
    "REFUSED: a name that is a live run's id with one of its files' suffix — exit 2, told the id to give — and its record, cancellation and ask stay",
    async () => {
      const live = await aParent(aRepo());
      const id = live.run.id;
      markCancelled(ROOT, id);
      plantAsk(
        ROOT,
        id,
        'retry-implement-2',
        JSON.stringify({ step: 'implement', try: 2, mode: 'continue', at: '2026-09-16T00:00:00.000Z' }),
      );
      for (const suffix of ['.json', '.cancelled', '.asks']) {
        const { printed, error } = await typed('rm', `${id}${suffix}`);
        assert.equal(error?.exitCode, 2, suffix);
        assert.equal(printed.length, 1);
        names(printed[0], `${id}${suffix}  not forgotten`, suffix, `nemia delete runs ${id}.`);
      }
      assert.ok(
        runText(ROOT, id) !== undefined &&
          markerText(ROOT, id, 'cancelled') !== undefined &&
          askText(ROOT, id, 'retry-implement-2') !== undefined,
      );
      assert.ok(runRecord(ROOT, id).cancelledAt);
    },
  );
  s.test(
    'REFUSED: `nemia delete runs` of an id that is not a name fails with the `Invalid` itself, exit 2, before the store or the engine is read',
    async () => {
      fs.writeFileSync(path.join(ROOT, 'climbed.json'), '{}');
      const untouched = Object.fromEntries(Object.keys(e()).map((verb) => [verb, () => assert.fail(`the engine was asked \`${verb}\``)]));
      const err = await stage.runWith(untouched as unknown as Engine, forgetRun('../climbed')).then(
        () => assert.fail('nemia delete runs of ../climbed resolved'),
        (x: unknown) => x,
      );
      assert.ok(err instanceof Invalid, `an Invalid, not ${String(err)}`);
      assert.ok(refusedFor('Invalid', 'FieldValueInvalid', { kind: 'Run', field: 'name' })(err));
      assert.ok(fs.existsSync(path.join(ROOT, 'climbed.json')), 'the record its path climbs to is not read, nor removed');
      fs.rmSync(path.join(ROOT, 'climbed.json'));
    },
  );
  s.test(
    "`nemia delete runs`'s refusal is its program's typed failure, a store's refusal among them; anything else is a defect, rejected as it was thrown",
    async () => {
      const recovered = (engine: Engine, id: string) =>
        stage.runPlaced(
          forgetRun(id, {}).pipe(
            Effect.catchTag('Invalid', (r) => Effect.succeed(r)),
            Effect.provide(EngineService.layer(engine)),
          ),
        );
      assert.ok(refusedFor('Invalid', 'FieldValueInvalid', { kind: 'Run', field: 'name' })((await recovered(e(), '../x')) as Invalid));
      plantRun(ROOT, 'garbled', '{ not json');
      const garbled = await recovered(e(), 'garbled');
      assert.ok(garbled instanceof UnreadableRecord);
      assert.ok(refusedFor('Invalid', 'FieldValueInvalid', { kind: 'Run', name: 'garbled' })(garbled));
      assert.ok(runText(ROOT, 'garbled') !== undefined, 'and nothing removed');
      dropRun(ROOT, 'garbled');

      const run = await stage.runPlaced(startRun({ brief: 'its journal will not read', repo: aRepo(), workflowDir: folder() }));
      await pass(run.id);
      const boom = new Error('journal');
      const broken = { ...e(), view: () => Effect.die(boom) };
      const died = await recovered(broken, run.id).then(
        () => assert.fail('a defect recovered as a refusal'),
        (x: unknown) => x,
      );
      assert.equal(died, boom, 'not a failure the program may catch by its tag: the error itself');
      const uncaught = await stage
        .runPlaced(
          forgetRun(run.id, {}).pipe(
            Effect.catch(() => Effect.succeed('caught')),
            Effect.provide(EngineService.layer(broken)),
          ),
        )
        .then(
          () => assert.fail('a defect caught as a failure'),
          (x: unknown) => x,
        );
      assert.equal(uncaught, boom, 'nor any failure at all');
      const face = await stage.runWith(broken, forgetRun(run.id)).then(
        () => assert.fail('nemia delete runs over a journal that does not read resolved'),
        (x: unknown) => x,
      );
      assert.equal(face, boom);
      assert.ok(runText(ROOT, run.id) !== undefined, 'nothing removed');
      board().settle(`${run.id}-implement`, 'succeeded', SIGNED);
    },
  );
});

describe('REFUSED before any run is read: what `nemia delete runs` does not take, each refused by kind and exit 2, naming its fix, with nothing printed and nothing removed', () => {
  let repo!: string;
  let p!: { run: import('../src/start/start.verb.ts').StartedRun; wt: string; branch: string };
  beforeAll(async () => {
    const t = teardowns();
    repo = aRepo();
    p = await aParent(repo, { work: 'kept.txt' });
    return t.end;
  });
  for (const id of ['..', '.', 'runs/../..', '', 'R-XYZ', 'r_xyz', 'r.xyz'])
    test(`an id that is not a name, ${JSON.stringify(id)}: its line says what an id is, and the store is where it was`, async () => {
      const { printed, error } = await typed('rm', id);
      assert.equal(error?.exitCode, 2, '`..` would be the store itself');
      assert.equal(printed.length, 1);
      names(printed[0], `${id}  not forgotten`, JSON.stringify(id), 'WF_ROOT', 'nemia delete runs add-a-flag-x1y2');
      assert.ok(runText(ROOT, p.run.id) !== undefined && under('worktrees', p.run.id, LINE_NAME));
    });
});

describe('the engine refuses to forget: a task left unsettled waits with its marker until a pass forgets it, a refusal whole or of one task is said and asked again each pass, and a pass lifts the marker once it clears', () => {
  const s = story(test);
  s.test(
    "`nemia delete runs` of a run whose step waits for a word closes its task, which has not settled: it waits with the run's marker; a second `nemia delete runs` exits 0 and says so",
    async () => {
      const run = await stage.runPlaced(startRun({ brief: 'a word asked', repo: aRepo(), workflowDir: oneStep('harness: claude') }));
      await pass(run.id);
      const task = `${run.id}-implement`;
      board().settle(task, 'input-required', BLOCKED);
      await pass(run.id);
      const forgot = await stage.runWith(e(), forgetRun(run.id));
      assert.equal(forgot.kind, 'forgotten', forgot.refusal);
      assert.ok(closed.includes(task), 'its task held open is closed');
      assert.deepEqual([forgot.engine?.forgotten, forgot.engine?.waiting, forgot.engine?.marker], [[], [task], markerOf(run.id)]);
      assert.deepEqual(files.forgetting.read(run.id), [task], 'the marker keeps its id');
      const said = await typed('rm', run.id);
      assert.equal(said.error?.exitCode, 2);
      names(said.printed[0], `${run.id}  no such run`, `${task} has not settled yet`);
      assert.ok(stands(run.id), 'it is still not settled: the marker stands');

      board().settle(task, 'succeeded', BLOCKED);
      const done = await tick();
      assert.equal(done.forgetting?.length, 1, JSON.stringify(done.forgetting));
      names(done.forgetting?.[0]?.text, `${run.id} (removed)`, 'the engine forgot 1 task');
      assert.equal(done.forgetting?.[0]?.warn, undefined);
      assert.ok(!(await listed()).includes(task) && !stands(run.id), 'forgotten on the engine, and the marker lifted');
      assert.equal((await tick()).forgetting, undefined, 'a pass with no marker says nothing of it');
    },
  );
  s.test('a marker whose task settles is finished by `nemia delete runs` again, the record gone, as by a pass', async () => {
    const run = await stage.runPlaced(startRun({ brief: 'a word asked', repo: aRepo(), workflowDir: oneStep('harness: claude') }));
    await pass(run.id);
    const task = `${run.id}-implement`;
    board().settle(task, 'input-required', BLOCKED);
    assert.deepEqual((await stage.runWith(e(), forgetRun(run.id))).engine?.waiting, [task]);
    board().settle(task, 'succeeded', BLOCKED);
    const again = await stage.runWith(e(), forgetRun(run.id));
    assert.deepEqual([again.kind, again.engine?.forgotten, again.engine?.waiting], ['missing', [task], []]);
    assert.ok(!(await listed()).includes(task) && !stands(run.id));
  });
  s.test('a removed run whose files cannot go has its tasks forgotten, and keeps its marker until the files go', async () => {
    const run = await stage.runPlaced(startRun({ brief: 'a word asked', repo: aRepo(), workflowDir: oneStep('harness: claude') }));
    await pass(run.id);
    const task = `${run.id}-implement`;
    board().settle(task, 'input-required', BLOCKED);
    await stage.runWith(e(), forgetRun(run.id));
    board().settle(task, 'succeeded', BLOCKED);
    const stuck = path.join(ROOT, 'runs', run.id, 'inputs');
    fs.mkdirSync(stuck, { recursive: true });
    fs.writeFileSync(path.join(stuck, 'card.md'), 'the card');
    fs.chmodSync(stuck, 0o500);
    try {
      assert.deepEqual(
        (await tick()).forgetting?.map((line) => line.warn),
        [true],
      );
      assert.deepEqual([(await listed()).includes(task), stands(run.id), fs.existsSync(stuck)], [false, true, true]);
    } finally {
      fs.chmodSync(stuck, 0o755);
    }
    await tick();
    assert.deepEqual([stands(run.id), fs.existsSync(stuck)], [false, false]);
  });
  s.test(
    "a marker beside the run's record is a `nemia delete runs` not finished: a pass forgets nothing of it; one that does not read is said each pass, with how a person removes it",
    async () => {
      const p = await aParent(aRepo(), { work: 'done.txt' });
      files.forgetting.write(p.run.id, runTasks(runRecord(ROOT, p.run.id)));
      const before = board().forgets.length;
      assert.equal((await tick()).forgetting, undefined);
      assert.equal(board().forgets.length, before, 'the engine is not asked');
      assert.ok((await listed()).includes(`${p.run.id}-implement`));
      files.forgetting.lift(p.run.id);

      const garbled = path.join(ROOT, 'forgetting', 'garbled-a1b2.json');
      fs.mkdirSync(path.dirname(garbled), { recursive: true });
      fs.writeFileSync(garbled, '{ not json');
      const done = await tick();
      assert.equal(done.forgetting, undefined, 'a file that is no marker is no marker: nothing is forgotten from it');
      assert.ok(fs.existsSync(garbled), 'and it stays where it is, for a person to move aside');
      fs.rmSync(garbled);
      await stage.runWith(e(), forgetRun(p.run.id));
    },
  );
  s.test(
    'an engine that refuses to forget whole: `nemia delete runs` removes the run, exits 0 and says so, the marker kept; each pass asks again and warns; once it forgets, a pass lifts it',
    async () => {
      const p = await aParent(aRepo(), { work: 'done.txt' });
      const task = `${p.run.id}-implement`;
      const marker = markerOf(p.run.id);
      refusing.whole = 'forget: the store is read-only.';
      try {
        const said = await typed('rm', p.run.id);
        assert.equal(said.error, undefined, 'exit 0: the run is removed');
        assert.deepEqual(
          said.forgot.map((f) => [f.id, f.kind, f.engine?.marker, f.engine?.forgotten]),
          [[p.run.id, 'forgotten', marker, []]],
        );
        names(said.forgot[0]?.engine?.refusal, 'read-only');
        assert.ok(runText(ROOT, p.run.id) === undefined, 'the record is gone');
        assert.deepEqual(files.forgetting.read(p.run.id), [task], 'the marker keeps its id');
        const before = board().forgets.length;
        const done = await tick();
        assert.equal(board().forgets.length, before + 1, 'a pass asks again');
        assert.deepEqual([done.forgetting?.length, done.forgetting?.[0].warn], [1, true]);
        names(done.forgetting?.[0]?.text, `${p.run.id} (removed)`, 'forget: the store is read-only.', `${marker} keeps their ids`);
        assert.ok(stands(p.run.id), 'the marker stands');
      } finally {
        delete refusing.whole;
      }
      await tick();
      assert.ok(!stands(p.run.id) && !(await listed()).includes(task), 'once the engine forgets, a pass lifts it');
    },
  );
  s.test(
    'a settled task the engine refuses by name is said refused, not waiting, the rest forgotten in a second call; each pass warns and asks again, and lifts the marker once it clears',
    async () => {
      const run = await stage.runPlaced(
        startRun({ brief: 'tried twice', repo: aRepo(), workflowDir: oneStep('harness: codex\ncheck: "true"') }),
      );
      await pass(run.id);
      board().settle(`${run.id}-implement`, 'succeeded', BLOCKED);
      await pass(run.id);
      await stage.runWith(e(), retryRun(run.id, 'implement', { mode: 'continue', message: 'the --dry-run flag' }));
      await pass(run.id);
      board().settle(`${run.id}-implement-try2`, 'succeeded', SIGNED);
      await pass(run.id);
      board().settle(`${run.id}-implement-try2-check`, 'succeeded', undefined, 0);
      assert.equal((await pass(run.id)).status, 'succeeded');
      const tasks = runTasks(runRecord(ROOT, run.id));
      const [refused, ...rest] = tasks;
      const marker = markerOf(run.id);
      const message = `task ${refused}'s harness, \`codex\`, still holds session s-1; the next pass lets a finished session go.`;
      refusing.task = { taskId: refused, message };
      try {
        const before = board().forgets.length;
        const said = await typed('rm', run.id);
        assert.equal(said.error, undefined, 'exit 0: the run is removed');
        assert.deepEqual(
          board().forgets.slice(before),
          [
            { taskIds: tasks, yes: true, records: true },
            { taskIds: rest, yes: true, records: true },
          ],
          'all of them, then the rest',
        );
        const engine = said.forgot[0]?.engine;
        assert.deepEqual(
          [engine?.forgotten.length, engine?.refused, engine?.refusedWhy, engine?.marker, engine?.waiting],
          [2, [refused], [message], marker, []],
        );
        const left = await listed();
        assert.deepEqual([left.includes(refused), rest.filter((id) => left.includes(id))], [true, []], 'the rest forgotten');
        assert.deepEqual(files.forgetting.read(run.id), tasks, 'the marker keeps their ids');
        const done = await tick();
        assert.deepEqual([done.forgetting?.length, done.forgetting?.[0].warn], [1, true], JSON.stringify(done.forgetting));
        names(done.forgetting?.[0]?.text, `${run.id} (removed)`, message, `${marker} keeps their ids`);
        assert.ok(stands(run.id), 'the marker stands');
      } finally {
        delete refusing.task;
      }
      const cleared = await tick();
      names(cleared.forgetting?.[0]?.text, `${run.id} (removed)`, 'the engine forgot 1 task');
      assert.equal(cleared.forgetting![0].warn, undefined);
      assert.ok(!(await listed()).includes(refused) && !stands(run.id), 'once the refusal clears, a pass lifts it');
    },
  );
  s.test(
    '`runsForgetting` of N runs asks the engine once, dry, over all their tasks, counts what rm would forget of each, and forgets nothing — a step a pass filed and never wrote down among them',
    async () => {
      const runs = [(await aParent(aRepo(), { work: 'a.txt' })).run, (await aParent(aRepo(), { work: 'b.txt' })).run];
      for (const r of runs) await pass(r.id);
      const tasks = runs.map((r) => `${r.id}-implement`);
      const before = board().forgets.length;
      const { counted } = await stage.runWith(e(), runsForgetting(runs.map((r) => r.id)));
      assert.deepEqual(board().forgets.slice(before), [{ taskIds: tasks, yes: false }], 'one dry call, over the union');
      for (const [i, r] of runs.entries()) assert.deepEqual(counted.get(r.id)?.forgotten, [tasks[i]], 'each run its own share');
      const left = await listed();
      assert.deepEqual(
        tasks.filter((id) => !left.includes(id)),
        [],
        'the engine keeps them all',
      );

      const unfiled = await stage.runPlaced(startRun({ brief: 'add a flag', repo: aRepo(), workflowDir: oneStep() }));
      const written = runText(ROOT, unfiled.id) ?? '';
      assert.deepEqual((await pass(unfiled.id)).filed, ['implement']);
      board().settle(`${unfiled.id}-implement`, 'succeeded', SIGNED);
      await pass(unfiled.id);
      plantRun(ROOT, unfiled.id, written);
      assert.deepEqual(runTasks(runRecord(ROOT, unfiled.id)), [], 'the record names no task');
      const step = await stage.runWith(e(), runsForgetting([unfiled.id]));
      assert.deepEqual(step.counted.get(unfiled.id)?.forgotten, [`${unfiled.id}-implement`], 'prune counts the step adopted');
      const forgot = await stage.runWith(e(), forgetRun(unfiled.id));
      assert.equal(forgot.kind, 'forgotten', forgot.refusal);
      assert.deepEqual(forgot.engine?.forgotten, step.counted.get(unfiled.id)?.forgotten, 'what rm forgets is what prune counted');
      for (const r of runs) await stage.runWith(e(), forgetRun(r.id));
    },
  );
  s.test(
    '`runsForgetting` says of a run whose record does not read that it was not counted, and why, and counts the other runs',
    async () => {
      const p = await aParent(aRepo(), { work: 'c.txt' });
      plantRun(ROOT, 'garbled-c3d4', '{ not json');
      try {
        const { counted, uncounted } = await stage.runWith(e(), runsForgetting(['garbled-c3d4', p.run.id]));
        assert.deepEqual([...counted.keys()], [p.run.id]);
        assert.deepEqual(counted.get(p.run.id)?.forgotten, [`${p.run.id}-implement`]);
        assert.equal(uncounted.length, 1);
        names(uncounted[0].text, 'garbled-c3d4', 'nemia delete runs', 'not counted');
        assert.ok(uncounted[0].text.length > 'garbled-c3d4: '.length + 60, 'and why');
      } finally {
        dropRun(ROOT, 'garbled-c3d4');
      }
      await stage.runWith(e(), forgetRun(p.run.id));
      assert.deepEqual(
        listRuns(ROOT).filter((r) => r.id === p.run.id),
        [],
      );
    },
  );
});
