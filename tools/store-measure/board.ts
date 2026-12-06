/**
 * The board's reads, sent at a board's pace over the app in this process (`boardsReading`), so a measure runs a pass while the reads a
 * person's open board makes overlap it. Each board runs one loop per read: it sends the read, waits for the answer, then waits out the
 * rest of the pace, as react-query never sends a query again while one is in flight. No tool imports the board, so each pace is copied
 * from the query that sets it (the paces while the feed is not followed, the busier case).
 */
import { setTimeout as sleep } from 'node:timers/promises';
import { spreadOf, type Spread } from './loop.ts';
import { getJson, type App } from './report.ts';

/**
 * The reads a board makes, each with the pace it is sent at, in ms (null where it is asked once, when the board opens):
 * `runList` (`/api/runs?limit=50`, `pace(5_000)` in `apps/web/src/lib/api/runs.ts`), `runFrame` (the runs not finished,
 * `openRunsQuery`, 5 s),
 * `level` (the key keeps its name so the baselines compare: the status read, `/api/nemia`, `nemiaQuery` in
 * `apps/web/src/lib/api/nemia.ts`, 5 s), `readiness` (`/api/readiness`, `READINESS_EVERY_MS`, 60 s),
 * `factories` (`/api/factories`, `factoriesQuery`, which has no interval) and `cards` (each factory's cards in play,
 * `/api/namespaces/<ns>/cards`, `INBOX_FRESH_MS` in `apps/web/src/lib/api/inbox.ts`, 10 s, once for each namespace `factories` named).
 */
export const BOARD_READS = {
  runList: 5_000,
  runFrame: 5_000,
  level: 5_000,
  readiness: 60_000,
  factories: null,
  cards: 10_000,
} as const satisfies Record<string, number | null>;

/** One of `BOARD_READS`. */
export type BoardRead = keyof typeof BOARD_READS;

/** What a board's reads of one kind came to: how many were answered, how many were not, and the times of the answers. */
export type ReadTally = { answered: number; refused: number; ms: Spread };

/** What `boardsReading` found: each read's tally (absent where none was sent), and the first message of each read refused. */
export type BoardsRead = { reads: Partial<Record<BoardRead, ReadTally>>; unanswered: { read: BoardRead; message: string }[] };

const URLS = {
  runList: '/api/runs?limit=50',
  runFrame: '/api/runs?fieldSelector=status.state!%3Dfinished',
  level: '/api/nemia',
  readiness: '/api/readiness',
  factories: '/api/factories',
} as const;

type Tally = { answered: number; refused: number; times: number[] };

/**
 * Boards reading while `until` is pending: each sends its reads at their paces, and the call resolves once `until` has settled and
 * every read in flight has answered. A board sends its first round whatever `until` does, and no read after it has settled.
 * @param app The app to read.
 * @param token The person's token the reads present.
 * @param boards How many boards read at once.
 * @param until What the boards read during: a pass, or a window of them.
 */
export async function boardsReading(app: App, token: string, boards: number, until: Promise<unknown>) {
  const tallies = new Map<BoardRead, Tally>();
  const unanswered: BoardsRead['unanswered'] = [];
  const stop = { done: false };
  const stopped = until.then(
    () => undefined,
    () => undefined,
  );
  void stopped.then(() => {
    stop.done = true;
  });
  const send = async (read: BoardRead, url: string) => {
    const tally = tallies.get(read) ?? { answered: 0, refused: 0, times: [] };
    tallies.set(read, tally);
    const t0 = performance.now();
    try {
      const body = await getJson(app, url, token);
      tally.answered++;
      tally.times.push(performance.now() - t0);
      return body;
    } catch (err) {
      tally.refused++;
      if (!unanswered.some((u) => u.read === read)) unanswered.push({ read, message: String((err as Error).message).slice(0, 240) });
      return undefined;
    }
  };
  const loop = async (read: BoardRead, url: string) => {
    const every = BOARD_READS[read];
    for (let first = true; first || !stop.done; first = false) {
      const t0 = performance.now();
      await send(read, url);
      if (every === null) return;
      await Promise.race([sleep(Math.max(0, every - (performance.now() - t0))), stopped]);
    }
  };
  const board = async () => {
    const others = (['runList', 'runFrame', 'level', 'readiness'] as const).map((read) => loop(read, URLS[read]));
    const named = await send('factories', URLS.factories);
    const namespaces = ((named as { items?: { metadata?: { name?: string } }[] } | undefined)?.items ?? [])
      .map((f) => f.metadata?.name)
      .filter((name): name is string => typeof name === 'string');
    const cards = namespaces.map((ns) =>
      loop('cards', `/api/namespaces/${encodeURIComponent(ns)}/cards?fieldSelector=status.inPlay%3Dtrue`),
    );
    await Promise.all([...cards, ...others]);
  };
  await Promise.all(Array.from({ length: boards }, board));
  const reads: BoardsRead['reads'] = {};
  for (const [read, t] of tallies) reads[read] = { answered: t.answered, refused: t.refused, ms: spreadOf(t.times) };
  return { reads, unanswered } satisfies BoardsRead;
}
