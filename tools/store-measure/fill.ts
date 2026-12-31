/**
 * What giving a row to every file the steps of a store left costs, measured on a seed: `node tools/store-measure/fill.ts [--runs 575]
 * [--files 72000] [--most 2710] [--json <file>]`.
 *
 * It seeds `--runs` finished runs of four steps through the doors (`seeded`), as a daemon of before the rows leaves them, and writes
 * `--files` files in their steps' files folders, `--most` of them in the last run's, each step's closeout naming one. Then it lists the
 * runs due as the daemon's sweep does, eight a pass, those at work first, until none is due: how long that takes, the longest it holds
 * the event loop, and what the database grows by once its log is written back. A second look at the store then has to write nothing.
 *
 * On a copy of the same store it does the same with what an open client reads held open: a watch of every run, and the feed's stream,
 * which is what the board follows, and a second between two passes as the daemon rests. It counts the events and the bytes each is
 * sent, and what one pass of the daemon writes after.
 *
 * It writes in a temp folder alone, under the fence. It exits 1 where the fence refused anything, a file has no row, or the second look
 * wrote; 2 for what it cannot be called with.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { monitorEventLoopDelay } from 'node:perf_hooks';
import { DatabaseSync } from 'node:sqlite';
import { setTimeout as sleep } from 'node:timers/promises';
import { Effect } from 'effect';
import { removedStore } from './clean.ts';
import { copyStore, installFence, type Fence } from './fence.ts';
import { spreadOf, type Spread } from './loop.ts';
import { commitHere, machineNow } from './report.ts';
import { finishedId, seeded } from './seed.ts';
import { inClaudeConfig, inTempDir, passOf, serving, type Served } from './served.ts';

/** What the fill measure was asked. */
export type FillAsked = { runs: number; files: number; most: number; json?: string };

const USAGE = 'usage: node tools/store-measure/fill.ts [--runs N] [--files N] [--most N] [--json <file>]';

/** The steps of a seeded run, each with a files folder. */
const STEPS = ['plan', 'make', 'check', 'finish'] as const;

/** How many runs the daemon's sweep lists a pass. */
const RUNS_A_PASS = 8;

/** How long the daemon's sweep rests between two passes. */
const FLOOR_MS = 1_000;

/** How long a stream is quiet before what it was sent is counted. */
const QUIET_MS = 3_000;

/** What one stream was sent: its events and its bytes. */
type Sent = { events: number; bytes: number };

/** One fill: its passes, its time, the longest hold of the loop, and the rows it wrote. */
export type Fill = { ms: number; passes: Spread; held: Spread; folders: number; products: number };

/** What the fill measure reports. */
export type FillMeasure = {
  machine: ReturnType<typeof machineNow>;
  commit: string;
  date: string;
  asked: { runs: number; files: number; most: number };
  alone: Fill;
  /** The database's bytes before and after, its log written back into it. */
  db: { before: number; after: number };
  /** How many revisions a second look at every run moved the store by. */
  again: number;
  watched: Fill;
  sent: { runs: Sent; feed: Sent };
  /** What a pass of the daemon wrote after the fill, its first on a store never passed before and its second. */
  passAfter: { revisions: number; feedLines: number };
  refusals: Fence['refusals'];
};

/**
 * The arguments, or the words that say how to call the measure.
 * @param args The command's arguments.
 */
export function fillArgsOf(args: readonly string[]) {
  const given: Record<string, string> = {};
  for (let i = 0; i < args.length; i += 2) {
    const flag = args[i] ?? '';
    if (!['--runs', '--files', '--most', '--json'].includes(flag)) return `${flag} is not a flag of the fill measure. ${USAGE}`;
    const value = args[i + 1];
    if (value === undefined || value.startsWith('--')) return `${flag} takes a value. ${USAGE}`;
    given[flag] = value;
  }
  const { '--runs': runs = '575', '--files': files = '72000', '--most': most = '2710', '--json': json } = given;
  for (const [flag, text] of Object.entries({ '--runs': runs, '--files': files, '--most': most }))
    if (!/^\d+$/.test(text) || Number(text) < 1) return `${flag} ${text} is not a whole number from 1. ${USAGE}`;
  if (Number(most) > Number(files)) return `--most ${most} is more than --files ${files}: name fewer. ${USAGE}`;
  const asked: FillAsked = { runs: Number(runs), files: Number(files), most: Number(most) };
  return json === undefined ? asked : { ...asked, json: path.resolve(json) };
}

/** The files written in the steps' folders of the seed's runs: `most` in the last run's, the rest shared by the others. */
function filesLeft(wf: string, { runs, files, most }: FillAsked) {
  const folders = Array.from({ length: runs }, (_, i) => STEPS.map((step) => path.join(wf, 'runs', finishedId(i + 1), 'artifacts', step)));
  const last = folders.pop() ?? [];
  const share = (among: readonly string[], count: number) => {
    for (const [i, folder] of among.entries()) {
      const here = Math.floor(count / among.length) + (i < count % among.length ? 1 : 0);
      fs.mkdirSync(path.join(folder, 'pictures'), { recursive: true });
      for (let n = 0; n < here; n++) fs.writeFileSync(path.join(folder, n % 2 === 0 ? 'pictures' : '', `the-page-at-rest-${n}.png`), 'x');
      const closeout = { artifacts: here > 0 ? [{ path: path.join(folder, 'pictures', 'the-page-at-rest-0.png') }] : [] };
      fs.writeFileSync(path.join(folder, 'closeout.json'), JSON.stringify(closeout));
    }
  };
  share(folders.flat(), folders.length === 0 ? 0 : files - most);
  share(last, folders.length === 0 ? files : most);
}

/**
 * `ask` answered by the one row it reads of the store's database.
 * @param wf The store's folder.
 * @param ask The statement, which answers one number.
 */
export function readOf(wf: string, ask: string) {
  const db = new DatabaseSync(path.join(wf, 'db', 'state.db'));
  try {
    return Number(Object.values(db.prepare(ask).get() ?? {})[0] ?? 0);
  } finally {
    db.close();
  }
}

/** The bytes of the store's database once its log is written back into it. */
function databaseBytes(wf: string) {
  readOf(wf, 'PRAGMA wal_checkpoint(TRUNCATE)');
  return fs.statSync(path.join(wf, 'db', 'state.db')).size;
}

/** The runtime's view of a task, as far as a listing reads it. */
type Told = { readonly state: { readonly attempts: readonly { readonly closeout?: unknown }[] } };

/** The Run door's products over the served store: the runs due, and the listing of one, its closeouts read off their journals. */
const productsOf = ({ orch, env, engine }: Served) => {
  const view = engine.view as (task: string) => Effect.Effect<Told>;
  const told = (task: string) =>
    Effect.map(view(task), ({ state }) => (state.attempts.at(-1)?.closeout as { artifacts?: unknown[] } | undefined)?.artifacts ?? []);
  const root = orch.storeRootLayer(env);
  const due = Effect.flatMap(orch.RunDoor, (door) => door.products.due()).pipe(Effect.provide(root));
  const list = (id: string) => Effect.flatMap(orch.RunDoor, (door) => door.products.list(id as never, told)).pipe(Effect.provide(root));
  return { due: () => Effect.runPromise(due), list: (id: string) => Effect.runPromise(list(id)) };
};

/**
 * Every run due listed, a pass at a time as the sweep takes them, `rest` ms after each, the loop's delay read over both.
 * @param s The served app over the store.
 * @param rest How long after each pass, in ms.
 */
export async function filled(s: Served, rest: number) {
  const { due, list } = productsOf(s);
  const delay = monitorEventLoopDelay({ resolution: 1 });
  const passes: number[] = [];
  const held: number[] = [];
  const began = performance.now();
  for (let ids = await due(); ids.length > 0; ids = await due()) {
    delay.reset();
    delay.enable();
    const t0 = performance.now();
    for (const id of ids.slice(0, RUNS_A_PASS)) await list(id);
    passes.push(performance.now() - t0);
    await sleep(rest);
    delay.disable();
    held.push(delay.max / 1e6);
  }
  return {
    ms: performance.now() - began,
    passes: spreadOf(passes),
    held: spreadOf(held),
    folders: readOf(s.wf, 'SELECT count(*) FROM product_folders'),
    products: readOf(s.wf, "SELECT count(*) FROM products WHERE state = 'kept'"),
  } satisfies Fill;
}

/** The stream at `url` held open, what it is sent counted once it has said what it holds at the start. */
async function heldOpen(s: Served, url: string) {
  const gone = new AbortController();
  const res = await s.built.app.request(url, { headers: { authorization: `Bearer ${s.token}` }, signal: gone.signal });
  if (res.status !== 200 || res.body === null) throw new Error(`${url} answered ${res.status} on the copy: ${await res.text()}`);
  const reader = res.body.getReader();
  const sent: Sent = { events: 0, bytes: 0 };
  let last = performance.now();
  const read = (async () => {
    const decoder = new TextDecoder();
    for (;;) {
      const { done, value } = await reader.read().catch(() => ({ done: true, value: undefined }));
      if (done || value === undefined) return;
      const events = decoder
        .decode(value, { stream: true })
        .split('\n')
        .filter((line) => /^data: *\S/.test(line) && !line.includes('"BOOKMARK"'));
      if (events.length === 0) continue;
      last = performance.now();
      sent.bytes += value.byteLength;
      sent.events += events.length;
    }
  })();
  const quiet = async () => {
    while (performance.now() - last < QUIET_MS) await sleep(100);
  };
  await quiet();
  const was = { ...sent };
  return {
    counted: async () => {
      last = performance.now();
      await quiet();
      gone.abort();
      await reader.cancel().catch(() => undefined);
      await read;
      return { events: sent.events - was.events, bytes: sent.bytes - was.bytes } satisfies Sent;
    },
  };
}

const HEAD = 'SELECT COALESCE(max(revision), 0) FROM changes';
const LINES = 'SELECT COALESCE(max(id), 0) FROM feed';

/** The fill with nobody reading, what the database grew by, and what a second look at every run writes. */
async function aloneOn(root: string, fence: Fence) {
  const s = await serving(root, fence);
  try {
    const before = databaseBytes(s.wf);
    const alone = await filled(s, 2);
    const after = databaseBytes(s.wf);
    const head = readOf(s.wf, HEAD);
    const { list } = productsOf(s);
    for (const id of await namesOf(s.wf)) await list(id);
    return { alone, db: { before, after }, again: readOf(s.wf, HEAD) - head };
  } finally {
    await s.built.runtime.dispose();
  }
}

/** The names of the runs of the store. */
async function namesOf(wf: string) {
  const db = new DatabaseSync(path.join(wf, 'db', 'state.db'));
  try {
    return db
      .prepare('SELECT name FROM runs ORDER BY name')
      .all()
      .map((row) => String(row.name));
  } finally {
    db.close();
  }
}

/** The fill with a watch of every run and the feed's stream open, and what a pass of the daemon writes after it. */
async function watchedOn(root: string, fence: Fence) {
  const s = await serving(root, fence);
  try {
    const pass = passOf(s, fence);
    await pass();
    const runs = await heldOpen(s, '/api/runs?watch=true');
    const feed = await heldOpen(s, '/api/feed/stream?from=end');
    const watched = await filled(s, FLOOR_MS);
    const sent = { runs: await runs.counted(), feed: await feed.counted() };
    const [head, lines] = [readOf(s.wf, HEAD), readOf(s.wf, LINES)];
    await pass();
    return { watched, sent, passAfter: { revisions: readOf(s.wf, HEAD) - head, feedLines: readOf(s.wf, LINES) - lines } };
  } finally {
    await s.built.runtime.dispose();
  }
}

/**
 * The report as a table.
 * @param report The measure just taken.
 */
export function fillRendered(report: FillMeasure) {
  const { asked, alone, db, watched, sent, passAfter } = report;
  const rows: [string, string][] = [
    ['finished runs, steps, files', `${asked.runs}, ${asked.runs * STEPS.length}, ${asked.files} (${asked.most} in one run)`],
    ['rows of folders, of files', `${alone.folders}, ${alone.products}`],
    ['the fill, nobody reading', `${(alone.ms / 1000).toFixed(1)} s in ${alone.passes.count} passes`],
    ['a pass', `p50 ${alone.passes.p50.toFixed(0)} ms, max ${alone.passes.max.toFixed(0)} ms`],
    ['the longest hold of the loop in a pass', `p50 ${alone.held.p50.toFixed(0)} ms, max ${alone.held.max.toFixed(0)} ms`],
    ['the database', `${(db.before / 1e6).toFixed(1)} MB, then ${(db.after / 1e6).toFixed(1)} MB`],
    ['revisions a second look at every run moved', String(report.again)],
    [
      'the fill at the daemon’s pace, read by a watch and a feed stream',
      `${(watched.ms / 1000).toFixed(1)} s, longest hold ${watched.held.max.toFixed(0)} ms`,
    ],
    ['sent to a watch of every run', `${sent.runs.events} events, ${(sent.runs.bytes / 1e6).toFixed(2)} MB`],
    ['sent to the feed stream a board follows', `${sent.feed.events} events, ${sent.feed.bytes} bytes`],
    ['a daemon pass after the fill', `${passAfter.revisions} revisions, ${passAfter.feedLines} feed lines`],
  ];
  return ['| | |', '|---|---|', ...rows.map(([name, said]) => `| ${name} | ${said} |`)].join('\n');
}

/** What the measure says wrong of itself, none where it holds. */
const faultsOf = ({ asked, alone, again, refusals }: FillMeasure) => [
  ...refusals.map((r) => `refused on a ${r.on}: ${r.kind} ${r.what}`),
  ...(alone.products === asked.files ? [] : [`${asked.files} files were left and ${alone.products} have a row`]),
  ...(again === 0 ? [] : [`a second look moved the store by ${again} revisions`]),
];

/**
 * Run the command on `args`: the exit code.
 * @param args The command's arguments.
 */
export async function main(args: readonly string[]) {
  const asked = fillArgsOf(args);
  if (typeof asked === 'string') {
    process.stderr.write(`store-measure fill: ${asked}\n`);
    return 2;
  }
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'store-measure-fill-'));
  const [first, second] = [path.join(root, 'alone'), path.join(root, 'watched')];
  try {
    await seeded({ out: first, finished: asked.runs, open: 0, batch: asked.runs, rounds: 0, headers: 0 }, (line) =>
      process.stderr.write(`${line}\n`),
    );
    filesLeft(path.join(first, 'wf'), asked);
    for (const folder of ['wf', 'ae', 'volume']) copyStore(path.join(first, folder), path.join(second, folder), []);
    const fence = installFence([root]);
    let numbers: Awaited<ReturnType<typeof aloneOn>> & Awaited<ReturnType<typeof watchedOn>>;
    try {
      numbers = await inTempDir(path.join(root, 'tmp'), () =>
        inClaudeConfig(path.join(root, 'claude'), async () => ({ ...(await aloneOn(first, fence)), ...(await watchedOn(second, fence)) })),
      );
    } finally {
      fence.uninstall();
    }
    const { runs, files, most } = asked;
    const said = { machine: machineNow(), commit: commitHere(), date: new Date().toISOString(), asked: { runs, files, most } };
    const report: FillMeasure = { ...said, ...numbers, refusals: fence.refusals };
    process.stdout.write(`${fillRendered(report)}\n`);
    const faults = faultsOf(report);
    for (const fault of faults) process.stderr.write(`store-measure fill: ${fault}\n`);
    if (faults.length > 0) return 1;
    if (asked.json !== undefined) fs.writeFileSync(asked.json, `${JSON.stringify(report, null, 2)}\n`);
    return 0;
  } finally {
    removedStore(root);
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === import.meta.filename) process.exit(await main(process.argv.slice(2)));
