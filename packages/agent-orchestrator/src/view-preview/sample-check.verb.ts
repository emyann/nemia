/**
 * A preview's sample checked against the schema its caller sent, off the daemon's thread (`sampleChecked`). A schema of a few kilobytes can
 * hold whoever checks with it for minutes (a union of many branches, `uniqueItems`, a `pattern` written to backtrack), and nothing stops
 * code that runs on this thread: so it runs in a worker, stopped at its time and at its memory (`SAMPLE_LIMITS`), two at once, and the
 * thread waits for none of it. A worker is ended whatever its end, a request called off included, before the next one starts; one that
 * dies is not started again.
 */
import { Worker } from 'node:worker_threads';
import { Effect, Option, Semaphore } from 'effect';

/** A field of an output: its name, the schema it declares and the value the sample gives it. */
export type FieldGiven = { readonly name: string; readonly schema: Record<string, unknown>; readonly value: unknown };

/**
 * One thing wrong: with the schema of a field, which ajv cannot compile, or with the value the sample gives it (`at`, a JSON Pointer under
 * the field, empty for the field itself), and ajv's words for it.
 */
export type SampleFault = {
  readonly of: 'schema' | 'output';
  readonly field: string;
  readonly at: string;
  readonly said: string;
};

/** How long a worker may take and how much memory its heap may hold, its young part apart: without it, V8 gives that part far more. */
export type SampleLimits = { readonly ms: number; readonly heapMb: number; readonly youngMb: number };

/** The limits a served preview is checked under. */
export const SAMPLE_LIMITS: SampleLimits = { ms: 3000, heapMb: 128, youngMb: 16 };

/** What stopped a check before its answer: its time, its memory, or a schema nested too deep to read. */
export type SampleStopped = 'time' | 'memory' | 'depth';

/** The program a worker runs, by its path. */
const PROGRAM = new URL('./sample-worker.verb.ts', import.meta.url);

/** The turns a check waits for: two workers at once. */
const TURNS = Semaphore.makeUnsafe(2);

/** What stopped a worker that threw: a defect for an error that says neither its memory nor its depth. */
const stoppedBy = (err: unknown) => {
  if (err instanceof RangeError) return Effect.succeed<SampleStopped>('depth');
  const code = (err as { code?: unknown }).code;
  return code === 'ERR_WORKER_OUT_OF_MEMORY' ? Effect.succeed<SampleStopped>('memory') : Effect.die(err);
};

/** A worker on `fields`, with nothing of this process but its memory: no environment, no flag, no output. */
const workerOn = (fields: readonly FieldGiven[], { heapMb, youngMb }: SampleLimits) =>
  new Worker(PROGRAM, {
    workerData: fields,
    env: {},
    execArgv: [],
    stdout: true,
    stderr: true,
    resourceLimits: { maxOldGenerationSizeMb: heapMb, maxYoungGenerationSizeMb: youngMb },
  });

/** The one answer of `worker`, or what stopped it. */
const answerOf = (worker: Worker) =>
  Effect.callback<readonly SampleFault[] | SampleStopped>((resume) => {
    worker.once('message', (faults: readonly SampleFault[]) => resume(Effect.succeed(faults)));
    worker.once('error', (err) => resume(stoppedBy(err)));
    worker.once('exit', (code) => resume(Effect.die(new Error(`The worker that checks a sample ended with ${code} and no answer.`))));
  });

/**
 * What is wrong with the value of each field, the first fault of each, none where the schema of every one takes it; or what stopped the
 * check. It waits for its turn, and its time counts from there.
 * @param fields The fields the sample gives, each with its schema.
 * @param limits The time and the memory the check may take.
 */
export const sampleChecked = (fields: readonly FieldGiven[], limits = SAMPLE_LIMITS) =>
  Effect.acquireUseRelease(
    Effect.try({ try: () => workerOn(fields, limits), catch: (err) => err }),
    (worker) => answerOf(worker).pipe(Effect.timeoutOption(limits.ms), Effect.map(Option.getOrElse(() => 'time' as const))),
    (worker) => Effect.promise(() => worker.terminate()),
  ).pipe(Effect.catch(stoppedBy), (checked) => TURNS.withPermit(checked));
