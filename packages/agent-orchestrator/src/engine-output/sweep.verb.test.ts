/**
 * The daemon's sweep of the engine's output (`outputSweep`) with the real child it starts, over real files: when it first asks and when
 * it asks again, on a steered clock; what a pass leaves on the disk; and a store it cannot read.
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { Effect, Fiber, Logger } from 'effect';
import { scratch } from 'test-kit/scratch';
import { until } from 'agent-runtime/testing';
import { steeredClock } from '../../test/steered.ts';
import { StoreRoot } from '../config/root.store.ts';
import { outputSweep, outputSweepOnce } from './sweep.verb.ts';

/** The folder of a store's checks, made. */
const checksOf = (home: string) => {
  const dir = path.join(home, 'engine', 'runs', 'check');
  fs.mkdirSync(dir, { recursive: true });
  return dir;
};

/** A check that ended before its worker kept its output once: its log holds both streams, and each has a file of its own. */
const ended = (home: string, name: string) => {
  const dir = checksOf(home);
  const log = path.join(dir, `${name}.log`);
  const run = { name, state: 'done', pid: 0, heartbeatAt: '2026-12-01T00:00:00.000Z', logFile: log, exitCode: 0 };
  fs.writeFileSync(path.join(dir, `${name}.json`), JSON.stringify(run));
  fs.writeFileSync(log, 'out\nerr\nmore\n');
  fs.writeFileSync(path.join(dir, `${name}.stdout`), 'out\nmore\n');
  fs.writeFileSync(path.join(dir, `${name}.stderr`), 'err\n');
};

const filesOf = (home: string) => fs.readdirSync(checksOf(home)).sort();

describe('the output of ended runs is reduced by a process of its own', () => {
  test('a pass is asked ten minutes from the start and a day after the last, and leaves the log and its order', async (t) => {
    const home = scratch('nemia-output-sweep-');
    ended(home, 'one');
    const clock = steeredClock();
    const loop = Effect.runFork(outputSweep().pipe(Effect.provide(clock.layer), Effect.provideService(StoreRoot, home)));
    t.onTestFinished(() => Effect.runPromise(Fiber.interrupt(loop)));
    await until(t, () => clock.asked.length === 1, 'the first wait asked', { bell: clock.bell });
    assert.deepEqual(clock.asked, [600_000]);
    assert.equal(filesOf(home).includes('one.stdout'), true, 'nothing is read before the wait has passed');
    await clock.adjust('10 minutes');
    await until(t, () => clock.asked.length === 2, 'the first pass done', { bell: clock.bell });
    assert.deepEqual(filesOf(home), ['one.json', 'one.log', 'one.order']);
    assert.equal(clock.asked[1], 86_400_000);
    ended(home, 'two');
    await clock.adjust('1 day');
    await until(t, () => clock.asked.length === 3, 'the second pass done', { bell: clock.bell });
    assert.deepEqual(filesOf(home), ['one.json', 'one.log', 'one.order', 'two.json', 'two.log', 'two.order']);
  });

  test('a pass says what it did, and one after it finds nothing to do', async () => {
    const home = scratch('nemia-output-sweep-');
    ended(home, 'one');
    const once = () => Effect.runPromise(outputSweepOnce().pipe(Effect.provideService(StoreRoot, home)));
    const first = await once();
    assert.deepEqual([first.files, first.before, first.left], [2, 26, 0]);
    assert.deepEqual(await once(), { files: 0, before: first.after, after: first.after, left: 0 });
  });

  test('a store that cannot be read is one warning, and the sweep asks again the next day', async (t) => {
    const home = scratch('nemia-output-sweep-');
    fs.mkdirSync(path.join(home, 'engine', 'runs'), { recursive: true });
    fs.writeFileSync(path.join(home, 'engine', 'runs', 'check'), 'no folder');
    const clock = steeredClock();
    const warned: unknown[] = [];
    const kept = Logger.layer([Logger.make(({ logLevel, message }) => void (logLevel === 'Warn' && warned.push(message)))]);
    const loop = Effect.runFork(
      outputSweep().pipe(Effect.provide(clock.layer), Effect.provide(kept), Effect.provideService(StoreRoot, home)),
    );
    t.onTestFinished(() => Effect.runPromise(Fiber.interrupt(loop)));
    for (const [rests, by] of [
      [1, '10 minutes'],
      [2, '1 day'],
    ] as const) {
      await until(t, () => clock.asked.length === rests, 'a wait asked', { bell: clock.bell });
      await clock.adjust(by);
    }
    await until(t, () => clock.asked.length === 3, 'the pass after the failed one done', { bell: clock.bell });
    assert.equal(warned.length, 1, String(warned));
    assert.match(String(warned), /ENOTDIR/);
  });
});
