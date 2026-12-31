/**
 * How long a finished run keeps what it leaves: the clocks there are, what a person writes for one, and the days that hold in a factory
 * with who set them. Pure.
 */
import { Schema } from 'effect';

/** The clocks a finished run's folders have: those of a run that succeeded, those of one that failed or was cancelled, its transcripts. */
export const RETENTION_CLOCKS = ['succeeded', 'failed', 'transcripts'] as const;

/** One of `RETENTION_CLOCKS`. */
export type RetentionClock = (typeof RETENTION_CLOCKS)[number];

/** The days that read as never: what is kept for them has no date. It is the longest any release's own setting takes. */
export const NEVER_DAYS = 99_999;

/** The word that keeps a thing with no date. */
const NEVER = 'never';

/** A whole number of days, up to five digits. */
const DAYS = /^\d{1,5}$/;

/**
 * The days a person's word for a clock says, `NEVER_DAYS` for `never`, or undefined where it is no such word. Pure.
 * @param word What was typed, spaces around it allowed.
 */
export const daysOfWord = (word: string) => {
  const said = word.trim();
  if (said === NEVER) return NEVER_DAYS;
  return DAYS.test(said) ? Number(said) : undefined;
};

/** How long one thing is kept, and who set it. */
const KeptFor = Schema.Struct({
  days: Schema.NullOr(Schema.Finite).annotate({
    description: 'The days it is kept after its run’s last activity, null where it never goes.',
  }),
  by: Schema.Literals(['server', 'factory']).annotate({
    description: 'Who set those days: the factory, by a value of its own, or the server.',
  }),
});

/** How long the finished runs of a factory keep what they leave. */
export const Retention = Schema.Struct({
  succeeded: KeptFor.annotate({ description: 'The work folder or worktree of a run that succeeded.' }),
  failed: KeptFor.annotate({ description: 'The work folder or worktree of a run that failed or was cancelled.' }),
  transcripts: KeptFor.annotate({ description: 'The transcripts of a run’s sessions.' }),
}).annotate({ identifier: 'Retention', description: 'How long a factory’s finished runs keep their folders and transcripts.' });
/** See `Retention`. */
export type Retention = typeof Retention.Type;

/** What a person writes of one clock: whole days, `never`, or `server` to follow the server again. */
const Written = Schema.Union([Schema.Int.check(Schema.isBetween({ minimum: 0, maximum: NEVER_DAYS })), Schema.Literals([NEVER, 'server'])]);

/** The clocks a person sets of a factory; one left out stays as it is. */
export const FactoryRetentionSet = Schema.Struct({
  succeeded: Schema.optionalKey(
    Written.annotate({ description: 'Days a run that succeeded keeps its folder, never, or server for the server’s.' }),
  ),
  failed: Schema.optionalKey(
    Written.annotate({ description: 'Days a run that failed or was cancelled keeps its folder, never, or server for the server’s.' }),
  ),
  transcripts: Schema.optionalKey(
    Written.annotate({ description: 'Days a run’s transcripts are kept, never, or server for the server’s.' }),
  ),
}).annotate({ identifier: 'FactoryRetentionSet', description: 'The clocks to set of a factory; one left out stays as it is.' });
/** See `FactoryRetentionSet`. */
export type FactoryRetentionSet = typeof FactoryRetentionSet.Type;

/** A factory's clocks as they were set, or as they would be under a dry run, and what is past them already. */
export const FactoryRetention = Schema.Struct({
  factory: Schema.String.annotate({ description: 'The factory.' }),
  dryRun: Schema.Boolean.annotate({ description: 'Whether nothing was written.' }),
  retention: Retention,
  past: Schema.Struct({
    runs: Schema.Finite.annotate({ description: 'The finished runs with a folder or a transcript past these days.' }),
    bytes: Schema.Finite.annotate({ description: 'What those take, in bytes, as last measured.' }),
  }).annotate({ description: 'What is past these days already, so goes at the next sweep, or a week after it is announced.' }),
}).annotate({
  identifier: 'FactoryRetention',
  description: 'How long a factory keeps what its finished runs leave, and what is past that.',
});
/** See `FactoryRetention`. */
export type FactoryRetention = typeof FactoryRetention.Type;

/**
 * How long a clock keeps a thing, in words: `3 days`, `1 day` or `never goes`. Pure.
 * @param days The days, null for a thing that never goes.
 */
export const keptDaysWords = (days: number | null) => (days === null ? 'never goes' : `${days} ${days === 1 ? 'day' : 'days'}`);
