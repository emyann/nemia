/**
 * The host backend's declaration, which no proved law covers: what it holds of each word, and that it cannot wall. The decision over
 * them is proved (`contracts/backend.contract.ts`); the wiring at each spawn site is held by `memory-limit.test.ts` (detached) and
 * `attached-memory.test.ts` (attached).
 */
import assert from 'node:assert/strict';
import { test } from 'vitest';
import { Effect, Exit } from 'effect';
import { scratch } from 'test-kit/scratch';
import type { Backend } from '../src/harness/backend.ts';
import { commandHarness } from '../src/harness/command/command.ts';
import { hostBackend } from '../src/harness/host.ts';
import { optionsRefusalOf, runnersOf } from '../src/service/options.ts';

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

test("a privileged harness's task is placed by the host's backend, and its neighbour's by the one the engine chose", async () => {
  const placed: string[] = [];
  const noting = (name: string) =>
    ({
      ...hostBackend(),
      place: () => {
        placed.push(name);
        return { refused: name };
      },
    }) satisfies Backend;
  const runners = runnersOf(
    { walled: { ...commandHarness, name: 'walled' }, bare: { ...commandHarness, name: 'bare', privileged: true } },
    { root: scratch('ae-privileged-'), backend: noting('wall'), host: noting('host') },
  );
  for (const [name, runner] of Object.entries(runners)) {
    const spawned = await Effect.runPromiseExit(
      runner.spawn({ name: `t-${name}`, brief: '', cwd: process.cwd(), config: { command: ['true'] } }),
    );
    assert.ok(Exit.isFailure(spawned), 'a refused place starts nothing');
  }
  assert.deepEqual(placed, ['wall', 'host']);
});

test('REFUSED: a spec whose `privileged` is not true, whatever it holds', () => {
  const spec = (privileged?: unknown) => ({
    harnesses: { x: { ...commandHarness, name: 'x', ...(privileged === undefined ? {} : { privileged }) } },
  });
  for (const privileged of ['yes', false, 1, null])
    assert.ok(optionsRefusalOf(spec(privileged) as never)?.includes('privileged'), JSON.stringify(privileged));
  assert.equal(optionsRefusalOf(spec(true) as never), undefined);
  assert.equal(optionsRefusalOf(spec() as never), undefined);
});
