/**
 * The pictures a run's branch changed, on the git place: what its record's `changed` part lists (`runChangedOf`), and each read of one at
 * a commit (`CHANGED_FILE`), before the merge and after. Which pictures one file gives is proved by
 * `contracts/changed-pictures.contract.ts` and which reads are let by `contracts/gate-file-asked.contract.ts`; this holds that git's report
 * reaches both, and what is kept between reads: a list kept may only say yes.
 *
 * The store is the file's own, at `ROOT`, given as `ENV`.
 */
import { keepSteps, plantRun, runRecord } from '../testing.ts';
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { Effect } from 'effect';
import { scratch } from 'test-kit/scratch';
import { testEngine } from 'agent-runtime/testing';
import { eachTest, runOver } from './placed.ts';
import { unreadBy } from './place-over.ts';
import type { Env } from '../src/config/config.store.ts';
import { CHANGED_FILE } from '../src/changed-file/changed-file.verb.ts';
import { type ChangedMemo, changedMemo } from '../src/changed-file/changed-lists.verb.ts';
import { runChangedOf } from '../src/object/changed.verb.ts';
import { builtinGitPlace } from '../src/place/builtin.store.ts';
import { PlaceService } from '../src/place/place.store.ts';
import type { PlaceOutcome } from '../src/place/place.ts';
import { engineOf, runWith as runEngine } from '../src/runner.ts';
import { NotFound } from '../src/refusal/refusal.ts';

const ROOT = scratch('wf-changed-file-');
const ENV: Env = { ...process.env, WF_ROOT: ROOT };
const engine = eachTest(testEngine);

/** Files to write by path, or null to remove. */
type Files = Readonly<Record<string, string | null>>;

const git = (cwd: string, ...args: string[]) =>
  execFileSync('git', ['-c', 'user.email=t@t', '-c', 'user.name=t', ...args], {
    cwd,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  }).trim();

/** `files` written, or removed, in `repo` and committed: the commit. */
const commit = (repo: string, files: Files) => {
  for (const [name, text] of Object.entries(files)) {
    const at = path.join(repo, name);
    fs.mkdirSync(path.dirname(at), { recursive: true });
    if (text === null) fs.rmSync(at);
    else fs.writeFileSync(at, text);
  }
  git(repo, 'add', '-A');
  git(repo, 'commit', '-q', '-m', Object.keys(files).join(' '));
  return git(repo, 'rev-parse', 'HEAD');
};

const MOVED = 'the same picture, long enough that git follows it from its old name to its new one\n'.repeat(4);

/**
 * A run `id` whose step worked on the branch `work`, which modified a picture and a text, added a picture, removed one and renamed one;
 * main has moved since the branch left it, so the run's recorded base is not the commit the branch is measured from.
 */
const planted = (id: string) => {
  const repo = fs.mkdtempSync(path.join(ROOT, 'repo-'));
  git(repo, 'init', '-q', '-b', 'main');
  const recorded = commit(repo, { 'shots/home.png': 'oldest\n' });
  const from = commit(repo, { 'shots/home.png': 'before\n', 'shots/gone.png': 'gone\n', 'shots/old.png': MOVED, 'notes.md': 'a\n' });
  git(repo, 'checkout', '-q', '-b', 'work');
  const head = commit(repo, {
    'shots/home.png': 'after\n',
    'shots/new.png': 'new\n',
    'shots/gone.png': null,
    'shots/old.png': null,
    'shots/moved.png': MOVED,
    'notes.md': 'b\n',
  });
  git(repo, 'checkout', '-q', 'main');
  plantRun(
    ROOT,
    id,
    JSON.stringify({
      id,
      repo,
      workspace: repo,
      baseRef: recorded,
      branch: 'main',
      isolate: true,
      brief: 'Draw it.',
      workflowDir: path.join(ROOT, 'no-such-workflow'),
      stepsFiles: keepSteps(ROOT, [{ name: 'draw', kind: 'step', after: [], body: 'Draw it.', harness: 'claude' }]),
      createdAt: '2026-12-02T06:00:00.000Z',
      steps: { draw: { taskId: null, branch: 'work' } },
    }),
  );
  return { id, repo, from, head };
};

/** The git place, counting the reports asked of it, each answered by `own` where one is given; and what runs a program over it. */
const over = (own?: PlaceOutcome<'report'>) => {
  const count = { reports: 0 };
  const layer = PlaceService.layer({
    ...builtinGitPlace,
    ask: (verb, request, options) => {
      if (verb !== 'report') return builtinGitPlace.ask(verb, request, options);
      count.reports += 1;
      return own ? Effect.succeed(own as PlaceOutcome<typeof verb>) : builtinGitPlace.ask(verb, request, options);
    },
  });
  const runWith = runOver(runEngine, layer, ENV);
  const run = <A, E>(program: Parameters<typeof runWith<A, E>>[1]) => runWith(engineOf(engine().layer), program);
  const read = (name: string, file: string, at: string, changed?: ChangedMemo) =>
    run(CHANGED_FILE.handler({ name, file, at }, changed === undefined ? {} : { changed }));
  const text = async (...asked: Parameters<typeof read>) => {
    const got = await read(...asked);
    return 'file' in got ? Buffer.from(got.file).toString() : got.unheard;
  };
  const refused = (...asked: Parameters<typeof read>) =>
    read(...asked).then(
      () => assert.fail('it was served'),
      (e: unknown) => {
        assert.ok(e instanceof NotFound, String(e));
        return e.details?.causes?.map((c) => c.field).join();
      },
    );
  const kept = () => run(changedMemo());
  return { count, run, text, refused, kept };
};

test('a branch lists each picture it changed, a rename as its two ends and a text as none, before the merge and after it', async () => {
  const { id, repo, from, head } = planted('r-listed');
  const { run } = over();
  const at = (file: string, commitAt: string) => `/api/runs/r-listed/changed/files/shots%2F${file}?at=${commitAt}`;
  const pictures = async () => {
    const changed = await run(runChangedOf(runRecord(ROOT, id)));
    assert.ok('branches' in changed);
    const [branch] = changed.branches;
    assert.ok(branch && 'pictures' in branch, JSON.stringify(branch));
    return [...branch.pictures].sort((a, b) => a.path.localeCompare(b.path));
  };
  const before = await pictures();
  assert.deepEqual(before, [
    { path: 'shots/gone.png', change: 'removed', before: at('gone.png', from), after: null },
    { path: 'shots/home.png', change: 'modified', before: at('home.png', from), after: at('home.png', head) },
    { path: 'shots/moved.png', change: 'added', before: null, after: at('moved.png', head) },
    { path: 'shots/new.png', change: 'added', before: null, after: at('new.png', head) },
    { path: 'shots/old.png', change: 'removed', before: at('old.png', from), after: null },
  ]);
  git(repo, 'merge', '-q', '--no-ff', '-m', 'Merge work', 'work');
  assert.deepEqual(await pictures(), before);
});

test('a listed picture is read on each side, from one report however many are asked, together or after', async () => {
  const { id, from, head } = planted('r-read');
  const { count, text, kept } = over();
  const memo = await kept();
  const together = [text(id, 'shots/home.png', from, memo), text(id, 'shots/home.png', head, memo), text(id, 'shots/gone.png', from, memo)];
  assert.deepEqual(await Promise.all(together), ['before\n', 'after\n', 'gone\n']);
  assert.equal(await text(id, 'shots/new.png', head, memo), 'new\n');
  assert.equal(count.reports, 1);
});

test('once the branch moves, what it changed since is read though an older list is kept, and what was served still is', async () => {
  const { id, repo, from, head } = planted('r-moved');
  const { text, kept } = over();
  const memo = await kept();
  await text(id, 'shots/home.png', head, memo);
  git(repo, 'checkout', '-q', 'work');
  const now = commit(repo, { 'shots/later.png': 'later\n' });
  assert.equal(await text(id, 'shots/home.png', head, memo), 'after\n');
  assert.equal(await text(id, 'shots/later.png', now, memo), 'later\n');
  assert.equal(await text(id, 'shots/home.png', from, memo), 'before\n');
});

test('the runs whose pictures are kept are bounded: those read last', async () => {
  const { count, text, kept } = over();
  const memo = await kept();
  const runs = Array.from({ length: 33 }, (_, i) => planted(`r-many-${i}`));
  for (const { id, head } of runs) await text(id, 'shots/new.png', head, memo);
  assert.equal(count.reports, 33);
  await text(runs[32].id, 'shots/new.png', runs[32].head, memo);
  assert.equal(count.reports, 33, 'the last read is kept');
  await text(runs[0].id, 'shots/new.png', runs[0].head, memo);
  assert.equal(count.reports, 34, 'the first has made room');
});

describe('REFUSED: what no branch lets be read', () => {
  test('a file that is no picture, one no branch changed, and a commit that is neither of the two', async () => {
    const { id, repo, head } = planted('r-refused');
    const { refused } = over();
    assert.equal(await refused(id, 'notes.md', head), 'params.file');
    assert.equal(await refused(id, 'shots/none.png', head), 'params.file');
    assert.equal(await refused(id, 'shots/home.png', runRecord(ROOT, id).baseRef!), 'query.at', 'the recorded base is neither');
    assert.equal(await refused(id, 'shots/home.png', git(repo, 'rev-parse', '--short', head)), 'query.at');
  });

  test('a run in folders, which has no branch', async () => {
    const id = 'r-in-folders';
    plantRun(
      ROOT,
      id,
      JSON.stringify({
        id,
        place: { kind: 'folder' },
        workspace: ROOT,
        brief: 'Draw it.',
        workflowDir: path.join(ROOT, 'no-such-workflow'),
        createdAt: '2026-12-02T06:00:00.000Z',
        steps: {},
      }),
    );
    assert.equal(await over().refused(id, 'shots/home.png', 'a'.repeat(40)), 'spec.baseRef');
  });
});

test('a report that was not heard is unheard, never a refusal, and is not kept as an answer', async () => {
  const { id, head } = planted('r-unheard');
  const deaf = over(unreadBy('report', 'it was stopped'));
  const memo = await deaf.kept();
  assert.match(await deaf.text(id, 'shots/home.png', head, memo), /it was stopped/);
  assert.equal(await over().text(id, 'shots/home.png', head, memo), 'after\n');
});
