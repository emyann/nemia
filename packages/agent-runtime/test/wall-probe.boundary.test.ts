/**
 * The wall's probe in a process that has no file descriptor left: the child it asks for has no `stderr` and says why by its `error`, which
 * must read as a machine that cannot wall and never end the process, a daemon's here. The descriptors are the test's whole subject, so they
 * are a real child's own, used up; how a failed ask is remembered is held beside the code (`src/harness/wall.test.ts`).
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import path from 'node:path';

test('a process with no descriptor left reads its machine missing, and lives', () => {
  const script = `
    import fs from 'node:fs';
    import { wallFound, wallMemory } from ${JSON.stringify(path.join(import.meta.dirname, '../src/harness/wall-backend.ts'))};
    try { for (;;) fs.openSync('/dev/null', 'r'); } catch {}
    const read = await wallMemory(() => wallFound()).now();
    fs.writeSync(1, read.kind);
  `;
  const child = spawnSync('sh', ['-c', 'ulimit -n 64; exec "$0" --input-type=module -e "$1"', process.execPath, script], {
    encoding: 'utf8',
  });
  assert.deepEqual([child.status, child.stdout], [0, 'missing'], child.stderr);
});
