/**
 * Where each harness keeps its user's own folder (`harnessHomes`): where its variable moves it, else under the home.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import { harnessHomes } from '../src/index.ts';

const AT_HOME = [
  { harness: 'claude', folder: path.join(os.homedir(), '.claude') },
  { harness: 'codex', folder: path.join(os.homedir(), '.codex') },
];

test("a harness's own folder is where its variable moves it, else under the home, an empty variable moving none", () => {
  assert.deepEqual(harnessHomes({ CLAUDE_CONFIG_DIR: '/srv/claude', CODEX_HOME: '/srv/codex' }), [
    { harness: 'claude', folder: '/srv/claude' },
    { harness: 'codex', folder: '/srv/codex' },
  ]);
  assert.deepEqual(harnessHomes({}), AT_HOME);
  assert.deepEqual(harnessHomes({ CLAUDE_CONFIG_DIR: '', CODEX_HOME: '' }), AT_HOME);
});
