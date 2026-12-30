/**
 * The owner's bars for the daemon at 10,000 finished runs, as one table (`BARS`) that both commands judge their figures against
 * (`barsOf`) and print after them (`barsRendered`), so every part that follows is held to the same numbers. A bar is `held`, `missed`,
 * or `unmeasured` where the figure it reads was not taken (a start has no idle window; bar 3 needs a report of the same store with its
 * finished runs removed; a start starts no probe and does no work after it, so bars 8 and 9 are read by a warm measure alone).
 */

/** What a bar says of a report. */
export type BarState = 'held' | 'missed' | 'unmeasured';

/** The figures the bars read, which `start.ts` and `warm.ts` each fill as far as they measured. */
export type Figures = {
  /** The finished runs the measured store holds. */
  finishedRuns: number;
  /** The highest resident memory of the daemon, in MB. */
  residentPeakMb: number | null;
  /** The idle window: its seconds, its processor share of one core, its reads of finished runs, and the seconds that read the store. */
  idle: { seconds: number; cpuShare: number; finishedReads: number; storeReadSeconds: number } | null;
  /** One run moving: the median processor time in ms and the median reads. */
  move: { cpuMs: number; reads: number } | null;
  /** The 95th percentile, in ms, of a queued run to its session started, and of a session's end to the daemon acting on it. */
  probes: { queuedToStartedP95Ms: number | null; endedToActedP95Ms: number | null } | null;
  /** The 95th percentile, in ms, of the runs list's answer. */
  lists: { p95Ms: number | null } | null;
  /** What the start read of finished runs, whole: records, asks, marks and files. */
  startFinishedReads: number | null;
  /** What bar 7 counts apart, by name: settled tasks' journals, status records, keyspace rows read without their value. */
  startApart: { journal: number; status: number; keys: number } | null;
  /** What a finished probe run added (the largest probe): its folder's bytes bar artifacts and inputs, its record's, the folders met. */
  finishedRun: { diskBytes: number; recordBytes: number; names: string[] } | null;
  /** The bytes of the store's write-ahead log, once the daemon's measured work had ended. */
  logBytes: number | null;
};

/** One bar: its number, its words, its limit as the owner says it, and how it reads `figures`, beside `against` where it needs one. */
export type Bar = {
  id: number;
  name: string;
  limit: string;
  judge: (figures: Figures, against?: Figures) => { state: BarState; figure: string };
};

const MB_LIMIT = 1024;
const IDLE_BACKSTOP_S = 30;
const SECOND_MS = 1000;
const KB = 1024;
const RUN_DISK_LIMIT = 16 * KB;
const RUN_RECORD_LIMIT = 32 * KB;
const LOG_HEADER = 32;
const LOG_LIMIT = 8 * KB * KB + LOG_HEADER;

const unmeasured = { state: 'unmeasured', figure: '—' } as const;
const verdict = (held: boolean, figure: string) => ({ state: held ? 'held' : 'missed', figure }) as const;

/** How much `now` is of `was`: 1 where both are zero, infinite where only `was` is. */
const ratioOf = (now: number, was: number) => (was === 0 ? (now === 0 ? 1 : Infinity) : now / was);

/** The bars, in the owner's order. */
export const BARS: readonly Bar[] = [
  {
    id: 1,
    name: 'resident memory, start and warm',
    limit: 'under 1 GB',
    judge: (f) => (f.residentPeakMb === null ? unmeasured : verdict(f.residentPeakMb < MB_LIMIT, `${f.residentPeakMb.toFixed(0)} MB peak`)),
  },
  {
    id: 2,
    name: 'idle reads of the store',
    limit: 'in-flight runs only, nothing else between 30 s backstops',
    judge: (f) =>
      f.idle === null
        ? unmeasured
        : verdict(
            f.idle.finishedReads === 0 && f.idle.storeReadSeconds <= Math.ceil(f.idle.seconds / IDLE_BACKSTOP_S),
            `${f.idle.finishedReads} reads of finished runs, store read in ${f.idle.storeReadSeconds} of ${f.idle.seconds} s`,
          ),
  },
  {
    id: 3,
    name: 'one run moving, against the store without finished runs',
    limit: 'within 10%',
    judge: (f, against) => {
      if (f.move === null || against === undefined || against.move === null || against.finishedRuns !== 0) return unmeasured;
      const ratio = Math.max(ratioOf(f.move.cpuMs, against.move.cpuMs), ratioOf(f.move.reads, against.move.reads));
      return verdict(ratio <= 1.1, `x${ratio.toFixed(2)}`);
    },
  },
  {
    id: 4,
    name: 'processor time of the passes, idle',
    limit: 'under 5% of one core',
    judge: (f) => (f.idle === null ? unmeasured : verdict(f.idle.cpuShare < 0.05, `${(f.idle.cpuShare * 100).toFixed(1)}%`)),
  },
  {
    id: 5,
    name: 'queued to started, and ended to acted on, p95',
    limit: 'each within 1 s',
    judge: (f) => {
      const p = f.probes;
      if (p === null || p.queuedToStartedP95Ms === null || p.endedToActedP95Ms === null) return unmeasured;
      return verdict(
        p.queuedToStartedP95Ms <= SECOND_MS && p.endedToActedP95Ms <= SECOND_MS,
        `${p.queuedToStartedP95Ms.toFixed(0)} ms, ${p.endedToActedP95Ms.toFixed(0)} ms`,
      );
    },
  },
  {
    id: 6,
    name: "the runs list's answer, p95",
    limit: 'under 100 ms',
    judge: (f) =>
      f.lists === null || f.lists.p95Ms === null ? unmeasured : verdict(f.lists.p95Ms < 100, `${f.lists.p95Ms.toFixed(0)} ms`),
  },
  {
    id: 7,
    name: 'what a start reads of finished runs',
    limit: 'none',
    judge: (f) =>
      f.startFinishedReads === null
        ? unmeasured
        : verdict(
            f.startFinishedReads === 0,
            `${f.startFinishedReads} reads${
              f.startApart === null
                ? ''
                : `; apart: ${f.startApart.journal} journal, ${f.startApart.status} status, ${f.startApart.keys} key rows`
            }`,
          ),
  },
  {
    id: 8,
    name: 'what a finished run adds, on disk and in its record',
    limit: 'under runs/<id>/ apart from artifacts and inputs, at most 16 KB; its record at most 32 KB',
    judge: (f) => {
      const r = f.finishedRun;
      if (r === null) return unmeasured;
      const disk = `${(r.diskBytes / KB).toFixed(1)} KB (${r.names.length === 0 ? 'nothing' : r.names.join(', ')})`;
      return verdict(
        r.diskBytes <= RUN_DISK_LIMIT && r.recordBytes <= RUN_RECORD_LIMIT,
        `${disk}; record ${(r.recordBytes / KB).toFixed(1)} KB`,
      );
    },
  },
  {
    id: 9,
    name: "the store's write-ahead log at rest",
    limit: 'at most 8 MiB and its header',
    judge: (f) => (f.logBytes === null ? unmeasured : verdict(f.logBytes <= LOG_LIMIT, `${(f.logBytes / KB / KB).toFixed(1)} MiB`)),
  },
];

/** One bar's verdict on a report. */
export type BarRow = { id: number; name: string; limit: string; state: BarState; figure: string };

/**
 * Each bar judged on `figures`.
 * @param figures What the command measured.
 * @param against Figures of the same store with its finished runs removed, which bar 3 needs.
 */
export function barsOf(figures: Figures, against?: Figures) {
  return BARS.map((bar) => ({ id: bar.id, name: bar.name, limit: bar.limit, ...bar.judge(figures, against) }) satisfies BarRow);
}

/**
 * The bars as a table a person reads.
 * @param rows What `barsOf` answered.
 */
export function barsRendered(rows: readonly BarRow[]) {
  return [
    '| bar | limit | figure | verdict |',
    '|---|---|---|---|',
    ...rows.map((r) => `| ${r.id}. ${r.name} | ${r.limit} | ${r.figure} | ${r.state} |`),
  ].join('\n');
}
