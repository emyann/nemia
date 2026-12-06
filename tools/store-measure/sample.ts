/**
 * What the heap measure (`heap.ts`) watches a pass or a read with: `sampled(run)` times it and samples V8's used heap every
 * `SAMPLE_EVERY_MS` while it runs, with how long the event loop was held (`blindMs`) and the kernel's high-water mark of the process.
 *
 * The sample is a timer's: a read that holds the loop in one synchronous stretch cannot be sampled during it, so `heapPeakMb` is a lower
 * bound wherever `blindMs` is large, and `maxRssMb` (`process.resourceUsage().maxRSS`, exact but of the whole process, whatever it held
 * before) says whether the read raised the mark.
 *
 * And what the start and warm measures watch a whole run with: `watchResident` samples the used heap and the current resident memory
 * (`process.memoryUsage.rss()`, not the process's high-water mark) every `RESIDENT_EVERY_MS`, `gapOf` reads how blind such samples were,
 * and `tabled` draws a report's rows beside an earlier report's.
 */
import v8 from 'node:v8';
import { monitorEventLoopDelay } from 'node:perf_hooks';

/** How often the heap is sampled while a pass or a read runs, in ms. */
const SAMPLE_EVERY_MS = 5;

/** What one pass or read cost: its time, the heap before it and at its peak, how blind the sample was, and the process's mark. */
export type Sampled = {
  ms: number;
  beforeMb: number;
  peakMb: number;
  afterMb: number;
  blindMs: number;
  maxRssMb: number;
  raisedMaxRss: boolean;
};

const usedMb = () => v8.getHeapStatistics().used_heap_size / 1e6;
const maxRssMb = () => process.resourceUsage().maxRSS / 1024;

/**
 * `run`, sampled.
 * @param run The pass or read to watch.
 */
export async function sampled(run: () => Promise<unknown>) {
  const beforeMb = usedMb();
  const mark = maxRssMb();
  let peakMb = beforeMb;
  const timer = setInterval(() => {
    peakMb = Math.max(peakMb, usedMb());
  }, SAMPLE_EVERY_MS);
  const delay = monitorEventLoopDelay({ resolution: 10 });
  delay.enable();
  const t0 = performance.now();
  try {
    await run();
  } finally {
    clearInterval(timer);
    delay.disable();
  }
  const ms = performance.now() - t0;
  const afterMb = usedMb();
  return {
    ms,
    beforeMb,
    peakMb: Math.max(peakMb, afterMb),
    afterMb,
    blindMs: delay.max / 1e6,
    maxRssMb: maxRssMb(),
    raisedMaxRss: maxRssMb() > mark,
  } satisfies Sampled;
}

/** How often the start and warm measures sample the heap and the resident memory, in ms. */
export const RESIDENT_EVERY_MS = 50;

/** One sample of a run: when (ms since the sampler started), the used heap and the current resident memory, in MB. */
export type Resident = { t: number; heapMb: number; rssMb: number };

/**
 * Samples the heap and the resident memory every `RESIDENT_EVERY_MS` until the function it returns is called, which takes one more.
 * No collection is forced: what it reads is what the process holds.
 * @param onSample Called with each sample as it is taken.
 */
export function watchResident(onSample: (sample: Resident) => void) {
  const t0 = performance.now();
  const take = () => onSample({ t: performance.now() - t0, heapMb: usedMb(), rssMb: process.memoryUsage.rss() / 1e6 });
  take();
  const timer = setInterval(take, RESIDENT_EVERY_MS);
  return () => {
    clearInterval(timer);
    take();
  };
}

/**
 * How long the samples were blind: the largest gap between two of them, less the interval; a pass that holds the event loop delays the
 * timer, so a peak inside the gap is not seen.
 * @param times When each sample was taken, in ms, in order.
 */
export const gapOf = (times: readonly number[]) => Math.max(0, ...times.slice(1).map((t, i) => t - (times[i] ?? t) - RESIDENT_EVERY_MS));

/**
 * A report's rows as a markdown table, each beside `before`'s where given.
 * @param head The first cell of the header.
 * @param rows Each row's name and how it reads a report.
 * @param report The report now.
 * @param before An earlier report, read from `--compare`.
 */
export function tabled<R>(head: string, rows: readonly [string, (m: R) => string][], report: R, before?: R) {
  const header = before ? `| ${head} | before | now |\n|---|---|---|` : `| ${head} | now |\n|---|---|`;
  return [header, ...rows.map(([name, of]) => `| ${name} | ${before ? `${of(before)} | ` : ''}${of(report)} |`)].join('\n');
}
