/**
 * The approve-candidates add-on's node (`add-ons/approve-candidates/carried/approve.ts`), driven as the run drives it: in a scratch
 * repository on a run's branch whose `origin` is a bare repository, with a closeout of review in `WF_CLOSEOUT` and a recording command
 * standing for the factory's
 * `approveCommand`. A closeout naming two candidates runs the command with exactly those paths, commits once, and on GitHub pushes the
 * branch (through `pull-request.ts branch`, which makes no call to GitHub); in the checkout it pushes nothing. No name and a command
 * that changes nothing commits nothing; a command that exits 1 fails the node with no commit; a dirty workspace is a person's refusal,
 * exit 78, and the command is not run. An approval of so many candidates that their paths pass the runtime's 4096 bytes answers in one
 * JSON object well under them, its summary, the count and the commit, which a command node with no `output:` reads `done`; and a try
 * after it, the candidates moved, runs the command no more and answers the same commit. The summary says the count and the commit, or
 * that nothing was named.
 *
 * Its subject is git and a spawned script: a boundary file.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { scratch } from 'test-kit/scratch';
import { bareOrigin, gitIn, tip } from './origin.ts';
import { ADD_ONS, SDLC } from './template.ts';

/** The carried folder as a run of sdlc with the add-on freezes it: the template's scripts and the add-on's, side by side. */
const CARRIED = scratch('wf-approve-carried-');
for (const from of [path.join(SDLC, 'carried'), path.join(ADD_ONS, 'approve-candidates', 'carried')])
  fs.cpSync(from, CARRIED, { recursive: true });
const SCRIPT = path.join(CARRIED, 'approve.ts');

const PERSONS = 78;
const BRANCH = 'wf/r-1/run';

/** A scratch repository on the run's branch with an `origin` that holds the base, and the files the node reads and answers in. */
function placed() {
  const repo = scratch('wf-approve-repo-');
  gitIn(repo, 'init', '-q', '-b', BRANCH);
  fs.writeFileSync(path.join(repo, 'a.txt'), 'a\n');
  gitIn(repo, 'add', '-A');
  gitIn(repo, 'commit', '-qm', 'work');
  const bare = bareOrigin(repo);
  gitIn(repo, 'push', '-q', 'origin', 'HEAD:refs/heads/main');
  const aside = scratch('wf-approve-aside-');
  const record = path.join(aside, 'record.txt');
  const command = path.join(aside, 'command.sh');
  fs.writeFileSync(command, `for p in "$@"; do echo "$p" >> ${record}; rm -f "${repo}/$p"; done\necho "$#" >> ${repo}/moved.txt\n`);
  return { repo, bare, aside, record, command: `sh ${command}` };
}

/** Writes a closeout of review naming `names` and runs the node in `at` with `args`: its exit, its streams and what it answered. */
function approve(at: ReturnType<typeof placed>, names: string[], args: string[]) {
  const closeout = path.join(at.aside, 'closeout.json');
  const answer = path.join(at.aside, 'answer.json');
  fs.writeFileSync(
    closeout,
    JSON.stringify({
      apiVersion: 'nemia/v1',
      outcome: 'done',
      summary: 'passed',
      body: null,
      approved: names.map((candidate) => ({ candidate, replaces: 'x' })),
    }),
  );
  const ran = spawnSync(process.execPath, [SCRIPT, ...args], {
    cwd: at.repo,
    env: {
      PATH: process.env.PATH ?? '',
      HOME: at.repo,
      GIT_CONFIG_GLOBAL: '/dev/null',
      GIT_CONFIG_NOSYSTEM: '1',
      GIT_AUTHOR_NAME: 't',
      GIT_AUTHOR_EMAIL: 't@t',
      GIT_COMMITTER_NAME: 't',
      GIT_COMMITTER_EMAIL: 't@t',
      WF_CLOSEOUT: closeout,
      WF_ANSWER: answer,
    },
    encoding: 'utf8',
    timeout: 60_000,
  });
  const text = fs.existsSync(answer) ? fs.readFileSync(answer, 'utf8') : undefined;
  return { code: ran.status, text, answer: text === undefined ? undefined : (JSON.parse(text) as unknown) };
}

/** How many commits the repository's branch holds. */
const commits = (repo: string) => Number(gitIn(repo, 'rev-list', '--count', 'HEAD').trim());

const NAMES = ['apps/web/test/candidates/a.png', "apps/web/test/candidates/it's.png"];

test('a closeout naming two candidates runs the command with exactly those paths, commits once and pushes the branch on GitHub', () => {
  const at = placed();
  const before = commits(at.repo);
  const ran = approve(at, NAMES, ['--github', 'true', '--command', at.command]);
  assert.equal(ran.code, 0);
  assert.deepEqual(fs.readFileSync(at.record, 'utf8').trim().split('\n'), NAMES);
  assert.equal(commits(at.repo), before + 1);
  assert.equal(tip(at.bare, BRANCH), gitIn(at.repo, 'rev-parse', 'HEAD').trim());
  const head = gitIn(at.repo, 'rev-parse', 'HEAD').trim();
  assert.deepEqual(ran.answer, { summary: `Approved 2 candidates at ${head}`, approved: NAMES.length, commit: head });
});

/** The most of an answer the runtime keeps: a longer one is cut there and reads as no JSON object, which leaves the node unsigned. */
const KEPT_BYTES = 4096;

test('an approval of candidates whose paths pass the 4096 bytes the runtime keeps answers well under them, and a try after it runs nothing', () => {
  const at = placed();
  const many = Array.from({ length: 150 }, (_, i) => `apps/web/test/candidates/a-story-with-a-long-name--its-state-${i}.png`);
  fs.mkdirSync(path.join(at.repo, 'apps/web/test/candidates'), { recursive: true });
  for (const one of many) fs.writeFileSync(path.join(at.repo, one), 'p\n');
  gitIn(at.repo, 'add', '-A');
  gitIn(at.repo, 'commit', '-qm', 'candidates');
  assert.ok(Buffer.byteLength(JSON.stringify(many)) > KEPT_BYTES, 'the paths alone pass what the runtime keeps');
  const first = approve(at, many, ['--github', 'true', '--command', at.command]);
  assert.equal(first.code, 0);
  const head = gitIn(at.repo, 'rev-parse', 'HEAD').trim();
  assert.ok(Buffer.byteLength(first.text ?? '') < KEPT_BYTES / 8, first.text);
  assert.deepEqual(first.answer, { summary: `Approved 150 candidates at ${head}`, approved: many.length, commit: head });
  const before = commits(at.repo);
  const recorded = fs.readFileSync(at.record, 'utf8');
  const again = approve(at, many, ['--github', 'true', '--command', at.command]);
  assert.equal(again.code, 0);
  assert.deepEqual(again.answer, { summary: `Approved 150 candidates at ${head}`, approved: many.length, commit: head });
  assert.equal(commits(at.repo), before);
  assert.equal(fs.readFileSync(at.record, 'utf8'), recorded, 'the command is not run again');
  assert.equal(tip(at.bare, BRANCH), head);
});

test('a try whose candidates are still there runs the command, though an approval of the same names was committed before', () => {
  const at = placed();
  assert.equal(approve(at, NAMES, ['--github', 'false', '--command', at.command]).code, 0);
  fs.mkdirSync(path.join(at.repo, 'apps/web/test/candidates'), { recursive: true });
  fs.writeFileSync(path.join(at.repo, NAMES[0]), 'drawn again\n');
  gitIn(at.repo, 'add', '-A');
  gitIn(at.repo, 'commit', '-qm', 'drawn again');
  const before = commits(at.repo);
  assert.equal(approve(at, NAMES, ['--github', 'false', '--command', at.command]).code, 0);
  assert.equal(commits(at.repo), before + 1);
  assert.equal(fs.readFileSync(at.record, 'utf8').trim().split('\n').length, NAMES.length * 2);
});

test('in the checkout it commits and pushes nothing', () => {
  const at = placed();
  const before = commits(at.repo);
  assert.equal(approve(at, NAMES, ['--github', 'false', '--command', at.command]).code, 0);
  assert.equal(commits(at.repo), before + 1);
  assert.equal(tip(at.bare, BRANCH), null);
});

test('no name and a command that changes nothing makes no commit, exit 0', () => {
  const at = placed();
  const before = commits(at.repo);
  const ran = approve(at, [], ['--github', 'true', '--command', 'true']);
  assert.equal(ran.code, 0);
  assert.equal(commits(at.repo), before);
  assert.deepEqual(ran.answer, { summary: 'Nothing to approve', approved: 0, commit: null });
});

test('a command that exits 1 fails the node with no commit', () => {
  const at = placed();
  const before = commits(at.repo);
  assert.equal(approve(at, NAMES, ['--github', 'false', '--command', 'false']).code, 1);
  assert.equal(commits(at.repo), before);
});

test("a closeout that is not JSON is a person's refusal and the command is not run", () => {
  const at = placed();
  const ran = spawnSync(process.execPath, [SCRIPT, '--github', 'false', '--command', at.command], {
    cwd: at.repo,
    env: { PATH: process.env.PATH ?? '', HOME: at.repo, WF_CLOSEOUT: path.join(at.aside, 'closeout.json') },
    encoding: 'utf8',
  });
  fs.writeFileSync(path.join(at.aside, 'closeout.json'), 'not json');
  const again = spawnSync(process.execPath, [SCRIPT, '--github', 'false', '--command', at.command], {
    cwd: at.repo,
    env: { PATH: process.env.PATH ?? '', HOME: at.repo, WF_CLOSEOUT: path.join(at.aside, 'closeout.json') },
    encoding: 'utf8',
  });
  assert.equal(ran.status, PERSONS, 'no closeout');
  assert.equal(again.status, PERSONS);
  assert.equal(fs.existsSync(at.record), false);
});

test("a dirty workspace is a person's refusal and the command is not run", () => {
  const at = placed();
  fs.writeFileSync(path.join(at.repo, 'dirty.txt'), 'x\n');
  assert.equal(approve(at, NAMES, ['--github', 'false', '--command', at.command]).code, PERSONS);
  assert.equal(fs.existsSync(at.record), false);
});
