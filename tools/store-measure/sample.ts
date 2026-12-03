/**
 * What the heap measure (`heap.ts`) watches a pass or a read with: `sampled(run)` times it and samples V8's used heap every
 * `SAMPLE_EVERY_MS` while it runs, with how long the event loop was held (`blindMs`) and the kernel's high-water mark of the process.
 *
 * The sample is a timer's: a read that holds the loop in one synchronous stretch cannot be sampled during it, so `heapPeakMb` is a lower
 * bound wherever `blindMs` is large, and `maxRssMb` (`process.resourceUsage().maxRSS`, exact but of the whole process, whatever it held
 * before) says whether the read raised the mark.
 */
import v8 from 'node:v8';
import { monitorEventLoopDelay } from 'node:perf_hooks';

/** How often the heap is sampled while a pass or a read runs, in ms. */
export const SAMPLE_EVERY_MS = 5;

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
