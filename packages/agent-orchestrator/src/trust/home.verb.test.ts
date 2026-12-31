/**
 * The trust of a run's home (`trustRunHome`, `untrustRunHome`, `untrustFrozenHomes`) under the harness folder of the run's
 * factory: given in
 * the folder's own `.claude.json` and never in the engine's; the home kept in the store taken back when the sweep removes it, and a run's
 * own copy of before taken back when the run is removed.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { scratch } from 'test-kit/scratch';
import { parseWorkflow } from '../workflow.ts';
import { formerHomeOf } from '../store-files/paths.store.ts';
import { frozenDir } from '../store-files/paths.store.ts';
import { harnessFolderOf } from '../factory/harness-folder/harness-folder.ts';
import { trustedFolder } from '../runtime-client.ts';
import { trustRunHome, untrustFrozenHomes, untrustRunHome } from './home.verb.ts';

const HEX = 'a'.repeat(64);

test("a run's home in the store is trusted in its factory's harness folder, and taken back when the sweep removes the content", () => {
  const home = scratch('wf-home-trust-');
  process.env.CLAUDE_CONFIG_DIR = scratch('wf-home-engine-');
  const run = { id: 'r1', frozenHome: HEX, factory: 'design' };
  const dir = frozenDir(home, HEX);
  fs.mkdirSync(dir, { recursive: true });
  const folder = harnessFolderOf(home, 'design', 'claude');
  const step = parseWorkflow('look', '---\nkind: step\nplace: git\n---\nLook.\n');

  assert.equal(trustRunHome(home, run, [step]), undefined);
  const real = fs.realpathSync(dir);
  assert.equal(trustedFolder('claude', real, undefined, undefined, folder), true, "the factory's folder trusts the home");
  assert.equal(trustedFolder('claude', real), false, "the engine's own file does not");

  fs.rmSync(dir, { recursive: true });
  assert.equal(untrustFrozenHomes(home, [HEX]), undefined);
  assert.equal(trustedFolder('claude', real, undefined, undefined, folder), false, "taken back from the factory's folder with the content");
});

test("a run's own copy of before is trusted, and every folder is cleaned when the run goes", () => {
  const home = scratch('wf-home-trust-');
  process.env.CLAUDE_CONFIG_DIR = scratch('wf-home-engine-');
  const run = { id: 'r1', homeFiles: 'abc123', factory: 'design' };
  const dir = formerHomeOf(home, run.id, run.homeFiles);
  fs.mkdirSync(dir, { recursive: true });
  const folder = harnessFolderOf(home, 'design', 'claude');
  const step = parseWorkflow('look', '---\nkind: step\nplace: git\n---\nLook.\n');

  assert.equal(trustRunHome(home, run, [step]), undefined);
  assert.equal(trustedFolder('claude', fs.realpathSync(dir), undefined, undefined, folder), true);

  assert.equal(untrustRunHome(home, run.id), undefined);
  assert.equal(
    trustedFolder('claude', fs.realpathSync(dir), undefined, undefined, folder),
    false,
    "taken back from the factory's folder with the run",
  );
});

test('a store under a link has a home trusted at its real path, where its session starts, and that trust taken back', () => {
  const base = scratch('wf-home-linked-');
  process.env.CLAUDE_CONFIG_DIR = scratch('wf-home-engine-');
  const home = path.join(base, 'linked');
  fs.mkdirSync(path.join(base, 'real'));
  fs.symlinkSync(path.join(base, 'real'), home);
  const folder = harnessFolderOf(home, 'design', 'claude');
  const step = parseWorkflow('look', '---\nkind: step\nplace: git\n---\nLook.\n');
  const trusted = (dir: string) => trustedFolder('claude', dir, undefined, undefined, folder);
  const homes = [
    { run: { id: 'r1', frozenHome: HEX, factory: 'design' }, dir: frozenDir(home, HEX), takenBack: () => untrustFrozenHomes(home, [HEX]) },
    {
      run: { id: 'r2', homeFiles: 'abc', factory: 'design' },
      dir: formerHomeOf(home, 'r2', 'abc'),
      takenBack: () => untrustRunHome(home, 'r2'),
    },
  ];
  for (const { run, dir, takenBack } of homes) {
    fs.mkdirSync(dir, { recursive: true });
    const real = fs.realpathSync(dir);
    assert.equal(trustRunHome(home, run, [step]), undefined);
    assert.deepEqual([trusted(real), trusted(dir)], [true, false]);
    assert.equal(takenBack(), undefined);
    assert.equal(trusted(real), false);
  }
});
