/**
 * No live text sends a person to `ae` for a daemon's tasks. A store's tasks are rows of its database, and `ae` reads journal files, so on
 * a store's `engine` folder it shows none of them. Two rules over every file the repository holds:
 *
 * - `ae` is never run with `AE_ROOT` at a store's engine folder (`ON_STORE`), in any file;
 * - a verb of `ae` that reads tasks (`READS`) is not said in the sources above the runtime, the orchestrator's README or its CLI
 *   reference (`ABOVE`), whose readers hold a store. The runtime's own help and docs say them of its own root.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { files, textOf } from 'test-kit/repo';

/** `ae` run on the engine folder of a store, named by its path or by `WF_ROOT`. */
const ON_STORE = /AE_ROOT=\S*(?:\.agent-workflows|WF_ROOT)\S*\s+(?:\S*\/)?ae\b/;

/** A verb of `ae` that reads the tasks of a store of files. */
const READS = /\bae (?:watch|ls|logs|output|show|feed)\b/;

/** What is written for a person who holds a store. */
const ABOVE =
  /^(?:(?:packages\/agent-orchestrator|apps\/(?:api|cli|web))\/src\/.+(?<!\.test)\.tsx?|packages\/agent-orchestrator\/(?:README|docs\/cli)\.md)$/;

/** Each line of `text`, the file `file`, that sends a person to `ae` for a daemon's tasks. */
const sentToAe = (file: string, text: string) =>
  text
    .split('\n')
    .flatMap((line, i) => (ON_STORE.test(line) || (ABOVE.test(file) && READS.test(line)) ? [`${file}:${i + 1}: ${line.trim()}`] : []));

test("no live text sends a person to ae for a daemon's tasks", () => {
  const all = files();
  const found = all.flatMap((file) => sentToAe(file, textOf(file) ?? ''));
  assert.deepEqual(
    found,
    [],
    `ae reads none of a store's tasks: name nemia get runs, nemia logs, nemia check-output or nemia daemon log\n${found.join('\n')}`,
  );
  for (const read of [
    'packages/agent-orchestrator/src/cli/flags.ts',
    'packages/agent-orchestrator/README.md',
    'packages/agent-orchestrator/docs/cli.md',
  ])
    assert.ok(all.includes(read) && ABOVE.test(read), `${read} is read by both rules`);
});

test("REFUSED: ae run on a store's engine folder, and a read of ae above the runtime", () => {
  const run = (root: string) => `AE_ROOT="${root}" ae watch`;
  assert.equal(sentToAe('docs/a.md', run('$HOME/.agent-workflows/engine')).length, 1, 'by its path');
  assert.equal(sentToAe('packages/agent-orchestrator/src/a.ts', 'return `it waits: ae logs ${id}`;').length, 1, 'a read above');
  assert.deepEqual(sentToAe('packages/agent-runtime/README.md', run('$HOME/.agent-engine')), [], 'ae on its own root passes');
});
