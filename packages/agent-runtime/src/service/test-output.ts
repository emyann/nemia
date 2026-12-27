/**
 * The stand-in's `output` and `outputPage` (`testEngine`): the text each attempt's session was said to have printed, answered as a
 * harness that keeps its streams answers it, in a file of its own: `test-engine.ts` is at its length.
 */
import { Effect } from 'effect';
import type { RefusalReason } from '../core/refusal-reasons.ts';
import { outputPageIn, outputPageRefusal, outputWindowOf, unknownTask } from '../core/index.ts';
import { attemptRefusal } from './attempt-asked.ts';
import type { EngineShape } from './engine.ts';
import { notACount, notAStream, OutputRefused } from './output.ts';

/** The text a session printed, stream by stream: a stream left out printed nothing. */
export type Printed = { readonly stdout?: string; readonly stderr?: string };

/** What these verbs read of a task a stand-in holds: its attempts, and the text each one's session printed, by its `n`. */
type PrintedBy = {
  readonly attempt: { readonly n: number } | null;
  readonly earlier: readonly { readonly n: number }[];
  readonly printed: ReadonlyMap<number, Printed>;
};

/**
 * `output` over the tasks a stand-in holds: refuses a stream that is neither, a count of bytes that is none and a task not held, as
 * the engine does and in its order; then the text the task's session printed on `stream`, whole or its last `lastBytes` bytes, and
 * `undefined` for a task with no attempt or a stream left empty.
 */
const outputOf = (tasks: ReadonlyMap<string, PrintedBy>) =>
  ((id, stream, lastBytes) => {
    const refuse = (reason: RefusalReason, message: string) => Effect.fail(new OutputRefused({ reason, message }));
    if (stream !== 'stdout' && stream !== 'stderr') return refuse('BadArgument', notAStream(stream));
    if (lastBytes !== undefined && !(Number.isSafeInteger(lastBytes) && lastBytes > 0)) return refuse('BadArgument', notACount(lastBytes));
    const t = tasks.get(id);
    if (!t) return refuse('UnknownTask', unknownTask(id));
    const text = t.attempt ? t.printed.get(t.attempt.n)?.[stream] : undefined;
    return Effect.succeed(text === undefined || lastBytes === undefined ? text : Buffer.from(text).subarray(-lastBytes).toString());
  }) satisfies EngineShape['output'];

/**
 * `outputPage` over the tasks a stand-in holds, refused as the engine refuses it and in its order; then the page of what the session of
 * the attempt named, or the latest, printed on `stream`, cut as a runner cuts it, and `undefined` where it printed nothing there.
 */
const outputPageOf = (tasks: ReadonlyMap<string, PrintedBy>) =>
  ((id, stream, { attempt, ...ask }) => {
    const refuse = (reason: RefusalReason, message: string) => Effect.fail(new OutputRefused({ reason, message }));
    if (stream !== 'stdout' && stream !== 'stderr') return refuse('BadArgument', notAStream(stream));
    const wrong = outputPageRefusal(ask);
    if (wrong !== undefined) return refuse('BadArgument', wrong);
    const t = tasks.get(id);
    if (!t) return refuse('UnknownTask', unknownTask(id));
    const attempts = [...t.earlier, ...(t.attempt ? [t.attempt] : [])];
    const named = attemptRefusal(attempts, attempt);
    if (named !== undefined) return refuse('BadArgument', named);
    const n = attempt ?? attempts.at(-1)?.n;
    const text = n === undefined ? undefined : t.printed.get(n)?.[stream];
    if (text === undefined) return Effect.succeed(undefined);
    const bytes = Buffer.from(text);
    const { at, length } = outputWindowOf(bytes.length, ask);
    return Effect.succeed(outputPageIn(bytes.subarray(at, at + length), at, bytes.length, ask));
  }) satisfies EngineShape['outputPage'];

/**
 * The verbs that read what a stand-in's sessions printed.
 * @param tasks The tasks the stand-in holds, by id.
 */
export const outputVerbsOf = (tasks: ReadonlyMap<string, PrintedBy>) => ({ output: outputOf(tasks), outputPage: outputPageOf(tasks) });
