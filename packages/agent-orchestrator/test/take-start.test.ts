/**
 * `nemia start` of a workflow whose page takes a thing a run must have: refused with exit 2, naming the take, and no run is written; with
 * the take `optional: true`, the same folder starts. The test's store is its own, at `ROOT`, handed to `main` as `ENV`.
 */
import { runIds } from '../testing.ts';
import { test, vi } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { scratch } from 'test-kit/scratch';
import { typed } from './typed.ts';
import type { Env } from '../src/config/config.store.ts';

const ROOT = scratch('wf-take-start-');
process.env.NEMIA_DAEMON_START = 'off';
const BIN = scratch('wf-take-start-bin-');
for (const name of ['claude', 'codex']) fs.writeFileSync(path.join(BIN, name), '#!/bin/sh\nexit 1\n', { mode: 0o755 });
process.env.PATH = `${BIN}${path.delimiter}${process.env.PATH}`;
const ENV: Env = {
  ...process.env,
  WF_ROOT: ROOT,
  WF_VERIFY_REST: '1',
  WF_MAX_RUNS: undefined,
  WF_DEFAULT_FACTORY_STARTS: '1',
};

/** A folder `taking` of one step that reads `intent`, its page taking `intent`, `optional` or not. */
function taking(optional: boolean) {
  const dir = path.join(ROOT, 'workflows', 'taking');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(
    path.join(dir, 'WORKFLOW.md'),
    `---\ndescription: A test workflow.\ntakes:\n  intent:\n    optional: ${optional}\nhandsBack: [made]\n---\n`,
  );
  fs.writeFileSync(
    path.join(dir, 'make.md'),
    '---\nkind: step\nworkspace: folder\nconsumes: [intent]\nproduces: made\noutput: made.schema.json\n---\nMake it.\n',
  );
  fs.writeFileSync(
    path.join(dir, 'made.schema.json'),
    JSON.stringify({ type: 'object', properties: { done: { type: 'string' } }, required: ['done'], additionalProperties: false }),
  );
  return dir;
}

const runsWritten = () => runIds(ROOT).length;

test('REFUSED: nemia start of a workflow with a required take exits 2, naming the take, and writes no run; optional, it starts', async () => {
  const error = vi.spyOn(console, 'error');
  const cwd = process.cwd();
  process.chdir(ROOT);
  try {
    const dir = taking(false);
    const runs = runsWritten();
    await assert.rejects(
      typed(['start', 'make it', '--workflows', dir, '--repo', ROOT], undefined, undefined, undefined, ENV),
      (err: Error & { exitCode?: number; _tag?: string }) => {
        assert.deepEqual([err._tag, err.exitCode], ['Invalid', 2]);
        assert.deepEqual(
          (err as { details?: { causes?: { reason: string; field?: string }[] } }).details?.causes?.map(({ reason, field }) => [
            reason,
            field,
          ]),
          [['FieldValueInvalid', 'payload.gates']],
        );
        return true;
      },
    );
    assert.equal(runsWritten(), runs, 'no run was written');
    taking(true);
    await typed(['start', 'make it', '--workflows', dir, '--repo', ROOT], undefined, undefined, undefined, ENV);
    assert.equal(runsWritten(), runs + 1, 'the same folder with its take optional started a run');
  } finally {
    process.chdir(cwd);
    error.mockRestore();
  }
});
