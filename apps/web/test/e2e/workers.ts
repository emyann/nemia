/**
 * How a run of the e2e splits its pages between workers, each a process of its own with its own seeded store, api, `vite preview` and
 * browser (worker.ts): how many (`workersFor`), the pages they draw one at a time (`queueOf`), and the refusal of two workers that share
 * a store, an api or an app (`apart`), where a write one page makes would reach another worker's pages, and which failure a run fails on
 * (`failedInOrder`). Pure: `e2e-workers.test.ts` holds it.
 */
import path from 'node:path';

/**
 * The memory one worker takes at its peak, with room: the resident memory of its whole tree — the worker, its api, its `vite preview` and
 * its Chromium — summed at the largest worker's peak over a whole run at four workers, 1.7 GB, and half again.
 */
export const PER_WORKER_BYTES = 2_560 * 1024 * 1024;

/** The pages of a run, handed to its workers one at a time (`queueOf`). */
export type PageQueue<P> = { next(): P | null; stop(): void; left(): number };

/**
 * The pages a run hands its workers, one at a time, in the order given, which is the order of the pages: each worker asks for its next as
 * it finishes its last, so a worker that drew the slow pages keeps no other waiting at the end. `next` answers null once every page is
 * handed out, and from `stop` on: once a run names no more failures (`startsAgain`), no worker starts another page. `left` is how many
 * pages are still to hand out, none from `stop` on.
 */
export function queueOf<P>(pages: readonly P[]) {
  let at = 0;
  let stopped = false;
  return {
    next: () => (stopped || at >= pages.length ? null : pages[at++]),
    stop: () => {
      stopped = true;
    },
    left: () => (stopped ? 0 : pages.length - at),
  } satisfies PageQueue<P>;
}

/** How many failures a run names before it hands out no more pages: a build that breaks every page is not visited to its end. */
export const FAILURES_NAMED = 5;

/**
 * Whether a seat whose worker failed starts another, on a fresh store, for the pages left: a session then reads every failing page of
 * its batch in one run, where a run that stopped at its first cost a run a failure. Not when the worker was `handed` no page — it failed
 * before visiting one, so its seat would fail again the same way — nor once the run has `failed` `FAILURES_NAMED` times, nor with no page
 * `left`. The store is a fresh one because the failing page's writes are still in the old: the next page in its place would read them.
 */
export const startsAgain = ({ handed, failed, left }: { handed: number; failed: number; left: number }) =>
  handed > 0 && failed < FAILURES_NAMED && left > 0;

/**
 * How many workers a run takes: half the machine's `cores`, or `asked` when the command line gives it, then no more than its `freeBytes`
 * hold at `PER_WORKER_BYTES` each and no more than there are `pages` — the least of the three, and at least one. `asked` can lower the
 * count, never raise it past what free memory holds: two runs that each ask for four workers on a machine with room for three ran it out
 * of memory.
 */
export function workersFor({ cores, freeBytes, pages, asked }: { cores: number; freeBytes: number; pages: number; asked?: number }) {
  return Math.max(1, Math.min(asked ?? Math.floor(cores / 2), Math.floor(freeBytes / PER_WORKER_BYTES), pages));
}

/**
 * The line a run says before it starts its workers when free memory gave it fewer than `asked` (`workersFor`): how many were asked, how
 * many it starts, and the free memory that set it. Null when nothing was asked, or when the pages alone cut it.
 */
export function fewerThanAsked({
  asked,
  workers,
  freeBytes,
  pages,
}: {
  asked?: number;
  workers: number;
  freeBytes: number;
  pages: number;
}) {
  if (asked === undefined || workers >= Math.min(asked, pages)) return null satisfies string | null;
  return (`e2e: ${asked} workers asked, ${workers} started: ${Math.round(freeBytes / 2 ** 20)} MB free holds ` +
    `${Math.floor(freeBytes / PER_WORKER_BYTES)} at ${PER_WORKER_BYTES / 2 ** 20} MB each`) satisfies string | null;
}

/** A worker as a run knows it: its number, its store, and once it reports them, the port of its api and the address of its app. */
export type Seat = { worker: number; store: string; apiPort?: string; base?: string };

/** What two workers may not share: their store, their api's port, their app's address. */
export type SharedSeat = 'store' | 'apiPort' | 'app';

/** Two workers shared `shared`, whose value is `value`: `workers` are the two. */
export class SeatsShared extends Error {
  readonly shared: SharedSeat;
  readonly value: string;
  readonly workers: readonly [number, number];
  /**
   * @param message What the runner says, with the fix.
   * @param shared What the two workers share.
   * @param value The store, port or address they share.
   * @param workers The numbers of the two workers.
   */
  constructor(message: string, shared: SharedSeat, value: string, workers: readonly [number, number]) {
    super(message);
    this.shared = shared;
    this.value = value;
    this.workers = workers;
  }
}

const SHARED = [
  ['store', 'store', (seat: Seat) => path.resolve(seat.store)],
  ['api port', 'apiPort', (seat: Seat) => seat.apiPort],
  ['app', 'app', (seat: Seat) => seat.base],
] as const;

/**
 * Refuses two workers that share a store, an api port or an app, naming both and what they share: a page's write would cross into the
 * other's pages. A value a worker has not reported yet is shared with no one.
 */
export function apart(seats: readonly Seat[]) {
  for (const [word, shared, of] of SHARED) {
    const by = new Map<string, number>();
    for (const seat of seats) {
      const value = of(seat);
      if (value === undefined) continue;
      const other = by.get(value);
      if (other !== undefined)
        throw new SeatsShared(
          `workers ${other} and ${seat.worker} share one ${word}, ${value}: each worker seeds a store of its own and serves it alone, ` +
            "or one page's write reaches the other's pages. Give each its own (run.ts makes a store for each, and each starts on port 0).",
          shared,
          value,
          [other, seat.worker],
        );
      by.set(value, seat.worker);
    }
  }
}

/** The page a failure names, if it names one. */
export const pageNamed = (failure: string) =>
  /^(?:worker \d+: )?(?:before )?the (\S+) page \(/.exec(failure)?.[1] satisfies string | undefined;

/** The page a failure names, by its place in `order`: a failure that names none goes last. */
function placeOf(failure: string, order: readonly string[]) {
  const name = pageNamed(failure);
  const at = name === undefined ? -1 : order.indexOf(name);
  return at < 0 ? order.length : at;
}

/**
 * The results of the workers that failed, by the place in the pages' `order` of the page each failure names, each failure kept whole: the
 * first is the one a run fails on and says last, whichever worker finished first, and a failure that names no page comes after every
 * one that does.
 */
export function failedInOrder<R extends { failure: string | null }>(results: readonly R[], order: readonly string[]) {
  return results.filter((r) => r.failure).sort((a, b) => placeOf(a.failure!, order) - placeOf(b.failure!, order)) satisfies R[];
}
