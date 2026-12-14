/**
 * The client's way of reading the runtime: a verb of the engine read through `asked` dies of the runtime's refusal as the orchestrator's,
 * of its kind and coded with the runtime's reason, in the runtime's words, and an engine `engineOf` cannot build is refused so, one
 * table; a program it runs (`runWith`) says its warnings and errors, and no Info line.
 */
import { describe, test, vi } from 'vitest';
import assert from 'node:assert/strict';
import { Effect, Layer } from 'effect';
import { Engine, EngineRefused, StopRefused } from 'agent-runtime';
import { testEngine } from 'agent-runtime/testing';
import { asked, engineOf, HARNESSES, quotaHarnesses, runWith } from '../src/runtime-client.ts';
import { HARNESSES as STEP_HARNESSES } from '../src/harness/harness.ts';
import { Conflict, Invalid } from '../src/refusal/refusal.ts';
import type { StatusDetails } from 'objects';

/** What `run` was rejected or thrown with: the error, and the exit code it carries. */
const failure = async (run: () => unknown) => {
  try {
    await run();
  } catch (e) {
    return e as Error & { exitCode?: number; details?: StatusDetails };
  }
  return assert.fail('read as a success');
};

describe("the runtime's failures as the client reads them: a refusal exit 2 led by its verb, any other failure as it was", () => {
  test('REFUSED: a runtime refusal read through asked rejects with exit code 2, its message led by the verb', async () => {
    const e = engineOf(testEngine().layer);
    const refused = Object.assign(e, {
      stop: () => Effect.fail(new StopRefused({ reason: 'WrongState', message: 'task t-1 has settled' })),
    });
    const err = await failure(() => runWith(refused, asked('stop', refused.stop('t-1'))));
    assert.equal(err.exitCode, 2);
    assert.ok(err instanceof Conflict, 'a task in the wrong state is a Conflict');
    assert.equal(err.details?.causes?.[0]?.reason, 'WrongState', 'it carries the runtime code');
    assert.ok(err.message.startsWith('stop: '), err.message);
  });
  test('a failure of the runtime that is no refusal is thrown as it was, with no exit code and no verb', async () => {
    const e = engineOf(testEngine().layer);
    const lost = new Error('the journal is gone');
    const broken = Object.assign(e, { stop: () => Effect.fail(lost as never) });
    const err = await failure(() => runWith(broken, asked('stop', broken.stop('t-1'))));
    assert.equal(err.message, 'the journal is gone');
    assert.equal(err.exitCode, undefined);
  });
  test('REFUSED: an engine whose layer the runtime refuses is refused with exit code 2, its message led by engine', async () => {
    const refused = Layer.effect(
      Engine,
      Effect.fail(new EngineRefused({ reason: 'BadArgument', message: '`maxConcurrent: 0` is not a ceiling' })),
    );
    const err = await failure(() => engineOf(refused));
    assert.equal(err.exitCode, 2);
    assert.ok(err instanceof Invalid, 'what the engine was handed is Invalid');
    assert.equal(err.details?.causes?.[0]?.reason, 'BadArgument');
    assert.ok(err.message.startsWith('engine: '), err.message);
  });
});

test('REFUSED: a program run through runWith says no Info line, and still says its warnings and errors on the console', async () => {
  const spies = (['log', 'info', 'warn', 'error', 'debug'] as const).map((method) => vi.spyOn(console, method));
  await runWith(
    engineOf(testEngine().layer),
    Effect.gen(function* () {
      yield* Effect.logInfo('a feed line, said by the daemon alone');
      yield* Effect.logWarning('a warning a command must not swallow');
      yield* Effect.logError('an error a command must not swallow');
    }),
  );
  const said = spies.flatMap((spy) => spy.mock.calls.map((args) => args.map(String).join(' ')));
  vi.restoreAllMocks();
  assert.equal(said.filter((s) => s.includes('a feed line')).length, 0, said.join('\n'));
  assert.equal(said.filter((s) => s.includes('a warning a command must not swallow')).length, 1, said.join('\n'));
  assert.equal(said.filter((s) => s.includes('an error a command must not swallow')).length, 1, said.join('\n'));
});

test("the engine runs each step harness, then the run's check, the command harness and the programs'; the daemon asks for the quota of a harness that declares one, and no other", () => {
  assert.deepEqual(Object.keys(HARNESSES), [...STEP_HARNESSES, 'check', 'command', 'program']);
  assert.deepEqual(quotaHarnesses(), ['claude'], 'codex, the check and the command harness report no quota');
});
