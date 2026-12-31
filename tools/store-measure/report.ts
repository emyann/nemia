/**
 * What the store's reads cost, measured on a copy of it: `node --expose-gc tools/store-measure/report.ts [--from <wf-root>]
 * [--engine <ae-root>] [--repeat N] [--json <file>] [--compare <baseline.json>] [--factory <name>]`.
 *
 * It copies the workflows' store (`--from`, `WF_ROOT` or `~/.agent-workflows`, its runtime's journals under `engine/` with it) and the
 * runtime's own (`--engine`, `AE_ROOT` or `~/.agent-engine`) into a fresh temp folder, leaving out what no read opens and what would tie
 * the copy to the live machine (`LEFT_OUT` in `fence.ts`), and refusing a temp folder inside either store; hands every reader one
 * environment whose `WF_ROOT` and `AE_ROOT` are the copy's (`copyEnvOf`), this process's left as it is; and times nine reads there, each
 * cold — the first call over memos that hold nothing — and warm — called again with what the memos kept — as the median over `--repeat`
 * calls and the heap each left held after a collection:
 *
 * - `tickPass`: a pass of the tick (`tickRun`, `WF_VERIFY_REST` off), over an engine built afresh for each cold pass (the tick's memo of
 *   runs at rest is kept per engine) and kept for the warm ones. The runtime's own pass is not run: the engine's `tick` answers a report
 *   that saw nothing, so no session is admitted, started, observed in a pass or stopped, and every task the pass reads is read off its
 *   journal (`passEngine`). The place answers reads and refuses every write (`readOnlyPlace`); the fence refuses any child process but a
 *   read of git, a write outside the copy and a signal (`installFence`). What the pass files lands in the copy's journals and goes no
 *   further.
 * - `runList`, `stats` and one row for each of its views (`statsHeadline`, `statsOverview`, `statsSteps`, `statsAgents`, `statsSkills`,
 *   `statsChecks`, by `?view=`): `GET /api/runs` and `GET /api/stats`, asked of the api in this process (`app.request`), over an app built
 *   afresh for each cold call (its `ReadMemo` new) and kept for the warm ones. `statsRecording` is the writing of every
 *   run's stats rows on the copy (`statsRecorded`), the one journal walk the stats now cost, timed cold and then warm; `stats` only reads
 *   the rows it wrote (`run_facts`, `tries`, `checks`) and opens no journal; the header gives their number and size. `runListHundred`:
 *   `GET /api/runs?limit=100`, the same way, the page the list answered by default before it answered 20, so a `--compare` against a
 *   baseline before tells the page's cut from the item's.
 * - `productList`: `GET /api/products`, the first page of every file the runs' steps left, with the count and the bytes of them all.
 * - `runSummaries`: the board's frame read, the RunList asked by state (`GET /api/runs?fieldSelector=status.state!=finished`), which
 *   judges every run to count it, over apps as `runList` is, kept under the key the baselines timed `GET /api/runs-summaries` by, the
 *   read it replaced, so a `--compare` reads the frame's time against the old summaries' on one store.
 * - `finishedRun`, `openRun`: `GET /api/runs/:id` of the newest run finished and of the newest still open, by `createdAt`; null where
 *   the store has none. The route answers the run object (`runObject`), and only it: `baselines/s1.json` and `s2.json` timed the run's
 *   page, which that route answered then and which is gone, so a `--compare` of these two against either sets two different answers
 *   side by side, not one answer before and after.
 * - `stepRead`, `recordLines`: `GET /api/runs/:id/steps/:step?include=tries` of the first step of the newest run, and `GET
 *   /api/runs/:id/record?include=lines` of the same run (the newest finished, else the newest open), over apps as `runList` is; null where
 *   the store has no run. The step's read and the run's lines are what the board asks beside the run object, as one call each.
 * - `feedFromCursor`: `GET /api/feed/stream` from the cursor `FEED_BACK` lines before the workflow feed's end, read until its last line
 *   came, then let go.
 * - `tickPassInformed`: the same pass with an informer given (`Informer`), as the daemon's pass runs: it judges each run the informer
 *   does not hold and keeps it, every moving run on every pass among them. Cold, a fresh engine and a fresh informer per pass; warm, both
 *   kept.
 * - `runListAfterPass`, `openRunAfterPass`: `GET /api/runs` and `GET /api/runs/:id` of the newest open run, each asked after a pass of
 *   the tick has filled the app's informer (`Informer`, given by `liveOf`), as the daemon's pass fills it: the pass is not timed, the read
 *   is. Cold over an app built afresh and one pass for each call; warm, called again within the same pass, which serves even a moving
 *   run's judgement.
 * - `inbox`, `inboxAfterPass`: `GET /api/cards`, every card (a `CardList`), over an app built afresh for each cold call and kept for the
 *   warm ones, and the same asked after a pass has filled the app's informer, as `runListAfterPass` is. A baseline taken before the
 *   CardList read `GET /api/inbox?all=true`, every card too, so a `--compare` sets the two reads of every card side by side.
 * - `cardPage`, `cardCounts`: the board's Inbox reads (`GET /api/cards`): a page of 25 cards, newest first, those in play and not chained
 *   (`?limit=25&orderBy=metadata.creationTimestamp desc&fieldSelector=status.inPlay=true,status.chained=false`), and a page of one
 *   card, for its counts (`?limit=1`), over apps as `inbox` is. The intent holds the first near a run page's cost, 0.15 s warm.
 * - `chatHistory`, `chatBeatBefore`, `chatFoldStep`: her chat, at the place the copy's level file names (`nemiaChatPlace`), each over an
 *   engine (`passEngine`) built afresh for each cold call and kept for the warm ones. `chatHistory` is `chatHistory(place, {})`, what a
 *   reader lists on joining and what the board's dock read every 5 s
 *   before her chat was followed. `chatBeatBefore` is `followChat`'s `first` from the cursor that history gave, its follow none: the same
 *   reads and the same answer as the old stream's beat, the whole re-projection it paid every 2 s per open stream. `chatFoldStep` is
 *   what a follower pays now for one moment of her session (`chatFold`): `followChat`'s `rest`, after a listing not timed, run until the
 *   first thing it sends, its follow handing one `events` moment of one new event; null where no session of hers is filed, or where
 *   the task her level file names has no journal in the copy (pruned), since a follow of a task the engine lacks sends nothing. Its
 *   time holds the rest's start too (the follow of the feed, the look at the files), so it bounds the fold from above.
 *
 * - `factoryList`, `factoryGet`, `factoryCommands`, `scheduleList`, `hireList`, `volumeList`, `mcpServerList`: `GET /api/factories`,
 *   and of the factory `--factory` names, else the copy's first but the default, by name, `GET /api/factories/:name`, `…/commands` and
 *   `GET /api/namespaces/:name/schedules`, `hires`, `volumes` and `mcpservers`, over apps as `runList` is; null where the copy has no
 *   factory of its own. `libraryAddList`: `GET /api/namespaces/:name/libraryadds` of that factory, the same way: its adds, recorded or
 *   derived from what its workflows resolve. `proposalList`, `proposalWaiting`: `GET /api/namespaces/:name/proposals` of that factory,
 *   the api's default page of proposals whole, and the same asked `?fieldSelector=status.phase=waiting` (the sidebar's line): a
 *   baseline before s15.json asked `?limit=500`, which a factory's proposals whole pass the api's bound at (`nemia`'s, 13.8 MB in 69).
 *   `cardList`: `GET /api/namespaces/:name/cards?limit=500`, the factory's cards, as `inbox` reads every card.
 *   `libraryAgents`, `librarySkills`: `GET /api/agents` and `/api/skills` at the store's level, over apps as `runList` is, each item
 *   with the factories that use it, the library's reverse lookup over every factory.
 *   `ceilings`: `GET /api/daemon?include=ceilings`, the same way, and `ceilingsAfterPass` the same asked after a pass has filled the
 *   app's informer, as `runListAfterPass` is.
 *   `tokenList`: `GET /api/tokens`, the person's standing tokens, over apps as `runList` is: each call's own token read besides.
 *   `ungrantedList`, `userList`: `GET /api/ungrantedcalls` and `GET /api/users`, the Roles page's two reads, over apps as `runList` is; and
 *   `rolesBesideStats`, the two asked together while `GET /api/stats` is asked beside them, as the page asks them
 *   beside a stats tab, timed to the later of the two Roles reads (the stats read is waited for after the time is taken).
 *   The bar: each answers within 1 s, alone or beside a stats read.
 *
 * Each read over apps carries the run records (`runs/<id>.json`) one call read, cold and warm (`records`), counted on a call of its own,
 * and the length of that call's answer as JSON (`bytes`). The runs the reads pick, the cards and the factories are listed at the most a
 * page answers (`limit=500`), so the default page cuts none of them.
 *
 * Beside the numbers: the runs, finished and open, the inbox's cards and those a run was started from, the runtime's tasks and their
 * journals' bytes, the runs whose tasks did not read and the pass's unreadable lines, and `invariantRefusals`, the records the Run model
 * refuses. A markdown table on stdout; with `--json`, the report as JSON with the machine, the commit and the date; with `--compare`,
 * each number beside the baseline's and their ratio, a read or a count the baseline lacks shown as `—`. It refuses itself, exit 1 and no
 * JSON, where the fence refused anything; exit 2 for a call it cannot run. The copy is removed at the end. No threshold is fixed: the
 * numbers are the owner's to judge.
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { Duration, Effect, Layer, Logger, Option, Stream } from 'effect';
import type { ChatFollow, ChatFollowed, Pass } from 'agent-orchestrator';
import { AE_LEFT_OUT, copyStore, destinationRefusal, installFence, placeRefused, readOnlyPlace, type Fence } from './fence.ts';
import { passEngine, recordsReadBy } from './reads.ts';
import { removedStore } from './clean.ts';
import { comparedWith, MEASURES, rendered, type MeasureKey, type Measured, type StoreMeasure, type Timed } from './render.ts';

export { comparedWith, MEASURES, rendered, type MeasureKey, type Measured, type StoreMeasure, type Timed };

/** How far before the feed's end its read starts, in lines. */
export const FEED_BACK = 1000;

/** What the command was asked. */
export type Asked = { from: string; engine: string; repeat: number; json?: string; compare?: string; factory?: string };

const USAGE =
  'usage: node --expose-gc tools/store-measure/report.ts [--from <wf-root>] [--engine <ae-root>] [--repeat N] [--json <file>] [--compare <baseline.json>] [--factory <name>]';

/** The arguments, each store an existing folder, or the words that say how to call it. */
export function argsOf(args: readonly string[], env: NodeJS.ProcessEnv) {
  const given: Record<string, string> = {};
  for (let i = 0; i < args.length; i += 2) {
    const flag = args[i];
    if (!['--from', '--engine', '--repeat', '--json', '--compare', '--factory'].includes(flag))
      return `${flag} is not a flag of the measure. ${USAGE}`;
    const value = args[i + 1];
    if (value === undefined || value.startsWith('--')) return `${flag} takes a value. ${USAGE}`;
    given[flag] = value;
  }
  const home = env.HOME ?? os.homedir();
  const from = path.resolve(given['--from'] ?? env.WF_ROOT ?? path.join(home, '.agent-workflows'));
  const engine = path.resolve(given['--engine'] ?? env.AE_ROOT ?? path.join(home, '.agent-engine'));
  for (const [flag, dir] of [
    ['--from', from],
    ['--engine', engine],
  ])
    if (!fs.existsSync(dir) || !fs.statSync(dir).isDirectory())
      return `${dir} is no folder: name the store with ${flag} <folder>. ${USAGE}`;
  const repeat = given['--repeat'] ?? '5';
  if (!/^[1-9]\d*$/.test(repeat)) return `--repeat ${repeat} is not a count from 1: --repeat 5. ${USAGE}`;
  const at = (flag: string) => (given[flag] === undefined ? undefined : path.resolve(given[flag]));
  const factory = given['--factory'];
  return {
    from,
    engine,
    repeat: Number(repeat),
    json: at('--json'),
    compare: at('--compare'),
    ...(factory === undefined ? {} : { factory }),
  };
}

/** The middle of `values`, the mean of the two middle ones for an even count. */
const median = (values: readonly number[]) => {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
};

/** Collect the heap, which `--expose-gc` gives. */
const gc = () => (globalThis as { gc?: () => void }).gc!();

/** `read` timed, with the heap it left held after a collection. */
async function timed(read: () => Promise<unknown>) {
  gc();
  const before = process.memoryUsage().heapUsed;
  const t0 = performance.now();
  await read();
  const ms = performance.now() - t0;
  gc();
  return { ms, heapMb: (process.memoryUsage().heapUsed - before) / 1e6 };
}

/** The medians of `calls`. */
const medianOf = (calls: readonly Timed[]) => ({ ms: median(calls.map((c) => c.ms)), heapMb: median(calls.map((c) => c.heapMb)) });

/** A store's root as a report writes it: under the home folder as `~/…`, so a committed baseline names no one's home. */
export const rootAsWritten = (root: string, home = os.homedir()) =>
  root === home || root.startsWith(`${home}${path.sep}`) ? `~${root.slice(home.length)}` : root;

/**
 * The records the Run model refuses, among the runs of the copy at `wf`: each `runs/<id>.json`, there or moved aside under `imported/`
 * by the keyspace's import, decoded with run-core's `Run`
 * (`packages/agent-orchestrator/src/record/record.model.ts`, its invariants included) after the store's own upgrade, a record that
 * is no JSON left to the unreadable count. The model is reached through the package's root, as `RunModel`, and imported after the
 * store is copied, as the rest is.
 */
export async function invariantRefusals(wf: string) {
  const { Exit, Schema } = await import('effect');
  const { RunModel } = await import('agent-orchestrator');
  const decode = Schema.decodeUnknownExit(RunModel.Run);
  let refused = 0;
  const dirs = [path.join(wf, 'runs'), path.join(wf, 'imported', 'runs')];
  for (const [dir, name] of dirs.flatMap((dir) => filesOf(dir, '.json').map((name) => [dir, name] as const))) {
    let record: unknown;
    try {
      record = JSON.parse(fs.readFileSync(path.join(dir, name), 'utf8'));
    } catch {
      continue;
    }
    if (Exit.isFailure(decode(RunModel.upgradeTries(record)))) refused += 1;
  }
  return refused;
}

/** The files of `dir` whose name ends with `suffix`, none where it is not there. */
const filesOf = (dir: string, suffix: string) => (fs.existsSync(dir) ? fs.readdirSync(dir).filter((name) => name.endsWith(suffix)) : []);

/** The lines of `file` and the byte each starts at, none where it is not there. */
function lineStarts(file: string) {
  if (!fs.existsSync(file)) return [];
  const text = fs.readFileSync(file);
  const starts: number[] = [];
  let at = 0;
  while (at < text.length) {
    starts.push(at);
    const end = text.indexOf(10, at);
    if (end < 0) break;
    at = end + 1;
  }
  return starts;
}

/** The statuses a run has finished with. */
export const FINISHED = new Set(['succeeded', 'failed', 'cancelled']);

export type Orchestrator = typeof import('agent-orchestrator');
export type Api = typeof import('api/app');
export type Built = ReturnType<Api['appOf']>;
export type App = Built['app'];
export type Place = Parameters<Orchestrator['PlaceService']['layer']>[0];

/**
 * The environment the copy at `root` is read under, one record handed to every reader (`liveOf`, `storeConfigLayer`, `engine`) and never
 * written into this process's: both roots on the copy, the memo's verification off, worktrees kept, no daemon started and no collector.
 */
export type CopyEnv = Readonly<Record<string, string | undefined>>;

/** The environment of the copy at `root` (`CopyEnv`), and the workflows' store of the copy. */
export function copyEnvOf(root: string) {
  const wf = path.join(root, 'wf');
  const env: Record<string, string | undefined> = Object.fromEntries(
    Object.entries(process.env).filter(([key]) => !key.startsWith('OTEL_')),
  );
  Object.assign(env, {
    WF_ROOT: wf,
    AE_ROOT: path.join(root, 'ae'),
    WF_VERIFY_REST: '0',
    WF_KEEP_WORKTREES: '1',
    NEMIA_DAEMON_START: 'off',
  });
  return { wf, env };
}

/**
 * An api app over the copy whose environment is `env`, its runtime built and every memo of it empty, reading through `place`, saying no
 * line; a template it renders for a read is written beside the copy.
 */
export const appOver = async (api: Api, orch: Orchestrator, place: Place, env: CopyEnv) => {
  const renders = Layer.succeed(orch.TemplateRenders)(path.join(env.WF_ROOT ?? '', '..', 'renders'));
  const built = api.appOf(Layer.mergeAll(api.liveOf(env), orch.PlaceService.layer(place), renders, Logger.layer([])));
  await built.runtime.runPromise(Effect.void);
  return built;
};

/**
 * A token of the owner's kept in the copy's workflows' store `wf`, as the store keeps one: a row of its standing tokens, minted by the
 * store's own door. Every route of the api takes a token, so each read presents it. Written on the copy alone, before the fence is armed.
 * @param wf The copy's workflows' store.
 */
export async function seatedOn(wf: string) {
  const { credentialKept, tokenDoorAt } = await import('agent-orchestrator');
  await Effect.runPromise(Effect.provide(credentialKept(wf), tokenDoorAt(wf)));
  return fs.readFileSync(path.join(wf, 'credential'), 'utf8').trim();
}

/** `GET url` of `app` under the person's `token`, its body read as JSON; thrown where it is not a 200. */
export async function getJson(app: App, url: string, token: string) {
  const res = await app.request(url, { headers: { authorization: `Bearer ${token}` } });
  const body = await res.text();
  if (res.status !== 200) throw new Error(`GET ${url} answered ${res.status} on the copy: ${body.slice(0, 300)}`);
  return JSON.parse(body) as unknown;
}

/**
 * `read` over a fresh app for each of `repeat` cold calls, then over one app kept, after a first call that is not counted; with the run
 * records each call read (`recordsReadBy`), counted on a call apart from the timed ones so the count costs the time nothing.
 */
async function overApps(
  fresh: () => Promise<Built>,
  read: (app: App) => Promise<unknown>,
  repeat: number,
  settle: () => Promise<unknown> = () => Promise.resolve(),
) {
  const cold: Timed[] = [];
  for (let i = 0; i < repeat; i++) {
    const { app, runtime } = await fresh();
    cold.push(await timed(() => read(app)));
    await settle();
    await runtime.dispose();
  }
  const counted = await fresh();
  const { value: answered, records: coldRecords } = await recordsReadBy(() => read(counted.app));
  await settle();
  await counted.runtime.dispose();
  const { app, runtime } = await fresh();
  await read(app);
  await settle();
  const warm: Timed[] = [];
  for (let i = 0; i < repeat; i++) {
    warm.push(await timed(() => read(app)));
    await settle();
  }
  const warmRecords = (await recordsReadBy(() => read(app))).records;
  await settle();
  await runtime.dispose();
  const bytes = answered === undefined ? {} : { bytes: Buffer.byteLength(JSON.stringify(answered)) };
  return { cold: medianOf(cold), warm: medianOf(warm), records: { cold: coldRecords, warm: warmRecords }, ...bytes };
}

/** Where the feed's read starts and ends, and how many lines the last read of it took: row ids, the table's cursors. */
type FeedRead = { lines: number; cursor: number; end: number; read: number };

/**
 * The workflow feed of the copy at `wf`: its rows, the cursor `FEED_BACK` rows before its end, and its end. The feed is a table of the
 * copy's keyspace (`db/state.db`); a copy of a store from before it still holds `feed.jsonl`, whose lines the api imports at its first
 * read,
 * in file order after the rows there, so they are counted as rows to come.
 */
function feedOf(wf: string) {
  const dbFile = path.join(wf, 'db', 'state.db');
  let end = 0;
  if (fs.existsSync(dbFile)) {
    const db = new DatabaseSync(dbFile, { readOnly: true });
    try {
      end = Number(db.prepare('SELECT COALESCE(MAX(id), 0) AS n FROM feed').get()?.n ?? 0);
    } catch {
      end = 0;
    } finally {
      db.close();
    }
  }
  end += lineStarts(path.join(wf, 'feed.jsonl')).length;
  return { lines: end, cursor: end > FEED_BACK ? end - FEED_BACK : 0, end, read: 0 };
}

/** The lines the events of `chunk` carry, and the cursor after the last; whether the stream's opening event (`opened`) is among them. */
function eventsIn(chunk: readonly string[], cursor: number) {
  let lines = 0;
  let opened = false;
  for (const event of chunk) {
    if (/^event: ?opened$/m.test(event)) opened = true;
    const id = /^id: ?f(\d+)$/m.exec(event);
    if (id && !/^event: ?bookmark$/m.test(event)) {
      lines++;
      cursor = Number(id[1]);
    }
  }
  return { lines, cursor, opened };
}

/**
 * `GET /api/feed/stream` from `feed.cursor` under the person's `token`, read until its last line came and then let go, or for two minutes
 * at most.
 */
async function feedStreamed(app: App, feed: FeedRead, token: string) {
  const gone = new AbortController();
  const res = await app.request(`/api/feed/stream${feed.cursor ? `?after=f${feed.cursor}` : ''}`, {
    signal: gone.signal,
    headers: { authorization: `Bearer ${token}` },
  });
  if (res.status !== 200 || !res.body) throw new Error(`GET /api/feed/stream answered ${res.status} on the copy: ${await res.text()}`);
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  const bound = setTimeout(() => gone.abort(), 120_000);
  let text = '';
  let at = { lines: 0, cursor: feed.cursor, opened: false };
  try {
    while (!at.opened || at.cursor < feed.end) {
      const { value, done } = await reader.read();
      if (done) throw new Error(`the feed's stream ended at ${at.cursor} of ${feed.end}, or its read went past two minutes`);
      const events = (text + decoder.decode(value, { stream: true })).split('\n\n');
      text = events.pop() ?? '';
      const seen = eventsIn(events, at.cursor);
      at = { lines: at.lines + seen.lines, cursor: seen.cursor, opened: at.opened || seen.opened };
    }
  } finally {
    clearTimeout(bound);
    gone.abort();
    await reader.cancel().catch(() => undefined);
  }
  feed.read = at.lines;
}

/**
 * A pass of the tick on the copy at `wf`, cold over an engine built afresh for each of `repeat` passes (the tick keeps its memo of runs
 * at rest per engine), then warm over one engine kept, after a first pass that is not counted; each pass with the fence armed for a
 * pass. Answers the measure and the last pass.
 */
async function tickMeasured(orch: Orchestrator, place: Place, fence: Fence, env: CopyEnv, wf: string, repeat: number, informed = false) {
  const base = orch
    .withProposalsPass(orch.tickRun({ repo: wf, verifyRest: false }))
    .pipe(Effect.provide(Layer.merge(orch.PlaceService.layer(place), orch.storeConfigLayer(env))));
  let informer = orch.informerMemo();
  const program = Effect.suspend(() => (informed ? base.pipe(Effect.provideService(orch.Informer, informer)) : base));
  let pass: Pass | undefined;
  const passOf = async (e: ReturnType<Orchestrator['engine']>) => {
    fence.arm('pass');
    try {
      pass = await orch.runWith(e, program);
    } finally {
      fence.arm('read');
    }
  };
  const cold: Timed[] = [];
  for (let i = 0; i < repeat; i++) {
    const e = passEngine(orch.engine(env), fence);
    informer = orch.informerMemo();
    cold.push(await timed(() => passOf(e)));
  }
  const kept = passEngine(orch.engine(env), fence);
  informer = orch.informerMemo();
  await passOf(kept);
  const warm: Timed[] = [];
  for (let i = 0; i < repeat; i++) warm.push(await timed(() => passOf(kept)));
  return { measured: { cold: medianOf(cold), warm: medianOf(warm) }, pass };
}

/**
 * A fresh app whose informer (`Informer`, the app's own) a pass of the tick on the copy at `wf` filled, the fence armed for a pass: what
 * `overApps` reads `runListAfterPass`, `openRunAfterPass` and `inboxAfterPass` over, so the pass is not timed and the read is, the warm
 * calls within it.
 */
const passedOver = (orch: Orchestrator, place: Place, fence: Fence, env: CopyEnv, wf: string, fresh: () => Promise<Built>) => async () => {
  const built = await fresh();
  const informer = await built.runtime.runPromise(Effect.service(orch.Informer));
  const program = orch
    .withProposalsPass(orch.tickRun({ repo: wf, verifyRest: false }))
    .pipe(
      Effect.provide(Layer.merge(orch.PlaceService.layer(place), orch.storeConfigLayer(env))),
      Effect.provideService(orch.Informer, informer),
    );
  fence.arm('pass');
  try {
    await orch.runWith(passEngine(orch.engine(env), fence), program);
  } finally {
    fence.arm('read');
  }
  return built;
};

/** The inbox, every card: a page of the most a list answers, so a default page smaller than the store's cards cuts none. */
const INBOX_URL = '/api/cards?limit=500';

/** The board's page of cards: 25, newest first, in play and not in a chain. */
const CARD_PAGE_URL = `/api/cards?limit=25&orderBy=${encodeURIComponent('metadata.creationTimestamp desc')}&fieldSelector=${encodeURIComponent('status.inPlay=true,status.chained=false')}`;

/** A page of one card, which a caller that wants only the counts asks. */
const CARD_COUNTS_URL = '/api/cards?limit=1';

/** How long `chatFold` waits for the moment it hands to be sent: a fold that sends nothing (no session of hers to fold into) is null. */
const FOLD_BOUND_MS = 10_000;

/** What `chatMeasured` reads with: a fresh engine on the copy, as a new app's is, or one kept between calls. */
type ChatOver = { e: ReturnType<Orchestrator['engine']> };

/**
 * One moment of her session folded by a follower that has listed: `followChat`'s `rest` run until the first thing it sends, its follow
 * handing one `events` moment of one new assistant text, `n` apart from every other. Answers whether anything was sent within
 * `FOLD_BOUND_MS`.
 */
const chatFold = <R>(rest: Stream.Stream<unknown, never, R>) =>
  Effect.gen(function* () {
    const head = yield* Stream.runHead(rest).pipe(Effect.timeoutOption(Duration.millis(FOLD_BOUND_MS)));
    return Option.isSome(head) && Option.isSome(head.value);
  });

/**
 * Her chat measured on the copy at the place its level file names: the history, the old beat (`followChat`'s `first` from the history's
 * cursor) and the fold of one moment (`chatFold`), each cold over an engine built afresh per call and warm over one kept.
 */
async function chatMeasured(orch: Orchestrator, place: Place, fence: Fence, env: CopyEnv, repeat: number) {
  const placed = Layer.merge(orch.PlaceService.layer(place), orch.storeConfigLayer(env));
  const root = orch.wfRoot(env);
  const fresh = () => ({
    e: passEngine(orch.engine(env), fence),
  });
  const history = (at: ChatOver) => orch.runWith(at.e, orch.chatHistory(orch.nemiaChatPlace(root), {}).pipe(Effect.provide(placed)));
  const listed = await history(fresh());
  const none: ChatFollow = () => Stream.empty;
  const followed = (at: ChatOver, follow: ChatFollow) =>
    orch.runWith(at.e, orch.followChat(() => orch.nemiaChatPlace(root), listed.cursor, follow).pipe(Effect.provide(placed)));
  type Rest = Awaited<ReturnType<typeof followed>>['rest'];
  let n = 0;
  const moment: ChatFollow = () => {
    n += 1;
    const event = {
      id: `store-measure-${n}`,
      at: new Date().toISOString(),
      role: 'assistant',
      kind: 'text',
      text: `a moment ${n}`,
    } as const;
    return Stream.make<[ChatFollowed]>({ kind: 'events', events: [event], cursor: `store-measure-${n}` });
  };
  const folds = async (at: ChatOver, rest: Rest) => {
    if (!(await orch.runWith(at.e, chatFold(rest).pipe(Effect.provide(placed)))))
      throw new Error(`a moment of her session was folded and nothing was sent within ${FOLD_BOUND_MS} ms`);
  };
  const over = async (read: (at: ChatOver) => Promise<unknown>) => {
    const cold: Timed[] = [];
    for (let i = 0; i < repeat; i++) {
      const at = fresh();
      cold.push(await timed(() => read(at)));
    }
    const kept = fresh();
    await read(kept);
    const warm: Timed[] = [];
    for (let i = 0; i < repeat; i++) warm.push(await timed(() => read(kept)));
    return { cold: medianOf(cold), warm: medianOf(warm) };
  };
  const foldOver = async () => {
    const cold: Timed[] = [];
    for (let i = 0; i < repeat; i++) {
      const at = fresh();
      const { rest } = await followed(at, moment);
      cold.push(await timed(() => folds(at, rest)));
    }
    const kept = fresh();
    const { rest } = await followed(kept, moment);
    await folds(kept, rest);
    const warm: Timed[] = [];
    for (let i = 0; i < repeat; i++) warm.push(await timed(() => folds(kept, rest)));
    return { cold: medianOf(cold), warm: medianOf(warm) };
  };
  const task = orch.nemiaChatPlace(root).tasks.at(-1) ?? null;
  const { taskIdsIn } = await import('./test/store.ts');
  const journalled = task !== null && (await taskIdsIn(root)).includes(task);
  return {
    asked: { task, events: listed.events.length, cursor: listed.cursor },
    measures: {
      chatHistory: await over(history),
      chatBeatBefore: await over(async (at) => (await followed(at, none)).first),
      chatFoldStep: journalled ? await foldOver() : null,
    },
  };
}

/** What the measure reads of the list `GET /api/runs` answers (a `RunList`): each run's name, word and when it was made. */
type Listed = { id: string; status: string; createdAt: string };

/** The runs a `RunList` holds, as the measure reads them, and how many it could not judge. */
const listedOf = (list: unknown) => {
  const { items, unjudged } = list as {
    items: Array<{ metadata: { name: string; creationTimestamp: string }; status: { status: string } }>;
    unjudged?: unknown[];
  };
  return {
    runs: items.map((r) => ({ id: r.metadata.name, status: r.status.status, createdAt: r.metadata.creationTimestamp })),
    unjudged: unjudged?.length ?? 0,
  };
};

/**
 * Every run the api lists, read a hundred at a time (a store's whole list passes the api's bound in one answer).
 * @param get Asks the app for a url and answers its JSON.
 */
async function everyRun(get: (url: string) => Promise<unknown>) {
  const runs: Listed[] = [];
  let unjudged = 0;
  for (let next: string | undefined = ''; next !== undefined;) {
    const page = (await get(`/api/runs?limit=100${next && `&continue=${encodeURIComponent(next)}`}`)) as {
      metadata?: { continue?: string };
    };
    const listed = listedOf(page);
    runs.push(...listed.runs);
    unjudged += listed.unjudged;
    next = page.metadata?.continue;
  }
  return { runs, unjudged };
}

/** The newest run of `listing`, by `createdAt`, finished or not; null where there is none. */
const newestOf = (listing: readonly Listed[], finished: boolean) =>
  listing
    .filter((r) => FINISHED.has(r.status) === finished)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .at(0)?.id ?? null;

/**
 * The first step a run's record names, or null where it names none.
 * @param read What `GET /api/runs/:id/record` answered.
 */
export const firstStepOf = (read: unknown) =>
  Object.keys((read as { record?: { steps?: Readonly<Record<string, unknown>> } }).record?.steps ?? {}).at(0) ?? null;

/**
 * The step read and the run's lines of the run `id`, as the board asks them beside the run object: the first step of the run, off its
 * record, and its lines. Null measures where there is no run, or its record names no step.
 * @param fresh Builds an app over the copy.
 * @param get Asks an app for a url and answers its JSON.
 * @param id The run's id, or null where the store has none.
 * @param repeat How many calls each measure takes.
 */
async function stepReads(
  fresh: () => ReturnType<typeof appOver>,
  get: (app: App, url: string) => Promise<unknown>,
  id: string | null,
  repeat: number,
) {
  if (id === null) return { stepRead: null, recordLines: null };
  const opened = await fresh();
  const step = firstStepOf(await get(opened.app, `/api/runs/${encodeURIComponent(id)}/record`));
  await opened.runtime.dispose();
  const at = `/api/runs/${encodeURIComponent(id)}`;
  return {
    stepRead:
      step === null ? null : await overApps(fresh, (app) => get(app, `${at}/steps/${encodeURIComponent(step)}?include=tries`), repeat),
    recordLines: await overApps(fresh, (app) => get(app, `${at}/record?include=lines`), repeat),
  };
}

/** Reads one call of a factory's read asks, its name given: null where the copy has no factory of its own. */
type OfFactory = (url: (name: string) => string) => Promise<Measured> | null;

/**
 * A factory's lists the board reads, through `ofFactory`: its proposals whole and those that wait, and its cards.
 * @param ofFactory Measures a read of the copy's factory, or answers null where it has none.
 */
const factoryLists = async (ofFactory: OfFactory) => ({
  proposalList: await ofFactory((f) => `/api/namespaces/${f}/proposals`),
  proposalWaiting: await ofFactory((f) => `/api/namespaces/${f}/proposals?fieldSelector=status.phase%3Dwaiting`),
  cardList: await ofFactory((f) => `/api/namespaces/${f}/cards?limit=500`),
});

/**
 * The Inbox's reads: every card, as a fresh app and an app after a pass read it, and the board's page of cards and its page of one, each
 * after a pass, since the inbox is kept only once a pass has started.
 * @param fresh Builds an app afresh.
 * @param passed Builds an app after a pass has filled its informer.
 * @param get Reads a URL of an app.
 * @param repeat How many cold reads each is measured over.
 */
const cardReads = async (
  fresh: () => Promise<Built>,
  passed: () => Promise<Built>,
  get: (app: App, url: string) => Promise<unknown>,
  repeat: number,
) => ({
  inbox: await overApps(fresh, (app) => get(app, INBOX_URL), repeat),
  inboxAfterPass: await overApps(passed, (app) => get(app, INBOX_URL), repeat),
  cardPage: await overApps(passed, (app) => get(app, CARD_PAGE_URL), repeat),
  cardCounts: await overApps(passed, (app) => get(app, CARD_COUNTS_URL), repeat),
});

/** The lists of the whole store a page at a time: the runs at the default page and at 100, and the files their steps left. */
const listReads = async (fresh: () => Promise<Built>, get: (app: App, url: string) => Promise<unknown>, repeat: number) => ({
  runList: await overApps(fresh, (app) => get(app, '/api/runs'), repeat),
  runListHundred: await overApps(fresh, (app) => get(app, '/api/runs?limit=100'), repeat),
  productList: await overApps(fresh, (app) => get(app, '/api/products'), repeat),
});

/** The measure on the copy at `root`: `wf`, the workflows' store, and `ae`, the runtime's. */
async function measure(asked: Asked, root: string, fence: Fence) {
  const { wf, env } = copyEnvOf(root);
  const token = await seatedOn(wf);
  const get = (app: App, url: string) => getJson(app, url, token);
  fence.arm('read');
  const orch = await import('agent-orchestrator');
  const api = await import('api/app');
  const place = readOnlyPlace(orch.builtinGitPlace);
  const fresh = () => appOver(api, orch, place, env);
  const { repeat } = asked;
  const first = await fresh();
  const { runs: listing, unjudged } = await everyRun((url) => get(first.app, url));
  const finishedRun = newestOf(listing, true);
  const openRun = newestOf(listing, false);
  const cards = ((await get(first.app, INBOX_URL)) as { items: { status: { runs: readonly string[] } }[] }).items;
  const factory = ((await get(first.app, '/api/factories?limit=500')) as { items: { metadata: { name: string } }[] }).items
    .map((f) => f.metadata.name)
    .find((name) => (asked.factory === undefined ? name !== 'default' : name === asked.factory));
  await first.runtime.dispose();
  const ofFactory = (url: (name: string) => string) =>
    factory === undefined ? null : overApps(fresh, (app) => get(app, url(encodeURIComponent(factory))), repeat);
  const feed = feedOf(wf);
  const passed = passedOver(orch, place, fence, env, wf, fresh);
  const objectOf = (id: string | null, over = fresh) =>
    id === null ? null : overApps(over, (app) => get(app, `/api/runs/${encodeURIComponent(id)}`), repeat);
  const measures: Record<MeasureKey, Measured | null> = {
    ...(await listReads(fresh, get, repeat)),
    runSummaries: await overApps(fresh, (app) => get(app, '/api/runs?fieldSelector=status.state!%3Dfinished'), repeat),
    ...(await statsReads(fresh, get, repeat, () => statsRecordingMeasured(orch, place, fence, env), statsScope(factory))),
    finishedRun: await objectOf(finishedRun),
    openRun: await objectOf(openRun),
    ...(await stepReads(fresh, get, finishedRun ?? openRun, repeat)),
    feedFromCursor: await overApps(fresh, (app) => feedStreamed(app, feed, token), repeat),
    tickPass: null,
    tickPassInformed: null,
    runListAfterPass: await overApps(passed, (app) => get(app, '/api/runs'), repeat),
    openRunAfterPass: await objectOf(openRun, passed),
    ...(await cardReads(fresh, passed, (app, url) => get(app, url), repeat)),
    chatHistory: null,
    chatBeatBefore: null,
    chatFoldStep: null,
    factoryList: await overApps(fresh, (app) => get(app, '/api/factories?limit=500'), repeat),
    factoryGet: await ofFactory((f) => `/api/factories/${f}`),
    factoryCommands: await ofFactory((f) => `/api/factories/${f}/commands`),
    scheduleList: await ofFactory((f) => `/api/namespaces/${f}/schedules`),
    hireList: await ofFactory((f) => `/api/namespaces/${f}/hires`),
    volumeList: await ofFactory((f) => `/api/namespaces/${f}/volumes`),
    mcpServerList: await ofFactory((f) => `/api/namespaces/${f}/mcpservers`),
    libraryAddList: await ofFactory((f) => `/api/namespaces/${f}/libraryadds`),
    ...(await factoryLists(ofFactory)),
    libraryAgents: await overApps(fresh, (app) => get(app, '/api/agents?limit=500'), repeat),
    librarySkills: await overApps(fresh, (app) => get(app, '/api/skills?limit=500'), repeat),
    ceilings: await overApps(fresh, (app) => get(app, '/api/daemon?include=ceilings'), repeat),
    ceilingsAfterPass: await overApps(passed, (app) => get(app, '/api/daemon?include=ceilings'), repeat),
    ...(await rolesReads(fresh, get, repeat)),
  };
  const chat = await chatMeasured(orch, place, fence, env, repeat);
  Object.assign(measures, chat.measures);
  const { measured, pass } = await tickMeasured(orch, place, fence, env, wf, repeat);
  measures.tickPass = measured;
  measures.tickPassInformed = (await tickMeasured(orch, place, fence, env, wf, repeat, true)).measured;
  fence.disarm();
  const rows = (await import('./test/store.ts')).taskRowsCounted(wf);
  return {
    counts: {
      runs: filesOf(path.join(wf, 'runs'), '.json').length + filesOf(path.join(wf, 'imported', 'runs'), '.json').length,
      finishedRuns: listing.filter((r) => FINISHED.has(r.status)).length,
      openRuns: listing.filter((r) => !FINISHED.has(r.status)).length,
      tasks: rows.tasks,
      journalBytes: rows.bytes,
      feedLines: feed.lines,
      cards: { listed: cards.length, started: cards.filter((c) => c.status.runs.length > 0).length },
      unreadable: { runs: unjudged, passLines: pass?.unreadable?.length ?? 0 },
      ...(await storeCounts(wf)),
    },
    asked: { factory: factory ?? null, finishedRun, openRun, feedCursor: feed.cursor, feedLinesRead: feed.read, chat: chat.asked },
    measures,
  };
}

/**
 * The writing of every run's stats rows on the copy (`statsRecorded`), over an engine that reads the journals as a pass does: the
 * cold call is the one journal walk the stats now cost, which writes the rows of each finished run; the warm call, with the rows standing,
 * walks none.
 * @param orch The orchestrator's entry.
 * @param place The place the copy is read through.
 * @param fence The fence armed while it runs.
 * @param env The copy's environment.
 */
async function statsRecordingMeasured(orch: Orchestrator, place: Place, fence: Fence, env: CopyEnv) {
  const program = orch.statsRecorded().pipe(Effect.provide(Layer.merge(orch.PlaceService.layer(place), orch.storeConfigLayer(env))));
  const recorded = () => orch.runWith(passEngine(orch.engine(env), fence), program);
  const cold = await timed(recorded);
  const warm = await timed(recorded);
  return { cold, warm } satisfies Measured;
}

/**
 * The Roles page's reads, and the standing tokens: the calls no role granted and the users, each alone, and both asked together with
 * `GET /api/stats`, as the page asks them beside a stats tab.
 * @param fresh Makes a fresh app over the copy.
 * @param get Reads one URL over an app, as JSON.
 * @param repeat How many cold and warm calls to time.
 */
const rolesReads = async (fresh: () => Promise<Built>, get: (app: App, url: string) => Promise<unknown>, repeat: number) => ({
  tokenList: await overApps(fresh, (app) => get(app, '/api/tokens'), repeat),
  ungrantedList: await overApps(fresh, (app) => get(app, '/api/ungrantedcalls?limit=500'), repeat),
  userList: await overApps(fresh, (app) => get(app, '/api/users?limit=500'), repeat),
  rolesBesideStats: await rolesBesideStats(fresh, get, repeat),
});

/** The two Roles reads timed together while a stats read runs beside them; each stats read is waited for after the time is taken. */
const rolesBesideStats = (fresh: () => Promise<Built>, get: (app: App, url: string) => Promise<unknown>, repeat: number) => {
  let stats: Promise<unknown> = Promise.resolve();
  const read = async (app: App) => {
    stats = get(app, '/api/stats');
    return Promise.all([get(app, '/api/ungrantedcalls?limit=500'), get(app, '/api/users?limit=500')]);
  };
  return overApps(fresh, read, repeat, () => stats);
};

/**
 * The query the views of `GET /api/stats` are asked with: the last 30 days, and the factory's own runs where the copy has one, as a tab
 * of the Stats page asks them, the range their bars are set for.
 * @param factory The copy's factory, undefined where it has none.
 */
const statsScope = (factory: string | undefined) =>
  `&from=${new Date(Date.now() - 29 * 86_400_000).toISOString().slice(0, 10)}${factory === undefined ? '' : `&ofFactory=${encodeURIComponent(factory)}`}`;

/** `GET /api/stats`, which only reads the rows the pass wrote, asked as the other reads are. */
const statsReads = async (
  fresh: () => Promise<Built>,
  get: (app: App, url: string) => Promise<unknown>,
  repeat: number,
  recorded: () => Promise<Measured>,
  scope: string,
) => ({
  statsRecording: await recorded(),
  stats: await overApps(fresh, (app) => get(app, '/api/stats'), repeat),
  statsHeadline: await overApps(fresh, (app) => get(app, `/api/stats?view=headline${scope}`), repeat),
  statsOverview: await overApps(fresh, (app) => get(app, `/api/stats?view=overview${scope}`), repeat),
  statsSteps: await overApps(fresh, (app) => get(app, `/api/stats?view=steps${scope}`), repeat),
  statsAgents: await overApps(fresh, (app) => get(app, `/api/stats?view=agents${scope}`), repeat),
  statsSkills: await overApps(fresh, (app) => get(app, `/api/stats?view=skills${scope}`), repeat),
  statsChecks: await overApps(fresh, (app) => get(app, `/api/stats?view=checks${scope}`), repeat),
});

/** What the copy at `wf` holds that the counts name beside the runs: the records the Run model refuses, and the rows of the stats. */
const storeCounts = async (wf: string) => ({ invariantRefusals: await invariantRefusals(wf), statsRecords: await statsRecordsOf(wf) });

/**
 * The rows the copy at `wf` holds of its finished runs' stats (`run_facts`, with the rows of their tries): the runs, their bytes in all
 * and the largest run's.
 * @param wf The store's root.
 */
export async function statsRecordsOf(wf: string) {
  const db = new DatabaseSync(path.join(wf, 'db', 'state.db'), { readOnly: true });
  try {
    const sizes = db
      .prepare(
        'SELECT length(f.doc) + COALESCE((SELECT SUM(COALESCE(length(t.doc), 0) + 64) FROM tries t WHERE t.run = f.run), 0) AS bytes FROM run_facts f',
      )
      .all()
      .map((row) => Number(row['bytes']));
    return { count: sizes.length, bytes: sizes.reduce((n, size) => n + size, 0), largestBytes: Math.max(0, ...sizes) };
  } finally {
    db.close();
  }
}

/** The commit the checkout of this file is at, or `unknown`. */
export const commitHere = () => {
  try {
    return execFileSync('git', ['rev-parse', 'HEAD'], {
      cwd: import.meta.dirname,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
  } catch {
    return 'unknown';
  }
};

/** What the machine is, as the report says it. */
export const machineNow = () => {
  const cpus = os.cpus();
  return {
    cpu: cpus[0]?.model ?? 'unknown',
    cores: cpus.length,
    memoryBytes: os.totalmem(),
    node: process.version,
    platform: process.platform,
    load: Number((os.loadavg()[1] ?? 0).toFixed(2)),
  };
};

/**
 * The largest run record of the copy at `wf`, as a file before the keyspace's import (`runs/<id>.json`), beside the most a record of the
 * keyspace holds: a record above it stops the import whole. Null where the copy keeps no run file.
 * @param wf The copy of the workflows' store.
 * @param ceiling The most bytes a record of the keyspace holds.
 */
export function largestRecord(wf: string, ceiling: number) {
  const sized = filesOf(path.join(wf, 'runs'), '.json').map((name) => ({
    id: name.slice(0, -'.json'.length),
    bytes: fs.statSync(path.join(wf, 'runs', name)).size,
  }));
  const largest = sized.reduce<{ id: string; bytes: number } | null>(
    (max, one) => (max === null || one.bytes > max.bytes ? one : max),
    null,
  );
  return largest === null ? null : { ...largest, ceiling };
}

/** The files of the folder `dir`, by name; none where it is not there. */
const plainFilesOf = (dir: string) =>
  fs.existsSync(dir) ? fs.readdirSync(dir, { withFileTypes: true }).flatMap((d) => (d.isFile() ? [d.name] : [])) : [];

/**
 * How many run files of the copy at `wf` an import reads into records: each `runs/<id>.json`, each ask under `runs/<id>.asks/` and its
 * `done/`, and each claim of `started/`.
 * @param wf The copy of the workflows' store.
 */
export function runFilesIn(wf: string) {
  const runs = path.join(wf, 'runs');
  const asks = filesOf(runs, '.asks').flatMap((dir) => [
    ...plainFilesOf(path.join(runs, dir)),
    ...plainFilesOf(path.join(runs, dir, 'done')),
  ]);
  return filesOf(runs, '.json').length + asks.length + filesOf(path.join(wf, 'started'), '.json').length;
}

/**
 * The copy at `wf` imported into its keyspace, as the store's first open after the upgrade imports it: its Run door opened at its root
 * (`RunDoor`, `StoreRoot`) and its runs listed. How long it took, the run files it read into records, and the largest run record it
 * read. Before the fence is armed: the import writes the copy's keyspace and moves its files aside under `imported/`, which is the
 * copy's alone.
 * @param wf The copy of the workflows' store.
 */
async function keyspaceImported(wf: string) {
  const { RECORD_CEILING, RunDoor, StoreRoot } = await import('agent-orchestrator');
  const largest = largestRecord(wf, RECORD_CEILING);
  const records = runFilesIn(wf);
  const t0 = performance.now();
  await Effect.runPromise(
    Effect.provideService(
      Effect.flatMap(RunDoor, (door) => door.runs.ids()),
      StoreRoot,
      wf,
    ),
  );
  return { ms: performance.now() - t0, records, largest };
}

/** The report on the stores `asked` names, copied into `root` and measured there, the fence over every read. */
async function reportOn(asked: Asked, root: string, commit: string) {
  const t0 = performance.now();
  const wf = copyStore(asked.from, path.join(root, 'wf'));
  const ae = copyStore(asked.engine, path.join(root, 'ae'), AE_LEFT_OUT);
  const copy = {
    files: wf.files + ae.files,
    bytes: wf.bytes + ae.bytes,
    ms: performance.now() - t0,
    leftOut: [...wf.leftOut, ...ae.leftOut.map((p) => `engine store's ${p}`)],
  };
  const keyspace = await keyspaceImported(path.join(root, 'wf'));
  const fence = installFence([root]);
  let measured: Awaited<ReturnType<typeof measure>>;
  try {
    measured = await measure(asked, root, fence);
  } finally {
    fence.uninstall();
  }
  const spawned: Record<string, number> = {};
  for (const s of fence.spawned) {
    const key = `${s.verdict === 'other' ? s.command.split(' ')[0] : s.verdict} (${s.on})`;
    spawned[key] = (spawned[key] ?? 0) + 1;
  }
  const { repeat } = asked;
  const [from, engine] = [rootAsWritten(asked.from), rootAsWritten(asked.engine)];
  const date = new Date().toISOString();
  return {
    machine: machineNow(),
    commit,
    date,
    repeat,
    from,
    engine,
    copy,
    keyspace,
    ...measured,
    spawned,
    placeRefused: { ...placeRefused },
    refusals: fence.refusals,
  };
}

/** Run the command on `args`: the exit code. */
export async function main(args: readonly string[]) {
  const asked = argsOf(args, process.env);
  const said = (words: string, code: number) => {
    process.stderr.write(`store-measure: ${words}\n`);
    return code;
  };
  if (typeof asked === 'string') return said(asked, 2);
  if (typeof (globalThis as { gc?: unknown }).gc !== 'function')
    return said(
      `run node with --expose-gc, which the heap is measured after: node --expose-gc ${path.relative(process.cwd(), import.meta.filename)}`,
      2,
    );
  const tmp = os.tmpdir();
  const inside = destinationRefusal(tmp, [asked.from, asked.engine]);
  if (inside) return said(inside, 2);
  let baseline: StoreMeasure | undefined;
  if (asked.compare !== undefined) {
    try {
      baseline = JSON.parse(fs.readFileSync(asked.compare, 'utf8')) as StoreMeasure;
    } catch (err) {
      return said(`--compare ${asked.compare} does not read as a report: ${(err as Error).message}; name a file --json wrote`, 2);
    }
  }
  const commit = commitHere();
  const root = fs.mkdtempSync(path.join(tmp, 'store-measure-'));
  try {
    const report = await reportOn(asked, root, commit);
    process.stdout.write(`${rendered(report)}\n`);
    if (baseline) process.stdout.write(`\n${comparedWith(report, baseline)}\n`);
    if (report.refusals.length) {
      for (const r of report.refusals) process.stderr.write(`store-measure: refused on a ${r.on}: ${r.kind} ${r.what}\n`);
      return said(
        'the measure refused itself: a read reached past the copy, as above. Nothing was written: find what asked it, and run it again',
        1,
      );
    }
    if (asked.json !== undefined) {
      fs.mkdirSync(path.dirname(asked.json), { recursive: true });
      fs.writeFileSync(asked.json, `${JSON.stringify(report, null, 2)}\n`);
    }
    return 0;
  } finally {
    removedStore(root);
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === import.meta.filename) process.exit(await main(process.argv.slice(2)));
