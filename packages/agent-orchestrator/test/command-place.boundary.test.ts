/**
 * Where a command node (`run:`) works, on real folders and real git: each command runs on the runtime's own command harness, in the
 * workspace the pass filed it in, and each session is settled by hand on the stand-in. First in a run, it is given a workspace of the
 * run's with the run's inputs, never the person's clone; after a step, it runs where that step worked; and the step after it continues
 * there and finds what it wrote, committed on the run's branch in a repository run.
 *
 * The store is the file's own, at `ROOT`, given as `ENV`.
 */
import { rewriteRun, runRecord } from '../testing.ts';
import { describe, test, type TestContext } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { Effect } from 'effect';
import { testEngine, until, WAITED } from 'agent-runtime/testing';
import { scratch } from 'test-kit/scratch';
import { allowBare } from 'test-kit/unwalled';
import { eachTest, runGiven, runOver } from './placed.ts';
import { TEAM } from './team.ts';
import { advanceRun, CONDITION, gitPlaceLayer, OWNER, retryRun, runWith as runEngine, startRun } from '../src/runner.ts';
import { engine, engineOf, type Engine } from '../src/runtime-client.ts';
import type { Env } from '../src/config/config.store.ts';

const ROOT = scratch('wf-command-place-');
fs.mkdirSync(path.join(ROOT, 'runs'), { recursive: true });
fs.cpSync(path.join(TEAM, 'agents'), path.join(ROOT, 'agents'), { recursive: true });
fs.cpSync(path.join(TEAM, 'skills'), path.join(ROOT, 'skills'), { recursive: true });
allowBare(ROOT);

const ENV: Env = { ...process.env, WF_ROOT: ROOT, WF_MAX_CONCURRENT: undefined, WF_MAX_RUNS: undefined, WF_VERIFY_REST: '1' };
const runWith = runOver(runEngine, gitPlaceLayer, ENV);
const runPlaced = runGiven(gitPlaceLayer, ENV);
const sessions = eachTest(testEngine);

const git = (cwd: string, ...args: string[]) =>
  execFileSync('git', ['-c', 'user.email=t@t', '-c', 'user.name=t', ...args], {
    cwd,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  }).trim();

/** The stand-in `hand`, whose sessions a test settles, with each command task filed on `real`, the daemon's own engine, in its place. */
const commandsOn = (real: Engine, hand: Engine) => {
  const commands = new Set<string>();
  const of = (id: string | undefined) => (id !== undefined && commands.has(id) ? real : hand);
  return {
    ...hand,
    file: (spec) => {
      if (spec.harness === 'command' && spec.id !== undefined) commands.add(spec.id);
      return of(spec.id).file(spec);
    },
    view: (id) => of(id).view(id),
    output: (id, ...rest) => of(id).output(id, ...rest),
    logs: (id, ...rest) => of(id).logs(id, ...rest),
    list: (ids) =>
      Effect.zipWith(
        hand.list(ids?.filter((id) => !commands.has(id))),
        real.list(ids === undefined ? [...commands] : ids.filter((id) => commands.has(id))),
        (a, b) => ({ ...a, views: [...a.views, ...b.views], unreadable: [...a.unreadable, ...b.unreadable] }),
      ),
  } satisfies Engine as Engine;
};

/** The steps of a workflow, each by its name: a command's line, or a session's where it has none, and its other lines of frontmatter. */
type Nodes = Readonly<Record<string, { readonly run?: string; readonly lines?: readonly string[] }>>;

/** A workflow folder of `nodes`, each working in `place`. */
const workflowOf = (place: 'git' | 'folder', nodes: Nodes) => {
  const dir = fs.mkdtempSync(path.join(ROOT, 'wf-'));
  fs.writeFileSync(path.join(dir, 'WORKFLOW.md'), '---\ndescription: A test workflow.\n---\n');
  for (const [name, { run, lines = [] }] of Object.entries(nodes)) {
    const kind = lines.some((line) => line.startsWith('waitsFor:')) ? 'wait' : run === undefined ? 'step' : 'command';
    const own = [
      ...(kind === 'wait' ? [] : ['agent: implementer']),
      ...(run === undefined ? [] : [`run: ${JSON.stringify(run)}`]),
      ...lines,
    ];
    fs.writeFileSync(
      path.join(dir, `${name}.md`),
      `---\nkind: ${kind}\nplace: ${place}\n${own.join('\n')}\n---\n${kind === 'step' ? `${name} it\n` : ''}`,
    );
  }
  return dir;
};

/** The example the docs show (`wf-examples/prepare`), copied with its nodes working in `place`, its agent beside the team's. */
const exampleIn = (place: 'git' | 'folder') => {
  const dir = fs.mkdtempSync(path.join(ROOT, 'wf-'));
  const examples = path.join(import.meta.dirname, '..', 'wf-examples');
  const from = path.join(examples, 'prepare');
  fs.copyFileSync(path.join(examples, 'agents', 'writer.md'), path.join(ROOT, 'agents', 'writer.md'));
  for (const name of fs.readdirSync(from)) {
    const text = fs.readFileSync(path.join(from, name), 'utf8');
    fs.writeFileSync(path.join(dir, name), text.replace('place: folder\n', `place: ${place}\n`));
  }
  return dir;
};

/** A person's clone with one commit. */
const aClone = () => {
  const repo = fs.mkdtempSync(path.join(ROOT, 'repo-'));
  git(repo, 'init', '-q', '-b', 'main');
  fs.writeFileSync(path.join(repo, 'a.ts'), 'export const a = 1;\n');
  git(repo, 'add', '-A');
  git(repo, 'commit', '-q', '-m', 'a');
  return repo;
};

/** What a person would find changed in their clone: its status, its head, its branch and its files. */
const cloneNow = (repo: string) => ({
  status: git(repo, 'status', '--porcelain'),
  head: git(repo, 'rev-parse', 'HEAD'),
  branch: git(repo, 'branch', '--show-current'),
  files: fs.readdirSync(repo).sort(),
});

/**
 * A run of `nodes`, or of the workflow folder they are given as, with its first pass made, and what a walk does to it, each
 * ending on a pass: `ran` runs a command to its end and answers its exit code, `signed` signs a session off, having written files where
 * it works, `written` writes a wait node's condition True, and `met` passes the check that read it.
 */
async function started(t: TestContext, place: 'git' | 'folder', nodes: Nodes | string, inputs: readonly string[] = []) {
  const real = engine(ENV);
  const hand = sessions();
  const e = commandsOn(real, engineOf(hand.layer));
  const repo = place === 'git' ? aClone() : undefined;
  const workflowDir = typeof nodes === 'string' ? nodes : workflowOf(place, nodes);
  const { id } = await runPlaced(
    startRun({ brief: 'prepare it', workflowDir, inputs: [...inputs], ...(repo === undefined ? {} : { repo }) }),
  );
  const before = repo === undefined ? undefined : cloneNow(repo);
  const record = () => runRecord(ROOT, id);
  const at = (step: string) => {
    const { workspace } = record().steps[step] ?? {};
    assert.ok(workspace, `${step} has a workspace on its record`);
    return workspace;
  };
  const pass = () => runWith(e, advanceRun(record()));
  const ran = async (step: string) => {
    const taskId = record().steps[step]?.taskId;
    assert.ok(taskId, `${step} is filed`);
    const ended = await until(
      t,
      async () => {
        await Effect.runPromise(real.tick());
        const v = await Effect.runPromise(real.view(taskId));
        return v.state.settled ? v : false;
      },
      () => `${taskId} settled`,
      { everyMs: 50 },
    );
    await pass();
    return ended.state.attempts.at(-1)?.exitCode;
  };
  const signed = (step: string, files: Readonly<Record<string, string>> = {}) => {
    for (const [name, text] of Object.entries(files)) fs.writeFileSync(path.join(at(step), name), text);
    const taskId = record().steps[step]?.taskId ?? '';
    hand.settle(taskId, 'succeeded', { closeout: { outcome: 'done', summary: 'did it', artifacts: [], needs: null }, exitCode: 0 });
    return pass();
  };
  const written = async (step: string, name: string) => {
    const said = { runId: id, step, condition: name, status: 'True' as const, try: 1, message: 'go', caller: OWNER };
    await runWith(e, CONDITION.handler(said));
    await pass();
  };
  const met = (step: string) => {
    hand.settle(record().steps[step]?.check?.taskId ?? '', 'succeeded', { exitCode: 0 });
    return pass();
  };
  const read = (step: string, file: string) => fs.readFileSync(path.join(at(step), file), 'utf8');
  const head = (step: string) => git(at(step), 'rev-parse', 'HEAD');
  const cloneUntouched = () => assert.deepEqual(repo === undefined ? undefined : cloneNow(repo), before, "the person's clone is as it was");
  await pass();
  return { id, e, repo, record, at, pass, ran, signed, written, met, read, head, cloneUntouched };
}

/** A command that says where it runs, in the file `<name>.txt`. */
const WRITES = (name: string) => `pwd > ${name}.txt`;

/** A file a person hands a run with `nemia start --input`. */
const NOTES = path.join(ROOT, 'notes.md');
fs.writeFileSync(NOTES, 'the tides\n');

describe('a command node in a folder run', () => {
  test(
    'first, as the docs show it, it has a folder of the run with its inputs, and the next step finds there what it wrote',
    WAITED,
    async (t) => {
      const w = await started(t, 'folder', exampleIn('folder'), [NOTES]);
      assert.equal(await w.ran('prepare'), 0);
      assert.equal(w.at('prepare'), path.join(ROOT, 'runs', w.id, 'work', 'prepare'));
      assert.equal(w.at('write'), w.at('prepare'));
      assert.equal(w.read('write', 'files.txt'), 'notes.md\n');
    },
  );

  test('between two sessions, it runs in the folder of the one before, and the one after has the files of both', WAITED, async (t) => {
    const nodes = { one: {}, mid: { run: WRITES('mid'), lines: ['after: one'] }, last: { lines: ['after: mid'] } };
    const w = await started(t, 'folder', nodes);
    await w.signed('one', { 'one.txt': '1' });
    assert.equal(await w.ran('mid'), 0);
    assert.deepEqual([w.at('mid'), w.at('last')], [w.at('one'), w.at('one')]);
    assert.deepEqual([w.read('last', 'one.txt'), w.read('last', 'mid.txt').trim()], ['1', w.at('one')]);
  });

  test('a step after the session and the command is given the files of both where it found them before', WAITED, async (t) => {
    const nodes = { one: {}, mid: { run: WRITES('mid'), lines: ['after: one'] }, last: { lines: ['after: one, mid'] } };
    const w = await started(t, 'folder', nodes);
    await w.signed('one', { 'one.txt': '1' });
    await w.ran('mid');
    assert.deepEqual(fs.readdirSync(path.join(w.at('last'), 'given', 'from', 'one')).sort(), ['mid.txt', 'one.txt']);
  });

  test('tried again after it failed, it runs in the folder of its first try', WAITED, async (t) => {
    const nodes: Nodes = {
      prepare: { run: 'echo tried >> tries.txt; test "$(wc -l < tries.txt)" -gt 1' },
      write: { lines: ['after: prepare'] },
    };
    const w = await started(t, 'folder', nodes);
    assert.equal(await w.ran('prepare'), 1);
    const first = w.at('prepare');
    await runWith(w.e, retryRun(w.id, 'prepare', { mode: 'fresh' }));
    await w.pass();
    assert.equal(await w.ran('prepare'), 0);
    assert.deepEqual([w.at('prepare'), w.at('write')], [first, first]);
  });
});

describe('a command node in a repository run', () => {
  test("the docs' example works there too: its file is committed for the next step, and the clone is untouched", WAITED, async (t) => {
    const w = await started(t, 'git', exampleIn('git'), [NOTES]);
    assert.equal(await w.ran('prepare'), 0);
    assert.equal(w.at('write'), w.at('prepare'));
    assert.equal(w.read('write', 'files.txt'), 'notes.md\n');
    assert.equal(git(w.at('write'), 'log', '-1', '--format=', '--name-only'), 'files.txt', 'the inputs handed in are not committed');
    w.cloneUntouched();
  });

  test(
    "first, it runs in a worktree of the run, its file is committed there for the next step, and the person's clone is untouched",
    WAITED,
    async (t) => {
      const w = await started(t, 'git', { prepare: { run: WRITES('ready') }, write: { lines: ['after: prepare'] } });
      assert.equal(await w.ran('prepare'), 0);
      const worktree = path.join(ROOT, 'worktrees', w.id, 'run');
      assert.deepEqual([w.at('prepare'), w.at('write')], [worktree, worktree]);
      assert.equal(w.read('write', 'ready.txt').trim(), fs.realpathSync(worktree));
      assert.equal(git(worktree, 'branch', '--show-current'), `wf/${w.id}/run`);
      assert.equal(git(worktree, 'log', '-1', '--format=', '--name-only'), 'ready.txt');
      assert.ok(git(worktree, 'log', '-1', '--format=%s').startsWith('prepare:'), 'the commit is under its name');
      w.cloneUntouched();
    },
  );

  test('between two sessions, the one after continues in the same worktree with what it wrote', WAITED, async (t) => {
    const nodes = { one: {}, mid: { run: WRITES('mid'), lines: ['after: one'] }, last: { lines: ['after: mid'] } };
    const w = await started(t, 'git', nodes);
    await w.signed('one', { 'one.txt': '1' });
    assert.equal(await w.ran('mid'), 0);
    assert.deepEqual([w.at('mid'), w.at('last')], [w.at('one'), w.at('one')]);
    assert.deepEqual([w.read('last', 'one.txt'), w.read('last', 'mid.txt').trim()], ['1', fs.realpathSync(w.at('one'))]);
    w.cloneUntouched();
  });

  test('a step after the session and the command is cut a merge that holds the files of both', WAITED, async (t) => {
    const nodes = { one: {}, mid: { run: WRITES('mid'), lines: ['after: one'] }, last: { lines: ['after: one, mid'] } };
    const w = await started(t, 'git', nodes);
    await w.signed('one', { 'one.txt': '1' });
    await w.ran('mid');
    assert.notEqual(w.at('last'), w.at('one'));
    assert.equal(w.read('last', 'one.txt'), '1');
    assert.ok(w.read('last', 'mid.txt'));
    assert.equal(git(w.at('last'), 'status', '--porcelain'), '');
  });

  test('two commands after one step each hand on to a session of their own, never both in one worktree', WAITED, async (t) => {
    const nodes = {
      one: {},
      left: { run: WRITES('left'), lines: ['after: one'] },
      right: { run: WRITES('right'), lines: ['after: one'] },
      'to-left': { lines: ['after: left'] },
      'to-right': { lines: ['after: right'] },
    };
    const w = await started(t, 'git', nodes);
    await w.signed('one');
    await w.ran('left');
    await w.ran('right');
    assert.deepEqual([w.at('left'), w.at('right')], [w.at('one'), w.at('one')]);
    assert.equal(new Set([w.at('one'), w.at('to-left'), w.at('to-right')]).size, 3);
    assert.ok(w.read('to-left', 'left.txt'));
    assert.ok(w.read('to-right', 'right.txt'));
  });

  test(
    'a try filed over a record with no workspace, by a pass that died before writing it, gets its place and is followed there',
    WAITED,
    async (t) => {
      const nodes: Nodes = {
        prepare: { run: 'echo tried >> tries.txt; test "$(wc -l < tries.txt)" -gt 1' },
        write: { lines: ['after: prepare'] },
      };
      const w = await started(t, 'git', nodes);
      assert.equal(await w.ran('prepare'), 1);
      const { workspace, branch, ...bare } = w.record().steps.prepare ?? { taskId: null };
      const died = { ...w.record(), steps: { ...w.record().steps, prepare: bare } };
      const again = async () => {
        rewriteRun(ROOT, died);
        await runWith(w.e, retryRun(w.id, 'prepare', { mode: 'fresh' }));
        await w.pass();
        return w.record().steps.prepare;
      };
      const filed = await again();
      const taken = await again();
      assert.notEqual(filed?.taskId, bare.taskId);
      assert.deepEqual([taken?.taskId, taken?.workspace, taken?.branch], [filed?.taskId, workspace, branch]);
      assert.equal(await w.ran('prepare'), 0);
      assert.equal(w.at('write'), workspace);
      assert.equal(w.read('write', 'tries.txt'), 'tried\ntried\n');
      w.cloneUntouched();
    },
  );

  test(
    "a wait node's record that names the clone, as one was written before, gives a command nothing to run in there",
    WAITED,
    async (t) => {
      const nodes = {
        one: {},
        ready: { lines: ['after: one', 'waitsFor: [ready]'] },
        mid: { run: WRITES('mid'), lines: ['after: ready'] },
      };
      const w = await started(t, 'git', nodes);
      await w.signed('one');
      await w.written('ready', 'ready');
      const run = w.record();
      const { branch: _, ...ready } = run.steps.ready ?? { taskId: null };
      rewriteRun(ROOT, { ...run, steps: { ...run.steps, ready: { ...ready, workspace: w.repo } } });
      await w.met('ready');
      assert.equal(await w.ran('mid'), 0);
      assert.equal(w.at('mid'), w.at('one'));
      w.cloneUntouched();
    },
  );
});

/** A review, a command on each side of a landing, and the landing: the end of a workflow that builds a change. */
const LANDING: Nodes = {
  implement: {},
  review: { lines: ['after: implement'] },
  accept: { run: 'true', lines: ['after: review'] },
  land: { lines: ['after: accept', 'waitsFor: [landed]'] },
  after: { run: 'true', lines: ['after: land'] },
};

describe('a command that writes nothing moves no branch', () => {
  test('the commit that is judged is the commit that lands, before and after the command on each side of it', WAITED, async (t) => {
    const w = await started(t, 'git', LANDING);
    await w.signed('implement', { 'b.ts': 'export const b = 2;\n' });
    const judged = w.head('implement');
    await w.signed('review');
    assert.equal(w.head('review'), judged);
    assert.equal(await w.ran('accept'), 0);
    assert.equal(w.record().steps.accept?.handedOff, `${w.id}-accept`, 'the command before the landing is handed off');
    assert.equal(w.head('accept'), judged);
    await w.written('land', 'landed');
    await w.met('land');
    assert.equal(await w.ran('after'), 0);
    assert.equal(w.record().steps.after?.handedOff, `${w.id}-after`, 'the command after the landing is handed off');
    assert.deepEqual([w.at('after'), w.head('after')], [w.at('implement'), judged]);
    w.cloneUntouched();
  });

  test(
    'a file something else left in the worktree is committed by that command, under its name, before the landing is asked',
    WAITED,
    async (t) => {
      const w = await started(t, 'git', LANDING);
      await w.signed('implement', { 'b.ts': 'export const b = 2;\n' });
      await w.signed('review');
      const judged = w.head('review');
      fs.writeFileSync(path.join(w.at('review'), 'coverage.txt'), '100\n');
      await w.ran('accept');
      assert.equal(git(w.at('accept'), 'rev-parse', 'HEAD^'), judged);
      assert.ok(git(w.at('accept'), 'log', '-1', '--format=%s').startsWith('accept:'));
      assert.ok(w.record().steps.land?.check?.taskId, 'the landing is laid on the pass that committed it');
    },
  );
});
