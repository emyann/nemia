/**
 * The trust of a run's home (`trustRunHome`, `untrustRunHome`) under the harness folder of the run's factory: given in the folder's own
 * `.claude.json` and never in the engine's, and taken back from every factory's folder when the run is removed.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { scratch } from 'test-kit/scratch';
import { parseWorkflow } from '../workflow.ts';
import { homeFilesDir } from '../frozen/frozen.store.ts';
import { harnessFolderOf } from '../factory/harness-folder/harness-folder.ts';
import { trustedFolder } from '../runtime-client.ts';
import { trustRunHome, untrustRunHome } from './home.verb.ts';

test("a run's home is trusted in its factory's harness folder, and every folder is cleaned when the run goes", () => {
  const home = scratch('wf-home-trust-');
  process.env.CLAUDE_CONFIG_DIR = scratch('wf-home-engine-');
  const run = { id: 'r1', homeFiles: 'abc123', factory: 'design' };
  const dir = homeFilesDir(home, run, run.homeFiles);
  fs.mkdirSync(dir, { recursive: true });
  const folder = harnessFolderOf(home, 'design', 'claude');
  const step = parseWorkflow('look', '---\nplace: git\n---\nLook.\n');

  assert.equal(trustRunHome(home, run, [step]), undefined);
  assert.equal(
    trustedFolder('claude', fs.realpathSync(dir), undefined, undefined, folder),
    true,
    "the factory's folder trusts the run's home",
  );
  assert.equal(trustedFolder('claude', fs.realpathSync(dir)), false, "the engine's own file does not");

  assert.equal(untrustRunHome(home, run.id), undefined);
  assert.equal(
    trustedFolder('claude', fs.realpathSync(dir), undefined, undefined, folder),
    false,
    "taken back from the factory's folder with the run",
  );
});
