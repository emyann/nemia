/**
 * The files a detached run's output is kept in, written by its worker (`bin/ae-worker.ts`) and read by its runner. A run's log and each of
 * its streams is one file, `<run>.log` or `<run>.stdout`, kept whole; a long-lived run's (`RunFile.keep`) is written in parts, closed
 * where `outputPartCut` says, of which the newest two are kept: the first has that name, and each later one ends with the position of its
 * first byte (`<run>.stdout.4194310`), a byte's position being its place in all the run ever printed there. So a reader needs no index,
 * and a worker that dies between opening a part and removing an old one leaves one part more, which the next cut removes.
 *
 * A stream of a run that has ended has no file of its own: it is read out of the log, by the order of the two there (`kept-once.ts`).
 *
 * Plain, with no Effect, as the worker is.
 */
import fs from 'node:fs';
import path from 'node:path';
import { countRead } from '../../core/engine/tally.ts';
import { outputKept } from '../../core/output-page.ts';
import { lineEndIn, outputPartCut, type OutputPartBounds } from '../../core/output-part.ts';
import { piecesOf, turnsAt, type StreamName } from './kept-once.ts';

/** How many parts of an output are kept: the one being written, and the one before it. */
const PARTS_KEPT = 2;

/**
 * A file of a run's output, a part and the order of its streams included: the run's name, which holds no dot, then which output it is of.
 */
const OUTPUT_FILE = /^([^.]*)\.(?:(?:log|stdout|stderr)(?:\.[1-9][0-9]*)?|order)$/;

/** What ends a later part's name: a position above 0. */
const POSITION = /^[1-9][0-9]*$/;

/** Where a stream is once its output is kept once: the run's log, the order of the streams in it, and which of the two it is. */
type InLog = { readonly log: string; readonly order: string; readonly stream: StreamName };

/**
 * Where an output is kept: its file, or its first part's where it is `bounded`, written in parts; and, of a stream, where it is once that
 * file has gone.
 */
export type KeptAt = { readonly file: string; readonly bounded: boolean; readonly inLog?: InLog };

/** A part of an output: its file, and the position of its first byte. */
export type OutputPart = { readonly file: string; readonly at: number };

/** A part open to be read, and how many bytes it held then. */
type OpenPart = { readonly fd: number; readonly at: number; readonly size: number };

/** Whether `error` says that a file, or its folder, is not there. */
const isGone = (error: unknown) => (error as NodeJS.ErrnoException).code === 'ENOENT';

/** The names in the folder `dir`, none where there is no such folder. */
const namesIn = (dir: string) => {
  try {
    return fs.readdirSync(dir);
  } catch (e) {
    if (isGone(e)) return [];
    throw e;
  }
};

/**
 * Whether a file is one a run's output is kept in, a part included.
 * @param file The file's path, or its name.
 */
export const isOutputFile = (file: string) => OUTPUT_FILE.test(path.basename(file));

/**
 * The parts on disk of a bounded output, the oldest first.
 * @param file The first part's path, whether or not that part is still kept.
 */
export const partsListed = (file: string) => {
  const first = path.basename(file);
  return namesIn(path.dirname(file))
    .flatMap((name) => {
      if (name === first) return [{ file, at: 0 }];
      const end = name.startsWith(`${first}.`) ? name.slice(first.length + 1) : '';
      return POSITION.test(end) ? [{ file: `${file}.${end}`, at: Number(end) }] : [];
    })
    .sort((a, b) => a.at - b.at) satisfies OutputPart[];
};

/**
 * The writer of a bounded output, going on from its newest part. Each write is on disk when it returns, so a part is whole before the next
 * is opened, and a slow disk holds the harness back rather than filling the worker's memory. A write that fails is dropped, what is left
 * of it with it, and a position counts only the bytes written: it must not crash the one process that says how the run ended.
 * @param file The first part's path.
 * @param bounds The size of a part.
 */
export const keptWriter = (file: string, bounds: OutputPartBounds) => {
  let next = partsListed(file).at(-1)?.at ?? 0;
  let part: { fd: number; held: number } | undefined;
  let ended = false;
  const opened = () => {
    const fd = fs.openSync(next === 0 ? file : `${file}.${next}`, 'a');
    part = { fd, held: fs.fstatSync(fd).size };
    for (const old of partsListed(file).slice(0, -PARTS_KEPT)) fs.rmSync(old.file, { force: true });
    return part;
  };
  const closed = () => {
    if (part === undefined) return;
    const { fd, held } = part;
    part = undefined;
    next += held;
    fs.closeSync(fd);
  };
  const openPart = () => {
    if (part !== undefined && part.held >= bounds.most) closed();
    return part ?? opened();
  };
  const put = (bytes: Uint8Array) => {
    for (let rest = bytes; rest.length > 0;) {
      const to = openPart();
      const { take, close } = outputPartCut(
        { held: to.held, length: rest.length, lineEnd: lineEndIn(rest, to.held, bounds.least) },
        bounds,
      );
      for (let done = 0; done < take;) {
        const wrote = fs.writeSync(to.fd, rest, done, take - done);
        done += wrote;
        to.held += wrote;
      }
      if (close) closed();
      rest = rest.subarray(take);
    }
  };
  const dropping = (write: () => void) => {
    try {
      write();
    } catch {}
  };
  dropping(openPart);
  return {
    write: (chunk: Uint8Array | string) => {
      if (!ended) dropping(() => put(typeof chunk === 'string' ? Buffer.from(chunk) : chunk));
    },
    end: (done: () => void) => {
      ended = true;
      dropping(closed);
      done();
    },
  };
};

/**
 * `parts` opened to be read, the newest first, up to one removed since they were listed: what is open has no hole in it, and none is open
 * where the newest itself has gone.
 * @param parts The parts, the oldest first (`partsListed`).
 */
export const partsOpened = (parts: readonly OutputPart[]) => {
  const open: OpenPart[] = [];
  try {
    for (const { file, at } of [...parts].reverse()) {
      const fd = fs.openSync(file, 'r');
      open.unshift({ fd, at, size: 0 });
      open[0] = { fd, at, size: fs.fstatSync(fd).size };
    }
  } catch (e) {
    if (isGone(e)) return open;
    partsClosed(open);
    throw e;
  }
  return open;
};

/** Closes every part of `open`. */
const partsClosed = (open: readonly OpenPart[]) => {
  for (const { fd } of open) fs.closeSync(fd);
};

/** The `length` bytes from the position `at` of the output whose parts are `open`, their count added to the tally. */
const bytesAt = (open: readonly OpenPart[], at: number, length: number) => {
  const bytes = Buffer.alloc(length);
  let read = 0;
  for (const part of open) {
    const from = at + read - part.at;
    if (from >= 0 && from < part.size) read += fs.readSync(part.fd, bytes, read, Math.min(length - read, part.size - from), from);
  }
  countRead(read);
  return bytes.subarray(0, read);
};

/** What a read of an output is given: the positions of the first byte kept and of the end, and what reads bytes between them. */
type KeptReader<A> = (held: { first: number; size: number }, bytes: (at: number, length: number) => Uint8Array) => A;

/** What `read` answers of a stream read out of its run's log, `undefined` where there is no log, or no order that fits it. */
const readInLog = <A>({ log, order, stream }: InLog, read: KeptReader<A>) => {
  const open = partsOpened([{ file: log, at: 0 }]);
  try {
    const [whole] = open;
    const turns = whole && turnsAt(order, whole.size);
    if (whole === undefined || turns === undefined) return undefined;
    const pieces = piecesOf(turns, stream);
    const size = pieces.reduce((sum, piece) => sum + piece.length, 0);
    return read({ first: 0, size }, (at, length) => {
      const end = Math.min(size, at + length);
      const bytes = Buffer.alloc(Math.max(0, end - at));
      let done = 0;
      for (const piece of pieces) {
        const skip = at + done - piece.at;
        if (skip < 0 || skip >= piece.length || at + done >= end) continue;
        done += fs.readSync(whole.fd, bytes, done, Math.min(end - at - done, piece.length - skip), piece.from + skip);
      }
      countRead(done);
      return bytes.subarray(0, done);
    });
  } finally {
    partsClosed(open);
  }
};

/**
 * What `read` answers of the output kept at `kept`, `undefined` where there is none: it is given the position of the first byte kept and of
 * the end, and what reads `length` bytes from a position between them. The parts are listed again where the newest was removed between the
 * listing and its opening. A stream with no file of its own is looked for in its run's log after, never before: the order is in place
 * before the file goes, so a read finds one of the two.
 * @param kept Where the output is kept.
 * @param read What to read of it.
 */
export const keptRead = <A>(kept: KeptAt, read: KeptReader<A>) => {
  const { file, bounded, inLog } = kept;
  for (;;) {
    const parts = bounded ? partsListed(file) : [{ file, at: 0 }];
    const open = partsOpened(parts);
    const [first, last] = [open.at(0), open.at(-1)];
    if (first === undefined || last === undefined) {
      if (bounded && parts.length > 0) continue;
      return inLog && readInLog(inLog, read);
    }
    try {
      return read({ first: first.at, size: last.at + last.size }, (at, length) => bytesAt(open, at, length));
    } finally {
      partsClosed(open);
    }
  }
};

/**
 * What an output holds, or its last `lastBytes` bytes, as text; `undefined` when there is none. A cut that falls inside a character starts
 * after it: the bytes that continue a character cut in two are left off.
 * @param kept Where the output is kept.
 * @param lastBytes The most bytes read, back from the end; absent for all that is kept.
 */
export const streamIn = (kept: KeptAt, lastBytes?: number) =>
  keptRead(kept, ({ first, size }, bytes) => {
    const from = lastBytes === undefined ? first : Math.max(first, size - lastBytes);
    const read = bytes(from, size - from);
    const whole = from === 0 ? 0 : read.findIndex((byte) => (byte & 0xc0) !== 0x80);
    return new TextDecoder('utf-8', { ignoreBOM: true }).decode(read.subarray(whole === -1 ? read.length : whole));
  });

/**
 * Removes what a bounded run is started over: every output file under its own name, and those of the task's attempts that no longer keep
 * theirs (`outputKept`), off one listing, so what a crash left at one start is removed at the next. No other file of theirs goes.
 * @param dir The folder the harness's runs are kept in.
 * @param run The run's name as its files have it, with no end.
 * @param attempt The number of the attempt the run is of, which its name ends with; undefined for a run that is no task's.
 */
export const outputCleared = (dir: string, run: string, attempt: number | undefined) => {
  const task = attempt === undefined ? undefined : run.slice(0, -String(attempt).length);
  const isOld = (of: string) => {
    if (attempt === undefined || task === undefined || !of.startsWith(task)) return false;
    const n = of.slice(task.length);
    return POSITION.test(n) && !outputKept(Number(n), attempt);
  };
  for (const name of namesIn(dir)) {
    const of = OUTPUT_FILE.exec(name)?.[1];
    if (of !== undefined && (of === run || isOld(of))) fs.rmSync(path.join(dir, name), { force: true });
  }
};
