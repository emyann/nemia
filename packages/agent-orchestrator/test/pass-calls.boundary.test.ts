/**
 * What one pass asks of the engine (`advance`), pinned: every call it makes, in order, with the task it names, and the meter's count of
 * calls in each phase it touches (`meteredEngine`, `metered`) — on a step filed fresh, a check, a ready step after it, a try, a round, a
 * cancelled run, an ending, and a try and a round due on one pass. A pass that asks the engine once more, or once less, reads more
 * journals, files what it did not or files in another order, fails here, whatever else it still gets right. With them, the processes a
 * pass over a repository run starts for its place's verbs, each counted once, in the `place` phase (`passStanding`, `advancePass`).
 *
 * The store is the file's own, at `ROOT`, given as `ENV`. `WF_VERIFY_REST=1` verifies the informer's answers and the open flags against
 * the records.
 */
import { runRecord } from '../testing.ts';
import { settingsOf, type Env } from '../src/config/config.store.ts';
import { describe, test, type TestContext } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import type { TaskPhase } from '../src/run.ts';
import { scratch } from 'test-kit/scratch';
import { promised } from './promised.ts';
import { Effect } from 'effect';
import { runGiven, runOver } from './placed.ts';
import { advanceRun, cancelRun, startRun, runWith as runEngine, gitPlaceLayer } from '../src/runner.ts';
import { metered } from '../src/meter/tally.store.ts';
import { meteredEngine } from '../src/meter/meter.verb.ts';
import { passStanding } from '../src/standing/standing.verb.ts';
import { passRead } from '../src/cap/cap.verb.ts';
import { passRevisions } from '../src/revisions/pin.verb.ts';
import { advancePass } from '../src/tick/advance.verb.ts';

const ROOT = scratch('wf-pass-calls-');
fs.mkdirSync(path.join(ROOT, 'runs'), { recursive: true });

const ENV: Env = { ...process.env, WF_ROOT: ROOT, WF_VERIFY_REST: '1', WF_MAX_CONCURRENT: undefined, WF_MAX_RUNS: undefined };
const runWith = runOver(runEngine, gitPlaceLayer, ENV);
const runPlaced = runGiven(gitPlaceLayer, ENV);

const SIGNED = { outcome: 'done', summary: 'did it', artifacts: [], needs: null };
const LOOPING = {
  type: 'object',
  properties: { findings: { type: 'array' }, again: { type: 'boolean' } },
  required: ['findings', 'again'],
  additionalProperties: false,
};

/** A repository with one commit on main. */
const aRepo = () => {
  const repo = fs.mkdtempSync(path.join(ROOT, 'repo-'));
  const git = (...args: string[]) =>
    execFileSync('git', ['-c', 'user.email=t@t', '-c', 'user.name=t', ...args], { cwd: repo, stdio: 'ignore' });
  git('init', '-q', '-b', 'main');
  git('commit', '-q', '--allow-empty', '-m', 'base');
  return repo;
};

/** A workflow folder of the steps given, each `name` with its frontmatter lines. */
const folder = (steps: Record<string, string>, extra: Record<string, string> = {}) => {
  const dir = fs.mkdtempSync(path.join(ROOT, 'wf-'));
  for (const [name, keys] of Object.entries(steps)) {
    fs.writeFileSync(path.join(dir, 'WORKFLOW.md'), '---\ndescription: A test workflow.\n---\n');
    fs.writeFileSync(path.join(dir, `${name}.md`), `---\nkind: step\nplace: git\n${keys ? `${keys}\n` : ''}---\n${name} it\n`);
  }
  for (const [name, text] of Object.entries(extra)) fs.writeFileSync(path.join(dir, name), text);
  return dir;
};

/** `nemia start` over a fresh repository, its steps working in worktrees of its own. */
const started = async (dir: string) => await runPlaced(startRun({ brief: 'add a flag', repo: aRepo(), workflowDir: dir }));

/**
 * An engine board a test settles by hand, which writes down each call made of it — its verb and the task it names — in order (`calls`).
 * A task filed is pending until settled; a settled one carries its closeout and its exit code on its one attempt, and its own session.
 */
const board = () => {
  const tasks = new Map<string, { spec: { id: string; brief: string }; phase: TaskPhase; closeout?: unknown; exitCode?: number }>();
  const calls: string[] = [];
  const e = promised({
    view: async (id: string) => {
      calls.push(`view ${id}`);
      const t = tasks.get(id);
      const settled = t && ['succeeded', 'failed', 'stopped'].includes(t.phase) ? t.phase : null;
      return {
        id,
        phase: t?.phase ?? 'pending',
        sessionId: t ? 's' : null,
        state: {
          brief: t?.spec.brief ?? '',
          settled,
          stopRequested: false,
          said: [],
          attempts:
            !t || t.phase === 'pending'
              ? []
              : [{ n: 1, ended: null, nativeId: `native-${id}`, closeout: t.closeout, exitCode: t.exitCode ?? null, usage: null }],
        },
      };
    },
    file: async (spec: { id: string; brief: string }) => {
      calls.push(`file ${spec.id}`);
      tasks.set(spec.id, { spec, phase: 'pending' });
      return spec.id;
    },
    stop: async (id: string) => {
      calls.push(`stop ${id}`);
    },
    close: async (id: string) => {
      calls.push(`close ${id}`);
    },
    answer: async (id: string) => {
      calls.push(`answer ${id}`);
    },
    logs: async (id: string) => {
      calls.push(`logs ${id}`);
      return '(no output yet)';
    },
    output: async (id: string, stream: string) => {
      calls.push(`output ${id} ${stream}`);
      return '';
    },
  });
  const settle = (id: string, phase: TaskPhase, closeout?: unknown, exitCode?: number) =>
    Object.assign(tasks.get(id)!, { phase, closeout, exitCode });
  return { e, calls, settle };
};

/**
 * One pass over the run, metered as `tick` meters it: the engine's calls it made, in order, each with the run's id cut to `R`, and the
 * meter's count of calls in the phases a pass asks the engine in: `journals`, a read, and `act`, which is also every pass's hand-off and
 * its asks set aside (`runs.settle`), each step's workspace cut, each worktree read against its lockfile before a try, a round or a check
 * is filed in it (`treeFor`), and the record written (`rewriteRun`).
 */
const pass = async (b: ReturnType<typeof board>, id: string) => {
  b.calls.length = 0;
  const { value, tallies } = await metered(() => runWith(meteredEngine(b.e), advanceRun(runRecord(ROOT, id))));
  assert.ok(tallies, 'the pass was metered');
  return {
    advanced: value,
    calls: b.calls.map((c) => c.replaceAll(id, 'R')),
    counted: { journals: tallies.kinds.journals.calls, act: tallies.kinds.act.calls },
  };
};

/** The rows of each table below, a claim each, told by the table's one test after its last row. */
type Rows = Array<[string, (t: TestContext) => void | Promise<void>]>;
const row = (rows: Rows, name: string, claim: (t: TestContext) => void | Promise<void>) => rows.push([name, claim]);
/** A table's rows, each a subtest of `t`. */
const told = (rows: Rows) => async () => {
  for (const [name, claim] of rows) test(name, claim);
};
const FILED: Rows = [];

row(FILED, 'a fresh step is filed with no look first; the step after it waits, unasked', async () => {
  const run = await started(folder({ implement: '', review: 'after: implement' }));
  const b = board();
  const p = await pass(b, run.id);
  assert.deepEqual(p.advanced.filed, ['implement']);
  assert.deepEqual(p.calls, ['file R-implement']);
  assert.deepEqual(
    p.counted,
    { journals: 0, act: 7 },
    'the hand-off, the cut of its workspace, its worktree read against its lockfile, the events told, its filing, the write and the asks',
  );

  const again = await pass(b, run.id);
  assert.deepEqual(again.calls, ['view R-implement'], 'a pass over a step in flight reads its task, and files nothing');
  assert.deepEqual(again.counted, { journals: 1, act: 3 }, 'the hand-off, the events told and the asks, with nothing written');
});

row(FILED, "a signed step's check is looked for, then filed; once it passes, the ready step after it is filed", async () => {
  const run = await started(folder({ implement: 'check: npm test', review: 'after: implement' }));
  const b = board();
  await pass(b, run.id);
  b.settle(`${run.id}-implement`, 'succeeded', SIGNED);

  const checking = await pass(b, run.id);
  assert.deepEqual(checking.advanced.checked, ['implement']);
  assert.deepEqual(checking.calls, ['view R-implement', 'view R-implement-check', 'view R-implement-check', 'file R-implement-check']);
  assert.deepEqual(
    checking.counted,
    { journals: 3, act: 6 },
    'the hand-off, its worktree read against its lockfile, the events told, the filing, the write and the asks',
  );

  b.settle(`${run.id}-implement-check`, 'succeeded', undefined, 0);
  const ready = await pass(b, run.id);
  assert.deepEqual(ready.advanced.filed, ['review']);
  assert.deepEqual(
    ready.calls,
    ['view R-implement', 'view R-implement-check', 'output R-implement-check stdout', 'output R-implement-check stderr', 'file R-review'],
    "the check's streams are read once each, for what the step after it is told the check said, its verdict off the view the pass read",
  );
  assert.deepEqual(ready.counted, { journals: 4, act: 7 }, "the two views, and the check's two streams");
});

row(FILED, 'a try its check refused is looked for, then filed, under its own id', async () => {
  const run = await started(folder({ implement: 'check: npm test\nretries: 1', review: 'after: implement' }));
  const b = board();
  await pass(b, run.id);
  b.settle(`${run.id}-implement`, 'succeeded', SIGNED);
  await pass(b, run.id);
  b.settle(`${run.id}-implement-check`, 'failed', undefined, 1);

  const tried = await pass(b, run.id);
  assert.deepEqual(tried.advanced.tried, ['implement']);
  assert.deepEqual(tried.calls, [
    'view R-implement',
    'view R-implement-check',
    'view R-implement-try2',
    'view R-implement-try2',
    'output R-implement-check stdout',
    'output R-implement-check stderr',
    'file R-implement-try2',
  ]);
  assert.deepEqual(tried.counted, { journals: 6, act: 6 }, 'the check it refused read for its brief');
});

row(FILED, 'a round the looping step asked for is looked for, then filed, under its target’s next try', async () => {
  const run = await started(
    folder(
      { implement: '', review: 'after: implement\noutput: review.schema.json\nloop: implement' },
      { 'review.schema.json': JSON.stringify(LOOPING) },
    ),
  );
  const b = board();
  await pass(b, run.id);
  b.settle(`${run.id}-implement`, 'succeeded', SIGNED);
  await pass(b, run.id);
  b.settle(`${run.id}-review`, 'succeeded', { ...SIGNED, findings: [], again: true });

  const looped = await pass(b, run.id);
  assert.deepEqual(looped.advanced.looped, ['review']);
  assert.deepEqual(looped.calls, [
    'view R-implement',
    'view R-review',
    'view R-implement-try2',
    'view R-implement-try2',
    'file R-implement-try2',
  ]);
  assert.deepEqual(looped.counted, { journals: 4, act: 6 });
});

row(FILED, 'a try and a round due on one pass: the try is filed first, then the round, each looked for before', async () => {
  const run = await started(
    folder(
      {
        implement: '',
        review: 'after: implement\noutput: review.schema.json\nloop: implement',
        docs: 'check: npm test\nretries: 1',
      },
      { 'review.schema.json': JSON.stringify(LOOPING) },
    ),
  );
  const b = board();
  await pass(b, run.id);
  b.settle(`${run.id}-implement`, 'succeeded', SIGNED);
  b.settle(`${run.id}-docs`, 'succeeded', SIGNED);
  await pass(b, run.id);
  b.settle(`${run.id}-review`, 'succeeded', { ...SIGNED, findings: [], again: true });
  b.settle(`${run.id}-docs-check`, 'failed', undefined, 1);

  const both = await pass(b, run.id);
  assert.deepEqual([both.advanced.tried, both.advanced.looped], [['docs'], ['review']]);
  assert.deepEqual(
    both.calls,
    [
      'view R-docs',
      'view R-docs-check',
      'view R-implement',
      'view R-review',
      'view R-implement-try2',
      'view R-docs-try2',
      'view R-docs-try2',
      'output R-docs-check stdout',
      'output R-docs-check stderr',
      'file R-docs-try2',
      'view R-implement-try2',
      'file R-implement-try2',
    ],
    "the pass's reads, then the try looked for and filed, then the round",
  );
  assert.deepEqual(
    both.counted,
    { journals: 10, act: 8 },
    'the try and the round each read their worktree against its lockfile first, in the act (`treeFor`)',
  );
});

row(FILED, "a cancelled run's task in flight is stopped by the pass, and nothing more is filed", async () => {
  const run = await started(folder({ implement: '', review: 'after: implement' }));
  const b = board();
  await pass(b, run.id);
  b.settle(`${run.id}-implement`, 'running');
  await runWith(b.e, cancelRun(run.id));

  const stopped = await pass(b, run.id);
  assert.deepEqual(stopped.advanced.filed, []);
  assert.deepEqual(stopped.calls, ['view R-implement', 'stop R-implement']);
  assert.deepEqual(stopped.counted, { journals: 1, act: 4 });
});

row(FILED, 'a step that follows one is filed on the pass that reads the first signed off, and no sooner', async () => {
  const run = await started(folder({ implement: '', ship: 'after: implement\ngate: true' }));
  const b = board();
  await pass(b, run.id);
  fs.writeFileSync(path.join(runRecord(ROOT, run.id).steps.implement.workspace!, 'flag.ts'), 'export const flag = true;\n');
  b.settle(`${run.id}-implement`, 'succeeded', SIGNED);
  const filed = await pass(b, run.id);
  assert.deepEqual(filed.advanced.filed, ['ship']);
  assert.deepEqual([filed.calls[0], filed.calls.at(-1)], ['view R-implement', 'file R-ship'], "the pass's read, then the filing");
});

describe(
  "what a pass calls of the engine, in order: each filing looked for first, a cancelled run's task stopped, a follower filed once its step signed off",
  told(FILED),
);

test("each question a pass asks its place is one call of its place phase, and each git process the place starts for it is counted once there, no other process started: the standing, the checkout's follow, a worktree's make, a hand-off", async (t) => {
  const run = await started(folder({ implement: '', ship: 'after: implement\ngate: true' }));
  const b = board();
  const bin = fs.mkdtempSync(path.join(ROOT, 'bin-'));
  const ran = path.join(bin, 'ran');
  const real = execFileSync('sh', ['-c', 'command -v git'], { encoding: 'utf8' }).trim();
  fs.writeFileSync(path.join(bin, 'git'), `#!/bin/sh\necho git >> '${ran}'\nexec '${real}' "$@"\n`, { mode: 0o755 });
  const was = process.env.PATH;
  process.env.PATH = `${bin}${path.delimiter}${was ?? ''}`;
  t.onTestFinished(() => {
    process.env.PATH = was;
  });
  const gitRan = () => (fs.existsSync(ran) ? fs.readFileSync(ran, 'utf8').split('\n').filter(Boolean).length : 0);
  const placed = async () => {
    const e = meteredEngine(b.e);
    const program = Effect.gen(function* () {
      const runs = [runRecord(ROOT, run.id)];
      const read = passRead(ROOT, e, runs, settingsOf(ENV), yield* passStanding(runs), yield* passRevisions(), []);
      return (yield* advancePass(e, runs[0], undefined, read)).advanced;
    });
    const before = gitRan();
    const { value, tallies } = await metered(() => runWith(e, program));
    const all = Object.values(tallies!.kinds).reduce((n, k) => n + k.spawned, 0);
    return { advanced: value, calls: tallies!.kinds.place.calls, spawned: tallies!.kinds.place.spawned, all, git: gitRan() - before };
  };

  const filed = await placed();
  assert.deepEqual(filed.advanced.filed, ['implement']);
  assert.equal(
    filed.calls,
    4,
    "four questions: the standing, the follow of the checkout before implement is cut, the make of implement's worktree, and what it needs besides itself",
  );
  assert.ok(filed.git >= 3, `each of them ran git: ${filed.git}`);
  assert.deepEqual(
    [filed.spawned, filed.all],
    [filed.git, filed.git],
    'every git process is counted once, in the place phase, and nothing else is',
  );

  b.settle(`${run.id}-implement`, 'running');
  assert.equal((await placed()).calls, 1, 'a pass over a step in flight asks the standing alone, and not what its workspace needs');

  fs.writeFileSync(path.join(runRecord(ROOT, run.id).steps.implement.workspace!, 'flag.ts'), 'export const flag = true;\n');
  b.settle(`${run.id}-implement`, 'succeeded', SIGNED);
  const handed = await placed();
  assert.equal(runRecord(ROOT, run.id).steps.implement.handedOff, `${run.id}-implement`, 'implement was handed off on this pass');
  assert.equal(
    handed.calls,
    4,
    'four questions: the standing, the hand-off of what implement left, the heads read again since the hand-off moved its branch, and what the checkout ship is filed in needs besides itself',
  );
  assert.deepEqual([handed.spawned, handed.all], [handed.git, handed.git]);
});
