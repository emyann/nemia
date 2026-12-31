/**
 * The engine's `compact` verb, and what refuses it: the output each harness keeps of its ended sessions reduced (`RunnerOps.compact`), each
 * capture to what its readers read and the whole kept once, or counted.
 */
import { REFUSAL_REASONS } from '../core/refusal-reasons.ts';
import { Effect, Schema } from 'effect';
import type { SessionsCompacted } from '../harness/index.ts';
import type { SeamOps } from '../a2a/index.ts';

/** Why `compact` did nothing: an argument other than nothing or `{ yes }`, a boolean. */
export class CompactRefused extends Schema.TaggedError<CompactRefused>()('CompactRefused', {
  reason: Schema.Literals(REFUSAL_REASONS),
  message: Schema.String,
}) {}

/**
 * What `compact` did, or would do without `yes`, by harness: each harness that reduces what it keeps of an ended session
 * (`SessionsCompacted`).
 */
export type CompactReport = { compacted: boolean; harnesses: Record<string, SessionsCompacted> };

/** Whether `args` are what `compact` takes: nothing, or one `{ yes }` whose `yes` is absent or a boolean, and no other key. */
const taken = (args: readonly unknown[]) => {
  if (args.length === 0) return true;
  if (args.length > 1) return false;
  const [options] = args;
  if (options === undefined) return true;
  if (typeof options !== 'object' || options === null || Array.isArray(options)) return false;
  const { yes } = options as { yes?: unknown };
  return Object.keys(options).every((key) => key === 'yes') && (yes === undefined || typeof yes === 'boolean');
};

/**
 * `compact` over `runners`, the engine's harnesses as the seam offers them: asks each harness with a `compact`, one after another,
 * to count its ended sessions' output and what it would take reduced, or with `{ yes: true }` to reduce it; a harness without it is
 * not asked. Refuses any argument but nothing or `{ yes }`, writing nothing; a harness's `RunnerError` fails the call.
 * @param runners The engine's harnesses, each by its name.
 */
export const compactVerbOf = (runners: Record<string, SeamOps>) =>
  Effect.fn('Engine.compact')(function* (options?: { yes?: boolean }) {
    const args = [...arguments];
    if (!taken(args)) {
      return yield* Effect.fail(
        new CompactRefused({
          reason: 'BadArgument',
          message: `takes nothing to count what the output of ended sessions would take reduced, or \`{ yes: true }\` to reduce it; it was handed ${args.map((a) => JSON.stringify(a)).join(', ')}: nothing was written.`,
        }),
      );
    }
    const dry = options?.yes !== true;
    const harnesses: Record<string, SessionsCompacted> = {};
    for (const [name, ops] of Object.entries(runners)) if (ops.compact) harnesses[name] = yield* ops.compact({ dry });
    return { compacted: !dry, harnesses };
  });
