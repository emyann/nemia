/**
 * The bound on the files store's feed (agent-runtime, src/core/engine/feed-bound.ts, `feedBound`): when the head is due to be rotated
 * into the sealed file, and from which cursor a rotation keeps the history. Each file of the feed holds about `fileBytes` of lines at
 * most: the head is rotated once it holds that much, and a rotation keeps only the lines that end within `fileBytes` of the feed's end,
 * so the feed on disk, and every read of it whole, stays near twice `fileBytes` however long the store has run. A cursor before the
 * floor has expired: a read from it is told so (`expired`), and never handed a line as though nothing was missing. The laws speak of
 * the cursors, never of the files' bytes, which a forgotten run of lines and each record's wrapping make differ from them.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/**
 * Where the feed stands, in cursors: `end`, just past its last complete line; `sealedTo`, where the sealed file ends and the head
 * begins; `floor`, the first cursor the sealed file still keeps a line after (0 for a feed that never dropped one).
 */
export type FeedSpan = { end: number; sealedTo: number; floor: number };

/** What a rotation of the feed owes: whether one is due on its size alone (`due`), and the floor it keeps from (`floor`). */
export type FeedBoundAnswer = { due: boolean; floor: number };

/** Whether `n` is a cursor or a count of bytes: a whole number, at least 0, that a double holds exactly. */
const whole = (n: number) => Number.isInteger(n) && n >= 0 && n <= Number.MAX_SAFE_INTEGER;

/** The bytes of lines the head holds: from where the sealed file ends to the feed's end. */
const headBytes = (span: FeedSpan) => span.end - span.sealedTo;

const feedBoundSpec = spec<(span: FeedSpan, fileBytes: number) => FeedBoundAnswer>({
  requires: ({ input: [span, fileBytes] }) =>
    whole(span.end) &&
    whole(span.sealedTo) &&
    whole(span.floor) &&
    whole(fileBytes) &&
    fileBytes > 0 &&
    span.floor <= span.sealedTo &&
    span.sealedTo <= span.end,
  ensures: {
    dueOnceTheHeadIsFull: {
      description: 'A head that holds a file’s worth of lines or more is due to be rotated',
      condition: ({ input: [span, fileBytes], output }) => (headBytes(span) >= fileBytes ? output.due : true),
    },
    notDueUnderTheBound: {
      description: 'A head under a file’s worth of lines is not due on its size: only a forget rotates it then',
      condition: ({ input: [span, fileBytes], output }) => (headBytes(span) < fileBytes ? !output.due : true),
    },
    expiredStaysExpired: {
      description: 'The floor never moves back: a cursor once expired is never read from again as though nothing was lost',
      condition: ({ input: [span], output }) => output.floor >= span.floor,
    },
    neverPastTheEnd: {
      description: 'The floor never passes the feed’s end: no rotation expires a cursor a read has not yet handed out',
      condition: ({ input: [span], output }) => output.floor <= span.end,
    },
    keepsAtMostAFile: {
      description: 'A rotation keeps at most a file’s worth of history: the lines ending more than fileBytes before the end go',
      condition: ({ input: [span, fileBytes], output }) => span.end - output.floor <= fileBytes,
    },
    keepsAllTheBoundAllows: {
      description: 'A rotation drops no line within a file’s worth of the end, nor any line the last floor still kept',
      condition: ({ input: [span, fileBytes], output }) =>
        output.floor <= span.floor || span.end - output.floor >= fileBytes,
    },
  },
});
/** The function's type, which the code takes: it then imports nothing of tsverify. */
export type FeedBound = Implementation<typeof feedBoundSpec>;
