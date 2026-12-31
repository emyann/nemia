/**
 * The git place the package ships (`place/git/`), each verb asked of `gitPlace` against scratch repositories: its answer, a refusal and
 * an unread outcome, and a verb held past its deadline by a filter, which leaves neither running nor a lock behind; and what a session may
 * have planted, a hook, a repository inside the workspace and a `commondir`, none of which git is started into. What it
 * declares denies a landing session the two commands that commit a staged merge. Git runs with no user or system configuration and a
 * fixed identity, so a machine's hooks, default branch or signing change nothing here.
 */
import { describe, test, vi } from 'vitest';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { Effect } from 'effect';
import { linkLook, lookedNow } from '../place/git/links.ts';
import { gitPlace } from '../place/git/place.ts';
import { type Machine, NO_WALL } from '../place/git/wall.ts';
import type { PlaceOutcome, PlaceVerb } from '../src/runner.ts';
import { unknownHoles } from '../src/place/place.ts';
import { STOP_GRACE_MS } from '../src/place/place.store.ts';
import { running } from './running.ts';
import { steppingClock } from './clock.ts';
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

/** Git in `dir` whose failure is expected, as a merge that conflicts: whether it exited 0. */
const gitOk = (dir: string, ...args: string[]) => spawnSync('git', args, { cwd: dir, env: ENV, stdio: 'ignore' }).status === 0;

/** A new repository on `main` with one commit of `f` and `g`. */
function repository() {
  const dir = scratch('wf-git-skill-');
  git(dir, 'init', '-q', '-b', 'main');
  fs.writeFileSync(path.join(dir, 'f'), 'base\n');
  fs.writeFileSync(path.join(dir, 'g'), 'base\n');
  git(dir, 'add', '-A');
  git(dir, 'commit', '-q', '-m', 'base');
  return dir;
}

/** A branch `name` off main with `file` set to `text` in one commit, main checked out again; its tip. */
function branched(dir: string, name: string, file: string, text: string) {
  git(dir, 'switch', '-q', '-c', name);
  fs.writeFileSync(path.join(dir, file), text);
  git(dir, 'commit', '-q', '-am', `${name} sets ${file}`);
  const tip = git(dir, 'rev-parse', 'HEAD');
  git(dir, 'switch', '-q', 'main');
  return tip;
}

/** `verb` of the git place, in `ENV`, its request as given: one the contract's type refuses is how a malformed request is sent. */
const run = <V extends PlaceVerb>(verb: V, request: object) => gitPlace({ env: ENV, machine: MACHINE }).askNow(verb, request as never);

/** The folder this file's repositories aside are made in, and a machine that makes no wall and gives it. */
const ASIDES = scratch('wf-git-asides-');
const MACHINE: Machine = { ...NO_WALL, folder: () => ASIDES };

/** The answer of an outcome, or a failure naming what it was instead. */
function answerOf<V extends PlaceVerb>(outcome: PlaceOutcome<V>) {
  assert.ok('answer' in outcome, `an answer expected, got ${JSON.stringify(outcome)}`);
  return outcome.answer;
}

/** The words of a refusal, or a failure naming what it was instead. */
function refusalOf(outcome: PlaceOutcome<PlaceVerb>) {
  assert.ok('refused' in outcome, `a refusal expected, got ${JSON.stringify(outcome)}`);
  return outcome.refused;
}

/** The words of an unread outcome, or a failure naming what it was instead. */
function unreadOf(outcome: PlaceOutcome<PlaceVerb>) {
  assert.ok('unread' in outcome, `unread expected, got ${JSON.stringify(outcome)}`);
  return outcome.unread.said;
}

test('the git place declares its workspace contract, and every template of its say names only holes the code fills', () => {
  const { contract, say } = gitPlace().declared;
  assert.ok(contract.length > 0, 'a contract is declared');
  assert.deepEqual(unknownHoles(say), []);
});

test('REFUSED: open on no directory, on a directory that is no repository, and on a repository with no commit', () => {
  const plain = scratch('wf-git-skill-plain-');
  const nowhere = refusalOf(run('open', { root: path.join(plain, 'nowhere'), isolate: true }));
  assert.ok(nowhere.startsWith(`${path.join(plain, 'nowhere')} is not a directory`), nowhere);
  assert.ok(nowhere.endsWith('name a git repository with --repo'), nowhere);
  assert.equal(
    refusalOf(run('open', { root: plain, isolate: true })),
    `${plain} is not a git repository: run git init there and commit once, or name a repository with --repo`,
  );
  const empty = scratch('wf-git-skill-empty-');
  git(empty, 'init', '-q', '-b', 'main');
  assert.equal(
    refusalOf(run('open', { root: empty, isolate: true })),
    `${empty} has no commit yet, so a run has nothing to start from: commit once there, then start again`,
  );
});

/** `.worktreeinclude` as a repository holds it, `null` for a folder of that name, and whether the run cuts worktrees; what open says. */
const INCLUDES: readonly { name: string; text: string | null; isolate: boolean; refused: readonly RegExp[] }[] = [
  { name: 'a line outside the repository is refused by name', text: '/.env.local\n../x\n', isolate: true, refused: [/"\.\.\/x"/] },
  { name: "a path under git's own folder is refused by name", text: '.git/config\n', isolate: true, refused: [/"\.git\/config"/] },
  { name: "git's own folder itself is refused by name", text: '.git\n', isolate: true, refused: [/"\.git"/] },
  {
    name: 'every refused line is named, in one refusal',
    text: '/.env.local\n../x\n.git/config\n',
    isolate: true,
    refused: [/"\.\.\/x"/, /"\.git\/config"/],
  },
  { name: 'a .worktreeinclude that is no file is refused', text: null, isolate: true, refused: [/\.worktreeinclude is not a file/] },
  { name: 'a run that cuts no worktree reads no file, and opens', text: '../x\n.git/config\n', isolate: false, refused: [] },
  {
    name: 'a file with a comment, an anchored path and node_modules has nothing to refuse, and opens',
    text: '# for claude --worktree\n/.env.local\nnode_modules\n',
    isolate: true,
    refused: [],
  },
];

describe('REFUSED: open, for a run that cuts worktrees, refuses a .worktreeinclude line make would refuse as written, each by name, and one that is no file', () => {
  for (const { name, text, isolate, refused } of INCLUDES)
    test(name, () => {
      const dir = repository();
      const file = path.join(dir, '.worktreeinclude');
      if (text === null) fs.mkdirSync(file);
      else fs.writeFileSync(file, text);
      const outcome = run('open', { root: dir, isolate });
      if (!refused.length) return assert.equal(answerOf(outcome).repo, dir);
      const words = refusalOf(outcome);
      assert.ok(words.startsWith(file), words);
      for (const line of refused) assert.match(words, line);
    });
});

/** A request each verb cannot read, and the field its unread outcome names. */
const UNREAD: readonly { name: string; verb: PlaceVerb; request: object; field: string }[] = [
  { name: 'open with no root', verb: 'open', request: { isolate: true }, field: 'root' },
  { name: 'open with no isolate', verb: 'open', request: { root: '/' }, field: 'isolate' },
  { name: 'open whose isolate is no boolean', verb: 'open', request: { root: '/', isolate: 'yes' }, field: 'isolate' },
  {
    name: 'make whose also is missing',
    verb: 'make',
    request: { repo: '/', at: '/a', run: 'r-1', leaf: 'a', from: 'main' },
    field: 'also',
  },
  {
    name: 'make whose given has no string to',
    verb: 'make',
    request: { repo: '/', at: '/a', run: 'r-1', leaf: 'a', from: 'main', also: [], given: { from: '/inputs', to: 1 } },
    field: 'given',
  },
  { name: 'handoff with no step', verb: 'handoff', request: { workspace: '/', why: '' }, field: 'step' },
  { name: 'read whose paths is no list', verb: 'read', request: { repo: '/', at: ['main'], paths: 'a.png', most: null }, field: 'paths' },
  { name: 'read whose most is no whole number', verb: 'read', request: { repo: '/', at: [], paths: [], most: 1.5 }, field: 'most' },
  {
    name: 'report whose diffOf is no list',
    verb: 'report',
    request: { repo: '/', baseRef: 'main', onto: 'main', branches: [], diffOf: 'src/a.ts', atBase: [] },
    field: 'diffOf',
  },
  {
    name: 'standing whose branches is no list',
    verb: 'standing',
    request: { repo: '/', base: 'main', branches: 'wf/r/a' },
    field: 'branches',
  },
  { name: 'trial with no repo', verb: 'trial', request: { trials: [] }, field: 'repo' },
  { name: 'trial whose pairs lack a branch', verb: 'trial', request: { repo: '/', trials: [{ onto: 'main' }] }, field: 'trials' },
  { name: 'inventory with no run', verb: 'inventory', request: { repo: '/', under: '/', base: 'main' }, field: 'run' },
  {
    name: 'remove whose workspaces is no list',
    verb: 'remove',
    request: { repo: '/', workspaces: '/w', branches: [] },
    field: 'workspaces',
  },
  { name: 'export with no tag', verb: 'export', request: { repo: '/', into: '/v1' }, field: 'tag' },
];

describe('a request a verb cannot read is unread, never acted on, naming the field it could not read', () => {
  for (const { name, verb, request, field } of UNREAD)
    test(name, () => {
      const outcome = run(verb, request);
      assert.ok('unread' in outcome, `unread expected, got ${JSON.stringify(outcome)}`);
      assert.equal(outcome.unread.verb, verb);
      assert.ok(outcome.unread.said.includes(`\`${field}\``), outcome.unread.said);
    });
});

describe('make clears what stands in the way of a workspace and holds no work', () => {
  const madeIn = (dir: string) => {
    const at = path.join(dir, '..', `${path.basename(dir)}-ws`, 'one');
    const request = { repo: dir, at, run: 'r', leaf: 'one', from: 'main', also: [] };
    return { at, request, branch: answerOf(run('make', request)).branch };
  };
  test('a cut that died half way, which git keeps locked as initializing, is cleared and cut again', () => {
    const { at, request, branch } = madeIn(repository());
    git(request.repo, 'worktree', 'lock', '--reason', 'initializing', at);
    fs.rmSync(path.join(at, 'f'));
    assert.equal(answerOf(run('make', request)).branch, branch);
    assert.equal(fs.readFileSync(path.join(at, 'f'), 'utf8'), 'base\n');
    assert.ok(!git(request.repo, 'worktree', 'list', '--porcelain').includes('locked'));
  });
  test('a folder removed by hand, which git still lists, is made again on its branch with its commits', () => {
    const { at, request, branch } = madeIn(repository());
    fs.writeFileSync(path.join(at, 'f'), 'worked\n');
    git(at, 'commit', '-q', '-am', 'work');
    fs.rmSync(at, { recursive: true });
    assert.equal(answerOf(run('make', { ...request, again: true })).branch, branch);
    assert.equal(fs.readFileSync(path.join(at, 'f'), 'utf8'), 'worked\n');
  });
});

test('handoff of a clean tree commits nothing and answers a null commit', () => {
  const dir = repository();
  const head = git(dir, 'rev-parse', 'HEAD');
  assert.deepEqual(answerOf(run('handoff', { workspace: dir, step: 'build', why: '', run: null })), { commit: null });
  assert.equal(git(dir, 'rev-parse', 'HEAD'), head);
});

test('REFUSED: handoff when the commit cannot be signed, in git words, and in a workspace that is not there', () => {
  const dir = repository();
  git(dir, 'config', 'commit.gpgsign', 'true');
  git(dir, 'config', 'gpg.program', 'false');
  fs.writeFileSync(path.join(dir, 'f'), 'changed\n');
  const unsigned = refusalOf(run('handoff', { workspace: dir, step: 'build', why: '', run: null }));
  assert.ok(unsigned.includes('failed to sign'), unsigned);
  const gone = path.join(dir, 'gone');
  assert.equal(
    refusalOf(run('handoff', { workspace: gone, step: 'build', why: '', run: null })),
    `${gone} is not a directory, so nothing of build is there to hand off`,
  );
});

/** A program that touches `ran` where git starts it, a filter's input handed on; and whether it was started. */
function plant() {
  const held = scratch('wf-git-planted-');
  const [program, ran] = [path.join(held, 'planted.sh'), path.join(held, 'ran')];
  fs.writeFileSync(program, `#!/bin/sh\ntouch '${ran}'\ntest "$1" != filter || cat\n`, { mode: 0o755 });
  return { program, started: () => fs.existsSync(ran) };
}

test('no hook of the worktree runs at a handoff, where core.hooksPath is relative, and no file monitor', () => {
  const dir = repository();
  const { program, started } = plant();
  git(dir, 'config', 'core.hooksPath', '.hooks');
  git(dir, 'config', 'core.fsmonitor', program);
  fs.mkdirSync(path.join(dir, '.hooks'));
  for (const hook of ['pre-commit', 'commit-msg', 'post-commit']) fs.copyFileSync(program, path.join(dir, '.hooks', hook));
  assert.equal(typeof answerOf(run('handoff', { workspace: dir, step: 'build', why: '', run: null })).commit, 'string');
  assert.equal(started(), false);
});

test('a repository inside the workspace is entered by no verb, a handoff records its commit, and make merges nothing over it', () => {
  const dir = repository();
  const { program, started } = plant();
  branched(dir, 'later', 'g', 'later\n');
  const at = path.join(fs.realpathSync(scratch('wf-git-nested-')), 'tree');
  const cut = { repo: dir, at, run: 'r-1', leaf: 'build', from: 'main', also: [] };
  answerOf(run('make', cut));
  const nested = path.join(at, 'in ner');
  fs.mkdirSync(nested);
  git(nested, 'init', '-q', '-b', 'main');
  fs.writeFileSync(path.join(nested, 'x'), 'x\n');
  git(nested, 'add', 'x');
  git(nested, 'commit', '-q', '-m', 'one');
  answerOf(run('handoff', { workspace: at, step: 'build', why: '', run: null }));
  assert.equal(git(at, 'rev-parse', 'HEAD:in ner'), git(nested, 'rev-parse', 'HEAD'), 'recorded where it was new');
  git(nested, 'commit', '-q', '--allow-empty', '-m', 'two');
  git(nested, 'config', 'filter.planted.clean', `${program} filter`);
  git(nested, 'config', 'core.fsmonitor', program);
  fs.writeFileSync(path.join(nested, '.git', 'info', 'attributes'), '* filter=planted\n');
  fs.writeFileSync(path.join(nested, 'x'), 'y\n');
  fs.writeFileSync(path.join(at, 'f'), 'left\n');
  const under = { repo: dir, under: path.dirname(at), run: 'r-1', base: 'main' };
  assert.deepEqual(answerOf(run('inventory', under)).workspaces[0]?.changes, ['f', '"in ner"']);
  answerOf(run('handoff', { workspace: at, step: 'build', why: '', run: null }));
  assert.equal(started(), false);
  assert.equal(git(at, 'show', 'HEAD:f'), 'left');
  assert.equal(git(at, 'rev-parse', 'HEAD:in ner'), fs.readFileSync(path.join(nested, '.git', 'refs', 'heads', 'main'), 'utf8').trim());
  const { conflicts, notes } = answerOf(run('make', { ...cut, also: ['main', 'later'] }));
  assert.deepEqual([conflicts, notes.length, notes[0]?.includes('in ner')], [[], 1, true]);
  assert.equal(started(), false);
});

test("a worktree's own commondir that leads elsewhere brings no configuration from there to a handoff", () => {
  const dir = repository();
  const { program, started } = plant();
  const tree = path.join(scratch('wf-git-own-commondir-'), 'tree');
  git(dir, 'worktree', 'add', '-q', tree);
  const elsewhere = path.join(scratch('wf-git-elsewhere-'), 'common');
  fs.cpSync(path.join(dir, '.git'), elsewhere, { recursive: true });
  fs.appendFileSync(path.join(elsewhere, 'config'), `[commit]\n\tgpgsign = true\n[gpg]\n\tprogram = ${program}\n`);
  fs.writeFileSync(path.join(dir, '.git', 'worktrees', 'tree', 'commondir'), `${elsewhere}\n`);
  fs.writeFileSync(path.join(tree, 'f'), 'left\n');
  run('handoff', { workspace: tree, step: 'build', why: '', run: null });
  assert.equal(started(), false);
});

test('REFUSED: every verb over a repository whose shared folder was given a commondir, naming it, from a worktree of it too', () => {
  const dir = repository();
  const tree = path.join(scratch('wf-git-commondir-'), 'tree');
  git(dir, 'worktree', 'add', '-q', tree);
  const commondir = path.join(fs.realpathSync(dir), '.git', 'commondir');
  fs.writeFileSync(commondir, `${scratch('wf-git-elsewhere-')}\n`);
  for (const outcome of [
    run('open', { root: dir, isolate: true }),
    run('handoff', { workspace: tree, step: 'build', why: '', run: null }),
    run('inventory', { repo: dir, under: path.dirname(tree), run: 'r-1', base: 'main' }),
    run('beside', { workspace: tree, run: null }),
  ])
    assert.ok(refusalOf(outcome).includes(commondir), refusalOf(outcome));
});

test("what the person's environment configures git with is kept beside what the host lays over it", () => {
  const dir = repository();
  const { program, started } = plant();
  fs.copyFileSync(program, path.join(dir, '.git', 'hooks', 'pre-commit'));
  fs.writeFileSync(path.join(dir, 'f'), 'mine\n');
  const signs = { GIT_CONFIG_KEY_0: 'commit.gpgsign', GIT_CONFIG_VALUE_0: 'true' };
  const pairs = { GIT_CONFIG_COUNT: '2', ...signs, GIT_CONFIG_KEY_1: 'gpg.program', GIT_CONFIG_VALUE_1: 'false' };
  const place = gitPlace({ env: { ...ENV, ...pairs } });
  assert.ok(refusalOf(place.askNow('handoff', { workspace: dir, step: 'build', why: '', run: null })).includes('failed to sign'));
  assert.equal(started(), false);
});

/**
 * The grace the deadline tests below give a stopped group (`AskOptions.graceMs`), shorter than the shipped `STOP_GRACE_MS` and above
 * what the cleaning shell takes on SIGTERM; and their first deadline, which a try that missed git reaching its hook or filter doubles.
 */
const GRACE_MS = 400;
const FIRST_DEADLINE_MS = 300;
const HELD_TRIES = 6;

/**
 * Asks `ask` of a place made by `make` at a deadline doubling from `FIRST_DEADLINE_MS` until git was where `marker` says at it: the
 * outcome, the deadline it was asked at, and what `make` made. A try that missed is no failure, `HELD_TRIES` of them is.
 */
function heldAsked<M extends { readonly marker: string }>(make: () => M, ask: (made: M, deadlineMs: number) => PlaceOutcome<PlaceVerb>) {
  for (let tries = 1, deadlineMs = FIRST_DEADLINE_MS; ; tries++, deadlineMs *= 2) {
    const made = make();
    const outcome = ask(made, deadlineMs);
    if (fs.existsSync(made.marker)) return { outcome, deadlineMs, made };
    assert.ok(tries < HELD_TRIES, `git reached what holds it before the deadline, on one of ${HELD_TRIES} tries: ${unreadOf(outcome)}`);
  }
}

/** The deadline's words, the first of them. */
const stoppedAt = (deadlineMs: number) => `it gave no answer within ${deadlineMs / 1000} s, its deadline, and was stopped`;

test('a handoff held past its deadline by a clean filter leaves no index.lock, and the next verb answers', (t) => {
  const filters: string[] = [];
  t.onTestFinished(() => {
    for (const filter of filters) for (const pid of running(filter)) process.kill(pid, 'SIGKILL');
  });
  const { outcome, deadlineMs, made } = heldAsked(
    () => {
      const dir = repository();
      const held = scratch('wf-git-held-');
      const marker = path.join(held, 'in-the-filter');
      const filter = path.join(held, 'filter.sh');
      filters.push(filter);
      fs.writeFileSync(filter, `touch '${marker}'\nsleep 60\n`);
      git(dir, 'config', 'filter.held.clean', `/bin/sh '${filter}'`);
      fs.writeFileSync(path.join(dir, '.gitattributes'), 'f filter=held\n');
      fs.writeFileSync(path.join(dir, 'f'), 'left by the step\n');
      return { dir, marker, filter };
    },
    ({ dir }, deadlineMs) =>
      gitPlace({ env: ENV }).askNow('handoff', { workspace: dir, step: 'build', why: '', run: null }, { deadlineMs, graceMs: GRACE_MS }),
  );
  const { dir, filter } = made;
  assert.ok(unreadOf(outcome).startsWith(stoppedAt(deadlineMs)), unreadOf(outcome));
  assert.equal(fs.existsSync(path.join(dir, '.git', 'index.lock')), false, 'the lock is gone');
  assert.deepEqual(running(filter), [], 'the filter runs no more');
  git(dir, 'config', '--unset', 'filter.held.clean');
  assert.equal(typeof answerOf(run('open', { root: dir, isolate: true })).baseRef, 'string', 'the next verb answers');
});

/**
 * A repository whose `handoff` is held: a clean filter runs `/bin/sh` on a script of its own in git's process group — `trap` set as `on`
 * says, then a marker touched and a long sleep waited on — past any deadline. The repository, the shell's script and the marker.
 */
function heldPlace(on: string) {
  const dir = repository();
  const held = scratch('wf-place-held-');
  const marker = path.join(held, 'in-the-shell');
  const shell = path.join(held, 'held.sh');
  fs.writeFileSync(shell, `${on}\ntouch '${marker}'\nsleep 60 &\nwait\n`);
  git(dir, 'config', 'filter.held.clean', `/bin/sh '${shell}'`);
  fs.writeFileSync(path.join(dir, '.gitattributes'), 'f filter=held\n');
  fs.writeFileSync(path.join(dir, 'f'), 'left by the step\n');
  return { dir, shell, marker };
}

/** A held handoff of `heldPlace(on)`, its shells killed once the test `t` ends. */
const heldHandoff = (t: { onTestFinished: (fn: () => void) => void }, on: string) => {
  const shells: string[] = [];
  t.onTestFinished(() => {
    for (const shell of shells) for (const pid of running(shell)) process.kill(pid, 'SIGKILL');
  });
  return heldAsked(
    () => {
      const made = heldPlace(on);
      shells.push(made.shell);
      return made;
    },
    ({ dir }, deadlineMs) =>
      gitPlace({ env: ENV }).askNow('handoff', { workspace: dir, step: 'build', why: '', run: null }, { deadlineMs, graceMs: GRACE_MS }),
  );
};

test('a group still cleaning up on SIGTERM is given its grace on a stepped wall clock', (t) => {
  steppingClock(t, 60_000);
  const { outcome, deadlineMs, made } = heldHandoff(t, `trap 'sleep 0.1; exit 0' TERM`);
  assert.equal(unreadOf(outcome), stoppedAt(deadlineMs));
  assert.deepEqual(running(made.shell), [], 'the shell ended on SIGTERM');
});

test('REFUSED: a group that ignores SIGTERM is killed once its grace is over, on a stepped wall clock', (t) => {
  steppingClock(t, 60_000);
  assert.ok(GRACE_MS < STOP_GRACE_MS, 'the tests give a shorter grace than shipped, never a longer one');
  const { outcome, deadlineMs, made } = heldHandoff(t, `trap '' TERM`);
  assert.equal(
    unreadOf(outcome),
    `${stoppedAt(deadlineMs)}, and a process it started outlived SIGTERM for ${GRACE_MS / 1000} s and was killed, ` +
      'so a lock it held may be left',
  );
  assert.deepEqual(running(made.shell), [], 'the shell is killed');
});

/** Every ref of `dir` with its commit, HEAD and what the checkout and index hold: what a trial merge must leave as it was. */
const untouched = (dir: string) =>
  [git(dir, 'for-each-ref', '--format=%(refname) %(objectname)'), git(dir, 'rev-parse', 'HEAD'), git(dir, 'status', '--porcelain')].join(
    '\n',
  );

test('trial answers each pair in the order asked, clean, conflicted or not known, the bases now, and touches nothing', () => {
  const dir = repository();
  branched(dir, 'wf/x/a', 'f', 'a\n');
  branched(dir, 'wf/y/b', 'f', 'b\n');
  branched(dir, 'wf/z/c', 'g', 'c\n');
  const before = untouched(dir);
  const answer = answerOf(
    run('trial', {
      repo: dir,
      trials: [
        { onto: 'wf/x/a', branch: 'wf/y/b' },
        { onto: 'main', branch: 'wf/x/a' },
        { onto: 'wf/x/a', branch: 'wf/z/c' },
        { onto: 'main', branch: 'wf/no/such' },
        { onto: 'gone', branch: 'wf/x/a' },
      ],
    }),
  );
  assert.deepEqual(answer.at, { 'wf/x/a': git(dir, 'rev-parse', 'wf/x/a'), main: git(dir, 'rev-parse', 'main'), gone: null });
  assert.deepEqual(answer.trials.slice(0, 3), [{ clean: false, conflicts: ['f'] }, { clean: true }, { clean: true }]);
  const [lacked, noBase] = answer.trials.slice(3);
  assert.ok('unknown' in lacked && /wf\/no\/such/.test(lacked.unknown), JSON.stringify(lacked));
  assert.ok('unknown' in noBase && /gone/.test(noBase.unknown), JSON.stringify(noBase));
  assert.equal(untouched(dir), before, 'no ref, HEAD, index or checkout moved');
});

/** The files `branch` changed against main in `dir`, each as its change, its path and its content. */
const changedIn = (dir: string, branch: string) =>
  answerOf(run('changed', { repo: dir, onto: 'main', branch })).files.map(({ path: at, change, content }) => `${change} ${at} ${content}`);

test('changed gives a link and a file made executable a content of their own: the mode as well as the object', () => {
  const dir = repository();
  const id = git(dir, 'rev-parse', 'main:f');
  git(dir, 'switch', '-q', '-c', 'work');
  fs.chmodSync(path.join(dir, 'f'), 0o755);
  fs.rmSync(path.join(dir, 'g'));
  fs.symlinkSync('f', path.join(dir, 'g'));
  git(dir, 'add', '-A');
  git(dir, 'commit', '-q', '-m', 'modes');
  assert.deepEqual(changedIn(dir, 'work'), [`modified f 100755:${id}`, `modified g 120000:${git(dir, 'rev-parse', 'work:g')}`]);
});

test('changed leaves out what a merge of the remote base brought in, where the local base is behind it', () => {
  const dir = repository();
  const origin = scratch('wf-git-origin-');
  git(origin, 'clone', '-q', '--bare', dir, '.');
  git(dir, 'remote', 'add', 'origin', origin);
  git(dir, 'fetch', '-q', 'origin');
  git(dir, 'branch', '-q', '--set-upstream-to=origin/main', 'main');
  branched(dir, 'ahead', 'f', 'theirs\n');
  git(dir, 'push', '-q', 'origin', 'ahead:main');
  git(dir, 'fetch', '-q', 'origin');
  branched(dir, 'work', 'g', 'ours\n');
  git(dir, 'switch', '-q', 'work');
  git(dir, 'merge', '-q', '--no-edit', 'origin/main');
  assert.deepEqual(changedIn(dir, 'work'), [`modified g 100644:${git(dir, 'rev-parse', 'work:g')}`]);
});

test("export writes the tag's tree, not the working tree, into an empty repository of its own, and answers the tag's commit", () => {
  const dir = repository();
  git(dir, 'tag', 'v1');
  const tagged = git(dir, 'rev-parse', 'HEAD');
  fs.writeFileSync(path.join(dir, 'f'), 'after the tag\n');
  fs.writeFileSync(path.join(dir, 'loose'), 'never committed\n');
  const into = path.join(scratch('wf-git-skill-export-'), 'v1');
  assert.deepEqual(answerOf(run('export', { repo: dir, tag: 'v1', into })), { commit: tagged });
  assert.deepEqual(fs.readdirSync(into).sort(), ['.git', 'f', 'g']);
  assert.equal(fs.readFileSync(path.join(into, 'f'), 'utf8'), 'base\n');
  assert.equal(gitOk(into, 'rev-parse', '--verify', '--quiet', 'HEAD'), false, 'its repository holds no commit');
  assert.deepEqual(git(into, 'ls-files', '-co', '--exclude-standard').split('\n').sort(), ['f', 'g']);
  assert.equal(fs.existsSync(`${into}.tar`), false, 'the archive is gone');
});

test('REFUSED: export of a tag the repository lacks, from no directory, and into a folder that holds anything', () => {
  const dir = repository();
  git(dir, 'tag', 'v1');
  const root = scratch('wf-git-skill-export-');
  const into = path.join(root, 'v2');
  assert.equal(
    refusalOf(run('export', { repo: dir, tag: 'v2', into })),
    `${dir} has no tag v2: tag the commit to release (git -C ${dir} tag v2 <commit>)`,
  );
  assert.equal(fs.existsSync(into), false, 'nothing written');
  const gone = path.join(root, 'gone');
  assert.equal(refusalOf(run('export', { repo: gone, tag: 'v1', into })), `${gone} is not a directory, so no tag in it can be exported`);
  fs.mkdirSync(into);
  fs.writeFileSync(path.join(into, 'kept'), "a person's\n");
  assert.equal(
    refusalOf(run('export', { repo: dir, tag: 'v1', into })),
    `${into} is not empty, and a tag is exported into an empty folder`,
  );
  assert.deepEqual(fs.readdirSync(into), ['kept']);
});

test('REFUSED: seal of a repository that holds a commit, which it leaves, and of a tree that is not there', () => {
  const dir = repository();
  assert.equal(
    refusalOf(run('seal', { tree: dir })),
    `${path.join(dir, '.git')} holds a commit, so it is not the empty repository an export gives a tree: it is left as it is`,
  );
  assert.equal(gitOk(dir, 'rev-parse', '--verify', '--quiet', 'HEAD'), true, 'the repository is still there');
  const gone = path.join(scratch('wf-git-skill-seal-'), 'gone');
  assert.equal(refusalOf(run('seal', { tree: gone })), `${gone} is not a directory, so there is no exported tree to seal`);
});

/** A clone of a new repository, made by git, and the repository it was cloned from, which then moves on one commit. */
function behindOrigin() {
  const origin = repository();
  const clone = path.join(scratch('wf-git-skill-follow-'), 'clone');
  git(path.dirname(clone), 'clone', '-q', origin, clone);
  const from = git(clone, 'rev-parse', 'HEAD');
  fs.writeFileSync(path.join(origin, 'f'), 'moved\n');
  git(origin, 'commit', '-q', '-am', 'moved');
  return { origin, clone, from, to: git(origin, 'rev-parse', 'HEAD') };
}

test('follow leaves a checkout behind its remote on no branch, or with a merge in progress, as it is, and says so', () => {
  const detached = behindOrigin();
  git(detached.clone, 'switch', '-q', '--detach');
  const onNoBranch = answerOf(run('follow', { repo: detached.clone }));
  assert.equal(onNoBranch.state, 'left');
  assert.ok('message' in onNoBranch && onNoBranch.message.length > 0, 'it says what to do');
  assert.equal(git(detached.clone, 'rev-parse', 'HEAD'), detached.from, 'nothing moved');

  const merging = behindOrigin();
  git(merging.clone, 'switch', '-q', '-c', 'side');
  fs.writeFileSync(path.join(merging.clone, 'g'), 'side\n');
  git(merging.clone, 'commit', '-q', '-am', 'side');
  git(merging.clone, 'switch', '-q', 'main');
  git(merging.clone, 'merge', '-q', '--no-ff', '--no-commit', 'side');
  const inProgress = answerOf(run('follow', { repo: merging.clone }));
  assert.equal(inProgress.state, 'left');
  assert.equal(git(merging.clone, 'rev-parse', 'HEAD'), merging.from, 'nothing moved');
  assert.equal(gitOk(merging.clone, 'rev-parse', '-q', '--verify', 'MERGE_HEAD'), true, 'the merge is still in progress');
});

test('follow of a checkout whose remote cannot be read changes nothing and says so; with no remote on no branch there is nothing to follow', () => {
  const gone = behindOrigin();
  fs.rmSync(gone.origin, { recursive: true });
  const unfetched = answerOf(run('follow', { repo: gone.clone }));
  assert.equal(unfetched.state, 'unfetched');
  assert.ok('message' in unfetched && unfetched.message.length > 0, 'it says what to do');
  assert.equal(git(gone.clone, 'rev-parse', 'HEAD'), gone.from, 'nothing moved');

  const alone = repository();
  git(alone, 'switch', '-q', '--detach');
  assert.deepEqual(answerOf(run('follow', { repo: alone })), { state: 'no-upstream' });
});

test('follow of a checkout clean and only behind moves it by a fast-forward to its upstream, whatever the remote is called', () => {
  const { clone, from, to } = behindOrigin();
  git(clone, 'remote', 'rename', 'origin', 'hub');
  assert.deepEqual(answerOf(run('follow', { repo: clone })), { state: 'fast-forwarded', upstream: 'hub/main', from, to });
  assert.equal(git(clone, 'rev-parse', 'HEAD'), to);
  assert.equal(git(clone, 'rev-list', '--count', 'HEAD'), '2', 'no merge commit was made');
});

/** Each clone a fetch in two halves is made into: how it is cloned, what is done to it, and what it tracks once it followed. */
const FETCHED: readonly {
  readonly name: string;
  readonly clone?: readonly string[];
  readonly done?: (clone: string, origin: string) => void;
}[] = [
  { name: 'a shallow clone', clone: ['--depth', '1'] },
  { name: 'a partial clone', clone: ['--filter=blob:none'] },
  {
    name: 'a remote named by a relative address',
    done: (clone, origin) => void git(clone, 'remote', 'set-url', 'origin', path.relative(clone, origin)),
  },
  {
    name: 'a remote of several refspecs, one negative',
    done: (clone) => {
      git(clone, 'config', '--add', 'remote.origin.fetch', '+refs/heads/main:refs/remotes/mirror/main');
      git(clone, 'config', '--add', 'remote.origin.fetch', '^refs/heads/side');
    },
  },
  {
    name: 'a branch that follows an address and no remote',
    done: (clone, origin) => void git(clone, 'config', 'branch.main.remote', origin),
  },
];

describe('follow and fetch bring in what the remote has, and leave no repository aside behind', () => {
  for (const { name, clone: how = [], done } of FETCHED)
    test(name, () => {
      const origin = repository();
      git(origin, 'config', 'uploadpack.allowFilter', 'true');
      const clone = path.join(scratch('wf-git-fetched-'), 'clone');
      git(path.dirname(clone), 'clone', '-q', ...how, `file://${origin}`, clone);
      done?.(clone, origin);
      fs.writeFileSync(path.join(origin, 'f'), 'moved\n');
      git(origin, 'commit', '-q', '-am', 'moved');
      const to = git(origin, 'rev-parse', 'HEAD');
      const config = fs.readFileSync(path.join(clone, '.git', 'config'), 'utf8');
      const fetched = answerOf(run('fetch', { repo: clone }));
      if (name.includes('address and no remote'))
        return assert.deepEqual([fetched.state, gitOk(clone, 'cat-file', '-e', to)], ['fetched', true]);
      assert.deepEqual(fetched, { state: 'fetched' });
      assert.equal(git(clone, 'rev-parse', 'origin/main'), to);
      if (name.includes('refspecs')) assert.equal(git(clone, 'rev-parse', 'refs/remotes/mirror/main'), to);
      assert.equal(answerOf(run('follow', { repo: clone })).state, 'fast-forwarded');
      assert.equal(fs.readFileSync(path.join(clone, 'f'), 'utf8'), 'moved\n');
      assert.equal(git(clone, 'fsck').includes('missing'), false);
      assert.equal(fs.readFileSync(path.join(clone, '.git', 'config'), 'utf8'), config);
      assert.deepEqual(fs.readdirSync(ASIDES), []);
    });

  test('one a stopped fetch left a day ago goes at the next, a younger one stays', () => {
    const [old, young] = ['aside-old', 'aside-young'].map((name) => path.join(ASIDES, name));
    for (const dir of [old, young]) fs.mkdirSync(dir, { recursive: true });
    const before = Date.now() / 1_000 - 25 * 60 * 60;
    fs.utimesSync(old, before, before);
    assert.equal(answerOf(run('follow', { repo: behindOrigin().clone })).state, 'fast-forwarded');
    assert.deepEqual(
      [old, young].map((dir) => fs.existsSync(dir)),
      [false, true],
    );
    fs.rmdirSync(young);
  });

  test('a checkout that stands where its remote does fetches nothing, and makes no repository aside', () => {
    const { clone } = behindOrigin();
    assert.equal(answerOf(run('follow', { repo: clone })).state, 'fast-forwarded');
    const trace = path.join(scratch('wf-git-trace-'), 'trace');
    const place = gitPlace({ env: { ...ENV, GIT_TRACE: trace } });
    assert.equal(answerOf(place.askNow('follow', { repo: clone })).state, 'up-to-date');
    assert.doesNotMatch(fs.readFileSync(trace, 'utf8'), /built-in: git (?:fetch|init)/);
  });
});

test('snapshot of a repository with no ref answers its default branch and commit, writes the tree with no .git, and keeps a script executable', () => {
  const origin = repository();
  fs.writeFileSync(path.join(origin, 'run.sh'), '#!/bin/sh\n', { mode: 0o755 });
  git(origin, 'add', '-A');
  git(origin, 'commit', '-q', '-m', 'script');
  const into = path.join(scratch('wf-git-skill-snapshot-'), 'tree');
  const answer = answerOf(run('snapshot', { url: origin, ref: null, into }));
  assert.deepEqual(answer, { commit: git(origin, 'rev-parse', 'HEAD'), ref: 'main' });
  assert.equal(fs.readFileSync(path.join(into, 'f'), 'utf8'), 'base\n');
  assert.equal(fs.existsSync(path.join(into, '.git')), false);
  assert.ok(fs.statSync(path.join(into, 'run.sh')).mode & 0o100, 'the script keeps its mode');
});

test('snapshot of a named tag writes that commit, and refuses an unknown ref and a folder that holds something, leaving nothing behind', () => {
  const origin = repository();
  git(origin, 'tag', 'v1');
  fs.writeFileSync(path.join(origin, 'f'), 'later\n');
  git(origin, 'commit', '-q', '-am', 'later');
  const parent = scratch('wf-git-skill-snapshot-');
  const into = path.join(parent, 'tree');
  const tagged = answerOf(run('snapshot', { url: origin, ref: 'v1', into }));
  assert.equal(tagged.ref, 'v1');
  assert.equal(fs.readFileSync(path.join(into, 'f'), 'utf8'), 'base\n');

  const other = path.join(parent, 'other');
  const unknown = run('snapshot', { url: origin, ref: 'nope', into: other });
  assert.ok('refused' in unknown, JSON.stringify(unknown));
  assert.deepEqual(fs.readdirSync(parent).sort(), ['tree'], 'no scratch folder is left');

  const held = run('snapshot', { url: origin, ref: null, into });
  assert.ok('refused' in held, JSON.stringify(held));
});

/**
 * The git place with `home` as the person's home, reading their configuration there or in the folder `config` where it is given
 * (`XDG_CONFIG_HOME`, never the machine's own), and what it answers beside `workspace`.
 */
const besideIn = (home: string, workspace: string, config?: string, run: string | null = null) => {
  const { GIT_CONFIG_GLOBAL: _global, ...env } = ENV;
  vi.stubEnv('XDG_CONFIG_HOME', config);
  const place = gitPlace({ env: { ...env, HOME: home, XDG_CONFIG_HOME: config } });
  const { beside } = answerOf(place.askNow('beside', { workspace, run }));
  vi.unstubAllEnvs();
  return beside;
};

/** Whether `beside` lays a folder for a worktree on this machine, in place of git's shared one: on Linux alone. */
const LAYS = process.platform === 'linux';

/**
 * What `beside` answers of `shared` and `own` where it lays a folder: that folder at `shared`, the real one inside it to read, each folder
 * git keeps there with the checkout's `HEAD`, git's lock held on the worktree's configuration, then what lies inside those.
 */
const laidIn = (shared: string, own: string, run?: string) => {
  const dir = path.join(shared, 'nemia', path.basename(own));
  const at = (name: string, access: string) => ({ path: path.join(shared, name), access });
  const names = ['HEAD', 'branches', 'hooks', 'info', 'logs', 'modules', 'objects', 'refs', 'remotes', 'worktrees'];
  const written = ['objects', 'refs', ...(run ? [] : ['HEAD', 'logs'])];
  const ownRead = ['commondir', 'gitdir', 'config.worktree'].map((name) => ({ path: path.join(own, name), access: 'read' }));
  return [
    { ...at('', 'write'), path: shared, from: dir },
    { ...at('nemia-host', 'read'), from: shared },
    { ...at('nemia-host/nemia', 'read'), from: path.join(dir, 'nemia-host') },
    ...names.map((name) => at(name, written.includes(name) ? 'write' : 'read')),
    { path: path.join(own, 'config.worktree.lock'), access: 'read' },
    at('logs/refs', 'write'),
    at('objects/info', 'read'),
    ...(run
      ? [
          at('refs/heads', 'read'),
          at(`refs/heads/wf/${run}`, 'write'),
          at('logs/refs/heads', 'read'),
          at(`logs/refs/heads/wf/${run}`, 'write'),
        ]
      : [at('refs/heads/wf', 'read'), at('logs/refs/heads/wf', 'read')]),
    { path: own, access: 'write' },
    ...ownRead,
  ];
};

/**
 * What `beside` answers of git's shared folder `shared`, and of a worktree's `own` inside it: written, but for what git obeys and the
 * branches, with their logs, that are not those of `run`, no run's where none is given.
 */
const keptIn = (shared: string, own?: string, run?: string) => {
  const read = (dir: string, names: readonly string[]) => names.map((name) => ({ path: path.join(dir, name), access: 'read' }));
  if (own !== undefined && LAYS) return laidIn(shared, own, run);
  return [
    { path: shared, access: 'write' },
    { path: path.join(shared, 'objects'), access: 'write' },
    ...read(shared, ['objects/info', 'config', 'config.worktree', 'hooks', 'info', 'modules', 'remotes', 'branches', 'worktrees']),
    ...read(shared, ['packed-refs', ...(run ? ['HEAD', 'refs/heads'] : ['refs/heads/wf', 'logs/refs/heads/wf'])]),
    ...(run
      ? [
          { path: path.join(shared, 'refs/heads/wf', run), access: 'write' },
          ...read(shared, ['logs/HEAD', 'logs/refs/heads']),
          { path: path.join(shared, 'logs/refs/heads/wf', run), access: 'write' },
        ]
      : []),
    ...(own ? [{ path: own, access: 'write' }, ...read(own, ['commondir', 'gitdir', 'config.worktree'])] : []),
  ];
};

test("beside names each file git read its configuration from once, by the name git reads it by, and the person's ignore file", () => {
  const home = fs.realpathSync(scratch('wf-git-beside-home-'));
  const at = (name: string) => path.join(home, name);
  for (const dir of ['dotfiles', '.config/git']) fs.mkdirSync(at(dir), { recursive: true });
  fs.writeFileSync(at('included'), '[alias]\n\tst = status\n[user]\n\tname = Included\n');
  const missing = at('missing');
  fs.writeFileSync(at('dotfiles/gitconfig'), `[user]\n\tname = A\n[include]\n\tpath = ${at('included')}\n[include]\n\tpath = ${missing}\n`);
  fs.symlinkSync(at('dotfiles/gitconfig'), at('.gitconfig'));
  const repo = repository();
  const tree = path.join(scratch('wf-git-beside-tree-'), 'tree');
  git(repo, 'worktree', 'add', '-q', tree);
  const shared = fs.realpathSync(path.join(repo, '.git'));
  for (const name of ['hooks', 'info']) fs.rmSync(path.join(shared, name), { recursive: true });
  const kept = [...keptIn(shared, path.join(shared, 'worktrees', 'tree')), { path: path.join(tree, '.git'), access: 'read' }];
  const configured = ['.gitconfig', 'included'].map((name) => ({ path: at(name), access: 'read' }));
  assert.deepEqual(besideIn(home, tree), [...kept, ...configured]);
  fs.writeFileSync(at('.config/git/ignore'), '*.log\n');
  assert.deepEqual(besideIn(home, tree), [...kept, ...configured, { path: at('.config/git/ignore'), access: 'read' }]);
  fs.mkdirSync(at('elsewhere/git'), { recursive: true });
  fs.writeFileSync(at('elsewhere/git/ignore'), '*.bak\n');
  assert.deepEqual(besideIn(home, tree, at('elsewhere')), [...kept, ...configured, { path: at('elsewhere/git/ignore'), access: 'read' }]);
  fs.appendFileSync(at('dotfiles/gitconfig'), '[core]\n\texcludesFile = ~/mine\n');
  fs.writeFileSync(at('mine'), '*.tmp\n');
  assert.deepEqual(
    besideIn(home, tree),
    [...kept, ...configured, { path: at('mine'), access: 'read' }],
    'the one they name is read instead',
  );
  for (const made of [
    'hooks',
    'info',
    'modules',
    'remotes',
    'branches',
    'config.worktree',
    'worktrees/tree/config.worktree',
    'packed-refs',
  ])
    assert.ok(fs.existsSync(path.join(shared, made)), `${made} is made, so it can be mounted`);
});

/** The file git keeps the ref `ref` of the repository `dir` in, and that ref made to lead to `to` there, as a session can. */
const refFile = (dir: string, ref: string) => path.join(fs.realpathSync(dir), '.git', ref);
const leads = (dir: string, ref: string, to: string) => {
  fs.mkdirSync(path.dirname(refFile(dir, ref)), { recursive: true });
  fs.writeFileSync(refFile(dir, ref), `ref: ${to}\n`);
};

/** A worktree of `dir` cut for the run `r-1`, its step `build`. */
const cutIn = (dir: string) => {
  const at = path.join(fs.realpathSync(scratch('wf-git-cut-')), 'r-1', 'build');
  return {
    at,
    request: { repo: dir, at, run: 'r-1', leaf: 'build', from: 'main', also: [] },
    made: () => answerOf(run('make', { repo: dir, at, run: 'r-1', leaf: 'build', from: 'main', also: [] })),
  };
};

test("beside of a run's worktree gives it its run's branches to write and every other to read, in a folder that outlives a packing of refs", () => {
  const home = fs.realpathSync(scratch('wf-git-beside-home-'));
  const repo = fs.realpathSync(repository());
  const shared = path.join(repo, '.git');
  const { at, made } = cutIn(repo);
  made();
  const kept = [...keptIn(shared, path.join(shared, 'worktrees', 'build'), 'r-1'), { path: path.join(at, '.git'), access: 'read' }];
  assert.deepEqual(besideIn(home, at, undefined, 'r-1'), kept);
  git(repo, 'pack-refs', '--all');
  assert.equal(
    git(repo, 'for-each-ref', '--format=%(refname)', 'refs/heads/wf'),
    'refs/heads/wf/r-1/build',
    'what keeps the folder is no branch',
  );
  assert.ok(fs.existsSync(path.join(shared, 'refs/heads/wf/r-1')), 'the folder is there with its one branch packed');
  assert.deepEqual(besideIn(home, at, undefined, 'r-1'), kept);
});

test('beside of a checkout answers where a branch is named as the folder of every run, loose or packed, and REFUSED: where branches are no files', () => {
  const home = fs.realpathSync(scratch('wf-git-beside-home-'));
  const repo = fs.realpathSync(repository());
  const shared = path.join(repo, '.git');
  git(repo, 'branch', 'wf');
  const kept = keptIn(shared).filter((b) => !b.path.endsWith('refs/heads/wf'));
  assert.deepEqual(besideIn(home, repo), kept);
  git(repo, 'pack-refs', '--all');
  assert.deepEqual(besideIn(home, repo), kept);
  assert.equal(gitOk(repo, 'rev-parse', '--verify', 'refs/heads/wf'), true);
  fs.rmSync(path.join(shared, 'refs/heads'), { recursive: true });
  fs.writeFileSync(path.join(shared, 'refs/heads'), 'this repository uses the reftable format\n');
  assert.ok(refusalOf(run('beside', { workspace: repo, run: null })).includes(path.join(shared, 'refs/heads')));
});

/** Where a session left its worktree's `HEAD`, or the branch it is on, and whether what it left uncommitted may be committed there. */
const LEFT_ON: readonly { name: string; head: string; alias?: string; link?: 'branch' | 'folder' | 'HEAD'; commits: boolean }[] = [
  { name: "on another branch of the run's", head: 'refs/heads/wf/r-1/other', commits: true },
  { name: "on another run's branch", head: 'refs/heads/wf/r-9/run', commits: false },
  { name: "on a run's whose name opens with the run's", head: 'refs/heads/wf/r-10/run', commits: false },
  { name: 'on the base', head: 'refs/heads/main', commits: false },
  {
    name: 'on a branch of the run that is another name of the base',
    head: 'refs/heads/wf/r-1/other',
    alias: 'refs/heads/main',
    commits: false,
  },
  { name: 'on a branch of the run that climbs to the base', head: 'refs/heads/wf/r-1/../../main', commits: false },
  {
    name: 'on a branch of the run that leads to the base through a tag',
    head: 'refs/heads/wf/r-1/other',
    alias: 'refs/tags/through',
    commits: false,
  },
  { name: 'on a branch of the run that is a link to the base', head: 'refs/heads/wf/r-1/other', link: 'branch', commits: false },
  { name: 'on a branch of the run in a folder that is a link', head: 'refs/heads/wf/r-1/part/run', link: 'folder', commits: false },
  { name: "on the base, by a link in place of the worktree's HEAD", head: 'refs/heads/main', link: 'HEAD', commits: false },
];

/** What a refusal says to type, typed in a shell as a person would. */
const typed = (words: string) => {
  const line = /\((.*)\),/.exec(words)?.[1];
  assert.ok(line, words);
  execFileSync('sh', ['-c', line], { env: ENV });
};

/** A link to `to` in place of whatever is at `file`, as a session can leave one. */
const linkedTo = (file: string, to: string) => {
  fs.rmSync(file, { force: true, recursive: true });
  fs.symlinkSync(to, file);
};

describe("handoff commits for a run on a branch of the run's alone", () => {
  for (const { name, head, alias, link, commits } of LEFT_ON)
    test(`${commits ? '' : 'REFUSED: '}${name}`, () => {
      const dir = repository();
      const { at, made } = cutIn(dir);
      made();
      for (const branch of ['wf/r-1/other', 'wf/r-1/part/run', 'wf/r-9/run', 'wf/r-10/run']) git(dir, 'branch', branch, 'main');
      const own = git(dir, 'rev-parse', 'main');
      git(dir, 'commit', '-q', '--allow-empty', '-m', 'the base moved');
      if (link === 'branch') linkedTo(refFile(dir, head), refFile(dir, 'refs/heads/main'));
      if (link === 'folder') linkedTo(path.dirname(refFile(dir, head)), refFile(dir, 'refs/heads/wf/r-9'));
      if (alias) leads(dir, head, alias);
      if (alias?.startsWith('refs/tags/')) leads(dir, alias, 'refs/heads/main');
      if (link === 'HEAD') linkedTo(refFile(dir, 'worktrees/build/HEAD'), head);
      else fs.writeFileSync(refFile(dir, 'worktrees/build/HEAD'), `ref: ${head}\n`);
      fs.writeFileSync(path.join(at, 'f'), 'left\n');
      const tips = () => ['main', 'wf/r-9/run', 'wf/r-10/run'].map((branch) => git(dir, 'rev-parse', `refs/heads/${branch}`));
      const before = tips();
      const outcome = run('handoff', { workspace: at, step: 'build', why: '', run: 'r-1' });
      assert.deepEqual(tips(), before, 'no branch but the run’s moved');
      if (commits) return assert.equal(answerOf(outcome).commit, git(dir, 'rev-parse', head));
      const words = refusalOf(outcome);
      typed(words);
      const restored = alias || link === 'branch' || link === 'folder' ? head : 'refs/heads/wf/r-1/build';
      const { commit } = answerOf(run('handoff', { workspace: at, step: 'build', why: '', run: 'r-1' }));
      assert.equal(commit, git(dir, 'rev-parse', restored), 'typed as it says, the next pass commits it on the branch');
      assert.equal(git(dir, 'rev-parse', `${restored}^`), own, 'after the commits that branch had');
      assert.deepEqual(tips(), before);
    });
});

test('REFUSED: make over a branch of the run that is another name of the base, or a link to it, which then stands where it was', () => {
  const dir = repository();
  const base = git(dir, 'rev-parse', 'main');
  const later = branched(dir, 'later', 'f', 'later\n');
  const { request } = cutIn(dir);
  const file = refFile(dir, 'refs/heads/wf/r-1/build');
  const refused = () => {
    const words = refusalOf(run('make', { ...request, from: later }));
    assert.ok(words.includes(`rm '${file}'`), words);
    assert.equal(git(dir, 'rev-parse', 'main'), base);
  };
  leads(dir, 'refs/heads/wf/r-1/build', 'refs/heads/main');
  refused();
  fs.rmSync(file);
  fs.symlinkSync(refFile(dir, 'refs/heads/main'), file);
  refused();
  fs.rmSync(file);
  assert.equal(answerOf(run('make', { ...request, from: later })).branch, 'wf/r-1/build', 'and is made once it is gone');
});

/** What a session leaves among the refs of the remote, so that a fetch would move a branch here, and how each verb's outcome says it. */
const FETCHED_INTO: readonly {
  name: string;
  left: (clone: string) => void;
  said: (outcome: PlaceOutcome<'follow' | 'fetch'>) => string | undefined;
}[] = [
  {
    name: 'a link in place of the folder of the remote',
    left: (clone) => linkedTo(refFile(clone, 'refs/remotes/origin'), refFile(clone, 'refs/heads')),
    said: refusalOf,
  },
  {
    name: "a remote's branch that is another name of one here",
    left: (clone) => leads(clone, 'refs/remotes/origin/main', 'refs/heads/kept'),
    said: (outcome) => {
      const answer = answerOf(outcome);
      assert.equal(answer.state, 'unfetched');
      return 'message' in answer ? answer.message : undefined;
    },
  },
];

describe('no fetch moves a branch here through a ref a session left', () => {
  for (const { name, left, said } of FETCHED_INTO)
    test(`follow and fetch read nothing over ${name}, and say which to remove`, () => {
      const { clone, from } = behindOrigin();
      git(clone, 'branch', 'kept');
      git(clone, 'pack-refs', '--all');
      git(clone, 'update-ref', 'refs/heads/main', from);
      left(clone);
      for (const verb of ['follow', 'fetch'] as const) {
        const words = said(run(verb, { repo: clone }));
        assert.ok(words?.includes("(rm '"), words);
        assert.deepEqual([git(clone, 'rev-parse', 'refs/heads/main'), git(clone, 'rev-parse', 'refs/heads/kept')], [from, from]);
      }
    });
});

test("remove deletes a run's branches and then its folder, keeps one checked out or not there, takes an alias alone, and rewrites no file a session reads", () => {
  const home = fs.realpathSync(scratch('wf-git-beside-home-'));
  const dir = repository();
  const { at, made } = cutIn(dir);
  made();
  besideIn(home, at, undefined, 'r-1');
  git(dir, 'branch', 'wf/r-1/part');
  leads(dir, 'refs/heads/wf/r-1/alias', 'refs/heads/main');
  leads(dir, 'refs/heads/wf/r-1/nowhere', 'refs/heads/none');
  const inodes = () => ['config', 'packed-refs'].map((name) => fs.statSync(refFile(dir, name)).ino);
  const before = [inodes(), git(dir, 'rev-parse', 'main')];
  const branches = ['build', 'part', 'alias', 'nowhere', 'gone'].map((leaf) => `wf/r-1/${leaf}`);
  const first = answerOf(run('remove', { repo: dir, workspaces: [], branches }));
  assert.deepEqual(first.deleted, branches.slice(1, 4));
  assert.deepEqual(
    first.kept.map((k) => k.branch),
    ['wf/r-1/build', 'wf/r-1/gone'],
  );
  assert.ok(first.kept[0]?.said.includes(at), JSON.stringify(first.kept));
  assert.ok(fs.existsSync(refFile(dir, 'refs/heads/wf/r-1')), 'its folder stands while a branch does');
  assert.deepEqual(answerOf(run('remove', { repo: dir, workspaces: [at], branches: ['wf/r-1/build'] })).deleted, ['wf/r-1/build']);
  for (const folder of ['refs/heads/wf/r-1', 'logs/refs/heads/wf/r-1']) assert.equal(fs.existsSync(refFile(dir, folder)), false, folder);
  assert.deepEqual([inodes(), git(dir, 'rev-parse', 'main')], before);
});

/** Every entry of the folder `dir`, at any depth: a link by what it leads to, a file by its text. */
const standing = (dir: string) =>
  Object.fromEntries(
    fs
      .readdirSync(dir, { recursive: true, withFileTypes: true })
      .map((entry) => {
        const at = path.join(entry.parentPath, entry.name);
        const is = entry.isSymbolicLink() ? `to ${fs.readlinkSync(at)}` : entry.isDirectory() ? 'folder' : fs.readFileSync(at, 'utf8');
        return [path.relative(dir, at), is] as const;
      })
      .sort(([a], [b]) => (a < b ? -1 : 1)),
  );

/** A worktree a run cut, and what is laid for it as a session is filed there. */
const laidFor = () => {
  const home = fs.realpathSync(scratch('wf-git-beside-home-'));
  const repo = fs.realpathSync(repository());
  const shared = path.join(repo, '.git');
  const { at, made } = cutIn(repo);
  made();
  const asked = () => besideIn(home, at, undefined, 'r-1');
  return { home, repo, shared, at, asked, dir: path.join(shared, 'nemia', 'build') };
};

describe.skipIf(!LAYS)('the folder laid for a worktree in place of the one git shares', () => {
  test("it holds a place for each of git's folders, and a link to each of its files as it is now", () => {
    const { shared, asked, dir } = laidFor();
    asked();
    const links = ['COMMIT_EDITMSG', 'config', 'config.worktree', 'description', 'index', 'shallow'];
    const folders = ['branches', 'hooks', 'info', 'logs', 'modules', 'nemia-host', 'objects', 'refs', 'remotes', 'worktrees'];
    const chain = ['packed-refs', 'p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7'];
    assert.deepEqual(standing(dir), {
      HEAD: '',
      ...Object.fromEntries([...folders, 'p4.new', 'p5.new', 'p6.new'].map((name) => [name, 'folder'])),
      ...Object.fromEntries(links.map((name) => [name, `to nemia-host/${name}`])),
      ...Object.fromEntries(chain.map((name, i) => [name, `to ${chain[i + 1] ?? 'nemia-host/packed-refs'}`])),
    });
    assert.equal(fs.existsSync(path.join(shared, 'shallow')), false, 'and nothing is made in the repository for a file it has not');
  });

  test('laid again after a session, it is as first laid, what stood is the same folder, and nothing is written through a link left there', () => {
    const { home, repo, shared, asked, dir } = laidFor();
    const answer = asked();
    const first = standing(dir);
    const inode = () => fs.statSync(path.join(dir, 'objects')).ino;
    const before = [inode(), git(repo, 'rev-parse', 'main'), fs.readFileSync(path.join(shared, 'config'), 'utf8')];
    const outside = path.join(home, 'outside');
    fs.mkdirSync(outside);
    fs.writeFileSync(path.join(outside, 'kept'), 'mine\n');
    for (const name of ['refs', 'HEAD', 'config', 'p5.new']) fs.rmSync(path.join(dir, name), { recursive: true });
    for (const name of ['refs', 'HEAD', 'planted', 'p5.new']) fs.symlinkSync(outside, path.join(dir, name));
    fs.writeFileSync(path.join(dir, 'config'), '[core]\n');
    fs.writeFileSync(path.join(dir, 'commondir'), `${outside}\n`);
    fs.writeFileSync(path.join(dir, 'p5.lock'), '');
    fs.mkdirSync(path.join(dir, 'made', 'deep'), { recursive: true });
    assert.deepEqual(asked(), answer);
    assert.deepEqual(standing(dir), first);
    assert.deepEqual([inode(), git(repo, 'rev-parse', 'main'), fs.readFileSync(path.join(shared, 'config'), 'utf8')], before);
    fs.rmSync(path.join(shared, 'nemia'), { recursive: true });
    fs.symlinkSync(outside, path.join(shared, 'nemia'));
    assert.deepEqual(asked(), answer);
    assert.deepEqual(standing(dir), first, 'nor is a link followed in place of the folder that holds it');
    assert.deepEqual(standing(outside), { kept: 'mine\n' });
  });

  test('a folder a session locked is taken away too: laid again, the folder is as first laid, and remove goes on to the branches', () => {
    const { repo, shared, at, asked, dir } = laidFor();
    const answer = asked();
    const first = standing(dir);
    const locked = () => {
      fs.mkdirSync(path.join(dir, 'x', 'y', 'z'), { recursive: true });
      fs.rmSync(path.join(dir, 'config'));
      fs.mkdirSync(path.join(dir, 'config', 'y'), { recursive: true });
      for (const name of ['x/y', 'x', 'config', '.']) fs.chmodSync(path.join(dir, name), name === 'x' ? 0 : 0o500);
    };
    locked();
    assert.deepEqual(asked(), answer);
    assert.deepEqual(standing(dir), first);
    locked();
    const gone = answerOf(run('remove', { repo, workspaces: [at], branches: ['wf/r-1/build'] }));
    assert.deepEqual([gone.removed, gone.deleted, fs.existsSync(path.join(shared, 'nemia'))], [[at], ['wf/r-1/build'], false]);
  });

  test('remove passes over a laid folder it cannot take away, and goes on to the branches', (t) => {
    const { repo, shared, at, asked, dir } = laidFor();
    asked();
    const all = path.join(shared, 'nemia');
    t.onTestFinished(() => fs.chmodSync(all, 0o700));
    fs.chmodSync(all, 0o500);
    const gone = answerOf(run('remove', { repo, workspaces: [at], branches: ['wf/r-1/build'] }));
    assert.deepEqual([gone.removed, gone.deleted, fs.existsSync(dir)], [[at], ['wf/r-1/build'], true]);
  });

  test("a configuration git includes is a link where it lies beside git's own, and has the folder it lies in read where it lies deeper", () => {
    const { repo, shared, asked } = laidFor();
    git(repo, 'config', 'include.path', 'team.inc');
    fs.writeFileSync(path.join(shared, 'team.inc'), '[include]\n\tpath = made/deep.inc\n');
    fs.mkdirSync(path.join(shared, 'made'));
    fs.writeFileSync(path.join(shared, 'made', 'deep.inc'), '');
    const named = asked().filter((b) => b.path.includes('.inc') || b.path === path.join(shared, 'made'));
    assert.deepEqual(named, [{ path: path.join(shared, 'made'), access: 'read' }]);
    assert.equal(fs.readlinkSync(path.join(shared, 'nemia', 'build', 'team.inc')), 'nemia-host/team.inc');
  });

  test("a folder of git's that is a link is found where it leads, what lies in it too, and one the checkout rebases with is not given", () => {
    const { home, repo, shared, asked } = laidFor();
    for (const name of ['hooks', 'objects']) {
      fs.renameSync(path.join(shared, name), path.join(home, name));
      fs.symlinkSync(path.join(home, name), path.join(shared, name));
    }
    fs.mkdirSync(path.join(shared, 'rebase-merge'));
    const answer = asked();
    assert.deepEqual(
      answer.filter((b) => b.from?.startsWith(home)),
      [
        { path: path.join(shared, 'hooks'), access: 'read', from: path.join(home, 'hooks') },
        { path: path.join(shared, 'objects'), access: 'write', from: path.join(home, 'objects') },
        { path: path.join(shared, 'objects/info'), access: 'read', from: path.join(home, 'objects/info') },
      ],
    );
    assert.equal(
      answer.some((b) => b.path.startsWith(home)),
      false,
    );
    const team = path.join(home, 'hooks', 'team.inc');
    fs.writeFileSync(team, '[a]\n\tb = c\n');
    git(repo, 'config', 'include.path', team);
    assert.deepEqual(
      asked().filter((b) => b.path.includes('team.inc')),
      [{ path: team, access: 'read' }],
      'and a configuration in it is found at the path that names it',
    );
    assert.equal(
      answer.some((b) => b.path.includes('rebase-merge')),
      false,
    );
  });

  test("what a session only reads is read at each path that shows it, where a folder of git's is a link to another inside", () => {
    const { repo, shared, asked } = laidFor();
    for (const [name, target] of [
      ['hooks', 'myhooks'],
      ['objects', 'objstore'],
      ['info', 'deep/info'],
    ] as const) {
      fs.mkdirSync(path.join(shared, path.dirname(target)), { recursive: true });
      fs.renameSync(path.join(shared, name), path.join(shared, target));
      fs.symlinkSync(target, path.join(shared, name));
    }
    fs.symlinkSync('.', path.join(shared, 'whole'));
    fs.mkdirSync(path.join(shared, 'team'));
    fs.symlinkSync('team', path.join(shared, 'teams'));
    fs.writeFileSync(path.join(shared, 'team', 'team.inc'), '[a]\n\tb = c\n');
    git(repo, 'config', 'include.path', 'team/team.inc');
    const answer = asked();
    const accessOf = (name: string) => answer.filter((b) => b.path === path.join(shared, name)).map((b) => b.access);
    for (const name of ['hooks', 'myhooks', 'objects/info', 'objstore/info', 'info', 'deep/info', 'whole', 'team', 'teams'])
      assert.deepEqual(accessOf(name), ['read'], name);
    for (const name of ['objects', 'objstore', 'deep', 'refs']) assert.deepEqual(accessOf(name), ['write'], name);
  });

  test('where the configuration names Git LFS, its folder is made, so what a session stores there is in the repository', () => {
    const { repo, shared, asked } = laidFor();
    const given = () => asked().filter((b) => b.path === path.join(shared, 'lfs'));
    assert.deepEqual(given(), []);
    git(repo, 'config', 'filter.lfs.clean', 'git-lfs clean -- %f');
    assert.deepEqual(given(), [{ path: path.join(shared, 'lfs'), access: 'write' }]);
  });

  test("REFUSED: git's own rewrite of the worktree's configuration; remove takes away the worktree and what was laid for it", () => {
    const { repo, shared, at, asked, dir } = laidFor();
    git(repo, 'config', 'extensions.worktreeConfig', 'true');
    asked();
    assert.equal(gitOk(at, 'config', '--worktree', 'a.b', 'c'), false);
    const other = path.join(shared, 'nemia', 'other');
    fs.mkdirSync(other);
    git(repo, 'worktree', 'add', '-q', '--detach', path.join(scratch('wf-git-other-'), 'other'));
    assert.deepEqual(answerOf(run('remove', { repo, workspaces: [at], branches: [] })).removed, [at]);
    assert.deepEqual([fs.existsSync(dir), fs.existsSync(other)], [false, true], 'and leaves what is laid for one that stands');
  });
});

test('git follows five links to the file it locks, which what is laid in place of packed-refs rests on', () => {
  const dir = repository();
  const at = (name: string) => path.join(dir, '.git', name);
  const names = ['config', ...Array.from({ length: 9 }, (_, i) => `c${i + 1}`)];
  fs.renameSync(at('config'), at('real'));
  for (const [i, name] of names.entries()) fs.symlinkSync(names[i + 1] ?? 'real', at(name));
  git(dir, 'config', 'a.b', 'c');
  const followed = names.findIndex((name) => !fs.lstatSync(at(name)).isSymbolicLink());
  assert.equal(
    followed,
    5,
    `${git(dir, '--version')} follows ${followed} links, and git 2.43.0, which the laid folder was measured on, follows 5: count CHAIN and UNWRITTEN of place/git/layout.ts again`,
  );
});

test("remove keeps a branch of another run or the base that a session's link reaches, and one a rebase or a bisect holds", () => {
  const dir = repository();
  for (const branch of ['wf/r-9/run', 'wf/r-1/held']) git(dir, 'branch', branch, 'main');
  const { at, made } = cutIn(dir);
  made();
  linkedTo(refFile(dir, 'refs/heads/wf/r-1/x'), '../r-9');
  linkedTo(refFile(dir, 'refs/heads/wf/r-1/y'), '../..');
  fs.writeFileSync(path.join(at, 'f'), 'its own\n');
  git(at, 'commit', '-qam', 'its own');
  const theirs = branched(dir, 'theirs', 'f', 'theirs\n');
  assert.throws(() => git(at, 'rebase', '-q', theirs), 'the rebase stops on a conflict');
  const tree = path.join(scratch('wf-git-bisect-'), 'tree');
  git(dir, 'worktree', 'add', '-q', tree, 'wf/r-1/held');
  git(tree, 'bisect', 'start');
  git(tree, 'checkout', '-q', '--detach');
  const branches = ['x/run', 'y/main', 'build', 'held'].map((leaf) => `wf/r-1/${leaf}`);
  const tips = () => ['main', 'wf/r-9/run', 'wf/r-1/build', 'wf/r-1/held'].map((branch) => git(dir, 'rev-parse', branch));
  const before = tips();
  const answer = answerOf(run('remove', { repo: dir, workspaces: [], branches }));
  assert.deepEqual([answer.deleted, answer.kept.map((k) => k.branch)], [[], branches]);
  assert.ok(answer.kept[0]?.said.includes(refFile(dir, 'refs/heads/wf/r-1/x')), answer.kept[0]?.said);
  assert.deepEqual(tips(), before);
});

test('beside makes the file that holds the folder of branches in place of a link a session left there, and writes nothing through it', () => {
  const home = fs.realpathSync(scratch('wf-git-beside-home-'));
  const dir = repository();
  const { at, made } = cutIn(dir);
  made();
  besideIn(home, at, undefined, 'r-1');
  const held = refFile(dir, 'refs/heads/wf/r-1/nemia-held.lock');
  const outside = path.join(home, 'outside');
  fs.writeFileSync(outside, 'mine\n');
  const base = git(dir, 'rev-parse', 'main');
  for (const to of ['../../main', outside, path.join(home, 'nowhere')]) {
    linkedTo(held, to);
    besideIn(home, at, undefined, 'r-1');
    assert.ok(fs.lstatSync(held).isFile(), to);
  }
  assert.deepEqual([git(dir, 'rev-parse', 'main'), fs.readFileSync(outside, 'utf8')], [base, 'mine\n']);
  assert.equal(fs.existsSync(path.join(home, 'nowhere')), false);
  for (const made of [
    'refs/heads/wf/r-1',
    'logs/refs/heads/wf/r-1',
    'logs/HEAD',
    'packed-refs',
    'config.worktree',
    'worktrees/build/config.worktree',
  ]) {
    const entry = refFile(dir, made);
    const was = `${entry}.was`;
    fs.renameSync(entry, was);
    fs.symlinkSync(path.join(home, 'nowhere'), entry);
    const linked = refusalOf(gitPlace({ env: { ...ENV, HOME: home } }).askNow('beside', { workspace: at, run: 'r-1' }));
    assert.ok(linked.includes(`(rm '${entry}')`), linked);
    assert.equal(fs.existsSync(path.join(home, 'nowhere')), false, made);
    fs.rmSync(entry);
    fs.renameSync(was, entry);
  }
});

/** An outside file that holds `text`, and a link to it, or to a file not there beside it, in place of `file`. */
const outsideOf = (file: string, text: string | Buffer = 'mine\n') => {
  const at = path.join(fs.realpathSync(scratch('wf-git-outside-')), 'outside');
  fs.writeFileSync(at, text);
  const before = fs.readFileSync(at);
  return {
    linked: () => linkedTo(file, at),
    leadsNowhere: () => linkedTo(file, `${at}.none`),
    untouched: () => assert.deepEqual([fs.readFileSync(at), fs.existsSync(`${at}.none`)], [before, false], `written through ${file}`),
  };
};

describe('REFUSED: a handoff over a link a session left in place of a file git writes, which it writes nothing through', () => {
  for (const name of [
    'logs/refs/heads/wf/r-1/build',
    'worktrees/build/logs/HEAD',
    'worktrees/build/index',
    'worktrees/build/COMMIT_EDITMSG',
  ])
    test(`${name}: the outside file is as it was, and once the link is removed the handoff commits`, () => {
      const dir = repository();
      const { at, made } = cutIn(dir);
      made();
      const file = refFile(dir, name);
      const outside = outsideOf(file, name.endsWith('index') ? fs.readFileSync(file) : undefined);
      fs.writeFileSync(path.join(at, 'f'), 'left\n');
      const asked = () => run('handoff', { workspace: at, step: 'build', why: '', run: 'r-1' });
      for (const link of [outside.linked, outside.leadsNowhere]) {
        link();
        const outcome = asked();
        outside.untouched();
        assert.ok(refusalOf(outcome).includes(`(rm '${file}')`), refusalOf(outcome));
      }
      typed(refusalOf(asked()));
      assert.equal(typeof answerOf(asked()).commit, 'string');
      assert.equal(git(at, 'show', 'HEAD:f'), 'left');
      outside.untouched();
    });
});

test('REFUSED: a handoff on a HEAD that leads to the branch of the run through another ref, over a link at the log of that branch', () => {
  const dir = repository();
  const { at, made } = cutIn(dir);
  made();
  fs.writeFileSync(refFile(dir, 'worktrees/build/HEAD'), 'ref: refs/x\n');
  fs.writeFileSync(refFile(dir, 'refs/x'), 'ref: refs/heads/wf/r-1/build\n');
  const outside = outsideOf(refFile(dir, 'logs/refs/heads/wf/r-1/build'));
  outside.linked();
  fs.writeFileSync(path.join(at, 'f'), 'left\n');
  assert.ok(refusalOf(run('handoff', { workspace: at, step: 'build', why: '', run: 'r-1' })));
  outside.untouched();
});

describe('REFUSED: a commit over a link at a log git opens, however it comes to open it', () => {
  const kept = (dir: string) => ({ shared: path.join(dir, '.git'), own: path.join(dir, '.git/worktrees/build') });

  for (const through of ['refs/x', 'refs/remotes/origin/x', 'refs/worktree/x'])
    for (const linked of [through, 'refs/heads/wf/r-1/build'])
      test(`HEAD leads through ${through}, the link at the log of ${linked}`, () => {
        const dir = repository();
        cutIn(dir).made();
        const of = (ref: string) => (ref.startsWith('refs/worktree/') ? `worktrees/build/${ref}` : ref);
        const logOf = (ref: string) => (ref.startsWith('refs/worktree/') ? `worktrees/build/logs/${ref}` : `logs/${ref}`);
        for (const [file, says] of [
          [refFile(dir, 'worktrees/build/HEAD'), through],
          [refFile(dir, of(through)), 'refs/heads/wf/r-1/build'],
        ] as const) {
          fs.mkdirSync(path.dirname(file), { recursive: true });
          fs.writeFileSync(file, `ref: ${says}\n`);
        }
        assert.equal(lookedNow(linkLook(kept(dir), ['commit'])), undefined);
        const log = refFile(dir, logOf(linked));
        fs.mkdirSync(path.dirname(log), { recursive: true });
        outsideOf(log).linked();
        assert.ok(lookedNow(linkLook(kept(dir), ['commit']))?.includes(log));
      });

  test('a folder renamed in other letters, on a disk that takes them for the same', () => {
    const dir = repository();
    cutIn(dir).made();
    const { own } = kept(dir);
    outsideOf(path.join(own, 'logs/HEAD')).linked();
    const look = linkLook(kept(dir), ['commit']);
    let at = look.next();
    while (!at.done)
      at = look.next(
        at.value.map((asked) =>
          fs.existsSync(asked)
            ? fs.readdirSync(asked, { withFileTypes: true }).map((e) => ({
                name: asked === own ? e.name.toUpperCase() : e.name,
                kind: e.isSymbolicLink() ? 'link' : e.isDirectory() ? 'folder' : 'other',
              }))
            : [],
        ),
      );
    assert.ok(at.value?.includes(path.join(own, 'logs/HEAD')));
  });
});

test('REFUSED: a merge that conflicts, a fetch and a trial, over a link where git keeps conflicts, logs of the remote or objects', async () => {
  const outside = fs.realpathSync(scratch('wf-git-outside-'));
  const dir = repository();
  const [one, two] = ['one', 'two'].map((name) => (branched(dir, name, 'f', `${name}\n`), name)) as [string, string];
  linkedTo(refFile(dir, 'rr-cache'), outside);
  const merged = run('make', { ...cutIn(dir).request, also: [one, two] });
  assert.deepEqual(fs.readdirSync(outside), [], 'no conflict is kept there');
  assert.ok(refusalOf(merged).includes(refFile(dir, 'rr-cache')), refusalOf(merged));
  fs.rmSync(refFile(dir, 'rr-cache'));

  const folders = Array.from({ length: 256 }, (_, i) => refFile(dir, `objects/${i.toString(16).padStart(2, '0')}`));
  for (const folder of folders) if (!fs.existsSync(folder)) fs.symlinkSync(outside, folder);
  const tried = run('trial', { repo: dir, trials: [{ onto: one, branch: two }] });
  assert.deepEqual(fs.readdirSync(outside), [], 'no object is made there');
  assert.ok(refusalOf(tried).includes(refFile(dir, 'objects/')), refusalOf(tried));

  const { clone } = behindOrigin();
  const log = refFile(clone, 'logs/refs/remotes/origin/main');
  const logged = outsideOf(log);
  for (const link of [logged.linked, logged.leadsNowhere]) {
    fs.mkdirSync(path.dirname(log), { recursive: true });
    link();
    const place = gitPlace({ env: ENV });
    for (const outcome of [place.askNow('follow', { repo: clone }), await Effect.runPromise(place.ask('follow', { repo: clone }))]) {
      logged.untouched();
      assert.ok(refusalOf(outcome).includes(`(rm '${log}')`), refusalOf(outcome));
    }
  }
});

test('REFUSED: a git that writes, where a folder a link could be in cannot be listed, naming it', () => {
  const { clone } = behindOrigin();
  const closed = refFile(clone, 'logs/refs/remotes/origin');
  fs.mkdirSync(closed, { recursive: true });
  fs.chmodSync(closed, 0o300);
  const words = refusalOf(run('follow', { repo: clone }));
  fs.chmodSync(closed, 0o700);
  assert.ok(words.includes(`'${closed}'`), words);
});

test('inventory over a worktree whose index is a link answers, and writes nothing through it', () => {
  const dir = repository();
  const { at, made } = cutIn(dir);
  made();
  const index = refFile(dir, 'worktrees/build/index');
  const outside = outsideOf(index, fs.readFileSync(index));
  outside.linked();
  fs.utimesSync(path.join(at, 'f'), 1, 1);
  assert.equal(answerOf(run('inventory', { repo: dir, under: path.dirname(at), run: 'r-1', base: 'main' })).workspaces.length, 1);
  outside.untouched();
});

test("a link among another run's branches and logs, a person's folder of hooks that is one, and those in a folder git does not write stop nothing", () => {
  const dir = repository();
  const outside = fs.realpathSync(scratch('wf-git-outside-'));
  git(dir, 'branch', 'wf/r-9/run');
  for (const name of ['logs/refs/heads/wf/r-9/run', 'refs/heads/wf/r-9/part', 'hooks', 'nemia/build/config']) {
    fs.mkdirSync(path.dirname(refFile(dir, name)), { recursive: true });
    linkedTo(refFile(dir, name), outside);
  }
  const { at, made } = cutIn(dir);
  assert.equal(made().branch, 'wf/r-1/build');
  fs.writeFileSync(path.join(at, 'f'), 'left\n');
  assert.equal(typeof answerOf(run('handoff', { workspace: at, step: 'build', why: '', run: 'r-1' })).commit, 'string');
  assert.deepEqual(fs.readdirSync(outside), []);
});

test("beside of a checkout names git's folder inside it and a configuration of the person's that lies there, to read; one that is a link is refused", () => {
  const home = fs.realpathSync(scratch('wf-git-beside-home-'));
  const repo = fs.realpathSync(repository());
  const shared = path.join(repo, '.git');
  fs.writeFileSync(path.join(repo, 'team.gitconfig'), '[alias]\n\tst = status\n');
  git(repo, 'config', 'include.path', '../team.gitconfig');
  besideIn(home, repo);
  const tree = path.join(scratch('wf-git-beside-tree-'), 'tree');
  git(repo, 'worktree', 'add', '-q', tree);
  git(repo, 'worktree', 'remove', tree);
  assert.ok(fs.existsSync(path.join(shared, 'worktrees')), 'the folder a session reads outlives the last worktree');
  const team = path.join(shared, '..', 'team.gitconfig');
  assert.deepEqual(besideIn(home, repo), [...keptIn(shared), { path: team, access: 'read' }]);
  fs.renameSync(path.join(shared, 'config'), path.join(home, 'config'));
  fs.symlinkSync(path.join(home, 'config'), path.join(shared, 'config'));
  const linked = refusalOf(gitPlace({ env: { ...ENV, HOME: home } }).askNow('beside', { workspace: repo, run: null }));
  assert.ok(linked.includes(path.join(shared, 'config')), linked);
});

test('beside names to read a file an include would bring in later, and refuses one a session could make or replace', () => {
  const home = fs.realpathSync(scratch('wf-git-beside-home-'));
  const repo = fs.realpathSync(repository());
  const shared = path.join(repo, '.git');
  const refusal = () => refusalOf(gitPlace({ env: { ...ENV, HOME: home } }).askNow('beside', { workspace: repo, run: null }));
  git(repo, 'config', 'includeIf.onbranch:later.path', 'later.inc');
  assert.ok(refusal().includes(path.join(shared, 'later.inc')), 'one that is not there');
  fs.writeFileSync(path.join(shared, 'later.inc'), '[include]\n\tpath = made/deep.inc\n');
  assert.ok(refusal().includes(path.join(shared, 'made', 'deep.inc')), 'one that file includes, in a folder that is not there');
  fs.mkdirSync(path.join(shared, 'made'));
  fs.writeFileSync(path.join(shared, 'made', 'deep.inc'), '');
  const included = ['later.inc', 'made/deep.inc'].map((name) => ({ path: path.join(shared, name), access: 'read' }));
  assert.deepEqual(besideIn(home, repo), [...keptIn(shared), ...included]);
  const away = path.join(home, 'away');
  fs.mkdirSync(away);
  fs.writeFileSync(path.join(away, 'team.inc'), '[alias]\n\tst = status\n');
  fs.symlinkSync(away, path.join(repo, 'conf'));
  git(repo, 'config', 'include.path', '../conf/team.inc');
  assert.ok(refusal().includes(path.join(repo, 'conf', 'team.inc')), 'one reached through a link in the workspace');
});

test('beside names the folder git keeps a repository in for a worktree of a bare repository and for a submodule', () => {
  const home = fs.realpathSync(scratch('wf-git-beside-home-'));
  const area = fs.realpathSync(scratch('wf-git-beside-'));
  const repo = repository();
  const [bare, tree, outer] = ['bare', 'tree', 'outer'].map((name) => path.join(area, name)) as [string, string, string];
  git(repo, 'clone', '-q', '--bare', repo, bare);
  git(bare, 'worktree', 'add', '-q', tree, 'main');
  const pointer = (dir: string) => ({ path: path.join(dir, '.git'), access: 'read' });
  assert.deepEqual(besideIn(home, tree), [...keptIn(bare, path.join(bare, 'worktrees', 'tree')), pointer(tree)]);
  fs.mkdirSync(outer);
  git(outer, 'init', '-q', '-b', 'main');
  git(outer, '-c', 'protocol.file.allow=always', 'submodule', '--quiet', 'add', repo, 'inner');
  const inner = path.join(outer, 'inner');
  assert.deepEqual(besideIn(home, inner), [...keptIn(path.join(outer, '.git', 'modules', 'inner')), pointer(inner)]);
});
