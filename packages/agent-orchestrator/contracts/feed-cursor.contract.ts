/**
 * How the feed's cursor is read back (agent-orchestrator, src/feed/cursor.ts, `feedCursorRead`): where a reader of the feed says it
 * has read to, as an opaque string over the id of the `feed` table's row (the api's stream and wait, an Event's name and a watch's
 * `resourceVersion`, a subscription's `from` and its deliverer's cursor, `nemia watch` and `nemia wait`).
 *
 * The feed was a file before (`<root>/feed.jsonl`), and its cursor a whole number of bytes. A cursor of that feed is told apart from every
 * cursor of the table by its spelling alone, and is answered `expired` with the feed's end, once: its reader starts again from that end,
 * as a Kubernetes client lists again on an expired `resourceVersion`. A cursor past the end is answered the same way, being of another
 * store or of one rebuilt, and so is one before the feed's floor, the id of the last line it dropped: lines its reader never read are gone.
 * Anything else is refused. The laws read the cursor as the word its spelling makes (`CursorWord`): what the
 * two spellings are — digits alone, and `f` with a decimal id — is `src/feed/spelling.ts`'s `cursorWordOf`, which
 * `src/feed/cursor.test.ts` tests a row each. Pure.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** A cursor as its spelling reads: a byte offset of the feed of before, the id of a row of the table, or no cursor at all. */
export type CursorWord = { readonly kind: 'bytes' } | { readonly kind: 'id'; readonly id: number } | { readonly kind: 'none' };

/**
 * A cursor read back: the row it was read to (`at`, its `id`); a cursor of the feed of before, one past the end, or one before the
 * floor, to start again from the feed's end (`expired`, its `end`); or a word that is no cursor (`refused`).
 */
export type FeedCursorRead =
  | { readonly kind: 'at'; readonly id: number }
  | { readonly kind: 'expired'; readonly end: number }
  | { readonly kind: 'refused' };

/** Whether `n` is a whole number from 0 that a double holds exactly, as a row's id is. */
const whole = (n: number) => Number.isSafeInteger(n) && n >= 0;

const feedCursorReadSpec = spec<(word: CursorWord, end: number, floor: number) => FeedCursorRead>({
  requires: ({ input: [word, end, floor] }) => whole(end) && whole(floor) && floor <= end && (word.kind !== 'id' || whole(word.id)),
  ensures: {
    readsTheRowItNames: {
      description: 'A cursor of the table from the feed’s floor to its end reads as the row it names',
      condition: ({ input: [word, end, floor], output }) =>
        word.kind !== 'id' || word.id < floor || word.id > end || (output.kind === 'at' && output.id === word.id),
    },
    beforeTheFloorExpires: {
      description: 'A cursor before the feed’s floor, after which lines were dropped, is answered expired, with the feed’s end',
      condition: ({ input: [word, end, floor], output }) =>
        word.kind !== 'id' || word.id >= floor || (output.kind === 'expired' && output.end === end),
    },
    aBytesOffsetOfBeforeExpires: {
      description: 'A byte offset of the feed of before is answered expired, with the feed’s end to start again from',
      condition: ({ input: [word, end], output }) => word.kind !== 'bytes' || (output.kind === 'expired' && output.end === end),
    },
    pastTheEndExpires: {
      description: 'A cursor of the table past the feed’s end is answered expired, with the feed’s end to start again from',
      condition: ({ input: [word, end], output }) =>
        word.kind !== 'id' || word.id <= end || (output.kind === 'expired' && output.end === end),
    },
    everyOtherWordIsRefused: {
      description: 'A word that is neither a cursor of the table nor a byte offset of before is refused',
      condition: ({ input: [word], output }) => word.kind !== 'none' || output.kind === 'refused',
    },
  },
});

/**
 * `feedCursorOf`'s type, which `src/feed/cursor.ts` takes: a cursor's word, read against the feed's end (`end`, its last id) and its
 * floor (`floor`, the id of the last line dropped, 0 for none).
 */
export type FeedCursorOf = Implementation<typeof feedCursorReadSpec>;
