/**
 * The git place's `report` (`place/git/verbs/report.ts`), asked of `gitPlace` against scratch repositories: the files each branch changed
 * — added, modified, renamed, binary, a name git would quote — the diff of each path asked of, the text of a path at the base, a branch
 * git does not have left out of every answer, and its refusals, never an empty list. Git runs with no user or system configuration and a
 * fixed identity.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { gitPlace } from '../place/git/place.ts';
import type { PlaceOutcome } from '../src/runner.ts';
import { scratch } from 'test-kit/scratch';

/** The environment git runs in: this process's, without its git variables, with no configuration read and one identity. */
const ENV: NodeJS.ProcessEnv = {
  ...Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.startsWith('GIT_'))),
  GIT_CONFIG_GLOBAL: '/dev/null',
  GIT_CONFIG_NOSYSTEM: '1',
  GIT_AUTHOR_NAME: 'Test',
  GIT_AUTHOR_EMAIL: 'test@local',
  GIT_COMMITTER_NAME: 'Test',
  GIT_COMMITTER_EMAIL: 'test@local',
};

/** Git in `dir`, its stdout trimmed. */
const git = (dir: string, ...args: string[]) =>
  execFileSync('git', args, { cwd: dir, env: ENV, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();

/** `file` of `dir` written with `text`, its directories made. */
const write = (dir: string, file: string, text: string | Uint8Array) => {
  fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
  fs.writeFileSync(path.join(dir, file), text);
};

/**
 * A repository on `main` with a `package.json`, `src/a.ts`, `docs/old.md`, `dropped.txt` and `link`, and a branch `wf/x/a` that changes
 * each way git counts: adds, modifies, renames, removes `dropped.txt` and turns `link` into a symbolic link.
 */
function repository() {
  const dir = scratch('wf-report-');
  git(dir, 'init', '-q', '-b', 'main');
  write(dir, 'package.json', '{ "workspaces": ["packages/*"] }\n');
  write(dir, 'src/a.ts', 'export const a = 0;\n');
  write(dir, 'docs/old.md', 'one\ntwo\nthree\nfour\nfive\n');
  write(dir, 'dropped.txt', 'gone\n');
  write(dir, 'link', 'a file, then a link\n');
  git(dir, 'add', '-A');
  git(dir, 'commit', '-q', '-m', 'base');
  git(dir, 'switch', '-q', '-c', 'wf/x/a');
  write(dir, 'src/a.ts', 'export const a = 1;\nexport const b = 2;\n');
  write(dir, 'NOTES.md', '# Notes\n');
  write(dir, 'shot.png', new Uint8Array([0, 1, 2, 0, 255]));
  write(dir, 'out/x.txt', 'x\n');
  write(dir, 'src/café\tx.ts', 'y\n');
  git(dir, 'mv', 'docs/old.md', 'docs/new.md');
  fs.rmSync(path.join(dir, 'dropped.txt'));
  fs.rmSync(path.join(dir, 'link'));
  fs.symlinkSync('src/a.ts', path.join(dir, 'link'));
  git(dir, 'add', '-A');
  git(dir, 'commit', '-q', '-m', 'the work');
  git(dir, 'switch', '-q', 'main');
  return dir;
}

/** A report request on `dir`, against `main`, with `asked` over it. */
const request = (dir: string, asked: Partial<Record<'branches' | 'diffOf' | 'atBase', string[]>> = {}) => ({
  repo: dir,
  baseRef: 'main',
  onto: 'main',
  branches: ['wf/x/a'],
  diffOf: [],
  atBase: [],
  ...asked,
});

/** `report` of the git place, in `ENV`, its request as given: one the contract's type refuses is how a malformed request is sent. */
const report = (asked: object) => gitPlace({ env: ENV }).askNow('report', asked as never);

/** The answer of an outcome, or a failure naming what it was instead. */
function answerOf(outcome: PlaceOutcome<'report'>) {
  assert.ok('answer' in outcome, `an answer expected, got ${JSON.stringify(outcome)}`);
  return outcome.answer;
}

test("report answers the files a branch changed in the place's words: added, modified, renamed with where it came from, removed, changed in type, binary with no counts", () => {
  const dir = repository();
  const answer = answerOf(report(request(dir)));
  assert.deepEqual(answer.at, {
    baseRef: 'main',
    onto: git(dir, 'rev-parse', 'main'),
    tips: { 'wf/x/a': git(dir, 'rev-parse', 'wf/x/a') },
    from: { 'wf/x/a': git(dir, 'rev-parse', 'main') },
  });
  const files = [...answer.files['wf/x/a']].sort((a, b) => (a.path < b.path ? -1 : 1));
  assert.deepEqual(files, [
    { path: 'NOTES.md', status: 'added', added: 1, removed: 0 },
    { path: 'docs/new.md', from: 'docs/old.md', status: 'renamed', added: 0, removed: 0 },
    { path: 'dropped.txt', status: 'removed', added: 0, removed: 1 },
    { path: 'link', status: 'changed', added: 1, removed: 1 },
    { path: 'out/x.txt', status: 'added', added: 1, removed: 0 },
    { path: 'shot.png', status: 'added', added: null, removed: null },
    { path: 'src/a.ts', status: 'modified', added: 2, removed: 1 },
    { path: 'src/café\tx.ts', status: 'added', added: 1, removed: 0 },
  ]);
});

test('a branch its base was fast-forwarded onto has no merge to be read from: it is read from the base asked of', () => {
  const dir = repository();
  const base = git(dir, 'rev-parse', 'main');
  git(dir, 'merge', '-q', '--ff-only', 'wf/x/a');
  write(dir, 'since.txt', 'since\n');
  git(dir, 'add', '-A');
  git(dir, 'commit', '-q', '-m', 'since');
  const answer = answerOf(report({ ...request(dir), baseRef: base }));
  assert.deepEqual(answer.at.from, { 'wf/x/a': base });
  assert.equal(answer.files['wf/x/a'].length, 8);
});

/**
 * A `git` that is the real one but for `--name-status`, whose first record's letter it prints as `X`, a change the place has no word
 * for: the files git names are the same, so its two readings still agree.
 */
function gitSayingX() {
  const bin = scratch('wf-report-x-git-');
  const real = execFileSync('sh', ['-c', 'command -v git'], { env: ENV, encoding: 'utf8' }).trim();
  const script = `#!/bin/sh\ncase " $* " in\n  *" --name-status "*) "${real}" "$@" | sed '1s/^./X/' ;;\n  *) exec "${real}" "$@" ;;\nesac\n`;
  fs.writeFileSync(path.join(bin, 'git'), script, { mode: 0o755 });
  return bin;
}

test("REFUSED: a status letter the place has no word for, in the place's words, never passed on as git spelled it", () => {
  const dir = repository();
  const outcome = gitPlace({ env: { ...ENV, PATH: `${gitSayingX()}${path.delimiter}${ENV.PATH ?? ''}` } }).askNow('report', request(dir));
  assert.ok('refused' in outcome, JSON.stringify(outcome));
});

test("report answers each path's diff it was asked, a rename's two ends as one, and none for a path the branch did not change", () => {
  const dir = repository();
  const answer = answerOf(report(request(dir, { diffOf: ['src/a.ts', 'docs/old.md', 'package.json'] })));
  const diffs = answer.diffs['wf/x/a'];
  assert.deepEqual(Object.keys(diffs).sort(), ['docs/old.md', 'src/a.ts']);
  assert.match(
    diffs['src/a.ts'],
    /^diff --git a\/src\/a\.ts b\/src\/a\.ts\n[\s\S]*\n-export const a = 0;\n\+export const a = 1;\n\+export const b = 2;\n$/,
  );
  assert.match(diffs['docs/old.md'], /rename from docs\/old\.md\nrename to docs\/new\.md/);
});

/** What git prints of `paths` alone on the branch: what the answer has to say of them, however git was asked. */
const alone = (dir: string, ...paths: string[]) =>
  execFileSync('git', ['-c', 'core.quotePath=false', 'diff', '--no-color', '--find-renames', 'main...wf/x/a', '--', ...paths], {
    cwd: dir,
    env: ENV,
    encoding: 'utf8',
  });

test("each path's diff is its own whatever else is asked with it: a line that reads as a diff's head, a file that became a link, a quoted name", () => {
  const dir = repository();
  git(dir, 'switch', '-q', 'wf/x/a');
  write(dir, 'a-patch.txt', 'before\ndiff --git a/x b/x\nit\rdiff --git a/y b/y\n');
  git(dir, 'add', '-A');
  git(dir, 'commit', '-q', '-m', 'a patch as a file');
  git(dir, 'switch', '-q', 'main');
  const plain = ['src/a.ts', 'NOTES.md', 'a-patch.txt', 'dropped.txt', 'shot.png', 'out/x.txt'];
  for (const asked of [plain, [...plain, 'link'], [...plain, 'src/café\tx.ts']]) {
    const diffs = answerOf(report(request(dir, { diffOf: asked }))).diffs['wf/x/a'];
    assert.deepEqual(diffs, Object.fromEntries(asked.map((p) => [p, alone(dir, p)])));
  }
});

test('git is started as often for the diffs of 30 files as for the diff of one', () => {
  const dir = repository();
  git(dir, 'switch', '-q', 'wf/x/a');
  const many = Array.from({ length: 30 }, (_, i) => `many/${i}.txt`);
  for (const file of many) write(dir, file, `${file}\n`);
  git(dir, 'add', '-A');
  git(dir, 'commit', '-q', '-m', 'many');
  git(dir, 'switch', '-q', 'main');
  const startsFor = (diffOf: string[]) => {
    let starts = 0;
    const counting = gitPlace({ env: ENV, started: () => (starts += 1) });
    assert.equal(Object.keys(answerOf(counting.askNow('report', request(dir, { diffOf }))).diffs['wf/x/a']).length, diffOf.length);
    assert.ok(starts > 0, 'the starts are counted');
    return starts;
  };
  assert.equal(startsFor(many), startsFor(['many/0.txt']));
});

test("REFUSED: report on no directory, and against a base git cannot read, in the place's words", () => {
  const dir = repository();
  const gone = path.join(scratch('wf-report-gone-'), 'gone');
  assert.deepEqual(report(request(gone)), { refused: `${gone} is not a directory, so nothing a branch in it changed can be read` });
  assert.deepEqual(report({ ...request(dir), baseRef: 'no-such-base' }), { refused: `git cannot read the base no-such-base in ${dir}` });
});

test('report is unread, never an empty answer, when git cannot be started at all', () => {
  const dir = repository();
  const outcome = gitPlace({ env: { ...ENV, PATH: scratch('wf-report-no-git-') } }).askNow('report', request(dir));
  assert.ok('unread' in outcome, JSON.stringify(outcome));
  assert.match(outcome.unread.said, /ENOENT/);
});
