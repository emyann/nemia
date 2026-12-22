/**
 * `nemia doctor carry`'s handler (`DOCTOR_CARRY`), run through the command table's seat (`handled`) on a scratch store installed before
 * the tools folder held `nemia`: its pointer names a release holding `bin/nemia`, its tools folder is there with no `nemia` in it, and
 * every harness is deactivated, so the carry installs nothing. After the carry, which an upgrade runs, the tools folder's `nemia` names
 * the launcher under `releases/current`. And its warning on a machine that cannot wall: refused once, then let through.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { scratch } from 'test-kit/scratch';
import { allowBare } from 'test-kit/unwalled';
import { handled } from '../../test/typed.ts';
import { toolsBinDir } from '../config/root.store.ts';
import type { Env } from '../config/config.store.ts';
import { harnessesDir, pinnedHarnesses } from '../release/carry.store.ts';
import { currentNemia, toolsNemia } from '../release/nemia-link.store.ts';
import { releaseDir, switchCurrent } from '../release/release.store.ts';
import { Invalid } from '../refusal/refusal.ts';
import { DEACTIVATED } from './harness.ts';
import { DOCTOR_CARRY } from './commands.verb.ts';

/** A store with every harness deactivated, so its carry installs nothing, and the environment that names it. */
const aStore = () => {
  const home = fs.realpathSync(scratch('wf-doctor-carry-'));
  for (const h of pinnedHarnesses()) {
    fs.mkdirSync(path.join(harnessesDir(home), h.name), { recursive: true });
    fs.writeFileSync(path.join(harnessesDir(home), h.name, DEACTIVATED), '');
  }
  const env: Env = { ...process.env, WF_ROOT: home };
  return { home, env };
};

test('nemia doctor carry on a machine that cannot wall is refused once, naming each command in its order, and goes when typed again', async () => {
  const { home, env } = aStore();
  const before = fs.readdirSync(home).sort();
  await assert.rejects(handled(DOCTOR_CARRY, undefined, { env }), (err: unknown) => {
    if (!(err instanceof Invalid)) return false;
    const at = ['nemia pause', 'nemia upgrade', 'nemia bare allow', 'nemia resume'].map((command) => err.message.indexOf(command));
    assert.ok(!at.includes(-1), err.message);
    assert.deepEqual(at, [...at].sort((a, b) => a - b), err.message);
    assert.doesNotMatch(err.message, /\n/, 'one line: an upgrade of an older release prints the last one alone');
    return true;
  });
  assert.deepEqual(fs.readdirSync(home).sort(), [...before, 'wall-warned.json'].sort(), 'nothing written but the mark');
  assert.deepEqual((await handled(DOCTOR_CARRY, undefined, { env })).harnesses, []);
});

test("nemia doctor carry goes at once where a person's word lets sessions run bare", async () => {
  const { home, env } = aStore();
  allowBare(home);
  assert.deepEqual((await handled(DOCTOR_CARRY, undefined, { env })).harnesses, []);
});

test("nemia doctor carry links the tools folder's nemia of a store that has none to the launcher under releases/current", async () => {
  const { home, env } = aStore();
  allowBare(home);
  const bin = path.join(releaseDir('v1.9.0', home), 'bin');
  fs.mkdirSync(bin, { recursive: true });
  fs.writeFileSync(path.join(bin, 'nemia'), '#!/bin/sh\n', { mode: 0o755 });
  switchCurrent('v1.9.0', home);
  fs.mkdirSync(toolsBinDir(home), { recursive: true });
  assert.equal(fs.existsSync(toolsNemia(home)), false, 'installed before the link was made');

  const carried = await handled(DOCTOR_CARRY, undefined, { env });
  assert.deepEqual(carried.harnesses, [], 'every harness is deactivated: nothing is installed');
  assert.equal(fs.readlinkSync(toolsNemia(home)), currentNemia(home));
  assert.equal(fs.realpathSync(toolsNemia(home)), path.join(bin, 'nemia'));
});
