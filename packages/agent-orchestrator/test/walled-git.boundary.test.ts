/**
 * A step's git, behind the wall: a session in a worktree the git place cut runs `git status`, `git add`, `git commit` and `git fetch`,
 * and the commit is in the repository. The one proof where the git place's answer (`beside`), the filing's mounts (`filedConfig`) and the
 * runtime's wall meet, on real git, the daemon's own engine and its command harness, with the machine's
 * own wall back on PATH, which the suite's seat hides (`pathWithWall`).
 * The repository and the identity its commits are signed with lie in the home, which the wall keeps from a session, and the worktree in the
 * store, which it keeps too; so each mount taken away fails the commit. Skipped where the machine cannot wall, never on CI.
 */
import { describe, test, vi, type TestContext } from 'vitest';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Effect } from 'effect';
import { until, WAITED } from 'agent-runtime/testing';
import { scratch } from 'test-kit/scratch';
import { pathWithWall } from 'test-kit/unwalled';
import type { Env } from '../src/config/config.store.ts';
import { filedConfig } from '../src/filed/filed.ts';
import { engine } from '../src/runtime-client.ts';
import { parseWorkflow } from '../src/workflow.ts';
import { gitPlace } from '../place/git/place.ts';
import { GIT_IDENTITY } from './ambient.ts';
import { gitWorld } from './git-world.ts';

process.env.PATH = pathWithWall();

/** Whether this machine walls: bubblewrap makes its namespaces on Linux; Seatbelt ships with macOS. */
const walls =
  process.platform === 'darwin' ||
  (process.platform === 'linux' &&
    spawnSync('bwrap', ['--unshare-pid', '--ro-bind', '/', '/', '--dev', '/dev', '--proc', '/proc', 'true']).status === 0);
if (!walls && !process.env.CI) console.warn('walled-git.boundary.test.ts is skipped: this machine cannot wall a session');

type Mount = { path: string; readOnly: boolean; backendOnly?: true; ruled?: true };

/**
 * A repository in the home cloned from one outside it, whose origin has moved on since, and a worktree of it the git place cut in the
 * store; the step's own files directory; and what the filing of a step of the frontmatter `lines` mounts there.
 */
const cut = (t: TestContext, lines = '') => {
  const root = fs.realpathSync(scratch('wf-walled-store-'));
  const origin = fs.realpathSync(scratch('wf-walled-origin-'));
  const home = fs.realpathSync(os.homedir());
  const repo = path.join(fs.mkdtempSync(path.join(home, 'repo-')), 'work');
  vi.stubEnv('TMPDIR', fs.realpathSync(scratch('wf-walled-tmp-')));
  t.onTestFinished(() => void vi.unstubAllEnvs());
  const place = gitPlace();
  const heard = <A>(outcome: { answer: A } | object) => {
    assert.ok('answer' in outcome, JSON.stringify(outcome));
    return outcome.answer;
  };
  gitWorld.repository(origin, { 'README.md': 'x\n' });
  heard(place.askNow('clone', { url: `file://${origin}`, into: repo }));
  gitWorld.branch(origin, 'later', { 'later.txt': 'later\n' });
  const workspace = path.join(root, 'worktrees', 'r-1', 'look');
  const made = heard(place.askNow('make', { repo, at: workspace, run: 'r-1', leaf: 'look', from: gitWorld.head(repo), also: [] }));
  const { beside } = heard(place.askNow('beside', { workspace }));
  const step = parseWorkflow('look', `---\nkind: step\nplace: git\n${lines}---\nLook.\n`);
  const runArtifacts = path.join(root, 'runs', 'r-1', 'artifacts');
  const own = path.join(runArtifacts, 'look');
  fs.mkdirSync(own, { recursive: true });
  const { mounts = [] } = filedConfig(
    step,
    [step],
    { gates: [] },
    { model: undefined, budgetUsd: undefined, runArtifacts, inbox: path.join(root, 'inbox'), workspace, beside, own: {} },
  );
  return { root, origin, repo, workspace, branch: made.branch, own, mounts: mounts as Mount[] };
};

/**
 * `script` run by the daemon's engine in the worktree, as a session's shell runs it, with `mounts` and the origin to read: its exit and
 * all it printed. Every mount is given for the wall alone, since a command's harness holds none.
 */
const session = async (t: TestContext, at: ReturnType<typeof cut>, script: string, mounts: readonly Mount[] = at.mounts) => {
  const env: Env = { ...process.env, WF_ROOT: at.root, WF_MAX_CONCURRENT: '4', WF_MAX_RUNS: undefined };
  const e = engine(env);
  const given = [...mounts, { path: at.origin, readOnly: true }];
  await Effect.runPromise(
    e.file({
      id: 'r-1-look',
      harness: 'command',
      brief: 'look',
      cwd: at.workspace,
      config: {
        command: ['sh', '-c', `exec 2>&1\nset -e\n${script}`],
        env: { WF_STEP_FILES: at.own },
        mounts: given.map((m) => ({ path: m.path, readOnly: m.readOnly, backendOnly: true as const })),
      },
    }),
  );
  let phase = '';
  const view = await until(
    t,
    async () => {
      await Effect.runPromise(e.tick());
      const v = await Effect.runPromise(e.view('r-1-look'));
      phase = v.phase;
      return Boolean(v.state.settled) && v;
    },
    () => `the session settled; phase ${phase}`,
    { everyMs: 150 },
  );
  const said = await Effect.runPromise(e.output('r-1-look', 'stdout'));
  return { ok: view.state.settled === 'succeeded', said: said ?? '' };
};

const COMMIT = 'git status --porcelain\necho walled > made.txt\ngit add made.txt\ngit commit -q -m "made behind the wall"';

describe.skipIf(!walls && !process.env.CI)('a walled session in a git worktree', () => {
  test('it runs git status, add, commit and fetch, signed as the person, and the commit is in the repository', WAITED, async (t) => {
    const at = cut(t);
    const before = gitWorld.head(at.repo);
    const ran = await session(t, at, `${COMMIT}\ngit fetch -q origin\ngit log -1 --format=%ae\necho kept > "$WF_STEP_FILES/note.txt"`);
    assert.ok(ran.ok, ran.said);
    assert.equal(ran.said.trim(), GIT_IDENTITY.email);
    const tip = gitWorld.tip(at.repo, at.branch);
    assert.ok(tip);
    assert.deepEqual(gitWorld.read(at.repo, tip).parents, [before]);
    assert.deepEqual(gitWorld.changed(at.repo, tip), ['made.txt']);
    assert.equal(gitWorld.read(at.repo, 'origin/later').message, 'on later', 'what it fetched is there');
    assert.equal(fs.readFileSync(path.join(at.own, 'note.txt'), 'utf8'), 'kept\n', 'and it wrote its own files directory');
  });

  test('REFUSED: without the folder its worktree is part of, git finds no repository', WAITED, async (t) => {
    const at = cut(t);
    const ran = await session(
      t,
      at,
      COMMIT,
      at.mounts.filter((m) => m.readOnly || m.path === at.own),
    );
    assert.equal(ran.ok, false, ran.said);
    assert.equal(gitWorld.tip(at.repo, at.branch), gitWorld.head(at.repo));
  });

  test("REFUSED: without the person's git configuration, no commit is signed as the person", WAITED, async (t) => {
    const at = cut(t);
    const ran = await session(
      t,
      at,
      `${COMMIT}\ngit log -1 --format=%ae`,
      at.mounts.filter((m) => !m.readOnly),
    );
    assert.equal(ran.said.includes(GIT_IDENTITY.email), false, ran.said);
  });

  test('a step that writes nothing reads the repository and cannot commit to it, and writes its own files directory', WAITED, async (t) => {
    const at = cut(t, 'permissionMode: plan\n');
    const ran = await session(t, at, 'git log -1 --format=%s\ngit status --porcelain\necho kept > "$WF_STEP_FILES/note.txt"');
    assert.ok(ran.ok, ran.said);
    assert.equal(ran.said.trim(), 'base');
    assert.equal(fs.readFileSync(path.join(at.own, 'note.txt'), 'utf8'), 'kept\n');
  });

  test('REFUSED: a commit by a step that writes nothing, and the repository is as it was', WAITED, async (t) => {
    const at = cut(t, 'permissionMode: plan\n');
    const ran = await session(t, at, 'git commit -q --allow-empty -m "never made"');
    assert.equal(ran.ok, false, ran.said);
    assert.equal(gitWorld.tip(at.repo, at.branch), gitWorld.head(at.repo));
  });
});
