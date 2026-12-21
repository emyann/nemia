/**
 * What a session's scope says of its memory, read off its cgroup's files again and again while it runs, and what is kept of those reads
 * (agent-runtime, src/harness/cgroup.ts): `inUseOf`, the memory one read finds in use, and `memoryKept`, the record a run file keeps
 * once a read is folded into the one it kept before.
 *
 * The memory in use is the kubelet's working set: `memory.current` less the `inactive_file` of `memory.stat`, the file cache the kernel
 * reclaims first, as `sliceMemoryOf` (src/service/machine.ts) reads a slice's. The kernel keeps a high-water mark only of
 * `memory.current` (`memory.peak`), cache included, so the most a session held in use (`inUsePeakBytes`) is the largest of the reads its
 * runner took: the detached worker on each beat and at the harness's exit (bin/ae-worker.ts), the attached holder on each write of the
 * run file (src/harness/claude/attached-session.ts). A rise and fall between two reads is missed: the figure is at most what the session
 * held, never above it. Every other field is the latest read's, as the record kept before this figure was carried.
 *
 * The laws speak of bytes and of reads, never of how the files are parsed.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/**
 * What a scope's files say of its memory (`CgroupMemory`): the limit it runs under (`memory.max`), its peak where the kernel keeps one
 * (`memory.peak`, cache included), its OOM kills (`oom_kill`, the machine's included) and how many times its own limit was reached
 * (`oom`), and the most memory it was read to hold in use (`inUsePeakBytes`), absent where no read could tell.
 */
export type ScopeMemory = { limitBytes: number; peakBytes?: number; oomKills: number; oom: number; inUsePeakBytes?: number };

/** A whole number of bytes, none below zero: what a cgroup's files hold. */
const bytes = (n: number) => Number.isSafeInteger(n) && n >= 0;

/** A record a read could have written: each count and size a whole number of bytes or times. */
const wellRead = (m: ScopeMemory) =>
  bytes(m.limitBytes) &&
  (m.peakBytes === undefined || bytes(m.peakBytes)) &&
  bytes(m.oomKills) &&
  bytes(m.oom) &&
  (m.inUsePeakBytes === undefined || bytes(m.inUsePeakBytes));

const inUseSpec = spec<(currentBytes: number, inactiveFileBytes: number) => number>({
  requires: ({ input: [currentBytes, inactiveFileBytes] }) => bytes(currentBytes) && bytes(inactiveFileBytes),
  ensures: {
    cacheIsLeftOut: {
      description: 'The memory in use is what the cgroup charges less its inactive file cache, where the cache is the smaller',
      condition: ({ input: [currentBytes, inactiveFileBytes], output }) =>
        inactiveFileBytes > currentBytes || output === currentBytes - inactiveFileBytes,
    },
    neverBelowNothing: {
      description: 'A cache read larger than the charge, the two files read a moment apart, says nothing in use rather than less',
      condition: ({ input: [currentBytes, inactiveFileBytes], output }) => inactiveFileBytes <= currentBytes || output === 0,
    },
  },
});
/** The function's type, which the code takes: it then imports nothing of tsverify. */
export type InUseOf = Implementation<typeof inUseSpec>;

const memoryKeptSpec = spec<(kept: ScopeMemory | undefined, read: ScopeMemory | undefined) => ScopeMemory | undefined>({
  requires: ({ input: [kept, read] }) => (kept === undefined || wellRead(kept)) && (read === undefined || wellRead(read)),
  ensures: {
    noReadKeepsTheLast: {
      description: 'A read that found nothing (the process gone, the scope emptied) leaves the record kept as it was',
      condition: ({ input: [kept, read], output }) =>
        read !== undefined ||
        (kept === undefined
          ? output === undefined
          : output !== undefined &&
            output.limitBytes === kept.limitBytes &&
            output.peakBytes === kept.peakBytes &&
            output.oomKills === kept.oomKills &&
            output.oom === kept.oom &&
            output.inUsePeakBytes === kept.inUsePeakBytes),
    },
    theReadSaysTheRest: {
      description: "Where a read found the scope, its limit, the kernel's peak and its counts are the record's",
      condition: ({ input: [, read], output }) =>
        read === undefined ||
        (output !== undefined &&
          output.limitBytes === read.limitBytes &&
          output.peakBytes === read.peakBytes &&
          output.oomKills === read.oomKills &&
          output.oom === read.oom),
    },
    inUseNeverFalls: {
      description: 'The most kept in use is never below what the record kept before, nor what this read found',
      condition: ({ input: [kept, read], output }) =>
        read === undefined ||
        output === undefined ||
        ((kept?.inUsePeakBytes === undefined ||
          (output.inUsePeakBytes !== undefined && output.inUsePeakBytes >= kept.inUsePeakBytes)) &&
          (read.inUsePeakBytes === undefined ||
            (output.inUsePeakBytes !== undefined && output.inUsePeakBytes >= read.inUsePeakBytes))),
    },
    inUseWasRead: {
      description: 'The most kept in use is one a read found, the one kept before or this one, never a figure made up',
      condition: ({ input: [kept, read], output }) =>
        read === undefined ||
        output === undefined ||
        output.inUsePeakBytes === undefined ||
        output.inUsePeakBytes === kept?.inUsePeakBytes ||
        output.inUsePeakBytes === read.inUsePeakBytes,
    },
    nothingReadSaysNone: {
      description: 'Where no read told what was in use, the record says none, never 0',
      condition: ({ input: [kept, read], output }) =>
        read === undefined ||
        kept?.inUsePeakBytes !== undefined ||
        read.inUsePeakBytes !== undefined ||
        output?.inUsePeakBytes === undefined,
    },
  },
});
/** The function's type, which the code takes: it then imports nothing of tsverify. */
export type MemoryKept = Implementation<typeof memoryKeptSpec>;
