/**
 * The fold the feed carries of the lines it dropped, as the one row of `feed_folded` holds it: what the lines up to the floor said, in the
 * shape `foldFeed` leaves (`FeedFold`), each map and set as the array of its entries. The lines it was folded from are gone, so this row is
 * the only record of what they said: a change of the fold's shape, of a key it is kept under or of a reason's name is a migration of this
 * row (`src/keyspace/schema.store.ts`), never a fold made again.
 */
import { Schema } from 'effect';
import type { FeedFold, FeedSaid } from './feed.ts';

/** What stood in the way, as loose as the feed's lines hold it: a reason may be any text there, or none. */
const Blocker = Schema.Struct({
  reason: Schema.optionalKey(Schema.String),
  message: Schema.String,
  remedy: Schema.optionalKey(Schema.String),
});

/** The word last said of a thing, each key of `FeedSaid` named, so one added there and left out here does not compile. */
const Said = Schema.Struct({
  word: Schema.String,
  note: Schema.optionalKey(Schema.String),
  reason: Schema.optionalKey(Schema.String),
  on: Schema.optionalKey(Schema.String),
  via: Schema.optionalKey(Schema.String),
  blockers: Schema.optionalKey(Schema.Array(Blocker)),
  questions: Schema.optionalKey(Schema.Finite),
  toDo: Schema.optionalKey(Schema.Finite),
} satisfies Readonly<Record<keyof FeedSaid, Schema.Top>>);

/** A set of texts for each key. */
const Sets = Schema.Array(Schema.Tuple([Schema.String, Schema.Array(Schema.String)]));

/** The carried fold, each part of `FeedFold` named, so one added there and left out here does not compile. */
const Folded = Schema.Struct({
  said: Schema.Array(Schema.Tuple([Schema.String, Said])),
  shots: Schema.Array(Schema.Tuple([Schema.String, Schema.Finite])),
  denied: Schema.Array(Schema.Tuple([Schema.String, Schema.Array(Schema.Tuple([Schema.String, Schema.Finite]))])),
  standing: Schema.Array(Schema.String),
  puts: Sets,
  ofRun: Sets,
} satisfies Readonly<Record<keyof FeedFold, Schema.Top>>);

const foldedIn = Schema.decodeUnknownResult(Schema.fromJsonString(Folded));

/** A map of sets as the array of its entries. */
const setsOf = (sets: ReadonlyMap<string, ReadonlySet<string>>) => [...sets].map(([key, held]) => [key, [...held]] as const);

/** A map of sets read back from the array of its entries. */
const setsIn = (entries: typeof Sets.Type) => new Map(entries.map(([key, held]) => [key, new Set(held)]));

/**
 * A fold as the row's text.
 * @param fold The fold carried.
 */
export const foldedText = (fold: FeedFold) =>
  JSON.stringify({
    said: [...fold.said],
    shots: [...fold.shots],
    denied: [...fold.denied].map(([key, calls]) => [key, [...calls]] as const),
    standing: [...fold.standing],
    puts: setsOf(fold.puts),
    ofRun: setsOf(fold.ofRun),
  } satisfies typeof Folded.Encoded);

/**
 * The fold the row's text holds, or why it does not read. The words a line named are kept as it named them, as the fold of the line itself
 * keeps them, one of a newer release among them.
 * @param text The text of the row.
 */
export const foldedRead = (text: string) => {
  const read = foldedIn(text);
  if (read._tag === 'Failure') return { unread: String(read.failure) } as const;
  const { said, shots, denied, standing, puts, ofRun } = read.success;
  return {
    said: new Map(said as readonly (readonly [string, FeedSaid])[]),
    shots: new Map(shots),
    denied: new Map(denied.map(([key, calls]) => [key, new Map(calls)])),
    standing: new Set(standing),
    puts: setsIn(puts),
    ofRun: setsIn(ofRun),
  } satisfies FeedFold;
};
