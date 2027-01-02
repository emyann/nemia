/**
 * The server group's handlers (`objects`' `Api`, `ServerGroup`): the server and the machine, the store's pause and the feed followed, each
 * calling the orchestrator by type — an entry of its table with its input (`SERIES`, `STATS`, `PAUSE`, …) or a plain function —
 * through the request's services (`inRequest`), every refusal answered by the one map (`answered`, objects/refused.ts).
 *
 * - `GET /api/health` — `{ ok: true }` while the api answers.
 * - `GET /api/server?include=` — the server, in the parts named (all six where none): `version` (`{ version, release, latest? }`: the
 *   release's version (`VERSION`), the code the api runs (`RELEASE`), and the newest release the daemon's release check read,
 *   `latestRelease`), `upgrades` (the release going back goes to and the last upgrade, `upgradesRead`), `store` (your store's folders,
 *   how a factory is filed in it and how Nemia is turned on, `yourStore`), `milestones` (`milestonesNow`), `storage` (what the store
 *   takes on the disk and what becomes of each part, `storageNow`) and `scan` (where the last scan of what is beside the store stands,
 *   `scanNow`). 400 for a name that is no part.
 * - `POST /api/server/scan` — a scan of what is beside the store started, in the background, or the one that runs answered (`scanStarted`).
 * - `DELETE /api/server/scan` — the scan that runs stopped (`scanStopped`): 404 (`NotFound`) where none runs.
 * - `GET /api/series` — the system's series over a range, as `nemia series --json` prints it (`SERIES`), a past day off the app's memo
 *   while its file has not moved; `?range=24h` (the default), `7d`, `30d` or `all`, 422 for another.
 * - `GET /api/metrics` — the process's metrics (`metricsOf`), in the registry of the app's runtime: the files the runtime read for each
 *   request by its route's pattern (`api.poll.reads`), and the pass's only where this process ticks.
 * - `GET /api/daemon?include=&last=` — the daemon (`readDaemon`: whether a nemia up ticks the store, and since when, and when it last
 *   passed, never written; 500 for a daemon.json that cannot be read) and, in the parts named, `quota` (the engine's quota for the
 *   default harness, asked at most once a keep however many boards read, `QuotaAsker`: every case a sentence, and only asked where
 *   named, so a read of the daemon never waits on its ask; `stale` where its reading is old, `quotaRead`), `ceilings` (the cap on
 *   runs in flight and the runs it counts and holds, `ceilingsOf`: 422 for a `WF_MAX_RUNS` that is not a count) and
 *   `passes` (the recent passes of the tick, `passesNow`; `?last=<n>` keeps the last n, 422 for
 *   one that is not a whole number from 1). `daemon` alone where none is named; 400 for a name that is no part.
 * - `GET /api/daemon/log?from=&before=&limit=` — a page of what this daemon printed, off the file or the journal its own output goes to
 *   (`daemonLog`): 404 where it is kept nowhere, 409 where another process is the daemon, 422 for a read asked wrong. Its access is a
 *   resource of its own, `daemon/log`, which no built-in role but `admin` grants.
 * - `GET /api/models` — the models each harness lists, as the daemon last recorded them (`modelsOf`).
 * - `GET /api/stats` — the flow numbers of every run in the store, as `nemia stats --json` prints them (`statsOf`, stats/stats.ts).
 * - `GET /api/pause?include=` — the store's pause, what still finishes under it, each session it parked and each check it holds (`paused`,
 *   `PAUSED`), and in the parts named the store's pause timeout in force (`timeout`, `{ timeout, wrote }`, ten minutes where none is set;
 *   422 for a file that does not read) and what a pause at once would stop (`now`, `{ interrupts, cost }`, `pauseNowOf`, off one view of
 *   the engine). `paused` alone where none is named; 400 for a name that is no part.
 * - `PUT /api/pause/timeout` — the store's pause timeout set, as `nemia pause-timeout <d>` sets it (`PAUSE_TIMEOUT`), its body
 *   `{ timeout }` (objects' `PauseTimeoutWrite`, as `10m`): what each later pause, restart and upgrade gives a call in flight. 422 for a
 *   timeout out of its form (`Invalid`), nothing written.
 * - `POST /api/pause` — the store paused, as `nemia pause` pauses it (`PAUSE`), its body `{ why?, by?, timeout?, now? }` (objects'
 *   `PauseWrite`): every session parks at its tool call's end within `timeout` (the store's where left out), written on the pause as
 *   `timeoutMs`; with `now`, it pauses at once (`pauseNow`), keeping a pause that stands, and answers `{ pause, kept, interrupted,
 *   skipped }`. The verb takes no yes: the board asks its own question, reading `GET /api/pause?include=now`. Refuses what `nemia pause`
 *   refuses of its arguments — `why` or `by` blank or over its cap, a timeout out of its form or given with `now` — with 422
 *   (`Invalid`), and a pause that stands without `now` with 409 (`Conflict`).
 * - `POST /api/strays/prune` — the files no run, card or proposal names listed, or those of `paths` that wait on a person removed, as
 * `nemia prune
 *   --strays` does (`straysPruned`).
 * - `DELETE /api/pause` — the store's pause lifted, as `nemia resume` lifts it (`RESUME`), and the sessions' drain with it; it reads no
 *   body. None standing is a 404 (`NotFound`). Its 200 is `{ pause }`, the pause lifted.
 * - `GET /api/feed/stream` — the workflow feed followed, as server-sent events (`feedOpened`, gauges/feed.ts).
 * - `GET /api/feed/wait` — `nemia wait` (`WAIT`): the feed read from `?from=` (its end where none is given) until the first lines a
 *   `?labelSelector=` takes, given again for another, or `?for=` (4m where none is given) with none, answering
 *   `{ ended, lines, cursor }`, each line an `Event` as the Event lists build one (`eventOf`) and the cursor the next wait starts
 *   from. A long poll: it answers once, at its first match or its bound, never later than 270s, and at once with
 *   `?dryRun=All`, which checks the wait alone. 422 for a selector, a cursor or a
 *   bound refused (`Invalid`), in the words that say the fix.
 *
 * A failure that is no refusal is a 500 in its own words (`Failed`, `answeredWrite`), as on every route the api served on Hono.
 */
import { Effect, Metric } from 'effect';
import type { HttpServerRequest } from 'effect/http';
import {
  actorOf,
  allowBare,
  daemonLog,
  disallowBare,
  straysPruned,
  eventOf,
  feedCursorText,
  latestRelease,
  leaseRelease,
  milestonesNow,
  passesNow,
  PAUSE,
  pauseNowOf,
  PAUSE_TIMEOUT,
  PAUSED,
  RESUME,
  runningRelease,
  upgradesRead,
  SERIES,
  sessionRanSince,
  scanNow,
  scanStarted,
  scanStopped,
  storageNow,
  VERSION,
  WAIT,
  wallNowRead,
  type Running,
  type WaitAnswer,
} from 'agent-orchestrator';
import { DEFAULT_HARNESS } from 'agent-orchestrator/workflow';
import { Api, DAEMON_PARTS, type Health, PAUSED_PARTS, SERVER_PARTS } from 'objects';
import { ceilingsOf, feedOpened, metricsOf, modelsOf, pastBound, QUOTA_OLD_MS, readDaemon } from '../gauges/index.ts';
import type { Served } from '../layer.ts';
import { answeredWrite, ServedNow } from '../objects/refused.ts';
import { statsOf } from '../stats/stats.ts';
import { engineRead } from '../store.ts';
import { yourStore } from '../workflows/index.ts';
import { readsBounded } from '../objects/answer-bound.ts';
import { partsOf } from '../objects/included.ts';

/**
 * `work` over the request's services, a refusal answered as the one map says, and any other failure a 500 in its own words (`Failed`), as
 * the api answered every error of these routes on Hono (`answerError`, app.ts): a read whose files the package refuses to call good.
 */
const answered = answeredWrite;

/** The code this process runs, as the lease records it: an install's kind, folder, tag and commit, not its source; a checkout's folder. */
const RUNNING = runningRelease();
const RELEASE = leaseRelease(RUNNING);

/**
 * What `GET /api/health` answers: that the api is up, and the release it runs (`release`), the tag of an install's `release.json`, which
 * the client holds its own against; none for a checkout, or where the app was given no release.
 * @param running The install the app runs, or undefined where it was given none.
 */
export const healthOf = (running: Running | undefined) =>
  (running?.kind === 'install' ? { ok: true, release: running.tag } : { ok: true }) satisfies Health;

/**
 * Each `?selector=` of `request`, in order: the label queries of `GET /api/stats` and `GET /api/feed/stream`, read off the request since
 * objects declares no field under the retired spelling of `labelSelector` (`StatsQuery`, `FeedQuery`).
 */
const selectorsOf = (request: HttpServerRequest.HttpServerRequest) => new URL(request.url, 'http://api').searchParams.getAll('selector');

/**
 * A wait's answer as `GET /api/feed/wait` sends it (`FeedWait`): each line an `Event` named by the cursor of its row, as a page of events
 * builds one (`eventOf`), since the wait's own selectors already took it, and the cursor as text.
 */
const waitSent = ({ ended, lines, cursor }: WaitAnswer) => ({
  ended,
  lines: lines.map(({ line, id }) => eventOf(line, id)),
  cursor: feedCursorText(cursor),
});

/**
 * `GET /api/server`: the parts of `include` (all of them where it names none), each read as its endpoint says.
 * @param include The query's `include`, as it was sent.
 */
const serverRead = (include: string | undefined) => {
  return answeredWrite(async (s) => {
    const parts = partsOf(include, SERVER_PARTS, SERVER_PARTS);
    const { home } = s;
    const latest = parts.includes('version') ? latestRelease(home, RUNNING) : undefined;
    return {
      ...(parts.includes('version')
        ? { version: latest === undefined ? { version: VERSION, release: RELEASE } : { version: VERSION, release: RELEASE, latest } }
        : {}),
      ...(parts.includes('upgrades') ? { upgrades: await s.inRequest(upgradesRead()) } : {}),
      ...(parts.includes('store') ? { store: yourStore(home) } : {}),
      ...(parts.includes('milestones') ? { milestones: await s.inRequest(milestonesNow()) } : {}),
      ...(parts.includes('storage') ? { storage: await s.inRequest(storageNow()) } : {}),
      ...(parts.includes('scan') ? { scan: await s.inRequest(scanNow()) } : {}),
    };
  });
};

/**
 * The default harness's quota as the app's asker reads it, and whether the reading it shows is old (`stale`): past its bound (`pastBound`)
 * while a session ran since.
 * @param s The request's services.
 */
const quotaRead = async (s: Served) => {
  const quota = await s.quota({ env: s.env, harness: DEFAULT_HARNESS, ask: () => engineRead('quota', s.e.quota(DEFAULT_HARNESS)) });
  const since = pastBound(quota, Date.now());
  return { ...quota, stale: since !== null && (await s.inRequest(sessionRanSince(DEFAULT_HARNESS, since, QUOTA_OLD_MS))) };
};

/**
 * `GET /api/daemon`: the parts of `include` (the daemon where it names none); the quota is asked only where it is named, so the daemon read
 * never waits on its ask or its backoff.
 * @param include The query's `include`, as it was sent.
 * @param last The query's `last`: how many of the recent passes to keep.
 */
const daemonRead = (include: string | undefined, last: string | undefined) => {
  return answeredWrite(async (s) => {
    const parts = partsOf(include, DAEMON_PARTS, ['daemon']);
    return {
      ...(parts.includes('daemon') ? { daemon: await s.inRequest(readDaemon(s.home)) } : {}),
      ...(parts.includes('quota') ? { quota: await quotaRead(s) } : {}),
      ...(parts.includes('ceilings') ? { ceilings: await ceilingsOf(s) } : {}),
      ...(parts.includes('passes') ? { passes: await s.inRequest(passesNow(last === undefined ? {} : { last })) } : {}),
    };
  });
};

/**
 * `GET /api/pause`: the parts of `include` (the pause where it names none): the pause, its timeout and what a pause at once would stop.
 * @param include The query's `include`, as it was sent.
 */
const pausedRead = (include: string | undefined) => {
  return answered(async (s) => {
    const parts = partsOf(include, PAUSED_PARTS, ['paused']);
    return {
      ...(parts.includes('paused') ? { paused: await s.inRequest(PAUSED.handler({})) } : {}),
      ...(parts.includes('timeout') ? { timeout: await s.inRequest(PAUSE_TIMEOUT.handler({})) } : {}),
      ...(parts.includes('now') ? { now: await s.inRequest(pauseNowOf({ records: { pause: s.memo.records.pause } })) } : {}),
    };
  });
};

export const serverHandlers = readsBounded(Api, 'server', (handlers) =>
  handlers
    .handle('health', () =>
      Effect.gen(function* () {
        const { running } = yield* ServedNow;
        return healthOf(running);
      }),
    )
    .handle('server', ({ query: { include } }) => serverRead(include))
    .handle('startScan', () => answeredWrite((s) => s.inRequest(scanStarted())))
    .handle('stopScan', () => answeredWrite((s) => s.inRequest(scanStopped())))
    .handle('series', ({ query: { range } }) =>
      answered((s) => s.inRequest(SERIES.handler(range === undefined ? {} : { range }, { series: s.memo.series }))),
    )
    .handle('metrics', () => answered(async (s) => metricsOf(await s.inRequest(Metric.snapshot))))
    .handle('daemon', ({ query: { include, last } }) => daemonRead(include, last))
    .handle('daemonLog', ({ query }) => answeredWrite((s) => s.inRequest(daemonLog(s.home, query))))
    .handle('models', () => answered(async ({ home }) => modelsOf(home)))
    .handle('stats', ({ query: { labelSelector, ...query }, request }) =>
      answered((s) => statsOf({ ...query, selector: [...[labelSelector ?? []].flat(), ...selectorsOf(request)] }, s)),
    )
    .handle('paused', ({ query: { include } }) => pausedRead(include))
    .handle('setPauseTimeout', ({ payload }) => answeredWrite((s) => s.inRequest(PAUSE_TIMEOUT.handler(payload))))
    .handle('pause', ({ payload }) => answeredWrite((s) => s.inRequest(PAUSE.handler({ ...payload, actor: actorOf(s.caller) }))))
    .handle('resume', () => answeredWrite((s) => s.inRequest(RESUME.handler({ actor: actorOf(s.caller) }))))
    .handle('pruneStrays', ({ payload }) => answeredWrite((s) => s.inRequest(straysPruned(s.caller, payload.paths))))
    .handle('wall', () => answered((s) => s.inRequest(wallNowRead())))
    .handle('allowBare', ({ payload }) => answeredWrite((s) => s.inRequest(allowBare(s.caller, payload.why))))
    .handle('disallowBare', () => answeredWrite((s) => s.inRequest(disallowBare(s.caller))))
    .handle('wait', ({ query }) =>
      answered(async (s) =>
        waitSent(
          await s.inRequest(
            WAIT.handler({
              selector: typeof query.labelSelector === 'string' ? [query.labelSelector] : [...(query.labelSelector ?? [])],
              ...(query.from === undefined ? {} : { from: query.from }),
              ...(query.for === undefined ? {} : { for: query.for }),
              ...(query.dryRun === undefined ? {} : { dryRun: query.dryRun }),
            }),
          ),
        ),
      ),
    )
    .handle('feed', ({ query, headers, request }) =>
      Effect.gen(function* () {
        const s = yield* ServedNow;
        const context = yield* Effect.promise(() => s.inRequest(Effect.context()));
        return yield* feedOpened({ ...query, selector: selectorsOf(request) }, headers['last-event-id'], s.beats, context, s.home);
      }),
    ),
);
