/**
 * The bare `nemia` of a walled session on an install, on real processes: a store in the home holds `releases/<tag>`, the pointer
 * `releases/current` and the tools folder's link through it, and the daemon's PATH is led as it leads it at its start (`toolsOnPath`). The
 * session runs the launcher of the release the daemon runs, sees no more of `releases/` than that release's folder, and keeps it while the
 * pointer is switched under it; one started after the next daemon runs the next. Skipped where the machine cannot wall, never on CI.
 */
import { describe, test, vi, type TestContext } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { until, WAITED } from 'agent-runtime/testing';
import { toolsOnPath } from '../src/daemon/up.verb.ts';
import { linkNemia } from '../src/release/nemia-link.store.ts';
import { releaseDir, runningAt, switchCurrent, writeReleaseFile } from '../src/release/release.store.ts';
import { settledOn, walls } from './walled.ts';

if (!walls && !process.env.CI) console.warn('walled-nemia.boundary.test.ts is skipped: this machine cannot wall a session');

/** A release `tag` unpacked in the store at `root`, its launcher a script that names it. */
const unpacked = (root: string, tag: string) => {
  const dir = releaseDir(tag, root);
  fs.mkdirSync(path.join(dir, 'bin'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'bin', 'nemia'), `#!/bin/sh\necho nemia ${tag}\n`, { mode: 0o755 });
  writeReleaseFile(dir, { tag, commit: 'abc1234', source: 'https://example.com', builtAt: '2026-12-28T21:44:00.000Z' });
};

/**
 * A store in the home with the releases `v1` and `v2`, and a daemon's start on one of them: the pointer switched, the PATH led anew, no
 * other `nemia` on it, as on a server.
 */
const installed = (t: TestContext) => {
  const root = fs.mkdtempSync(path.join(fs.realpathSync(os.homedir()), 'store-'));
  const cwd = path.join(root, 'worktrees', 'r-1');
  fs.mkdirSync(cwd, { recursive: true });
  for (const tag of ['v1', 'v2']) unpacked(root, tag);
  const holding = (folder: string) => fs.existsSync(path.join(folder, 'nemia'));
  const PATH = (process.env.PATH ?? '')
    .split(path.delimiter)
    .filter((folder) => !holding(folder))
    .join(path.delimiter);
  t.onTestFinished(() => void vi.unstubAllEnvs());
  const startedOn = (tag: string) => {
    switchCurrent(tag, root);
    linkNemia(root);
    vi.stubEnv('PATH', PATH);
    toolsOnPath(root, process.env, runningAt(releaseDir(tag, root)));
  };
  const ran = (id: string, script: string) =>
    settledOn(t, root, { id, harness: 'check', brief: 'check', cwd, config: { command: ['sh', '-c', `exec 2>&1\n${script}`] } });
  return { root, cwd, startedOn, ran };
};

describe.skipIf(!walls && !process.env.CI)("a walled session's nemia, on an install", () => {
  test('the bare name runs the release the daemon runs, and of the releases the session sees that one alone', WAITED, async (t) => {
    const at = installed(t);
    at.startedOn('v1');
    const { ok, said } = await at.ran('r-1-first', `nemia version && ls -A '${path.join(at.root, 'releases')}'`);
    assert.ok(ok, said);
    assert.equal(said, 'nemia v1\nv1\n');
  });

  test('a session at work while the pointer is switched keeps its nemia, and one started after runs the new one', WAITED, async (t) => {
    const at = installed(t);
    at.startedOn('v1');
    const [ready, go] = ['ready', 'go'].map((name) => path.join(at.cwd, name));
    const before = at.ran('r-1-before', `echo > '${ready}'; while [ ! -e '${go}' ]; do sleep 0.1; done; nemia version`);
    await until(t, () => Promise.resolve(fs.existsSync(ready)), 'the first session is at work', { everyMs: 50 });
    at.startedOn('v2');
    fs.writeFileSync(go, '');
    assert.deepEqual(await before, { ok: true, said: 'nemia v1\n' });
    assert.deepEqual(await at.ran('r-1-after', 'nemia version'), { ok: true, said: 'nemia v2\n' });
  });
});
