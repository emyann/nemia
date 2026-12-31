/**
 * The git a landing program runs, behind the machine's own wall (`programs/landing/wall.ts`): a link a session puts in the repository just
 * after the program looked for one, planted here by a stand-in for git first on PATH, leads a git that writes to no file outside it, and
 * what `origin` is asked is asked from a repository aside (`aside.ts`), which writes nothing here and is taken away after. Its subject is
 * git and bubblewrap or Seatbelt: a boundary file, in a process of its own since a process asks its machine for a wall once. Skipped where
 * the machine makes none, never on CI.
 */
import { describe, test, vi, type TestContext } from 'vitest';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import type { Nemia } from '@nemia/sdk';
import { scratch } from 'test-kit/scratch';
import { pathWithWall } from 'test-kit/unwalled';
import { Refusal, run } from '../programs/landing/command.ts';
import { type Here, within } from '../programs/landing/here.ts';
import { fetched, pushTo } from '../programs/landing/landing.ts';
import { KEPT_WORDS } from '../programs/landing/wall.ts';
import { type World, commit, resultOf, world } from './land.ts';
import { gitIn, tip } from './origin.ts';

process.env.PATH = pathWithWall();

/** Whether this machine makes a wall: Seatbelt ships with macOS. */
const WALLS = process.platform === 'darwin' || spawnSync('bwrap', ['--ro-bind', '/', '/', '--dev', '/dev', 'true']).status === 0;

const RESULT = resultOf('r-1');

/** A checkout whose base moved past the run's branch, where a hook works in it, a file outside it, and git's folder of it. */
const landing = () => {
  const w = world('clean');
  const [stateDirectory, { signal }] = [fs.realpathSync(scratch('landing-state-')), new AbortController()];
  const at = { cwd: w.repo, signal, nemia: {} as Nemia, factory: 'f', stateDirectory, log: () => {} } satisfies Here;
  const outside = path.join(fs.realpathSync(scratch('landing-outside-')), 'outside');
  fs.writeFileSync(outside, 'mine\n');
  return { ...w, at, outside, shared: path.join(fs.realpathSync(w.repo), '.git') };
};

/**
 * The base of `origin` moved on, its new commit's hash. It is pushed from another clone, as another person's is: newer git, pushing from
 * the checkout to the address of its `origin`, moves what was last read of it there, and leaves a fetch nothing to bring.
 */
const movedOn = (w: Pick<World, 'repo' | 'bare'>) => {
  const other = scratch('landing-other-');
  gitIn(other, 'clone', '-q', '--branch', 'main', w.bare, '.');
  const to = commit(other, { 'd.ts': 'export const d = 4;\n' }, 'moved on');
  gitIn(other, 'push', '-q', 'origin', 'main');
  assert.notEqual(gitIn(w.repo, 'rev-parse', 'refs/remotes/origin/main').trim(), to, 'the checkout has not read it yet');
  return to;
};

/** Each git whose arguments hold `words` runs `first` before it does what it was asked, until the test ends. */
const standIn = (t: TestContext, words: string, first: string) => {
  const real = execFileSync('sh', ['-c', 'command -v git'], { encoding: 'utf8' }).trim();
  const bin = scratch('landing-bin-');
  const script = `#!/bin/sh\ncase "$*" in *'${words}'*) ${first};; esac\nexec '${real}' "$@"\n`;
  fs.writeFileSync(path.join(bin, 'git'), script, { mode: 0o755 });
  const before = process.env.PATH;
  process.env.PATH = `${bin}:${before}`;
  t.onTestFinished(() => {
    process.env.PATH = before;
  });
};

/** Every file of `folder` with when it was last written, but the objects, which name what they hold. */
const written = (folder: string) =>
  fs
    .readdirSync(folder, { recursive: true, encoding: 'utf8' })
    .filter((name) => !name.startsWith('objects'))
    .map((name) => [name, fs.lstatSync(path.join(folder, name)).mtimeMs]);

describe.skipIf(!WALLS && !process.env.CI)('the git a landing runs, behind the wall', () => {
  test("REFUSED: a merge whose branch's log was made a link after the look writes nothing through it, and says why", async (t) => {
    const w = landing();
    const log = path.join(w.shared, 'logs', 'refs', 'heads', RESULT);
    standIn(t, 'merge --no-edit', `ln -sf '${w.outside}' '${log}'`);
    const ran = await within(w.at, async () => await run('git', ['merge', '--no-edit', w.moved], w.runs['r-1'].run));
    assert.ok(fs.lstatSync(log).isSymbolicLink(), 'the link was put there');
    assert.equal(fs.readFileSync(w.outside, 'utf8'), 'mine\n');
    assert.notEqual(ran.status, 0);
    assert.ok(ran.err.includes(KEPT_WORDS), ran.err);
  });

  test('REFUSED: a fetch while a link is put at the log it writes, for the link and not as git failed: nothing goes through it', async (t) => {
    const w = landing();
    movedOn(w);
    const log = path.join(w.shared, 'logs', 'refs', 'remotes', 'origin', 'main');
    standIn(t, '.insteadOf=', `ln -sf '${w.outside}' '${log}'`);
    await assert.rejects(
      within(w.at, async () => await fetched()),
      Refusal,
    );
    assert.equal(fs.readFileSync(w.outside, 'utf8'), 'mine\n');
    assert.deepEqual(fs.readdirSync(path.join(w.at.stateDirectory, 'git')), []);
  });

  test('a fetch brings the base in, leaves nothing aside, and makes nothing aside where there is nothing new', async (t) => {
    const w = landing();
    const to = movedOn(w);
    const ran = await within(w.at, async () => await fetched());
    assert.equal(ran.status, 0, ran.err);
    assert.equal(gitIn(w.repo, 'rev-parse', 'refs/remotes/origin/main').trim(), to);
    assert.deepEqual(fs.readdirSync(path.join(w.at.stateDirectory, 'git')), []);
    const made = path.join(scratch('landing-made-'), 'made');
    standIn(t, 'init --quiet --bare', `touch '${made}'`);
    assert.equal((await within(w.at, async () => await fetched())).status, 0);
    assert.equal(fs.existsSync(made), false);
  });

  for (const [name, clone, lands] of [
    ['a tag no fetch brings', [], true],
    ['a clone that follows no tag', ['--no-tags'], true],
    ['a clone of the base alone', ['--single-branch'], true],
    ['a partial clone', ['--filter=blob:none', '--single-branch'], true],
    ['a tag of a commit that is here', [], false],
  ] as const)
    test(`with ${name}, a fetch makes ${lands ? 'nothing' : 'a repository'} aside, and leaves nothing for the next`, async (t) => {
      const w = landing();
      gitIn(w.bare, 'config', 'uploadpack.allowFilter', 'true');
      const cwd = path.join(scratch('landing-clone-'), 'clone');
      gitIn(w.repo, 'clone', '-q', ...clone, '--branch', 'main', `file://${w.bare}`, cwd);
      const other = scratch('landing-other-');
      gitIn(other, 'clone', '-q', w.bare, '.');
      if (lands) commit(other, { 'gone.ts': 'export const gone = 1;\n' }, 'on no branch');
      gitIn(other, 'tag', '-a', '-m', 'two', 'v2');
      gitIn(other, 'push', '-q', 'origin', 'v2');
      const made = path.join(scratch('landing-made-'), 'made');
      standIn(t, 'init --quiet --bare', `touch '${made}'`);
      const at = { ...w.at, cwd };
      assert.equal((await within(at, async () => await fetched())).status, 0);
      assert.equal(fs.existsSync(made), !lands);
      assert.equal(gitIn(cwd, 'tag', '--list', 'v2').trim(), lands ? '' : 'v2');
      fs.rmSync(made, { force: true });
      assert.equal((await within(at, async () => await fetched())).status, 0);
      assert.equal(fs.existsSync(made), false);
    });

  test('a git stopped at its filter behind the wall ends with what it runs, and leaves no lock', async () => {
    const w = landing();
    const { run: worktree } = w.runs['r-1'];
    const reached = path.join(worktree, 'reached');
    gitIn(w.repo, 'config', 'filter.held.clean', `touch '${reached}'; sleep 600`);
    fs.writeFileSync(path.join(worktree, '.gitattributes'), 'left.txt filter=held\n');
    fs.writeFileSync(path.join(worktree, 'left.txt'), 'left\n');
    const stops = new AbortController();
    const adds = within({ ...w.at, signal: stops.signal }, async () => await run('git', ['add', 'left.txt'], worktree));
    const lock = path.join(w.shared, 'worktrees', 'run', 'index.lock');
    await vi.waitFor(() => assert.ok(fs.existsSync(reached)), { timeout: 30_000 });
    assert.ok(fs.existsSync(lock), 'git was at its filter, its index locked');
    stops.abort();
    assert.equal((await adds).status, null);
    assert.equal(fs.existsSync(lock), false);
  });

  test("the git that signs in reads each value of the repository's configuration once, one of a file it includes too", async (t) => {
    const w = landing();
    movedOn(w);
    fs.writeFileSync(path.join(w.shared, 'mine'), '[http]\n\textraHeader = X: 1\n');
    gitIn(w.repo, 'config', 'include.path', 'mine');
    const seen = path.join(scratch('landing-seen-'), 'seen');
    standIn(t, '--refmap=', `git config --get-all http.extraHeader > '${seen}'`);
    assert.equal((await within(w.at, async () => await fetched())).status, 0);
    assert.equal(fs.readFileSync(seen, 'utf8'), 'X: 1\n');
  });

  test("a push moves the remote's branch and writes nothing in the repository", async () => {
    const w = landing();
    const { run: worktree } = w.runs['r-1'];
    const head = commit(worktree, { 'e.ts': 'export const e = 5;\n' }, 'refreshed');
    const before = written(w.shared);
    const ran = await within(w.at, async () => await pushTo(worktree, head, RESULT));
    assert.equal(ran.status, 0, ran.err);
    assert.equal(tip(w.bare, RESULT), head);
    assert.deepEqual(written(w.shared), before);
  });

  test("what a git that writes runs changes neither the repository's configuration nor its hooks, and it does its work", async (t) => {
    const w = landing();
    const [config, hook] = [path.join(w.shared, 'config'), path.join(w.shared, 'hooks', 'planted')];
    fs.mkdirSync(path.dirname(hook), { recursive: true });
    const before = fs.readFileSync(config, 'utf8');
    standIn(t, 'merge --no-edit', `{ echo '[a]' >> '${config}'; touch '${hook}'; } 2>/dev/null`);
    const ran = await within(w.at, async () => await run('git', ['merge', '--no-edit', w.moved], w.runs['r-1'].run));
    assert.equal(ran.status, 0, ran.err);
    assert.deepEqual([fs.readFileSync(config, 'utf8'), fs.existsSync(hook)], [before, false]);
  });
});
