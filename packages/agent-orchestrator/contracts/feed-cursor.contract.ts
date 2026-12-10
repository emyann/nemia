/**
 * How the feed's cursor is read back (agent-orchestrator, src/feed/cursor.ts, `feedCursorRead`): where a reader of the feed says it
 * has read to, as an opaque string over the id of the `feed` table's row (the api's stream and wait, an Event's name and a watch's
 * `resourceVersion`, a subscription's `from` and its deliverer's cursor, `nemia watch` and `nemia wait`).
 *
 * The feed was a file before (`<root>/feed.jsonl`), and its cursor a whole number of bytes. A cursor of that feed is told apart from every
 * cursor of the table by its spelling alone, and is answered `expired` with the feed's end, once: its reader starts again from that end,
 * as a Kubernetes client lists again on an expired `resourceVersion`. A cursor past the end is answered the same way, being of another
 * store or of one rebuilt. Anything else is refused. What the two spellings are — digits alone, and `f` with a decimal id — is
 * `src/feed/spelling.ts`'s, declared below as pure and taken as given: `src/feed/cursor.test.ts` tests them, a row each, and the laws here
 * hold whatever they answer. Pure.
 */
import { assume, type Implementation, spec } from '@emyann/tsverify';
import { bytesOfBefore, digitsOnly, idSpelled, valueOf } from '../src/feed/spelling.ts';

/**
 * A cursor read back: the row it was read to (`at`, its `id`); a cursor of the feed of before, or one past the end, to start again from
 * the feed's end (`expired`, its `end`); or a word that is no cursor (`refused`).
 */
export type FeedCursorRead =
  | { readonly kind: 'at'; readonly id: number }
  | { readonly kind: 'expired'; readonly end: number }
  | { readonly kind: 'refused' };

/** Whether `n` is a whole number from 0 that a double holds exactly, as a row's id is. */
const whole = (n: number) => Number.isSafeInteger(n) && n >= 0;

/** What the laws take of the two spellings and the two loops they are built from: each answers the same for the same word. */
export const spellings = [
  assume(digitsOnly, { pure: true }),
  assume(valueOf, {
    pure: true,
    ensures: {
      neverNegative: { description: 'The value of a word read as a decimal is never below zero', condition: ({ output }) => output >= 0 },
    },
  }),
  assume(bytesOfBefore, { pure: true }),
  assume(idSpelled, { pure: true }),
];

const feedCursorReadSpec = spec<(text: string, end: number) => FeedCursorRead>({
  requires: ({ input: [, end] }) => whole(end),
  ensures: {
    readsTheRowItNames: {
      description: 'A cursor of the table up to the feed’s end reads as the row it names',
      condition: ({ input: [text, end], output }) => {
        const id = idSpelled(text);
        return bytesOfBefore(text) || id === undefined || id > end || (output.kind === 'at' && output.id === id);
      },
    },
    aBytesOffsetOfBeforeExpires: {
      description: 'A byte offset of the feed of before is answered expired, with the feed’s end to start again from',
      condition: ({ input: [text, end], output }) => !bytesOfBefore(text) || (output.kind === 'expired' && output.end === end),
    },
    pastTheEndExpires: {
      description: 'A cursor of the table past the feed’s end is answered expired, with the feed’s end to start again from',
      condition: ({ input: [text, end], output }) => {
        const id = idSpelled(text);
        return bytesOfBefore(text) || id === undefined || id <= end || (output.kind === 'expired' && output.end === end);
      },
    },
    everyOtherWordIsRefused: {
      description: 'A word that is neither a cursor of the table nor a byte offset of before is refused',
      condition: ({ input: [text], output }) => bytesOfBefore(text) || idSpelled(text) !== undefined || output.kind === 'refused',
    },
  },
});

/** `feedCursorRead`'s type, which `src/feed/cursor.ts` takes: a cursor a reader gave, read against the feed's end (`end`, its last id). */
export type FeedCursorReadOf = Implementation<typeof feedCursorReadSpec>;
