/**
 * The parts the output of a session kept running is written in, as a kubelet rotates a container's log: where one is closed and the next
 * opened, and the shipped sizes. Which parts are kept on disk, and the files they are, are the writer's
 * (`harness/detached/kept-output.ts`). Pure, and plain: the detached worker imports it.
 */
import type { OutputPartBounds, OutputPartCutOf } from '../../contracts/output-part-cut.contract.ts';

export type { OutputPartBounds } from '../../contracts/output-part-cut.contract.ts';

/** The bounds of a bounded run's output: of a part of each of its streams, and of a part of its log, which holds both. */
export type OutputBounds = { readonly stream: OutputPartBounds; readonly log: OutputPartBounds };

const KIB = 1024;
const MIB = 1024 * KIB;

/**
 * The shipped bounds, near a kubelet's default size of a container's log file, 10Mi: with two parts kept, a stream keeps its last 4 to
 * 10 MiB. The log's are small, since it repeats the streams and only its end is read.
 */
export const OUTPUT_BOUNDS: OutputBounds = {
  stream: { least: 4 * MIB, most: 5 * MIB },
  log: { least: 64 * KIB, most: 128 * KIB },
};

/** The byte that ends a line. */
const LINE_END = 0x0a;

/**
 * How many of the waiting bytes go on the part, and whether it is closed after them: at a line's end from its least on, at its most where
 * none comes.
 * @param waiting What the part holds, how many bytes wait, and up to where a line's end may close it (`lineEndIn`).
 * @param bounds The size of a part.
 */
export const outputPartCut: OutputPartCutOf = (waiting, bounds) => {
  const { held, length, lineEnd } = waiting;
  const room = bounds.most - held;
  if (lineEnd !== null && lineEnd <= room) return { take: lineEnd, close: true };
  return length < room ? { take: length, close: false } : { take: room, close: true };
};

/**
 * How many bytes of `waiting` run up to the first line end that brings a part to its least, that end included; null where none does.
 * @param waiting The bytes that wait to be written.
 * @param held How many bytes the part holds.
 * @param least The size a part is closed at a line's end from.
 */
export const lineEndIn = (waiting: Uint8Array, held: number, least: number) => {
  const end = waiting.indexOf(LINE_END, Math.max(0, least - held - 1));
  return end === -1 ? null : end + 1;
};
