/**
 * `to decide` on the board: what a person has to decide about a run's result, as the api carries it on the list and on a run's detail —
 * a step at its gate with the command that approves it, or a result branch nobody merged — and the facts under the result on
 * `GET /api/runs/:runId/decision`: where each branch stands, and how much it changed; and, once it is merged and nothing is left to decide,
 * what it changed still, on the run's record read (`?include=changed`).
 *
 * The words are the package's (`toDecide`, `toDecideWords`, `branchWord`, `countsLine`), and the branches are read off a real repository.
 * Every `git` the api runs is noted, so a test can say which runs one is asked about: the list is polled every five seconds.
 *
 * At shipped defaults: the api's own engine over the harness's scratch store (`root`), which this file seeds, and the harness's fake
 * `claude` (test/harness.ts) first on PATH.
 */
import { root } from '../../test/harness.ts';
import { describe, test } from 'vitest';
import { story } from 'test-kit/checkpoints';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { scratch } from 'test-kit/scratch';
import type { RunChanged, RunDecision, RunRecordRead } from 'objects';
import { listedOf as listed, objectOf } from '../../test/run-reads.ts';
import { app } from '../app.ts';
import { engine, passStanding } from 'agent-orchestrator';
import { runWith } from '../../test/builtin-place.ts';
import { keepSteps, plantAsk, plantMarker, plantRun, runsNow, runText, taskJournalWritten } from 'agent-orchestrator/testing';

/** The real `git`, behind one first on PATH that notes each call in `gitCalls` and runs it: what says which runs the api asks git about. */
const realGit = execFileSync('sh', ['-c', 'command -v git'], { encoding: 'utf8' }).trim();
const bin = scratch('nemia-api-to-decide-bin-');
const gitCalls = path.join(bin, 'git-calls');
fs.writeFileSync(path.join(bin, 'git'), `#!/bin/sh\necho "$*" >> '${gitCalls}'\nexec '${realGit}' "$@"\n`, { mode: 0o755 });
process.env.PATH = `${bin}${path.delimiter}${process.env.PATH}`;
const gitCount = () => (fs.existsSync(gitCalls) ? fs.readFileSync(gitCalls, 'utf8').split('\n').filter(Boolean).length : 0);

const git = (repo: string, ...args: string[]) =>
  execFileSync(
    'git',
    ['-c', 'user.email=t@t', '-c', 'user.name=t', '-c', 'commit.gpgsign=false', '-c', 'core.hooksPath=/dev/null', ...args],
    { cwd: repo, encoding: 'utf8' },
  );

const write = (file: string, text: string) => {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text);
};

/** A repository with a file on `main`. Its base's sha. */
function aRepo() {
  const repo = fs.mkdtempSync(path.join(root, 'repo-'));
  git(repo, 'init', '-q', '-b', 'main');
  write(path.join(repo, 'README.md'), '# app\n');
  git(repo, 'add', '-A');
  git(repo, 'commit', '-q', '-m', 'base');
  return { repo, base: git(repo, 'rev-parse', 'HEAD').trim() };
}

/** A branch off main with one commit of work on it; the checkout is left on main. */
function branchOff(repo: string, branch: string, file: string, text: string) {
  git(repo, 'checkout', '-q', '-b', branch);
  write(path.join(repo, file), text);
  git(repo, 'add', '-A');
  git(repo, 'commit', '-q', '-m', `the work of ${branch}`);
  git(repo, 'checkout', '-q', 'main');
}

/**
 * A pass's read of where every run's branches stand, written to `standing.json` as the tick writes it: what the list and a run's page read,
 * with no `git` of their own.
 */
const aPass = () => runWith(engine(process.env), passStanding(runsNow(root).runs.list()));

/** The tick's last reading, gone: no pass has read where anything stands. */
const noPass = () => fs.rmSync(path.join(root, 'standing.json'), { force: true });

const at = '2026-09-17T09:00:00.000Z';
const jsonl = (lines: object[]) => lines.map((line) => `${JSON.stringify(line)}\n`).join('');

/** A step's task that ran once and signed off done. */
const signedOff = (taskId: string, cwd: string) =>
  taskJournalWritten(
    root,
    taskId,
    jsonl([
      { kind: 'filed', at, brief: 'Do it.', cwd, maxAttempts: 1, harness: 'codex' },
      { kind: 'starting', at, attempt: 1 },
      { kind: 'spawned', at, attempt: 1 },
      {
        kind: 'ended',
        at,
        attempt: 1,
        sessionId: `ae/${taskId}/1`,
        observed: 'done',
        reason: 'harness',
        closeout: { outcome: 'done', summary: 'Did it.', needs: null, artifacts: [] },
      },
      { kind: 'settled', at, outcome: 'succeeded' },
    ]),
  );

/** A step's task filed and spawned, still going. */
const running = (taskId: string, cwd: string) =>
  taskJournalWritten(
    root,
    taskId,
    jsonl([
      { kind: 'filed', at, brief: 'Do it.', cwd, maxAttempts: 1, harness: 'codex' },
      { kind: 'starting', at, attempt: 1 },
      { kind: 'spawned', at, attempt: 1 },
    ]),
  );

/** A workflow whose one step is gated: a person's approval is what it waits on once it has signed off. */
const GATED = [{ name: 'implement', after: [], body: 'Implement it.', harness: 'codex', gate: true }];
/** A workflow that says nothing about what happens when the work is done: its branch is a person's. */
const PLAIN = [{ name: 'implement', after: [], body: 'Implement it.', harness: 'codex' }];

function writeRun(run: { id: string; repo: string; baseRef: string } & Record<string, unknown>) {
  plantRun(
    root,
    run.id,
    JSON.stringify(
      {
        workspace: run.repo,
        branch: 'main',
        isolate: true,
        brief: 'Decide it',
        createdAt: at,
        workflowDir: path.join(root, 'no-such-workflow'),
        ...run,
      },
      null,
      2,
    ),
  );
}

/** The run object of `id` (`GET /api/runs/:id`), what `nemia show` prints. */
const detailOf = (id: string) => objectOf(app, id);
/** The status of `id` as the RunList (`GET /api/runs`) judges it. */
const listedOf = async (id: string) => (await listed(app, id)).status;
const decisionOf = async (id: string) => (await (await app.request(`/api/runs/${id}/decision`)).json()) as RunDecision;
/** A decision with something to decide: where the branches stand, and the commands. */
const decidableOf = async (id: string) => {
  const decision = await decisionOf(id);
  assert.ok('commands' in decision, JSON.stringify(decision));
  return decision;
};

/** What the run `id` changed, as its record read answers it (`GET /api/runs/:name/record?include=changed`). */
const changedOf = async (id: string) => {
  const res = await app.request(`/api/runs/${id}/record?include=changed`);
  assert.equal(res.status, 200, await res.clone().text());
  return ((await res.json()) as RunRecordRead).changed;
};

const { repo, base } = aRepo();

describe('a run at its gate: `to decide` says the approval on the list and the page, the decision offers the approval and the send-back, and whether it still merges onto the base as the base moves', () => {
  const s = story(test);
  s.test(
    'a run at its gate: `to decide` says the step signed off at it and the command that approves it, on the list and on the detail — with no `git` asked about it',
    async () => {
      const id = 'r-ending';
      branchOff(repo, `wf/${id}/implement`, 'src/a.ts', 'export const a = 1;\n');
      signedOff(`${id}-implement`, repo);
      writeRun({
        id,
        repo,
        baseRef: base,
        stepsFiles: keepSteps(root, GATED),
        steps: { implement: { taskId: `${id}-implement`, branch: `wf/${id}/implement` } },
      });

      const before = gitCount();
      const detail = await detailOf(id);
      assert.deepEqual(
        detail.status.steps.map((s) => [s.name, s.message]),
        [['implement', 'awaiting approval']],
      );
      assert.deepEqual([detail.status.waitingOnYou, detail.status.waitingOnYouWords], [['implement'], ['approve implement']]);
      assert.deepEqual(
        detail.status.toDecide,
        {
          kind: 'approve',
          step: 'implement',
          back: ['implement'],
          onto: 'main',
          said: `implement has signed off at its gate — nemia approve ${id} implement`,
          command: `nemia approve ${id} implement`,
        },
        'what there is to decide is the step at its gate, and the command that approves it; a send-back asks the step itself',
      );
      assert.ok(
        detail.status.toDecide.said.endsWith(detail.status.toDecide.command),
        `the whole of nemia get runs's line ends with the command the board offers, so the two cannot drift apart: ${detail.status.toDecide.said}`,
      );
      assert.deepEqual((await listedOf(id)).toDecide, detail.status.toDecide, 'the list says the same, in the same words');
      assert.equal(gitCount(), before, 'no git call for a run at its gate: a gate says it is one to decide');
    },
  );
  s.test(
    'the decision of a run at its gate, once a pass has read where its branch stands, offers the approval and the send-back, then the merge and the drop a person may do by hand',
    async () => {
      await aPass();
      const { commands, standings } = await decidableOf('r-ending');
      assert.deepEqual(
        commands.map((c) => c.label),
        ['approve', 'send back', 'merge it', 'drop it'],
      );
      assert.deepEqual(
        commands.slice(0, 2).map((c) => c.command),
        [`nemia approve r-ending implement`, `nemia retry r-ending implement --message '<objection>'`],
      );
      assert.deepEqual(
        standings.map((b) => [b.branch, b.where]),
        [['wf/r-ending/implement', 'ahead']],
        "the result is the gated step's branch; read for the facts under the run, whatever the list is spared",
      );
    },
  );
  s.test(
    'whether the result still merges onto the base, as the base is now: clean, then the file it conflicts in once main has moved under it — and read on the decision, never on the list',
    async () => {
      const id = 'r-ending';
      const clean = await decidableOf(id);
      assert.deepEqual(
        clean.standings.map((s) => s.merge),
        [{ clean: true, said: 'merges cleanly onto main' }],
      );

      const tip = git(repo, 'rev-parse', 'HEAD').trim();
      write(path.join(repo, 'src/a.ts'), 'export const a = 2;\n');
      git(repo, 'add', '-A');
      git(repo, 'commit', '-q', '-m', 'main writes a.ts too');
      try {
        const before = gitCount();
        await listedOf(id);
        const listed = fs.readFileSync(gitCalls, 'utf8').split('\n').filter(Boolean).slice(before);
        assert.deepEqual(
          listed.filter((call) => call.startsWith('merge-tree')),
          [],
          'the list the Factory polls asks git no merge',
        );
        const read = gitCount();
        const conflicted = await decidableOf(id);
        assert.ok(
          fs
            .readFileSync(gitCalls, 'utf8')
            .split('\n')
            .filter(Boolean)
            .slice(read)
            .some((call) => call.startsWith('merge-tree')),
          "the decision's trial merge, run in the git place's own process, is counted: the list's none is no blind spot",
        );
        assert.deepEqual(
          conflicted.standings.map((s) => s.merge),
          [{ clean: false, conflicts: ['src/a.ts'], said: 'conflicts with main in 1 file: src/a.ts' }],
          'main moved under the branch, writing the same file otherwise: the branch is as it was, what it would find is not',
        );
        assert.equal(
          git(repo, 'status', '--porcelain'),
          '',
          "a trial in git's object store alone: the checkout and its index are as they were",
        );
        assert.equal(git(repo, 'rev-parse', '--abbrev-ref', 'HEAD').trim(), 'main', 'and main is still checked out');
      } finally {
        git(repo, 'reset', '-q', '--hard', tip);
      }
    },
  );
});

describe("a finished run's `to decide`, level-triggered: its branch ahead of the base until it is merged by hand, and nothing once its approved gate's branch is merged", () => {
  const s = story(test);
  s.test(
    'a finished run whose folder says nothing about landing: `to decide` is its branch ahead of the base, and the command is `nemia decide`',
    async () => {
      const id = 'r-plain';
      const branch = `wf/${id}/implement`;
      branchOff(repo, branch, 'src/b.ts', 'export const b = 2;\n');
      signedOff(`${id}-implement`, repo);
      writeRun({
        id,
        repo,
        baseRef: base,
        stepsFiles: keepSteps(root, PLAIN),
        steps: { implement: { taskId: `${id}-implement`, branch } },
      });

      noPass();
      const unread = await detailOf(id);
      assert.deepEqual(
        [unread.status.status, unread.status.toDecide],
        ['succeeded', null],
        'with no pass yet, where the branch stands is unread, and an unread branch decides nothing',
      );
      assert.equal((await listedOf(id)).toDecide, null, 'nor on the list');

      await aPass();
      const detail = await detailOf(id);
      assert.equal(detail.status.status, 'succeeded');
      assert.deepEqual(detail.status.waitingOnYou, [], 'no step waits on you: the run finished');
      assert.deepEqual(detail.status.toDecide, {
        kind: 'result',
        branches: [branch],
        said: `${branch} is ahead of main, and nothing has merged it — nemia decide ${id}`,
        command: `nemia decide ${id}`,
      });
      assert.deepEqual((await listedOf(id)).toDecide, detail.status.toDecide, 'the list says the same, in the same words');

      const { standings, commands } = await decidableOf(id);
      assert.deepEqual(
        standings,
        [
          {
            branch,
            where: 'ahead',
            commits: 1,
            said: `${branch} is ahead of main by 1 commit`,
            stat: '1 file: +1 −0',
            merge: { clean: true, said: 'merges cleanly onto main' },
          },
        ],
        'the facts under the result, as nemia decide prints them: where the branch stands, and how much it changed',
      );
      assert.deepEqual(
        commands.map((c) => c.label),
        ['merge it', 'drop it'],
        'the commands a person runs by hand, which this folder leaves to them',
      );
    },
  );
  s.test('level-triggered: a branch merged by hand stops being one to decide on the next pass, with nobody telling the run', async () => {
    const id = 'r-plain';
    const record = runText(root, id) ?? '';
    git(repo, 'merge', '-q', '--no-ff', '-m', `Merge ${id}`, `wf/${id}/implement`);
    try {
      await aPass();
      assert.equal((await detailOf(id)).status.toDecide, null, 'the branch is on the base: nothing left to decide');
      assert.equal((await listedOf(id)).toDecide, null);
      assert.equal(runText(root, id) ?? '', record, "and nothing is written on the run's record");
      const decided = await decisionOf(id);
      assert.match(
        'nothing' in decided ? decided.nothing : '',
        new RegExp(`^\\w+ — wf/${id}/implement merged into main$`),
        "nemia decide's own answer reads the same way",
      );
    } finally {
      git(repo, 'reset', '-q', '--hard', base);
    }
  });
  s.test(
    'an approved gate whose branch is merged leaves nothing to decide: its approval with no words, no `message` in it, as `nemia approve` writes one',
    async () => {
      const id = 'r-done';
      const branch = `wf/${id}/implement`;
      branchOff(repo, branch, 'src/c.ts', 'export const c = 3;\n');
      signedOff(`${id}-implement`, repo);
      writeRun({
        id,
        repo,
        baseRef: base,
        stepsFiles: keepSteps(root, GATED),
        steps: { implement: { taskId: `${id}-implement`, branch } },
      });
      plantAsk(root, id, 'approve-implement-1', JSON.stringify({ step: 'implement', try: 1, at }));
      git(repo, 'merge', '-q', '--no-ff', '-m', `Merge ${id}`, branch);
      await aPass();

      const detail = await detailOf(id);
      assert.deepEqual([detail.status.status, detail.status.waitingOnYou], ['succeeded', []]);
      assert.equal(detail.status.toDecide, null, 'approved, and its branch is on the base: nobody is handed anything');
      assert.equal((await listedOf(id)).toDecide, null);
    },
  );
});

describe('what a run changed, once it is merged', () => {
  const s = story(test);
  const own = aRepo();
  const id = 'r-changed';
  const branch = `wf/${id}/implement`;
  const planted = (more: object = {}) =>
    writeRun({
      id,
      repo: own.repo,
      baseRef: own.base,
      stepsFiles: keepSteps(root, PLAIN),
      steps: { implement: { taskId: `${id}-implement`, branch } },
      ...more,
    });
  const mainGains = (file: string) => {
    write(path.join(own.repo, file), 'theirs\n');
    git(own.repo, 'add', '-A');
    git(own.repo, 'commit', '-q', '-m', `main gains ${file}`);
    return git(own.repo, 'rev-parse', 'HEAD').trim();
  };
  let merged: RunChanged | undefined;

  s.test(
    'a merged run answers its files, lines and groups, with the commit it is at and the commit it is measured from, while its decision is nothing: the files main gained before and since are none of its own',
    async () => {
      branchOff(own.repo, branch, 'src/a.ts', 'export const a = 1;\nexport const b = 2;\n');
      const from = mainGains('before.txt');
      git(own.repo, 'checkout', '-q', branch);
      git(own.repo, 'merge', '-q', '--no-edit', 'main');
      git(own.repo, 'checkout', '-q', 'main');
      git(own.repo, 'merge', '-q', '--no-ff', '-m', `Merge ${id}`, branch);
      mainGains('since.txt');
      signedOff(`${id}-implement`, own.repo);
      planted();
      await aPass();

      assert.ok('nothing' in (await decisionOf(id)), 'nothing is left to decide');
      merged = await changedOf(id);
      assert.deepEqual(merged, {
        branches: [
          {
            branch,
            commit: git(own.repo, 'rev-parse', branch).trim(),
            from,
            files: 1,
            added: 2,
            removed: 0,
            binary: 0,
            groups: [{ name: 'src', files: 1, added: 2, removed: 0, binary: 0 }],
            pictures: [],
          },
        ],
      } satisfies RunChanged);
    },
  );
  s.test('with its branch deleted, the tip the run recorded answers the same, under the name of the branch', async () => {
    planted({ tips: { [branch]: git(own.repo, 'rev-parse', branch).trim() } });
    git(own.repo, 'branch', '-q', '-D', branch);
    assert.deepEqual(await changedOf(id), merged);
  });
  s.test('a branch nothing can read is not known, never one that changed no file', async () => {
    planted();
    const [gone] = (await changedOf(id))?.branches ?? [];
    assert.deepEqual([gone?.branch, gone && 'error' in gone], [branch, true], 'its branch deleted, and no tip recorded');
    planted({ repo: path.join(root, 'no-such-repository'), workspace: root });
    const [lost] = (await changedOf(id))?.branches ?? [];
    assert.deepEqual([lost?.branch, lost && 'error' in lost], [branch, true], 'its repository gone');
  });
});

test("the list runs no `git`, however often it is polled: where a branch stands, on the base or ahead of it, is read off the tick's last pass", async () => {
  const id = 'r-memo';
  const branch = `wf/${id}/implement`;
  branchOff(repo, branch, 'src/memo.ts', 'export const memo = 1;\n');
  signedOff(`${id}-implement`, repo);
  writeRun({ id, repo, baseRef: base, stepsFiles: keepSteps(root, PLAIN), steps: { implement: { taskId: `${id}-implement`, branch } } });
  git(repo, 'merge', '-q', '--no-ff', '-m', `Merge ${id}`, branch);
  await aPass();

  const first = gitCount();
  assert.equal((await listedOf(id)).toDecide, null, 'on the base, merged by a person before the board first read it, nothing to decide');
  assert.equal((await listedOf(id)).toDecide, null, 'and it still says nothing to decide');
  assert.equal(gitCount(), first, 'with no git call at all: the list reads what the pass read');

  const tried = JSON.parse(runText(root, id) ?? '') as {
    steps: Record<string, { taskId: string; tries?: unknown[] }>;
  };
  tried.steps.implement = { taskId: `${id}-implement-2`, branch, tries: [{ taskId: `${id}-implement`, cause: 'continue' }] } as never;
  signedOff(`${id}-implement-2`, repo);
  plantRun(root, id, JSON.stringify(tried, null, 2));
  git(repo, 'checkout', '-q', branch);
  write(path.join(repo, 'src/memo.ts'), 'export const memo = 2;\n');
  git(repo, 'commit', '-q', '-am', 'the second try');
  git(repo, 'checkout', '-q', 'main');
  await aPass();
  assert.equal(
    (await listedOf(id)).toDecide?.kind,
    'result',
    'a try of a finished step commits to the branch: the answer kept against the work the run filed is read again off the pass',
  );

  const ahead = 'wf/r-memo-ahead/implement';
  branchOff(repo, ahead, 'src/ahead.ts', 'export const ahead = 2;\n');
  signedOff('r-memo-ahead-implement', repo);
  writeRun({
    id: 'r-memo-ahead',
    repo,
    baseRef: base,
    stepsFiles: keepSteps(root, PLAIN),
    steps: { implement: { taskId: 'r-memo-ahead-implement', branch: ahead } },
  });
  assert.equal((await listedOf('r-memo-ahead')).toDecide, null, 'a run the last pass did not read decides nothing yet');
  await aPass();
  for (const poll of [1, 2]) {
    const before = gitCount();
    assert.equal((await listedOf('r-memo-ahead')).toDecide?.kind, 'result', `poll ${poll} says the branch is there to decide`);
    assert.equal(gitCount(), before, `poll ${poll} asks no git: the next pass reads it again`);
  }
});

test('nothing to decide, and no `git` asked, for a run still running, one still going at a step that waits on you, and one called off', async () => {
  const branch = 'wf/r-running/implement';
  branchOff(repo, branch, 'src/d.ts', 'export const d = 4;\n');
  running('r-running-implement', repo);
  writeRun({
    id: 'r-running',
    repo,
    baseRef: base,
    stepsFiles: keepSteps(root, PLAIN),
    steps: { implement: { taskId: 'r-running-implement', branch } },
  });

  writeRun({
    id: 'r-off',
    repo,
    baseRef: base,
    stepsFiles: keepSteps(root, PLAIN),
    steps: { implement: { taskId: 'r-plain-implement', branch: 'wf/r-plain/implement' } },
  });
  fs.mkdirSync(path.join(root, 'runs'), { recursive: true });
  plantMarker(root, 'r-off', 'cancelled', at);

  const before = gitCount();
  const running1 = await detailOf('r-running');
  assert.deepEqual([running1.status.status, running1.status.toDecide], ['running', null]);
  const off = await detailOf('r-off');
  assert.deepEqual([off.status.status, off.status.toDecide], ['cancelled', null]);
  assert.equal(gitCount(), before, 'a run still going, and one called off, are not at their result: git is asked nothing');

  const ahead = 'wf/r-ahead/implement';
  branchOff(repo, ahead, 'src/e.ts', 'export const e = 5;\n');
  signedOff('r-ahead-implement', repo);
  writeRun({
    id: 'r-ahead',
    repo,
    baseRef: base,
    stepsFiles: keepSteps(root, PLAIN),
    steps: { implement: { taskId: 'r-ahead-implement', branch: ahead } },
  });
  await aPass();
  assert.equal((await detailOf('r-ahead')).status.toDecide?.kind, 'result');
  assert.ok(gitCount() > before, "a pass reads a finished run's branch out of git, through the same PATH: the count counts");
});

test('at its gate, once a pass has read where the branches stand, the decision says each run in flight on the base its branch collides with, and in which files, in one trial merge for each', async () => {
  const own = aRepo();
  const runOn = (id: string, file: string, text: string, done: boolean, frozen = GATED) => {
    const branch = `wf/${id}/implement`;
    branchOff(own.repo, branch, file, text);
    (done ? signedOff : running)(`${id}-implement`, own.repo);
    const steps = { implement: { taskId: `${id}-implement`, branch } };
    writeRun({ id, repo: own.repo, baseRef: own.base, stepsFiles: keepSteps(root, frozen), steps });
  };
  runOn('r-gate', 'src/c.ts', 'export const c = 1;\n', true);
  runOn('r-flight', 'src/c.ts', 'export const c = 2;\n', false);
  runOn('r-apart', 'src/f.ts', 'export const f = 6;\n', false);
  await aPass();

  const read = gitCount();
  const { collisions, standings } = await decidableOf('r-gate');
  const trials = fs
    .readFileSync(gitCalls, 'utf8')
    .split('\n')
    .filter(Boolean)
    .slice(read)
    .filter((call) => call.startsWith('merge-tree'));
  assert.ok(collisions, 'a run at its gate carries its collisions');
  assert.deepEqual([...collisions.inFlight].sort(), ['r-apart', 'r-flight']);
  assert.deepEqual(
    collisions.colliding.map((c) => [c.run, c.branch, c.said]),
    [['r-flight', 'wf/r-flight/implement', "conflicts with r-flight's wf/r-flight/implement in 1 file: src/c.ts"]],
  );
  assert.equal(collisions.said, 'collides with 1 of the 2 runs in flight on main: r-flight');
  assert.deepEqual(
    standings.map((s) => s.merge),
    [{ clean: true, said: 'merges cleanly onto main' }],
    "the branch's merge onto the base is the collisions' own trial",
  );
  assert.equal(
    trials.length,
    3,
    `one trial onto the base and one onto each run in flight, the merge check not asked again: ${trials.join('\n')}`,
  );
});
