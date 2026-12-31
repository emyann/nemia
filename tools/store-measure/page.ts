/**
 * What opening a run's page costs, measured in a real browser on a store of its own: `node tools/store-measure/page.ts [--rounds 5]
 * [--repeat 5] [--board <dir>] [--json <file>] [--compare <page.json>]`, or of a run of a real store, on a copy of it: `… --from <wf-root>
 * --run <id>`.
 *
 * It seeds a throwaway store in the temp folder with one finished build run of `--rounds` rounds (`seed.ts --rounds`, never the live
 * store; a run whose steps work in folders of the store), or copies the store `--from` names (`copyStore`), builds the board into the
 * same folder unless `--board` names a built one, which it copies there, serves both from the api's own process (`main.ts --no-tick`,
 * the board's files and `/api` on one origin with the build's precompressed copies, as a person's daemon sends them) and
 * opens the run's page `--repeat` times in Chromium, each visit in a browser context of its own, so each is cold. It counts what the
 * browser saw: requests and bytes on the wire (headers and the encoded body, pictures included) by where they went (`page-figures.ts`),
 * and three times from the navigation: the first contentful paint, the run's title in the page, and the page settled (no request but an
 * event stream in flight for 1.5 s). The loopback has no network in it: requests and bytes are the figures, times are read beside the
 * machine's load. The api's process is fenced over the copy and its reads counted (`counting.ts`): what each visit read of the disk by what
 * each path is (`paths.ts`) and of the database by table, the same for each address of the api the page asked, alone, and for the run list
 * (`LIST_CALLS` times); a refusal of the fence is the measure's, exit 1. A build leaves the workspace as it found it, and is refused,
 * exit 1, where it did not. It needs Chromium once:
 * `npx playwright install chromium`. Exit 2 for what it cannot be called with.
 */
import { execFileSync, spawn, type ChildProcess } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { chromium, type Request } from 'playwright';
import { removedStore } from './clean.ts';
import type { CountsSaid } from './counting.ts';
import { childEnvOf } from './daemon.ts';
import { copyStore, destinationRefusal } from './fence.ts';
import {
  classOf,
  comparedWith,
  routeOf,
  visitFiguresOf,
  pageMeasureRead,
  rendered,
  routesOf,
  spreadsOf,
  type Observed,
  type PageMeasure,
  type Served,
  type ServedRead,
  type Times,
  type VisitFigures,
} from './page-figures.ts';
import { readsByKind, storesOf, type Counted } from './paths.ts';
import { commitHere, machineNow, rootAsWritten, seatedOn } from './report.ts';
import { ROUNDS_RUN } from './rounds.ts';
import { SEEDED_FACTORY, seeded } from './seed.ts';

/** What the page measure was asked. */
export type PageAsked = {
  rounds: number;
  repeat: number;
  board: string | undefined;
  json: string | undefined;
  compare: string | undefined;
  /** The run to open and the store to copy it from, or undefined for the seed's own. */
  of: { from: string; run: string } | undefined;
};

const USAGE =
  'usage: node tools/store-measure/page.ts [--rounds N | --from <wf-root> --run <id>] [--repeat N] [--board <dir>] [--json <file>] [--compare <page.json>]';
const FLAGS = ['--rounds', '--repeat', '--board', '--json', '--compare', '--from', '--run'];

/** The viewport of every visit. */
export const VIEWPORT = { width: 1440, height: 900 } as const;

const CHECKOUT = path.resolve(import.meta.dirname, '..', '..');
const WEB = path.join(CHECKOUT, 'apps', 'web');
const API = path.join(CHECKOUT, 'apps', 'api');

/** How long the build, the api's start and a page's title may take. */
const BUILD_MS = 5 * 60_000;
const LISTEN_MS = 30_000;
const TITLE_MS = 60_000;
const STOP_MS = 10_000;

/** How long nothing but an event stream may be in flight for a page to count as settled, and how long to wait for that. */
const QUIET_MS = 1500;
const SETTLE_MS = 60_000;

/** How many seconds the server's reads are counted with no page open, and how many times the run list is asked. */
const QUIET_SECONDS = 10;
const LIST_CALLS = 3;

/** The run to open and the store to copy, as `--from`, `--run` and `--rounds` were given, or the words that refuse them. */
function storeAsked(from: string | undefined, run: string | undefined, rounds: string | undefined) {
  if (from === undefined && run === undefined) return undefined;
  if (from === undefined || run === undefined)
    return `--from and --run go together: the store to copy, and the run of it to open. ${USAGE}`;
  if (rounds !== undefined) return `--rounds is the seed's, and --from opens a run already there. ${USAGE}`;
  if (!fs.existsSync(path.join(from, 'db', 'state.db')))
    return `--from ${from} holds no db/state.db: name a store, or a copy of one. ${USAGE}`;
  const inside = destinationRefusal(os.tmpdir(), [from]);
  return inside ?? { from: path.resolve(from), run };
}

/**
 * The arguments, or the words that say how to call the page measure.
 * @param args The command's arguments.
 */
export function pageArgsOf(args: readonly string[]) {
  const given: Record<string, string> = {};
  for (let i = 0; i < args.length; i += 2) {
    const flag = args[i] ?? '';
    if (!FLAGS.includes(flag)) return `${flag} is not a flag of the page measure. ${USAGE}`;
    const value = args[i + 1];
    if (value === undefined || value.startsWith('--')) return `${flag} takes a value. ${USAGE}`;
    given[flag] = value;
  }
  const counts: Record<string, number> = {};
  for (const flag of ['--rounds', '--repeat']) {
    const text = given[flag] ?? '5';
    if (!/^\d+$/.test(text) || Number(text) < 1) return `${flag} ${text} is not a whole number from 1: ${flag} 5. ${USAGE}`;
    counts[flag] = Number(text);
  }
  const board = given['--board'];
  if (board !== undefined && !fs.existsSync(path.join(board, 'index.html')))
    return `--board ${board} holds no index.html: name a built board (npm run build in apps/web) or leave --board out to build one. ${USAGE}`;
  const compare = given['--compare'];
  if (compare !== undefined && !fs.existsSync(compare)) return `--compare ${compare} is not there: name a file --json wrote. ${USAGE}`;
  const of = storeAsked(given['--from'], given['--run'], given['--rounds']);
  if (typeof of === 'string') return of;
  return {
    rounds: counts['--rounds'],
    repeat: counts['--repeat'],
    board: board === undefined ? undefined : path.resolve(board),
    json: given['--json'],
    compare,
    of,
  } satisfies PageAsked;
}

const status = () => execFileSync('git', ['status', '--porcelain'], { cwd: CHECKOUT, encoding: 'utf8' });

/**
 * Builds the web app into `dist` and leaves the workspace as it was: the route tree the build rewrites is put back, and a `git status`
 * that changed over the build is refused.
 * @param dist The folder the board is built into.
 * @param flags What the build is asked besides: its source maps, its manifest.
 */
export function built(dist: string, flags: readonly string[] = []) {
  const tree = path.join(WEB, 'src', 'routeTree.gen.ts');
  const kept = fs.readFileSync(tree);
  const before = status();
  try {
    execFileSync(
      process.execPath,
      [path.join(CHECKOUT, 'node_modules', 'vite-plus', 'bin', 'vp'), 'build', '--outDir', dist, '--emptyOutDir', ...flags],
      { cwd: WEB, stdio: 'pipe', timeout: BUILD_MS },
    );
  } catch (err) {
    const { stdout, stderr } = err as { stdout?: Buffer; stderr?: Buffer };
    throw new Error(
      `the web app did not build: ${String(stdout ?? '')}${String(stderr ?? '')}. Fix the build, or name a built board with --board <dir>`,
      {
        cause: err,
      },
    );
  } finally {
    if (!fs.readFileSync(tree).equals(kept)) fs.writeFileSync(tree, kept);
  }
  const after = status();
  if (after !== before)
    throw new Error(
      `the build changed the workspace, which a measure never does: git status was ${JSON.stringify(before)} and is ${JSON.stringify(after)}. Put it back`,
    );
}

/**
 * The api over the store, started in a child on a port of its own, and where it listens.
 * @param root The folder holding the store.
 * @param board The built board it serves.
 */
async function apiStarted(root: string, board: string) {
  const orch = await import('agent-orchestrator');
  const env = childEnvOf(root, [...orch.SESSION_VARIABLES, ...orch.SERVING_VARIABLES]);
  const bin = path.join(root, 'bin');
  Object.assign(env, {
    STORE_MEASURE_ROOT: root,
    PORT: '0',
    NEMIA_BOARD_DIR: board,
    OTEL_EXPORTER_OTLP_ENDPOINT: '',
    NEMIA_BIND: '',
    WF_EXPOSED: '',
    WF_SERVED_NAMES: '',
    PATH: (env.PATH ?? '')
      .split(path.delimiter)
      .filter((dir) => dir === bin || !fs.existsSync(path.join(dir, 'claude')))
      .join(path.delimiter),
  });
  const child = spawn(
    process.execPath,
    ['--import', path.join(import.meta.dirname, 'counting.ts'), path.join(API, 'src', 'main.ts'), '--no-tick'],
    { cwd: API, env, stdio: ['ignore', 'pipe', 'pipe', 'ipc'] },
  );
  let said = '';
  const origin = await new Promise<string>((resolve, reject) => {
    const bound = setTimeout(
      () => reject(new Error(`the api did not say where it listens within ${LISTEN_MS / 1000} s: ${said.slice(-600)}`)),
      LISTEN_MS,
    );
    const read = (chunk: Buffer) => {
      said += chunk.toString();
      const m = /api listening on (http:\/\/127\.0\.0\.1:\d+)/.exec(said);
      if (m?.[1]) {
        clearTimeout(bound);
        resolve(m[1]);
      }
    };
    child.stdout?.on('data', read);
    child.stderr?.on('data', read);
    child.on('exit', (code, signal) => {
      clearTimeout(bound);
      reject(new Error(`the api ended (${signal ?? `code ${code}`}) before it listened: ${said.slice(-600)}`));
    });
  }).catch((err: unknown) => {
    child.kill('SIGKILL');
    throw err;
  });
  return { child, origin };
}

/**
 * Ends the api by the handle kept: SIGTERM, then SIGKILL, and resolves once it is gone.
 * @param child The api's process.
 */
const stopped = (child: ChildProcess) =>
  new Promise<void>((resolve) => {
    if (child.exitCode !== null || child.signalCode !== null) return resolve();
    const kill = setTimeout(() => child.kill('SIGKILL'), STOP_MS);
    child.once('exit', () => {
      clearTimeout(kill);
      resolve();
    });
    child.kill('SIGTERM');
  });

/** What the api's process has counted so far, asked over its channel. */
const countsOf = (child: ChildProcess) =>
  new Promise<Counted & Pick<CountsSaid, 'refusals'>>((resolve) => {
    child.once('message', (said) => {
      const { reads, looks, tables, refusals } = said as CountsSaid;
      resolve({ reads: new Map(reads), looks: new Map(looks), tables: new Map(tables), refusals });
    });
    child.send('counts');
  });

/** `act` made, with what the api's process read meanwhile. */
async function readDuring<T>(child: ChildProcess, stores: readonly string[], act: () => Promise<T>) {
  const was = await countsOf(child);
  const value = await act();
  return { value, read: readsByKind(await countsOf(child), was, stores) };
}

/** The body of `GET url` under the person's `token`, thrown where it is not a 200. */
async function asked200(url: string, token: string) {
  const res = await fetch(url, { headers: { authorization: `Bearer ${token}` } });
  const body = await res.text();
  if (res.status !== 200) throw new Error(`GET ${url} answered ${res.status} on the copy: ${body.slice(0, 300)}`);
  return body;
}

/** One read of the api asked alone, and what the server read to answer it. */
async function askedAlone(child: ChildProcess, stores: readonly string[], url: string, token: string, run: string) {
  const { value, read } = await readDuring(child, stores, () => asked200(url, token));
  return { route: routeOf(url, run), bytes: Buffer.byteLength(value), read } satisfies ServedRead;
}

/** The run a visit opens: its id, its factory, words of its title the page shows, and how many steps it has. */
type Opened = { run: string; factory: string; title: string; steps: number };

/** What the page of the run `run` is opened at and waited for, read off the api: the first line of its brief, less its area. */
async function openedOf(origin: string, token: string, run: string) {
  const { metadata, spec } = JSON.parse(await asked200(`${origin}/api/runs/${run}`, token)) as {
    metadata: { namespace: string };
    spec: { brief: string; steps: unknown[] };
  };
  const line = spec.brief.split('\n')[0] ?? '';
  return { run, factory: metadata.namespace, title: line.replace(/^[\w-]+: /, ''), steps: spec.steps.length } satisfies Opened;
}

/** One visit: the run's page in a browser of its own, cold, until its title is in it and it is quiet. */
async function visited(
  browser: import('playwright').Browser,
  origin: string,
  token: string,
  cookie: string,
  { run, factory, title }: Opened,
) {
  const context = await browser.newContext({ viewport: { ...VIEWPORT }, deviceScaleFactor: 1, colorScheme: 'dark' });
  try {
    await context.addCookies([{ name: cookie, value: token, url: origin, httpOnly: true, sameSite: 'Strict' }]);
    const page = await context.newPage();
    const seen = new Map<Request, Observed>();
    let lastBusy = performance.now();
    let flying = 0;
    const busy = (r: Request) => r.resourceType() !== 'eventsource';
    page.on('request', (r) => {
      seen.set(r, { url: r.url(), resourceType: r.resourceType(), finished: false, failed: false, sizes: null });
      if (busy(r)) flying++;
      lastBusy = performance.now();
    });
    const done = (r: Request) => {
      if (busy(r)) flying--;
      lastBusy = performance.now();
    };
    const pending: Promise<void>[] = [];
    page.on('requestfinished', (r) => {
      done(r);
      pending.push(
        r.sizes().then((sizes) => {
          const one = seen.get(r);
          if (one) Object.assign(one, { finished: true, sizes });
        }),
      );
    });
    page.on('requestfailed', (r) => {
      done(r);
      const one = seen.get(r);
      if (one) one.failed = true;
    });
    const t0 = performance.now();
    await page.goto(`${origin}/factories/${factory}/runs/${run}`, { waitUntil: 'commit' });
    const ready = await page
      .waitForFunction((text) => (document.body?.innerText.includes(text) ? performance.now() : false), title, { timeout: TITLE_MS })
      .catch((err: unknown) => {
        throw new Error(
          `the run's title "${title}" never appeared in the page within ${TITLE_MS / 1000} s: ${(err as Error).message}. Open ${origin} by hand with the store measured and read what the page says`,
          { cause: err },
        );
      });
    const readyMs = (await ready.jsonValue()) as number;
    let settledMs: number | null = null;
    while (performance.now() - t0 < SETTLE_MS) {
      if (flying <= 0 && performance.now() - lastBusy >= QUIET_MS) {
        settledMs = lastBusy - t0;
        break;
      }
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    await Promise.all(pending);
    const firstDrawMs = await page.evaluate(
      () => performance.getEntriesByType('paint').find((e) => e.name === 'first-contentful-paint')?.startTime ?? null,
    );
    const observed = [...seen.values()];
    const times: Times = { firstDrawMs, readyMs, settledMs };
    return { observed, figures: visitFiguresOf(observed, origin, times) satisfies VisitFigures, run };
  } finally {
    await context.close();
  }
}

/** The seed's rounds run written into `store`: what the seed says of it. */
async function seededRun(store: string, rounds: number) {
  const seed = await seeded({ out: store, finished: 0, open: 0, batch: 1, rounds, headers: 0 }, (line) =>
    process.stderr.write(`${line}\n`),
  );
  if (!seed.rounds) throw new Error('the seed wrote no rounds run: run seed.ts --rounds N by hand and read what it says');
  return seed.rounds;
}

/** What the server reads with no page open, for each address of the api `observed` asked, alone, and for the run list. */
async function servedAlone(
  child: ChildProcess,
  stores: readonly string[],
  origin: string,
  token: string,
  { run, factory }: Opened,
  observed: readonly Observed[],
) {
  const { read: quiet } = await readDuring(child, stores, () => new Promise((resolve) => setTimeout(resolve, QUIET_SECONDS * 1000)));
  const asked = new Set(observed.filter((o) => o.finished && classOf(o.url, o.resourceType, origin) === 'api').map((o) => o.url));
  const routes: ServedRead[] = [];
  for (const url of asked) routes.push(await askedAlone(child, stores, url, token, run));
  const lists: ServedRead[] = [];
  for (const url of [`${origin}/api/runs?limit=50`, `${origin}/api/namespaces/${factory}/runs?limit=50`])
    for (let i = 0; i < LIST_CALLS; i++) lists.push(await askedAlone(child, stores, url, token, run));
  routes.sort((a, b) => b.read.reads - a.read.reads || b.read.rows - a.read.rows || a.route.localeCompare(b.route));
  return { quietSeconds: QUIET_SECONDS, quiet, routes, lists } satisfies Omit<Served, 'visits'>;
}

/** Chromium, started, or the error that says how to install it. */
const chromiumStarted = () =>
  chromium.launch().catch((err: unknown) => {
    throw new Error(`Chromium did not start: ${(err as Error).message}. Install it once with: npx playwright install chromium`, {
      cause: err,
    });
  });

/**
 * The page opened `asked.repeat` times and what the server read meanwhile, then its reads asked alone; thrown where the fence over the
 * api refused anything.
 */
async function measuredOver(
  { child, origin }: Awaited<ReturnType<typeof apiStarted>>,
  browser: import('playwright').Browser,
  asked: PageAsked,
  store: string,
  token: string,
) {
  const { TOKEN_COOKIE } = await import('objects');
  const stores = storesOf(store, asked.of?.from, process.env);
  const run =
    asked.of === undefined
      ? { run: ROUNDS_RUN, factory: SEEDED_FACTORY, title: `Measure a build run of ${asked.rounds} rounds`, steps: 4 }
      : await openedOf(origin, token, asked.of.run);
  const visits: Awaited<ReturnType<typeof visited>>[] = [];
  const reads: Served['visits'] = [];
  for (let i = 0; i < asked.repeat; i++) {
    const { value, read } = await readDuring(child, stores, () => visited(browser, origin, token, TOKEN_COOKIE, run));
    visits.push(value);
    reads.push(read);
  }
  const alone = await servedAlone(child, stores, origin, token, run, visits.at(-1)?.observed ?? []);
  const { refusals } = await countsOf(child);
  if (refusals.length > 0)
    throw new Error(
      `the measure refused itself, the api having reached past the copy: ${refusals.map((r) => `${r.kind} ${r.what}`).join('; ')}. Find what asked it, and run it again`,
    );
  return { run, visits, served: { visits: reads, ...alone } satisfies Served };
}

/**
 * Run the command on `args`: the exit code.
 * @param args The command's arguments.
 */
export async function main(args: readonly string[]) {
  const asked = pageArgsOf(args);
  const refused = (words: string, code: number) => {
    process.stderr.write(`store-measure page: ${words}\n`);
    return code;
  };
  if (typeof asked === 'string') return refused(asked, 2);
  const before = asked.compare === undefined ? undefined : readOrNull(asked.compare);
  if (before instanceof Error) return refused(before.message, 2);
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'store-measure-page-'));
  let api: ChildProcess | undefined;
  let browser: import('playwright').Browser | undefined;
  try {
    const store = path.join(tmp, 'store');
    const seed = asked.of === undefined ? await seededRun(store, asked.rounds) : null;
    if (asked.of !== undefined) copyStore(asked.of.from, path.join(store, 'wf'));
    const dist = path.join(store, 'dist');
    if (asked.board === undefined) built(dist);
    else fs.cpSync(asked.board, dist, { recursive: true });
    const token = await seatedOn(path.join(store, 'wf'));
    const started = await apiStarted(store, dist);
    api = started.child;
    browser = await chromiumStarted();
    const { run, visits, served } = await measuredOver(started, browser, asked, store, token);
    const figures = visits.map((v) => v.figures);
    const report: PageMeasure = {
      machine: machineNow(),
      commit: commitHere(),
      date: new Date().toISOString(),
      board: {
        indexDigest: createHash('sha256')
          .update(fs.readFileSync(path.join(dist, 'index.html')))
          .digest('hex')
          .slice(0, 16),
      },
      seed:
        seed === null
          ? null
          : { run: ROUNDS_RUN, rounds: asked.rounds, pictures: { count: seed.pictures.count, bytes: seed.pictures.bytes } },
      ...(asked.of === undefined ? {} : { of: { from: rootAsWritten(asked.of.from), run: run.run, steps: run.steps } }),
      viewport: { ...VIEWPORT },
      visits: figures,
      figures: spreadsOf(figures),
      routes: routesOf(
        visits.map((v) => v.observed),
        started.origin,
        run.run,
      ),
      served,
    };
    process.stdout.write(before ? comparedWith(report, before) : rendered(report));
    if (asked.json !== undefined) {
      fs.mkdirSync(path.dirname(path.resolve(asked.json)), { recursive: true });
      fs.writeFileSync(asked.json, `${JSON.stringify(report, null, 2)}\n`);
    }
    return 0;
  } catch (err) {
    return refused((err as Error).message, 1);
  } finally {
    await browser?.close();
    if (api) await stopped(api);
    removedStore(tmp);
  }
}

/** The measure `--compare` names, or the error that says it is none. */
function readOrNull(file: string) {
  try {
    return pageMeasureRead(file);
  } catch (err) {
    return err as Error;
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === import.meta.filename) process.exit(await main(process.argv.slice(2)));
