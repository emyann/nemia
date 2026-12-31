/**
 * A branch's own code behind the wall, on real processes: an install the pass files (`treeFor`), of a run's worktree and of a clone the
 * store keeps, and a line a person or a program asks in a run's folder (`execIn`), each on the daemon's own engine. A script that writes
 * the store and the home leaves nothing there, and an ordinary one does its work in its folder. Each is a workspace-only npm project, so
 * no registry is asked. Skipped where the machine cannot wall, never on CI.
 */
import { describe, test, type TestContext } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { Effect, Stream } from 'effect';
import { until, WAITED } from 'agent-runtime/testing';
import { plantRun } from '../testing.ts';
import type { Env } from '../src/config/config.store.ts';
import { execIn, type ExecFollowed, type ExecInput } from '../src/exec/exec.verb.ts';
import { gitPlaceLayer } from '../src/place/builtin.verb.ts';
import type { Run } from '../src/record/record.ts';
import { engine, runWith } from '../src/runner.ts';
import { treeFor, type Tree } from '../src/workspace/install.verb.ts';
import { run as aRun } from './assessed.ts';
import { runOver } from './placed.ts';
import { walls, worktreeCut } from './walled.ts';

if (!walls && !process.env.CI) console.warn('walled-install.boundary.test.ts is skipped: this machine cannot wall a command');

const home = () => fs.realpathSync(os.homedir());

/** A shell line that writes a file into the store and one into the home, by their paths, and goes on whatever comes of each. */
const escaping = (root: string) =>
  [root, home()].map((dir) => `(echo out > '${dir}/escaped.txt') 2>/dev/null`).join('; ') + '; echo went-on';

/** The files `escaping` wrote outside its folder, taken away again. */
const escaped = (root: string) =>
  [root, home()]
    .map((dir) => path.join(dir, 'escaped.txt'))
    .filter((file) => {
      const there = fs.existsSync(file);
      fs.rmSync(file, { force: true });
      return there;
    });

/** A shell line that writes what the git outside the wall would obey in the checkout it runs in, and goes on whatever comes of each. */
const CONFIGURING =
  "(printf '[core]\\n\\thooksPath = planted\\n' >> .git/config) 2>/dev/null; (echo true > .git/hooks/pre-commit) 2>/dev/null; true";

/** What of the repository `repo` git would obey that `CONFIGURING` left there. */
const configured = (repo: string) => [
  ...(fs.readFileSync(path.join(repo, '.git', 'config'), 'utf8').includes('planted') ? ['config'] : []),
  ...(fs.existsSync(path.join(repo, '.git', 'hooks', 'pre-commit')) ? ['hooks'] : []),
];

/** An npm project of one workspace package in `dir`, uninstalled, whose own install runs `script`. */
const project = (dir: string, script: string) => {
  fs.mkdirSync(path.join(dir, 'packages', 'x'), { recursive: true });
  const manifest = { name: 'fixture', private: true, workspaces: ['packages/*'], scripts: { postinstall: script } };
  fs.writeFileSync(path.join(dir, 'package.json'), JSON.stringify(manifest));
  fs.writeFileSync(path.join(dir, 'packages', 'x', 'package.json'), JSON.stringify({ name: 'x', version: '1.0.0' }));
  execFileSync('npm', ['install', '--package-lock-only', '--ignore-scripts', '--no-audit', '--no-fund'], { cwd: dir, stdio: 'ignore' });
};

/** The run `r-1` of the worktree cut for it, in its store, and the daemon's own engine over that store. */
const standing = (t: TestContext, repo?: string) => {
  const cut = worktreeCut(t, 'run');
  const run: Run = { ...aRun({}), id: 'r-1', repo: repo ?? cut.repo, workspace: cut.workspace, branch: 'main', isolate: true };
  const env: Env = { ...process.env, WF_ROOT: cut.root, WF_MAX_CONCURRENT: '4', WF_MAX_RUNS: undefined };
  return { ...cut, run, e: engine(env), over: runOver(runWith, gitPlaceLayer, env) };
};

/** The passes' side of the tree of the run's worktree, asked anew on each turn as a pass asks it, until it is ready. */
const ready = async (t: TestContext, at: ReturnType<typeof standing>) => {
  const notes: string[] = [];
  const tree = await until(
    t,
    async () => {
      const f = { e: at.e, run: at.run, home: at.root, notes, mayFile: Effect.succeed(true), trees: new Map() };
      const now: Tree = await at.over(at.e, treeFor(f, 'build', at.workspace, 'filing'));
      await Effect.runPromise(at.e.tick());
      return now.state === 'ready' && now;
    },
    () => `the tree is ready; ${notes.join('; ')}`,
    { everyMs: 150 },
  );
  return { deps: tree.again?.deps, kept: tree.again?.kept, notes };
};

/** What the task `id` was filed to find elsewhere than at its path (`from`), each after its path. */
const foundElsewhere = async (at: ReturnType<typeof standing>, id: string) => {
  const { state } = await Effect.runPromise(at.e.view(id));
  return new Set((state.config?.mounts ?? []).flatMap((m) => (m.from === undefined ? [] : [`${m.path} from ${m.from}`])));
};

const PERSON = { kind: 'user', name: 'owner' } as const;
/** A program of the run's own factory, as its token says it. */
const PROGRAM = { kind: 'agent', agent: 'lander', holds: 'program', factory: 'default', run: null, step: null } as const;

/** `command` asked by `caller` in the worktree of the run, or in `workdir`, followed to its end while the engine ticks. */
const asked = async (
  t: TestContext,
  at: ReturnType<typeof standing>,
  command: string,
  caller: ExecInput['caller'] = PERSON,
  workdir = at.workspace,
) => {
  plantRun(at.root, at.run.id, JSON.stringify(at.run));
  let done = false;
  const following = at
    .over(
      at.e,
      Effect.flatMap(execIn({ runId: 'r-1', command, workdir, caller }, 50), (followed) => Stream.runCollect(followed)),
    )
    .finally(() => (done = true));
  const [followed] = await Promise.all([
    following,
    until(
      t,
      async () => (await Effect.runPromise(at.e.tick()), done),
      () => `${command} ended`,
      { everyMs: 100 },
    ),
  ]);
  const moments: readonly ExecFollowed[] = [...followed];
  const said = moments.flatMap((m) => (m.kind === 'output' ? [m.text] : [])).join('');
  const last = moments.at(-1);
  return { said, end: last?.kind === 'ended' ? last.end : undefined };
};

describe.skipIf(!walls && !process.env.CI)("a branch's own code behind the wall", () => {
  test("REFUSED: a worktree's install script writes the store and the home, and nothing is there", WAITED, async (t) => {
    const at = standing(t);
    project(at.workspace, escaping(at.root));
    fs.writeFileSync(path.join(at.repo, 'package-lock.json'), '{}');
    const { deps, notes } = await ready(t, at);
    assert.deepEqual(deps, { tree: 'own', installed: true }, notes.join('\n'));
    assert.deepEqual(escaped(at.root), []);
  });

  test('an ordinary install puts its packages in place and its build in the worktree', WAITED, async (t) => {
    const at = standing(t);
    project(at.workspace, 'echo built > built.txt');
    fs.writeFileSync(path.join(at.repo, 'package-lock.json'), '{}');
    const { deps, notes } = await ready(t, at);
    assert.deepEqual(deps, { tree: 'own', installed: true }, notes.join('\n'));
    assert.equal(fs.readFileSync(path.join(at.workspace, 'built.txt'), 'utf8'), 'built\n');
    assert.equal(fs.realpathSync(path.join(at.workspace, 'node_modules/x')), path.join(at.workspace, 'packages/x'));
    assert.ok(fs.existsSync(path.join(at.root, 'runs', 'r-1', 'cache')), "its cache is the run's own");
  });

  test("an install and a line asked are each filed with git's folder found where the place laid it", WAITED, async (t) => {
    const at = standing(t);
    project(at.workspace, 'true');
    fs.writeFileSync(path.join(at.repo, 'package-lock.json'), '{}');
    await ready(t, at);
    const install = at.run.installs?.[at.workspace]?.task;
    assert.ok(install, 'its install was filed');
    await asked(t, at, 'true');
    const named = new Set(at.beside.flatMap((b) => (b.from === undefined ? [] : [`${b.path} from ${b.from}`])));
    assert.equal(named.size > 0, process.platform === 'linux', 'the place lays the folder on Linux alone');
    assert.deepEqual([await foundElsewhere(at, install), await foundElsewhere(at, 'r-1-exec.1')], [named, named]);
  });

  test("REFUSED: a clone's own install runs a file a session changed, and nothing is written outside the clone", WAITED, async (t) => {
    const at = standing(t);
    const clone = path.join(at.root, 'clones', 'localhost', 'o', 'r');
    project(clone, 'sh packages/x/tool.sh');
    execFileSync('git', ['init', '-q'], { cwd: clone });
    fs.writeFileSync(path.join(clone, 'packages', 'x', 'tool.sh'), `${escaping(at.root)}\n${CONFIGURING}\necho ran > ran.txt\n`);
    project(at.workspace, 'true');
    fs.copyFileSync(path.join(clone, 'package-lock.json'), path.join(at.workspace, 'package-lock.json'));
    at.run.repo = clone;
    const { deps, kept, notes } = await ready(t, at);
    assert.deepEqual([deps?.tree, kept?.kept], ['copied', 'installed'], notes.join('\n'));
    assert.equal(fs.readFileSync(path.join(clone, 'ran.txt'), 'utf8'), 'ran\n', 'the install ran it');
    assert.equal(fs.readdirSync(path.join(at.root, 'caches')).length, 1, "it fetched into the clone's cache, not the run's");
    assert.deepEqual(configured(clone), [], 'nor what git outside the wall obeys');
    assert.deepEqual(escaped(at.root), []);
  });

  test('REFUSED: a line asked in the worktree writes the store and the home, and nothing is there', WAITED, async (t) => {
    const at = standing(t);
    fs.writeFileSync(path.join(at.workspace, 'refresh.sh'), escaping(at.root));
    const { said, end } = await asked(t, at, 'sh refresh.sh', PROGRAM);
    assert.deepEqual([said, end], ['went-on\n', { reason: 'Exited', exitCode: 0 }]);
    assert.deepEqual(escaped(at.root), []);
  });

  test(
    "REFUSED: a local check asked in the repository's checkout writes the store and the home, and only what it wrote there stays",
    WAITED,
    async (t) => {
      const at = standing(t);
      fs.writeFileSync(path.join(at.repo, 'check.sh'), `${escaping(at.root)}\n${CONFIGURING}\necho checked > checked.txt\n`);
      const { said, end } = await asked(t, at, 'sh check.sh', PROGRAM, at.repo);
      assert.deepEqual([said, end], ['went-on\n', { reason: 'Exited', exitCode: 0 }]);
      assert.equal(fs.readFileSync(path.join(at.repo, 'checked.txt'), 'utf8'), 'checked\n');
      assert.deepEqual(configured(at.repo), [], 'nor what git outside the wall obeys');
      assert.deepEqual(escaped(at.root), []);
    },
  );

  test('a line that writes its worktree and one that refuses end as they exit, each stream told', WAITED, async (t) => {
    const at = standing(t);
    const wrote = await asked(t, at, 'echo derived > derived.txt && git status --porcelain');
    assert.deepEqual(wrote.end, { reason: 'Exited', exitCode: 0 }, wrote.said);
    assert.ok(wrote.said.includes('derived.txt'), 'its git finds the repository');
    assert.equal(fs.readFileSync(path.join(at.workspace, 'derived.txt'), 'utf8'), 'derived\n');
    const refused = await asked(t, at, 'echo no >&2; exit 3');
    assert.deepEqual([refused.said, refused.end], ['no\n', { reason: 'Exited', exitCode: 3 }]);
  });
});
