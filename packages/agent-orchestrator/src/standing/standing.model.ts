/**
 * What the tick keeps of where a repository's result branches stood (`StoodRead`), and its row in `standing_places`, which the store
 * (`standing.store.ts`) writes and reads back, and the upgrade that made the rows of an earlier release's file writes once. Pure.
 */
import { Schema } from 'effect';
import { StandingSchema } from '../place/place.store.ts';

const Answered = Schema.Struct({ answer: StandingSchema });
const Unread = Schema.Struct({ unread: Schema.String });
const Where = { repo: Schema.String, base: Schema.String };

/** What a row's `doc` says: what the place answered, or why it was not read. */
export const StoodDoc = Schema.fromJsonString(Schema.Union([Answered, Unread]));

/** One repository and base branch with what was read of it. */
export const StoodReadSchema = Schema.Union([
  Schema.Struct({ ...Where, ...Answered.fields }),
  Schema.Struct({ ...Where, ...Unread.fields }),
]);

/**
 * One repository and base branch as a pass read where its branches stand: the place's answer, or why there is none — the place refused or
 * was not heard — in words.
 */
export type StoodRead = typeof StoodReadSchema.Type;

/**
 * The row `standing_places` keeps of a repository and base branch.
 * @param stood What a pass read of it.
 */
export const stoodRow = (stood: StoodRead) => ({
  repo: stood.repo,
  base: stood.base,
  doc: JSON.stringify('answer' in stood ? { answer: stood.answer } : { unread: stood.unread }),
});
