/**
 * One pass of the engine's `compact` over the store of `WF_ROOT`, as a program of its own: the daemon's sweep runs this file by its path
 * and waits on it (`outputSweepOnce`, `sweep.verb.ts`), so what is read here is never in the daemon's memory. It prints what it did, as
 * JSON, and exits 0; or says why it could not on its last line of stderr, and exits 1. Killed at any moment it leaves every output
 * readable, and the next pass takes up what is left.
 */
import { Effect } from 'effect';
import { engine, EngineService, runWith } from '../runtime-client.ts';
import type { OutputCompacted } from './sweep.verb.ts';

const compacted = Effect.gen(function* () {
  const { harnesses } = yield* (yield* EngineService).compact({ yes: true });
  const all = Object.values(harnesses);
  const sum = (of: (found: (typeof all)[number]) => number) => all.reduce((total, found) => total + of(found), 0);
  return {
    files: sum((found) => found.compacted),
    before: sum((found) => found.before),
    after: sum((found) => found.after),
    left: sum((found) => found.left.length),
  } satisfies OutputCompacted;
});

await runWith(
  engine(process.env),
  compacted.pipe(
    Effect.match({
      onSuccess: (did) => void process.stdout.write(JSON.stringify(did)),
      onFailure: (err) => {
        process.stderr.write(`${err.message}\n`);
        process.exitCode = 1;
      },
    }),
  ),
);
