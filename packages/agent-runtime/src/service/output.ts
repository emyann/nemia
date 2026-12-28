/**
 * The engine's `output` and `outputPage` verbs, and what refuses them: one stream of a task's latest attempt, as its harness keeps it,
 * and a bounded page of one stream of any of its attempts.
 */
import { REFUSAL_REASONS, type RefusalReason } from '../core/refusal-reasons.ts';
import type { Harnessed } from './harnessed.ts';
import { Effect, Schema } from 'effect';
import {
  fold,
  nameFor,
  outputKept,
  outputPageRefusal,
  PAGE_GONE,
  unknownTask,
  type Event,
  type OutputPageAsk,
  type State,
} from '../core/index.ts';
import { attemptRefusal } from './attempt-asked.ts';
import type { JournalError } from '../core/engine/index.ts';

/**
 * A stream `output` or `outputPage` will not read, and why: a stream that is neither, a count or a place that is none, a task, an attempt
 * or a harness without one.
 */
export class OutputRefused extends Schema.TaggedError<OutputRefused>()('OutputRefused', {
  reason: Schema.Literals(REFUSAL_REASONS),
  message: Schema.String,
}) {}

/**
 * The words `output` refuses a `stream` that is neither with.
 * @param stream The `stream` `output` was handed.
 */
export const notAStream = (stream: unknown) => `\`${String(stream)}\` is not a stream: ask for \`stdout\` or \`stderr\`.`;

/**
 * The words `output` refuses a `lastBytes` that is no whole number above 0 with.
 * @param lastBytes The `lastBytes` `output` was handed.
 */
export const notACount = (lastBytes: unknown) =>
  `\`lastBytes: ${String(lastBytes)}\` is not a count of bytes: give a whole number above 0, or none for the whole stream.`;

/**
 * `output` over the engine's journal and runners: refuses, in this order, a `stream` that is not `stdout` or `stderr`, a
 * `lastBytes` that is not a whole number above 0, a task the journal has no record of, and a harness without `output`. Then
 * the stream of the task's latest attempt, by the name the engine chose for it, or `undefined` before an attempt. Observes nothing.
 * @param read Reads a task's journal, by its id.
 * @param harnessOf The harness that answers for a task in a given state.
 */
export const outputVerbOf = (
  read: (taskId: string) => Effect.Effect<readonly Event[], JournalError>,
  harnessOf: (state: State) => Harnessed,
) =>
  Effect.fn('Engine.output')(function* (taskId: string, stream: 'stdout' | 'stderr', lastBytes?: number) {
    const refuse = (reason: RefusalReason, message: string) => Effect.fail(new OutputRefused({ reason, message }));
    if (stream !== 'stdout' && stream !== 'stderr') return yield* refuse('BadArgument', notAStream(stream));
    if (lastBytes !== undefined && !(Number.isSafeInteger(lastBytes) && lastBytes > 0))
      return yield* refuse('BadArgument', notACount(lastBytes));
    const events = yield* read(taskId);
    if (!events.length) return yield* refuse('UnknownTask', unknownTask(taskId));
    const state = fold(taskId, events);
    const { name: harness, runner } = harnessOf(state);
    const output = runner.output;
    if (!output)
      return yield* refuse(
        'Unsupported',
        `the \`${harness}\` harness keeps no whole streams: it mixes them in one log. \`logs\` gives what its session printed.`,
      );
    const last = state.attempts.at(-1);
    return last ? yield* output(nameFor(taskId, last.n), stream, lastBytes) : undefined;
  });

/** What `outputPage` is asked: a page of a stream (`OutputPageAsk`), and the attempt it is of, the latest where none is named. */
export type OutputPageRead = OutputPageAsk & { readonly attempt?: number };

/**
 * `outputPage` over the engine's journal and runners: refuses, in this order, a `stream` that is neither, a page no stream is
 * read by (`outputPageRefusal`), a task the journal has no record of, a harness without `outputPage`, and an attempt the task has not.
 * Then the page of the attempt's stream, by the name the engine chose for it, or `undefined` before an attempt; for an attempt of a
 * long-lived task whose output is no longer kept (`outputKept`), the page that says so, its harness asked nothing. Observes nothing.
 * @param read Reads a task's journal, by its id.
 * @param harnessOf The harness that answers for a task in a given state.
 */
export const outputPageVerbOf = (
  read: (taskId: string) => Effect.Effect<readonly Event[], JournalError>,
  harnessOf: (state: State) => Harnessed,
) =>
  Effect.fn('Engine.outputPage')(function* (taskId: string, stream: 'stdout' | 'stderr', asked: OutputPageRead) {
    const refuse = (reason: RefusalReason, message: string) => Effect.fail(new OutputRefused({ reason, message }));
    if (stream !== 'stdout' && stream !== 'stderr') return yield* refuse('BadArgument', notAStream(stream));
    const wrong = outputPageRefusal(asked);
    if (wrong !== undefined) return yield* refuse('BadArgument', wrong);
    const events = yield* read(taskId);
    if (!events.length) return yield* refuse('UnknownTask', unknownTask(taskId));
    const state = fold(taskId, events);
    const { name: harness, runner } = harnessOf(state);
    const { attempt, ...ask } = asked;
    if (!runner.outputPage)
      return yield* refuse(
        'Unsupported',
        `the \`${harness}\` harness reads no page of its streams: \`logs\` gives what its session printed.`,
      );
    const named = attemptRefusal(state.attempts, attempt);
    if (named !== undefined) return yield* refuse('BadArgument', named);
    const latest = state.attempts.at(-1)?.n;
    if (latest === undefined) return undefined;
    const n = attempt ?? latest;
    if (state.restartPolicy === 'Always' && !outputKept(n, latest)) return PAGE_GONE;
    return yield* runner.outputPage(nameFor(taskId, n), stream, ask);
  });
