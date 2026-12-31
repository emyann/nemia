/**
 * What the walled boundary tests share: whether this machine walls, a worktree the git place cut in a scratch store from a repository in
 * the home, and a command run by the daemon's own engine with the machine's own wall back on
 * PATH, which the suite's seat hides (`pathWithWall`).
 */
import { vi, type TestContext } from 'vitest';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Effect } from 'effect';
import { until } from 'agent-runtime/testing';
import { scratch } from 'test-kit/scratch';
import { pathWithWall } from 'test-kit/unwalled';
import type { Env } from '../src/config/config.store.ts';
import { engine, type Engine } from '../src/runtime-client.ts';
import { builtinGitPlace } from '../src/place/builtin.verb.ts';
import { gitWorld } from './git-world.ts';

process.env.PATH = pathWithWall();

/** Whether this machine walls: bubblewrap makes its namespaces on Linux; Seatbelt ships with macOS. */
export const walls =
  process.platform === 'darwin' ||
  (process.platform === 'linux' &&
    spawnSync('bwrap', ['--unshare-pid', '--ro-bind', '/', '/', '--dev', '/dev', '--proc', '/proc', 'true']).status === 0);

/**
 * A repository in the home cloned from one outside it, whose origin has moved on since, and the worktree of the step `leaf` the git place
 * cut in the store, with what the place says it needs besides itself; `cloned` is done to the repository before the worktree is cut. */
export const worktreeCut = (t: TestContext, leaf: string, cloned?: (repo: string) => void) => {
  const root = fs.realpathSync(scratch('wf-walled-store-'));
  const origin = fs.realpathSync(scratch('wf-walled-origin-'));
  const home = fs.realpathSync(os.homedir());
  const repo = path.join(fs.mkdtempSync(path.join(home, 'repo-')), 'work');
  vi.stubEnv('TMPDIR', fs.realpathSync(scratch('wf-walled-tmp-')));
  t.onTestFinished(() => void vi.unstubAllEnvs());
  const place = builtinGitPlace;
  const heard = <A>(outcome: { answer: A } | object) => {
    assert.ok('answer' in outcome, JSON.stringify(outcome));
    return outcome.answer;
  };
  gitWorld.repository(origin, { 'README.md': 'x\n' });
  heard(place.askNow('clone', { url: `file://${origin}`, into: repo }));
  gitWorld.branch(origin, 'later', { 'later.txt': 'later\n' });
  cloned?.(repo);
  const workspace = path.join(root, 'worktrees', 'r-1', leaf);
  const made = heard(place.askNow('make', { repo, at: workspace, run: 'r-1', leaf, from: gitWorld.head(repo), also: [] }));
  const { beside } = heard(place.askNow('beside', { workspace, run: 'r-1' }));
  return { root, origin, repo, workspace, branch: made.branch, beside };
};

/** The task `spec` run to its end by the daemon's engine over the store `root`: whether it succeeded, and all it printed. */
export const settledOn = async (t: TestContext, root: string, spec: Parameters<Engine['file']>[0] & { id: string }) => {
  const env: Env = { ...process.env, WF_ROOT: root, WF_MAX_CONCURRENT: '4', WF_MAX_RUNS: undefined };
  const e = engine(env);
  await Effect.runPromise(e.file(spec));
  let phase = '';
  const view = await until(
    t,
    async () => {
      await Effect.runPromise(e.tick());
      const v = await Effect.runPromise(e.view(spec.id));
      phase = v.phase;
      return Boolean(v.state.settled) && v;
    },
    () => `${spec.id} settled; phase ${phase}`,
    { everyMs: 150 },
  );
  const said = await Effect.runPromise(e.output(spec.id, 'stdout'));
  return { ok: view.state.settled === 'succeeded', said: said ?? '' };
};
