/**
 * The host backend's declaration, which no proved law covers: what it holds of each word, and that it cannot wall. The decision over
 * them is proved (`contracts/backend.contract.ts`); the wiring at each spawn site is held by `memory-limit.test.ts` (detached) and
 * `attached-memory.test.ts` (attached).
 */
import assert from 'node:assert/strict';
import { test } from 'vitest';
import { hostBackend } from '../src/harness/host.ts';

test('the host backend cannot wall, and refuses a session with no network', () => {
  const host = hostBackend({ scopeProgram: 'false' });
  assert.equal(host.declared.walls, false);
  assert.equal(host.declared.holds.networkNone, 'refused');
  assert.equal(host.declared.holds.memoryLimit, 'refused');
});

test('the host backend the engine falls back to reads its need as missing, with the words that fix it', () => {
  const words = 'Install bubblewrap: `sudo apt-get install bubblewrap`.';
  assert.deepEqual(hostBackend({ unwalled: words }).declared.need, { met: false, words });
  assert.deepEqual(hostBackend().declared.need, { met: true });
});
