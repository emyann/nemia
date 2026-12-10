/**
 * The feed's cursor (agent-orchestrator, src/feed/cursor.ts, `feedCursorText` and `feedCursorRead`): where a reader of the feed has read
 * to, handed out as an opaque string over the id of the `feed` table's row it was read to (0 before the first row), and read back where a
 * reader gives one (the api's stream and wait, an Event's name and a watch's `resourceVersion`, a subscription's `from` and its
 * deliverer's cursor, `nemia watch` and `nemia wait`).
 *
 * The feed was a file before (`<root>/feed.jsonl`), and its cursor a whole number of bytes. A cursor of that feed is told apart from every
 * cursor of the table by its spelling alone, and is answered `expired` with the feed's end, once: its reader starts again from that end,
 * as a Kubernetes client lists again on an expired `resourceVersion`. A cursor past the end is answered the same way, being of another
 * store or of one rebuilt. Anything else is refused. Pure.
 */
import { type Implementation, spec } from '@emyann/tsverify';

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

/** Whether `text` is a byte offset of the feed of before: digits alone, as the file's cursors were written. */
const bytesOfBefore = (text: string) => /^[0-9]+$/.test(text);

/** The id a cursor of the table spells (`f` and the id, a decimal with no sign and no leading zero), or undefined for any other text. */
const idSpelled = (text: string) => {
  if (!/^f(0|[1-9][0-9]*)$/.test(text)) return undefined;
  const id = Number(text.slice(1));
  return Number.isSafeInteger(id) ? id : undefined;
};

const feedCursorTextSpec = spec<(id: number) => string>({
  requires: ({ input: [id] }) => whole(id),
  ensures: {
    spellsItsId: {
      description: 'The cursor of a row reads back as that row’s id, and as no other',
      condition: ({ input: [id], output }) => idSpelled(output) === id,
    },
    neverABytesOffset: {
      description: 'No cursor of the table can be taken for a byte offset of the feed of before',
      condition: ({ output }) => !bytesOfBefore(output),
    },
  },
});

/** `feedCursorText`'s type, which `src/feed/cursor.ts` takes: the cursor handed out after the row `id`. */
export type FeedCursorTextOf = Implementation<typeof feedCursorTextSpec>;

const feedCursorReadSpec = spec<(text: string, end: number) => FeedCursorRead>({
  requires: ({ input: [, end] }) => whole(end),
  ensures: {
    readsTheRowItNames: {
      description: 'A cursor of the table up to the feed’s end reads as the row it names',
      condition: ({ input: [text, end], output }) => {
        const id = idSpelled(text);
        return id === undefined || id > end || (output.kind === 'at' && output.id === id);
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
        return id === undefined || id <= end || (output.kind === 'expired' && output.end === end);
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
