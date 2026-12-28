/**
 * `stand.ts` run as CI runs it: a child process in a scratch git repository whose main took a merge, with a stub `gh` first on PATH
 * that answers the runs of one head, the answer read from the files `GITHUB_OUTPUT` and `GITHUB_STEP_SUMMARY` name. The decision is
 * proved by its contract (`contracts/stand.contract.ts`); what is held here is what the program reads of git and of GitHub, and that a
 * read that fails runs the jobs.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { scratch } from 'test-kit/scratch';

const STAND = path.join(import.meta.dirname, '..', 'stand.ts');

const REPOSITORY = 'acme/app';

/** The page of the run the stub lists. */
const PAGE = 'https://github.example/acme/app/actions/runs/7';

/** A git identity and no config of the machine's, so a commit here reads nothing of the person's. */
const GIT_ENV = {
  PATH: process.env.PATH ?? '',
  GIT_CONFIG_NOSYSTEM: '1',
  GIT_CONFIG_GLOBAL: '/dev/null',
  GIT_AUTHOR_NAME: 'guards',
  GIT_AUTHOR_EMAIL: 'guards@example.invalid',
  GIT_COMMITTER_NAME: 'guards',
  GIT_COMMITTER_EMAIL: 'guards@example.invalid',
};

const git = (cwd: string, ...args: string[]) => execFileSync('git', args, { cwd, encoding: 'utf8', env: { ...GIT_ENV, HOME: cwd } }).trim();

/**
 * A repository whose main merged a branch of one commit: main's commit before the merge, the branch's head and the merge. `behind`: main
 * took a commit that changes no file after the branch left it, so the merge has the head's tree though the head does not hold main.
 */
const merged = (behind = false) => {
  const root = scratch('guards-stand-');
  git(root, 'init', '-q', '-b', 'main');
  fs.writeFileSync(path.join(root, 'a'), 'a\n');
  git(root, 'add', '-A');
  git(root, 'commit', '-q', '-m', 'first');
  git(root, 'switch', '-q', '-c', 'work');
  fs.writeFileSync(path.join(root, 'b'), 'b\n');
  git(root, 'add', '-A');
  git(root, 'commit', '-q', '-m', 'work');
  const head = git(root, 'rev-parse', 'HEAD');
  git(root, 'switch', '-q', 'main');
  if (behind) git(root, 'commit', '-q', '--allow-empty', '-m', 'main moved');
  const before = git(root, 'rev-parse', 'HEAD');
  git(root, 'merge', '-q', '--no-ff', '-m', 'merge', 'work');
  return { root, before, head, sha: git(root, 'rev-parse', 'HEAD') };
};

/** GitHub's answer for `head`: one green run of a head lying in `from`. */
const green = (head: string, from = REPOSITORY) =>
  JSON.stringify({
    total_count: 1,
    workflow_runs: [
      {
        head_sha: head,
        head_repository: { full_name: from },
        repository: { full_name: REPOSITORY },
        status: 'completed',
        conclusion: 'success',
        html_url: PAGE,
      },
    ],
  });

/** The stub `gh`: prints `STUB_ANSWER` for the runs of `STUB_HEAD`, and exits 9 for any other call and where it has no answer. */
const STUB = `
const route = 'repos/${REPOSITORY}/actions/workflows/ci.yml/runs?head_sha=' + process.env.STUB_HEAD + '&per_page=100';
const [verb, asked] = process.argv.slice(2);
if (verb !== 'api' || asked !== route || !process.env.STUB_ANSWER) process.exit(9);
process.stdout.write(process.env.STUB_ANSWER);
`;

/** The program run on `push` with `answer` behind the stub: its exit code and what it appended to each file. */
const run = (push: ReturnType<typeof merged>, answer: string, before = push.before) => {
  const out = scratch('guards-stand-out-');
  const [output, summary] = [path.join(out, 'output'), path.join(out, 'summary')];
  fs.writeFileSync(path.join(out, 'gh'), `#!${process.execPath}\n${STUB}`, { mode: 0o755 });
  const child = spawnSync(process.execPath, [STAND], {
    cwd: push.root,
    encoding: 'utf8',
    env: {
      ...GIT_ENV,
      HOME: push.root,
      PATH: `${out}${path.delimiter}${GIT_ENV.PATH}`,
      BEFORE: before,
      GITHUB_SHA: push.sha,
      GITHUB_REPOSITORY: REPOSITORY,
      GITHUB_OUTPUT: output,
      GITHUB_STEP_SUMMARY: summary,
      STUB_HEAD: push.head,
      STUB_ANSWER: answer,
    },
  });
  return { status: child.status, output: fs.readFileSync(output, 'utf8'), summary: fs.readFileSync(summary, 'utf8') };
};

test('a merge of a head that held main and was judged green stands, and its summary names the head and the run', () => {
  const push = merged();
  const { status, output, summary } = run(push, green(push.head));
  assert.equal(output, 'stands=true\n', summary);
  assert.equal(status, 0);
  for (const named of [push.head, PAGE]) assert.ok(summary.includes(named), `the summary names ${named}: ${summary}`);
});

test("a green run of a fork's head is not stood on", () => {
  const push = merged();
  assert.equal(run(push, green(push.head, 'someone/app')).output, 'stands=false\n');
});

test('a merge of a head behind main does not stand, though it has its tree', () => {
  const push = merged(true);
  assert.equal(git(push.root, 'rev-parse', `${push.sha}^{tree}`), git(push.root, 'rev-parse', `${push.head}^{tree}`), 'one tree');
  assert.equal(run(push, green(push.head)).output, 'stands=false\n');
});

test('what cannot be read does not stand, and fails nothing', () => {
  const push = merged();
  for (const [why, answer, before] of [
    ['gh fails', '', push.before],
    ['gh answers no JSON', 'Bad gateway', push.before],
    ['gh answers another shape', '{}', push.before],
    ['a first push', green(push.head), '0'.repeat(40)],
    ['a push that names no commit before it', green(push.head), ''],
  ] as const) {
    const { status, output, summary } = run(push, answer, before);
    assert.deepEqual({ status, output }, { status: 0, output: 'stands=false\n' }, why);
    assert.equal(summary.trimEnd().split('\n').length, 1, `${why}: one line of summary`);
  }
});
