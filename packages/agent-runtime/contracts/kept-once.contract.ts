/**
 * Whether what a run printed is kept once (agent-runtime, src/harness/detached/kept-once.ts, `keptOnce`): its log alone, with the order its
 * two streams were written there in, each stream then read out of the log and its own file removed. Asked of an order already worked
 * out, by the worker that wrote the files or from the three of them, it is the one judgement before a stream's file is removed.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** Where the worker that writes the files is: `Ended`, it writes no more; `AtWork`; or `Unknown`, no run file says. */
export type OutputWriter = 'Ended' | 'AtWork' | 'Unknown';

/** How many bytes each of a run's streams holds. */
export type StreamSizes = { readonly stdout: number; readonly stderr: number };

/**
 * What is there of a run's output: its writer, whether it is kept in parts (a long-lived run's), how many bytes its log and its streams'
 * own files hold, and how many bytes of the log the order gives each stream; `order` undefined where none makes the log of the two.
 */
export type OutputThere = {
  readonly writer: OutputWriter;
  readonly inParts: boolean;
  readonly log: number;
  readonly own: StreamSizes;
  readonly order: StreamSizes | undefined;
};

/**
 * Why a run's streams stay in files of their own: `NoRunFile`, nothing says its writer has ended; `AtWork`; `InParts`, its log and its
 * streams no longer hold the same bytes; `OtherBytes`, its log is not its two streams and no more.
 */
export type KeptApart = 'NoRunFile' | 'AtWork' | 'InParts' | 'OtherBytes';

/** `Once`, or why not. */
export type KeptOnce = 'Once' | KeptApart;

/** Whether `n` is a file's size: a whole number from 0, and at most a pebibyte, so that a sum of two is exact. */
const isSize = (n: number) => Number.isSafeInteger(n) && n >= 0 && n <= 2 ** 50;

/** Whether the order gives each stream the bytes its own file holds, and the log holds those and no others. */
const isWhole = ({ log, own, order }: OutputThere) =>
  order !== undefined && order.stdout === own.stdout && order.stderr === own.stderr && log === own.stdout + own.stderr;

const keptOnceSpec = spec<(there: OutputThere) => KeptOnce>({
  requires: ({ input: [there] }) =>
    isSize(there.log) &&
    isSize(there.own.stdout) &&
    isSize(there.own.stderr) &&
    (there.order === undefined || (isSize(there.order.stdout) && isSize(there.order.stderr))),
  ensures: {
    noByteLost: {
      description: 'Output is kept once only where the log holds every byte of both streams and no other',
      condition: ({ input: [there], output }) => output !== 'Once' || isWhole(there),
    },
    onlyOnceEnded: {
      description: 'Output is kept once only when its worker has ended: a file still written to is never removed',
      condition: ({ input: [there], output }) => output !== 'Once' || there.writer === 'Ended',
    },
    neverInParts: {
      description: 'Output kept in parts is never kept once',
      condition: ({ input: [there], output }) => output !== 'Once' || !there.inParts,
    },
    everyOtherIsKeptOnce: {
      description: 'The output of every ended run that is whole in its log is kept once',
      condition: ({ input: [there], output }) => there.writer !== 'Ended' || there.inParts || !isWhole(there) || output === 'Once',
    },
    theWriterIsSaidFirst: {
      description: 'A run whose worker has not ended, or is not known to have, is said so whatever its files hold',
      condition: ({ input: [there], output }) =>
        (output === 'AtWork') === (there.writer === 'AtWork') && (output === 'NoRunFile') === (there.writer === 'Unknown'),
    },
    partsAreSaidOfAnEndedRun: {
      description: 'An ended run is said to be in parts exactly when it is',
      condition: ({ input: [there], output }) => (output === 'InParts') === (there.writer === 'Ended' && there.inParts),
    },
  },
});

export type KeptOnceOf = Implementation<typeof keptOnceSpec>;
