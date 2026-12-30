/**
 * What a detached run printed, kept once: its log, which holds both of its streams, and beside it a small file, `<run>.order`, that says
 * which bytes of the log each stream wrote, as lengths in turn. Each stream is then read out of the log (`keptRead`, `kept-output.ts`), and
 * the file it had of its own is removed. The order is known by the worker as it writes (`turnsCounted`), or worked out afterwards from the
 * three files (`orderIn`).
 *
 * A stream's file goes only where `keptOnce` says so (`contracts/kept-once.contract.ts`), and only once the order is in place, on disk and
 * under its name: at every moment, a kill included, a stream is found in its own file or in the log. A run left between the two is finished
 * by the next call. The log is never written here, and one with an order is never rewritten (`replaceCapture`, `said.ts`).
 *
 * Plain, with no Effect, as the worker that imports it is.
 */
import fs from 'node:fs';
import { isDeepStrictEqual } from 'node:util';
import type { KeptApart, KeptOnceOf, OutputWriter, StreamSizes } from '../../../contracts/kept-once.contract.ts';
import { countRead } from '../../core/engine/tally.ts';
import { replaceFile } from '../../core/replace.ts';

export type { KeptApart, OutputWriter } from '../../../contracts/kept-once.contract.ts';

/** One of a run's two streams. */
export type StreamName = keyof StreamSizes;

/** The files of a run's output, by what each holds: its log, each stream's own file, and the order of the streams in the log. */
export type OutputFiles = { readonly log: string; readonly order: string } & Readonly<Record<StreamName, string>>;

/** How many bytes of the log each stream wrote in turn: stdout first, 0 where stderr began, then the two alternating. */
type Turns = readonly number[];

/** Where a piece of a stream is: its position in the stream, its position in the log, and its length. */
type Piece = { readonly at: number; readonly from: number; readonly length: number };

/** The streams, by whether a turn's number is even or odd. */
const STREAMS = ['stdout', 'stderr'] as const;

/** The most ways to share the log's bytes so far between its streams that `orderIn` holds at once: past it, it gives up. */
const MOST_SPLITS = 4_096;

/**
 * Whether a run's output is kept once, or why its streams stay in files of their own.
 * @param there The run's writer, how its output is kept, the sizes of its files, and what the order gives each stream.
 */
export const keptOnce: KeptOnceOf = ({ writer, inParts, log, own, order }) => {
  if (writer === 'AtWork') return 'AtWork';
  if (writer === 'Unknown') return 'NoRunFile';
  if (inParts) return 'InParts';
  const isWhole = order !== undefined && order.stdout === own.stdout && order.stderr === own.stderr && log === own.stdout + own.stderr;
  return isWhole ? 'Once' : 'OtherBytes';
};

/**
 * The files of the output of the run whose files begin `base`.
 * @param base The path of the run's files less their end.
 */
export const outputFilesAt = (base: string) =>
  ({ log: `${base}.log`, stdout: `${base}.stdout`, stderr: `${base}.stderr`, order: `${base}.order` }) satisfies OutputFiles;

/**
 * Where each piece of `stream` is in a log written in `turns`, in order.
 * @param turns The log's turns.
 * @param stream The stream whose pieces are asked.
 */
export const piecesOf = (turns: Turns, stream: StreamName) => {
  const pieces: Piece[] = [];
  let [at, from] = [0, 0];
  for (const [i, length] of turns.entries()) {
    if (STREAMS[i % 2] === stream && length > 0) {
      pieces.push({ at, from, length });
      at += length;
    }
    from += length;
  }
  return pieces;
};

/** How many bytes `turns` gives each stream. */
const sizesIn = (turns: Turns) => {
  const sizes = { stdout: 0, stderr: 0 };
  for (const [i, length] of turns.entries()) sizes[i % 2 === 0 ? 'stdout' : 'stderr'] += length;
  return sizes satisfies StreamSizes;
};

/** The whole of `stream` out of `log`, written in `turns`. */
const streamOutOf = (log: Buffer, turns: Turns, stream: StreamName) =>
  Buffer.concat(piecesOf(turns, stream).map(({ from, length }) => log.subarray(from, from + length)));

/** What an order's file holds of `turns`. */
const orderText = (turns: Turns) => `${turns.join(' ')}\n`;

/** The turns an order's `text` holds, or undefined where it is none: whole lengths from 0, a space between two. */
const turnsIn = (text: string) => (/^\d+( \d+)*\n$/.test(text) ? text.trimEnd().split(' ').map(Number) : undefined);

/** The bytes of `file`, their count added to the tally, or undefined where there is no such file. */
const bytesIn = (file: string) => {
  try {
    const bytes = fs.readFileSync(file);
    countRead(bytes.length);
    return bytes;
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === 'ENOENT') return undefined;
    throw e;
  }
};

/**
 * The turns a log of `size` bytes was written in, as the order's `file` says them; undefined where there is no such file, or its turns do
 * not add up to the log: an order is never read against bytes it was not made of.
 * @param file The order's file.
 * @param size How many bytes the log holds.
 */
export const turnsAt = (file: string, size: number) => {
  const turns = turnsIn(bytesIn(file)?.toString('utf8') ?? '');
  return turns?.reduce((sum, n) => sum + n, 0) === size ? turns : undefined;
};

/** The turns of a log as they are written: `add` counts bytes a stream wrote, and `turns` is what was counted so far. */
export const turnsCounted = () => {
  const turns = [0];
  return {
    turns: turns as Turns,
    add: (stream: StreamName, bytes: number) => {
      if (bytes === 0) return;
      const last = turns.length - 1;
      if (STREAMS[last % 2] === stream) turns[last] = (turns[last] ?? 0) + bytes;
      else turns.push(bytes);
    },
  };
};

/** A turn of a way to share the log: where in the log it began, and the turn before it. */
type TurnFrom = { readonly start: number; readonly before: TurnFrom | undefined };

/** A way to share the log's bytes so far: how many are stdout's, whose the last one is (0 stdout, 1 stderr), and its turns, counted. */
type Split = { readonly used: number; readonly last: 0 | 1 | undefined; readonly count: number; readonly turn: TurnFrom | undefined };

/** The turns of the way `split` shares a log of `size` bytes. */
const turnsOf = (split: Split, size: number) => {
  const turns: number[] = [];
  let end = size;
  for (let turn = split.turn; turn !== undefined; turn = turn.before) {
    turns.unshift(end - turn.start);
    end = turn.start;
  }
  const isStderrFirst = split.last !== undefined && (split.last + split.count) % 2 === 0;
  return isStderrFirst ? [0, ...turns] : turns;
};

/** `split` with the byte at `at` given to the stream `to`. */
const taken = (split: Split, to: 0 | 1, at: number) =>
  ({
    used: split.used + (to === 0 ? 1 : 0),
    last: to,
    ...(split.last === to ? { count: split.count, turn: split.turn } : { count: split.count + 1, turn: { start: at, before: split.turn } }),
  }) satisfies Split;

/** The three files an order is worked out from: the log, and what each stream wrote, by whose a byte is (0 stdout, 1 stderr). */
type Mixed = { readonly log: Buffer; readonly own: readonly [Buffer, Buffer] };

/** How many bytes of the log from `at` on can only go on the turn `split` is in: its stream's next, and not the other's. */
const runOf = ({ log, own }: Mixed, split: Split, at: number) => {
  const { last } = split;
  if (last === undefined) return 0;
  const ownAt = last === 0 ? split.used : at - split.used;
  const other = own[last === 0 ? 1 : 0][at - ownAt];
  let run = 0;
  while (at + run < log.length && log[at + run] === own[last][ownAt + run] && log[at + run] !== other) run++;
  return run;
};

/** `split` with the next `run` bytes given to the turn it is in. */
const runTaken = (split: Split, run: number) => ({ ...split, used: split.used + (split.last === 0 ? run : 0) }) satisfies Split;

/** Every way to share the log up to and with the byte at `at`, from the ways up to it: of two that come to the same, the fewer turns. */
const splitsAfter = ({ log, own }: Mixed, splits: readonly Split[], at: number) => {
  const held = new Map<number, Split>();
  for (const split of splits)
    for (const to of [0, 1] as const) {
      if (log[at] !== own[to][to === 0 ? split.used : at - split.used]) continue;
      const now = taken(split, to, at);
      const key = now.used * 2 + to;
      const known = held.get(key);
      if (known === undefined || now.count < known.count) held.set(key, now);
    }
  return [...held.values()];
};

/** The way of `splits` with the fewest turns; undefined of none. */
const fewest = ([first, ...rest]: readonly Split[]) =>
  first && rest.reduce((best, split) => (split.count < best.count ? split : best), first);

/**
 * The turns in which `stdout` and `stderr` were written into `log`, worked out from the three; undefined where the log is not the two of
 * them mixed and no more, or where more than `MOST_SPLITS` ways to share it stand at once. Each byte of the log goes to a stream whose
 * next byte it is; where it may be either's, both ways are held until a later byte tells, and of two that come to the same the one with
 * the fewer turns stays. Read back by the answer, each stream is what it was, byte for byte, whichever way was taken.
 * @param log The bytes of the log.
 * @param stdout The bytes of the run's stdout.
 * @param stderr The bytes of the run's stderr.
 */
export const orderIn = (log: Buffer, stdout: Buffer, stderr: Buffer) => {
  if (log.length !== stdout.length + stderr.length) return undefined;
  if (stderr.length === 0) return log.equals(stdout) ? [log.length] : undefined;
  const mixed: Mixed = { log, own: [stdout, stderr] };
  let splits: readonly Split[] = [{ used: 0, last: undefined, count: 0, turn: undefined }];
  for (let at = 0; at < log.length;) {
    const run = splits.length === 1 && splits[0] ? runOf(mixed, splits[0], at) : 0;
    splits = run > 0 ? splits.map((split) => runTaken(split, run)) : splitsAfter(mixed, splits, at);
    if (splits.length === 0 || splits.length > MOST_SPLITS) return undefined;
    at += Math.max(run, 1);
  }
  const best = fewest(splits);
  return best && turnsOf(best, log.length);
};

/** What a file is known by: its size and modification time; undefined where it is not there. */
const statOf = (file: string) => {
  const stat = fs.statSync(file, { throwIfNoEntry: false });
  return stat && { size: stat.size, mtimeMs: stat.mtimeMs };
};

/** The files a stream's bytes are in while its output is not kept once: the log, and each stream's own. */
const writtenAt = ({ log, stdout, stderr }: OutputFiles) => ({ log: statOf(log), stdout: statOf(stdout), stderr: statOf(stderr) });

/**
 * Writes the order of `files`, `turns`, then removes each stream's own file, in that order, and answers whether it did: false, with
 * nothing written, where a file has changed since it was `seen`.
 */
const placed = (files: OutputFiles, turns: Turns, seen: ReturnType<typeof writtenAt>) => {
  const isStill = () => isDeepStrictEqual(writtenAt(files), seen);
  if (!replaceFile(files.order, orderText(turns), { fsync: true, still: isStill })) return false;
  for (const stream of STREAMS) fs.rmSync(files[stream], { force: true });
  return true;
};

/**
 * Keeps once the output its own worker has just written and closed, told by the turns it counted and the files' sizes: it reads none back,
 * since it may sit under its run's memory limit. Where the sizes say otherwise (a write that failed, a log that held words before), the
 * files stay. Answers whether it is kept once.
 * @param files The run's output files.
 * @param turns The turns the worker counted as it wrote (`turnsCounted`).
 */
export const keepCounted = (files: OutputFiles, turns: Turns) => {
  const seen = writtenAt(files);
  const { log, stdout, stderr } = seen;
  if (!log || !stdout || !stderr) return false;
  const own = { stdout: stdout.size, stderr: stderr.size };
  const word = keptOnce({ writer: 'Ended', inParts: false, log: log.size, own, order: sizesIn(turns) });
  return word === 'Once' && placed(files, turns, seen);
};

/** What `keepOnce` is told of the run: where its worker is, and whether its output is kept in parts. */
type OnceOf = { readonly writer: OutputWriter; readonly inParts: boolean };

/** The files as a cut not made would leave them (`dry`), in place of what they hold: nothing is written. */
type OnceDry = { readonly dry?: Partial<Record<'log' | StreamName, Buffer>> };

/**
 * What `keepOnce` did, or would: `Once`, with the bytes of the order; why not (`KeptApart`); or `Changed`, a file moved while it was read.
 */
type OnceSaid = { readonly word: 'Once'; readonly orderBytes: number } | { readonly word: KeptApart | 'Changed' };

/** Whether `turns` read back out of `log` is what each stream's own file still there holds. */
const isOrderOf = (turns: Turns, log: Buffer, own: Readonly<Record<StreamName, Buffer | undefined>>) =>
  STREAMS.every((stream) => own[stream]?.equals(streamOutOf(log, turns, stream)) ?? true);

/** The turns of what is there: the order's where it is of these files, else worked out from the three. */
const turnsThere = (files: OutputFiles, dry: OnceDry['dry']) => {
  const log = dry?.log ?? bytesIn(files.log);
  if (log === undefined) return undefined;
  const own = { stdout: dry?.stdout ?? bytesIn(files.stdout), stderr: dry?.stderr ?? bytesIn(files.stderr) };
  const kept = turnsAt(files.order, log.length);
  if (kept !== undefined && isOrderOf(kept, log, own)) return kept;
  return own.stdout && own.stderr && orderIn(log, own.stdout, own.stderr);
};

/** The bytes the log and each stream's own file hold, a stream undefined where it has none. */
type SizesThere = { readonly log: number } & Readonly<Record<StreamName, number | undefined>>;

/** The sizes of the files `seen`, each one `dry` names the size of what it says instead. */
const sizesThere = (seen: ReturnType<typeof writtenAt>, dry: OnceDry['dry']) => {
  const size = (end: 'log' | StreamName) => dry?.[end]?.length ?? seen[end]?.size;
  return { log: size('log') ?? 0, stdout: size('stdout'), stderr: size('stderr') } satisfies SizesThere;
};

/** Whether the files of a run are worth opening: its worker has ended, it is not in parts, and the sizes do not say the log is another. */
const mayBeOnce = ({ writer, inParts }: OnceOf, { log, stdout, stderr }: SizesThere) =>
  writer === 'Ended' && !inParts && (stdout === undefined || stderr === undefined || log === stdout + stderr);

/** `keptOnce` asked of a run whose files have `sizes`, a stream with no file of its own the size `turns` gives it. */
const wordOf = (run: OnceOf, sizes: SizesThere, turns: Turns | undefined) => {
  const order = turns && sizesIn(turns);
  const own = { stdout: sizes.stdout ?? order?.stdout ?? 0, stderr: sizes.stderr ?? order?.stderr ?? 0 };
  return keptOnce({ ...run, log: sizes.log, own, order });
};

/**
 * Keeps the output of a run once, where `keptOnce` says so of its files, read here one run at a time: the order is written, then the
 * streams' files are removed. A run a kill left with its order and a stream's file has the rest removed, once the order is checked against
 * what is there. Undefined where there is nothing to do: no stream has a file of its own, or there is no log. Files whose sizes already
 * say that the log is not the two streams are not opened. Throws where a file cannot be read or written, the streams' files left.
 * @param files The run's output files.
 * @param run Where the run's worker is, and whether its output is kept in parts.
 * @param options With `dry`, nothing is written, and each file it names is taken to hold what it says.
 */
export const keepOnce = (files: OutputFiles, run: OnceOf, { dry }: OnceDry = {}) => {
  const seen = writtenAt(files);
  if (!seen.log || (!seen.stdout && !seen.stderr)) return undefined;
  const sizes = sizesThere(seen, dry);
  const turns = mayBeOnce(run, sizes) ? turnsThere(files, dry) : undefined;
  const word = wordOf(run, sizes, turns);
  if (word !== 'Once') return { word } satisfies OnceSaid as OnceSaid;
  if (turns === undefined || (!dry && !placed(files, turns, seen))) return { word: 'Changed' } satisfies OnceSaid as OnceSaid;
  return { word, orderBytes: orderText(turns).length } satisfies OnceSaid as OnceSaid;
};
