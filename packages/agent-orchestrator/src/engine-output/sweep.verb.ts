/**
 * The daemon's sweep of the output the engine keeps (`outputSweep`, the loop it forks; `outputSweepOnce`, one pass): what an ended run
 * still keeps twice, or more of than its readers read, is reduced by the engine's own `compact`. A run's own worker, or the first reading
 * of an ended session, does the same as it ends; the pass is for what they missed and for the runs that ended before they did. It runs in
 * a process of its own (`compact.verb.ts`), started here and waited on, since it reads whole outputs and the daemon's memory has a bar.
 */
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { type Duration, Effect, Schema } from 'effect';
import { StoreRoot } from '../config/root.store.ts';
import { paced } from '../pace/paced.verb.ts';

/** How long after the daemon's first pass the sweep first asks: a start has enough to read. */
const OUTPUT_SWEEP_AFTER = '10 minutes' satisfies Duration.Input;

/** How often the sweep asks again: what it finds after the first is what a worker killed at its end left. */
const OUTPUT_SWEEP_EVERY = '1 day' satisfies Duration.Input;

/** The program one pass runs, by its path. */
const COMPACT = fileURLToPath(new URL('./compact.verb.ts', import.meta.url));

const OutputCompactedSchema = Schema.fromJsonString(
  Schema.Struct({ files: Schema.Finite, before: Schema.Finite, after: Schema.Finite, left: Schema.Finite }),
);

/**
 * What one pass did, over every harness: the `files` it rewrote or removed, the bytes of all the output it found `before` and `after`,
 * and how many it `left` as they were though they hold more.
 */
export type OutputCompacted = typeof OutputCompactedSchema.Type;

/** Why a pass that exited with `code` failed: the last line it said on stderr, else its code or the signal that ended it. */
const failureIn = (said: string, code: number | null, signal: string | null) =>
  new Error(said.trimEnd().split('\n').at(-1) || `its process ended with ${code === null ? String(signal) : `exit code ${code}`}`);

/** What `COMPACT` printed over the store `home`; it is killed where the daemon stops first. */
const compactRan = (home: string) =>
  Effect.callback<string, Error>((resume) => {
    const child = spawn(process.execPath, [COMPACT], { env: { ...process.env, WF_ROOT: home }, stdio: ['ignore', 'pipe', 'pipe'] });
    const said = { stdout: '', stderr: '' };
    for (const stream of ['stdout', 'stderr'] as const)
      child[stream].setEncoding('utf8').on('data', (text: string) => void (said[stream] += text));
    child.on('error', (err) => resume(Effect.fail(err)));
    child.on('close', (code, signal) =>
      resume(code === 0 ? Effect.succeed(said.stdout) : Effect.fail(failureIn(said.stderr, code, signal))),
    );
    return Effect.sync(() => void child.kill('SIGKILL'));
  });

/** One pass, in a process of its own: what it did, said once when it reduced something. */
export const outputSweepOnce = Effect.fn('outputSweepOnce')(function* () {
  const did = yield* Schema.decodeUnknownEffect(OutputCompactedSchema)(yield* compactRan(yield* StoreRoot));
  if (did.files > 0)
    yield* Effect.logInfo(`reduced ${did.files} files of ended runs' output, from ${did.before} bytes to ${did.after} in all`);
  return did;
});

/** The sweep for as long as the daemon runs: a pass `OUTPUT_SWEEP_AFTER` from now, and one every `OUTPUT_SWEEP_EVERY` after (`paced`). */
export const outputSweep = () =>
  Effect.sleep(OUTPUT_SWEEP_AFTER).pipe(
    Effect.andThen(
      paced(() => outputSweepOnce(), {
        every: OUTPUT_SWEEP_EVERY,
        words: 'The output of ended runs could not be reduced this sweep',
      }),
    ),
  );
