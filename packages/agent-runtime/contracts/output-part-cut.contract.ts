/**
 * Where the output of a session kept running is cut into parts (agent-runtime, src/core/output-part.ts, `outputPartCut`), as a kubelet
 * rotates a container's log: what a stream prints is written to one part after another, and only the newest parts are kept, so the disk
 * holds the latest of it within a size. From what the newest part holds (`held`) and the bytes that wait to be written (`length`), the
 * law says how many of them go on that part and whether it is then closed, the next byte opening a new one. A part is closed at a line's
 * end, so the first line kept is a whole one, from `least` bytes on, and by `most` whatever it holds, since a line may have no end.
 * `lineEnd` is how many of the waiting bytes run up to the first line end that brings the part to `least` or more, that end included.
 * Which parts are removed, and the files they are, are the writer's: a test holds them.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** The size of a part, in bytes: closed at the first line end from `least` on, and at `most` where none comes. */
export type OutputPartBounds = { readonly least: number; readonly most: number };

/** What waits to be written: the bytes the part holds, the bytes that wait, and up to where a line's end may close it, null for none. */
export type OutputWaiting = { readonly held: number; readonly length: number; readonly lineEnd: number | null };

/** How many of the waiting bytes go on the part, and whether it is closed after them. */
export type OutputPartCut = { readonly take: number; readonly close: boolean };

/** Whether a line's end can close the part before it is past its most. */
const endsInTime = ({ held, lineEnd }: OutputWaiting, bounds: OutputPartBounds) => lineEnd !== null && held + lineEnd <= bounds.most;

const outputPartCutSpec = spec<(waiting: OutputWaiting, bounds: OutputPartBounds) => OutputPartCut>({
  requires: ({ input: [w, bounds] }) =>
    Number.isSafeInteger(bounds.least) &&
    Number.isSafeInteger(bounds.most) &&
    1 <= bounds.least &&
    bounds.least <= bounds.most &&
    bounds.most <= 2 ** 40 &&
    Number.isSafeInteger(w.held) &&
    0 <= w.held &&
    w.held < bounds.most &&
    Number.isSafeInteger(w.length) &&
    1 <= w.length &&
    w.length <= 2 ** 40 &&
    (w.lineEnd === null ||
      (Number.isSafeInteger(w.lineEnd) && 1 <= w.lineEnd && w.lineEnd <= w.length && w.held + w.lineEnd >= bounds.least)),
  ensures: {
    neverPastTheMost: {
      description: 'A part never holds more than its most',
      condition: ({ input: [w, bounds], output }) => w.held + output.take <= bounds.most,
    },
    everyWriteGetsOn: {
      description: 'A write takes whole bytes, at least one of those that wait and never more than there are',
      condition: ({ input: [w], output }) => Number.isSafeInteger(output.take) && 1 <= output.take && output.take <= w.length,
    },
    closedAtTheLineEnd: {
      description: 'A part is closed at the first line end that brings it to its least, where that is within its most',
      condition: ({ input: [w, bounds], output }) => !endsInTime(w, bounds) || (output.close && output.take === w.lineEnd),
    },
    closedInsideALineOnlyWhenFull: {
      description: 'With no such line end, a part is closed exactly when it is full',
      condition: ({ input: [w, bounds], output }) => endsInTime(w, bounds) || output.close === (w.held + output.take === bounds.most),
    },
    nothingWaitsForAnOpenPart: {
      description: 'A part left open has taken every byte that waited',
      condition: ({ input: [w], output }) => output.close || output.take === w.length,
    },
  },
});

/** `outputPartCut`'s type, which `src/core/output-part.ts` takes. */
export type OutputPartCutOf = Implementation<typeof outputPartCutSpec>;
