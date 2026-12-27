/**
 * `nemia programs log` through the bin, on a served store whose factory's program ran on the real engine: standard output is what it
 * printed alone, standard error names the start read and the command of the lines before, and that command, run as it is printed, prints
 * them.
 */
import { afterAll, test } from 'vitest';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { addFactoryAt } from 'agent-orchestrator/testing';
import { servedStore, write } from './served.ts';

const { env, nemia, stop } = await servedStore('nemia-cli-programs-', (root) => {
  addFactoryAt(root, { name: 'mill', volumes: [], template: { source: 'press', version: '1.0.0' } });
  write(
    path.join(root, 'factories', 'mill', 'tree', 'factory.json'),
    JSON.stringify({ workflows: [], hires: {}, programs: { writer: { run: "printf 'one\\ntwo\\nthree\\n'", writes: ['ci'] } } }),
  );
});
afterAll(stop);

/** The controller's beat over the store, then the engine's passes until the program's first start has ended. */
const RAN = `
import { engine } from 'agent-orchestrator';
import { programsBeatAt } from 'agent-orchestrator/testing';
import { Effect } from 'effect';
const e = engine(process.env);
await programsBeatAt(process.env.WF_ROOT, e);
for (;;) {
  const { views } = await Effect.runPromise(e.tick());
  if (views.some((v) => v.state.attempts.some((a) => a.ended !== null))) break;
}
`;
execFileSync(process.execPath, ['--input-type=module', '--eval', RAN], {
  cwd: path.join(import.meta.dirname, '..', '..', 'api'),
  env,
  stdio: 'pipe',
  timeout: 60_000,
});

test('the lines alone, then the command of the earlier ones, which prints them as it is said', async () => {
  const last = await nemia(['programs', 'log', 'mill', 'writer', '--attempt', '1', '--limit', '2']);
  assert.deepEqual([last.code, last.out], [0, 'two\nthree\n'], last.err);
  const said = last.err.split('\n').find((line) => line.startsWith('earlier: nemia ')) ?? assert.fail(`no earlier page in: ${last.err}`);
  const earlier = await nemia(said.slice('earlier: nemia '.length).split(' '));
  assert.deepEqual([earlier.code, earlier.out], [0, 'one\n'], earlier.err);
});

test('REFUSED: a program the factory does not declare exits not zero, with nothing on standard output', async () => {
  const said = await nemia(['programs', 'log', 'mill', 'reader']);
  assert.notEqual(said.code, 0);
  assert.equal(said.out, '');
});
