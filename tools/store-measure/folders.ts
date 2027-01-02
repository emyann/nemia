/**
 * What giving a row to every folder the runs of a store left costs, and whether the rows say what a walk says:
 * `node tools/store-measure/folders.ts [--from <wf-root>] [--json <file>]`.
 *
 * It copies the store at `--from`, its engine inside it as a store keeps one, or seeds one of `SEED_RUNS` finished folder runs
 * whose steps left files in their work folders, and never writes the store it reads. On the copy it lists every run due, a pass at a time
 * as the daemon does (`filled`), runs the disk's sweep twice (`diskOnce`), the second over what the first remembers, keeps the reading
 * with a pass as the daemon does, and asks the api what the store takes (`GET /api/server?include=storage`) and the run list. It says
 *
 * - how long the fill and each sweep took, the names the sweep read, and the longest each held the thread;
 * - the rows of each kind of folder, the files and the bytes of those measured, beside the same by the walk of `kept.ts` for the runs that
 *   finished: a folder is measured once its run is at rest. What a worktree holds of `node_modules` deeper than its root is the
 *   worktree's in its row and installed dependencies to the walk, so the two are read together. A session's transcript is found by the
 *   runtime at the path its journal names, which is the store copied and not the copy, so a copy has no row of one;
 * - how many revisions the second sweep moved the store by: none, where nothing moved;
 * - how many reads the run list made under a work folder: none;
 * - how long what the store takes was to answer, first and then, beside the run list's, and how many folders it listed: none; and what the
 *   sweep read of each part, by kind.
 *
 * It exits 1 where the fence refused anything, a second sweep wrote, the run list read a work folder, or the read of what the store takes
 * listed one; 2 for what it cannot be called with. Name a disk with `TMPDIR` where the temp folder is kept in memory.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { monitorEventLoopDelay } from 'node:perf_hooks';
import { DatabaseSync } from 'node:sqlite';
import { Effect } from 'effect';
import { removedStore } from './clean.ts';
import { copyStore, destinationRefusal, installFence, type Fence } from './fence.ts';
import { filled, readOf } from './fill.ts';
import { keptIn } from './kept.ts';
import type { Spread } from './loop.ts';
import { commitHere, getJson, machineNow, rootAsWritten } from './report.ts';
import { finishedId, seeded } from './seed.ts';
import { inClaudeConfig, inTempDir, listedWithin, serving, type Served } from './served.ts';
import { diskOnce, freshDiskMemory, recordRecentPass } from './test/store.ts';

const USAGE = 'usage: node tools/store-measure/folders.ts [--from <wf-root>] [--json <file>]';

/** How many runs a seed of its own holds, and the files each of their first two steps left. */
const SEED_RUNS = 20;
const LEFT = 5;

/** How many times the reads are asked again once they were answered. */
const AGAIN = 9;

/** What the command was asked. */
export type FoldersAsked = { from?: string; json?: string };

/** The rows of one kind of folder: how many, how many of a folder still there, their files and bytes, and those not measured. */
type Rows = { rows: number; there: number; runs: number; files: number; bytes: number; unmeasured: number };

/** One sweep of the disk: how long, the names it read, and the longest it held the thread. */
type Swept = { ms: number; names: number; held: number };

/** What the measure reports. */
export type FoldersMeasure = {
  machine: ReturnType<typeof machineNow>;
  commit: string;
  date: string;
  from: string | null;
  runs: number;
  fill: { ms: number; passes: Spread; held: Spread };
  sweeps: { first: Swept; second: Swept; revisions: number };
  kinds: Record<string, { rows: Rows; walked: { runs: number; files: number; bytes: number } }>;
  list: { ms: number; underWork: number };
  storage: { ms: number; againMs: number; listAgainMs: number; listings: number; bytes: Record<string, number>; storeBytes: number };
  refusals: Fence['refusals'];
};

/** Each kind of folder a row says, and the group `kept.ts` says it under. */
const WALKED: Readonly<Record<string, string>> = {
  work: 'work folders',
  worktree: 'worktrees',
  dependencies: 'installed dependencies',
  cache: 'run caches',
  home: 'session homes',
  inputs: 'inputs',
  transcript: 'transcripts',
  'check-logs': 'check logs',
  'check-closeouts': 'check closeouts',
};

/**
 * The arguments, or the words that say how to call the measure.
 * @param args The command's arguments.
 */
export function foldersArgsOf(args: readonly string[]) {
  const given: Record<string, string> = {};
  for (let i = 0; i < args.length; i += 2) {
    const flag = args[i] ?? '';
    if (!['--from', '--json'].includes(flag)) return `${flag} is not a flag of the folders' measure. ${USAGE}`;
    const value = args[i + 1];
    if (value === undefined || value.startsWith('--')) return `${flag} takes a value. ${USAGE}`;
    given[flag] = path.resolve(value);
  }
  const { '--from': from, '--json': json } = given;
  if (from !== undefined && !fs.existsSync(path.join(from, 'db', 'state.db')))
    return `${from} holds no db/state.db: name a store, or a copy of one, with --from <folder>. ${USAGE}`;
  return { ...(from === undefined ? {} : { from }), ...(json === undefined ? {} : { json }) } satisfies FoldersAsked;
}

/** The store measured, at `root`: a copy of the one at `from`, or a seed whose steps left files in their work folders. */
async function storeAt(root: string, from: string | undefined) {
  const wf = path.join(root, 'wf');
  if (from === undefined) {
    await seeded({ out: root, finished: SEED_RUNS, open: 0, batch: SEED_RUNS, rounds: 0, headers: 0 }, (line) =>
      process.stderr.write(`${line}\n`),
    );
    for (let run = 1; run <= SEED_RUNS; run++)
      for (const step of ['plan', 'make']) {
        const folder = path.join(wf, 'runs', finishedId(run), 'work', step, 'deep');
        fs.mkdirSync(folder, { recursive: true });
        for (let n = 0; n < LEFT; n++) fs.writeFileSync(path.join(folder, `left-${n}.md`), 'what a step left\n');
      }
    return;
  }
  copyStore(from, wf, []);
  fs.symlinkSync(path.join(wf, 'engine'), path.join(root, 'ae'));
}

/** The rows of the store's folders, by kind. */
function rowsOf(wf: string) {
  const db = new DatabaseSync(path.join(wf, 'db', 'state.db'), { readOnly: true });
  try {
    const rows = db
      .prepare(
        `SELECT kind, count(*) AS rows, sum(state = 'there') AS there, count(DISTINCT CASE WHEN state = 'there' THEN run END) AS runs,
           COALESCE(sum(CASE WHEN state = 'there' THEN files END), 0) AS files,
           COALESCE(sum(CASE WHEN state = 'there' THEN size END), 0) AS bytes, sum(state = 'there' AND size IS NULL) AS unmeasured
         FROM run_folders GROUP BY kind`,
      )
      .all() as (Rows & { kind: string })[];
    return new Map(rows.map(({ kind, ...held }) => [kind, held]));
  } finally {
    db.close();
  }
}

/** The sweeps of the disk over the served store, one memory over both, and how many revisions the second moved it by. */
async function sweptTwice({ orch, env, engine, wf }: Served) {
  const memory = freshDiskMemory();
  let reading: Awaited<ReturnType<typeof sweptOnce>>['reading'] | undefined;
  const sweptOnce = () => orch.runWith(engine as never, diskOnce([], memory).pipe(Effect.provide(orch.storeRootLayer(env))));
  const sweep = async () => {
    const delay = monitorEventLoopDelay({ resolution: 1 });
    delay.enable();
    const began = performance.now();
    const swept = await sweptOnce();
    const { names } = swept;
    ({ reading } = swept);
    const ms = performance.now() - began;
    delay.disable();
    return { ms, names, held: delay.max / 1e6 } satisfies Swept;
  };
  const first = await sweep();
  const head = readOf(wf, 'SELECT COALESCE(max(revision), 0) FROM changes');
  const second = await sweep();
  const revisions = readOf(wf, 'SELECT COALESCE(max(revision), 0) FROM changes') - head;
  const counts = { ms: 0, runs: 0, tasks: 0, queued: 0, admitted: 0, records: 0, reads: 0 };
  const phases = Object.fromEntries(orch.PHASES.map((phase) => [phase, 0])) as Record<(typeof orch.PHASES)[number], number>;
  const at = new Date().toISOString();
  await Effect.runPromise(recordRecentPass(wf, { at, ...counts, phases, ...(reading === undefined ? {} : { disk: reading }) }));
  return { sweeps: { first, second, revisions }, reading };
}

/** How long `ask` takes to answer, in milliseconds. */
const timed = async (ask: () => Promise<unknown>) => {
  const began = performance.now();
  await ask();
  return performance.now() - began;
};

/** The middle of how long `ask` takes over `AGAIN` asks, in milliseconds. */
const againMs = async (ask: () => Promise<unknown>) => {
  const all: number[] = [];
  for (let n = 0; n < AGAIN; n++) all.push(await timed(ask));
  return all.sort((a, b) => a - b)[Math.floor(AGAIN / 2)] ?? 0;
};

/** What the store takes asked of the api, and how many folders the answer listed. */
async function storageAsked(s: Served, fence: Fence) {
  const listed = () => [...fence.reads].reduce((sum, [read, times]) => sum + (read.startsWith('readdir') ? times : 0), 0);
  const ask = () => getJson(s.built.app, '/api/server?include=storage', s.token);
  fence.arm('read');
  const before = listed();
  const ms = await timed(ask);
  const again = await againMs(ask);
  return { ms, againMs: again, listings: listed() - before };
}

/** The run list asked whole, and how many reads it made under a run's work folder. */
async function listAsked(s: Served, fence: Fence) {
  const under = () => [...fence.reads].reduce((sum, [read, times]) => sum + (/\/runs\/[^/]+\/work(\/|$)/.test(read) ? times : 0), 0);
  fence.arm('read');
  const before = under();
  const began = performance.now();
  await listedWithin(s);
  return { ms: performance.now() - began, underWork: under() - before };
}

/** What the measure reads of the store at `root`. */
async function measured(root: string, fence: Fence) {
  const s = await serving(root, fence);
  try {
    fence.disarm();
    const { ms, passes, held } = await filled(s, 2);
    const { sweeps, reading } = await sweptTwice(s);
    const asked = await storageAsked(s, fence);
    const list = await listAsked(s, fence);
    const inStore = (reading?.entries ?? []).filter((entry) => entry.kind !== 'home-records');
    const bytes: Record<string, number> = {};
    for (const { part, kind, bytes: held = 0 } of inStore) bytes[`${part} ${kind}`] = (bytes[`${part} ${kind}`] ?? 0) + held;
    const storeBytes = Object.values(bytes).reduce((sum, held) => sum + held, 0);
    const storage = { ...asked, listAgainMs: await againMs(() => listedWithin(s)), bytes, storeBytes };
    return { runs: readOf(s.wf, 'SELECT count(*) FROM runs'), fill: { ms, passes, held }, sweeps, list, storage };
  } finally {
    fence.disarm();
    await s.built.runtime.dispose();
  }
}

/** The rows of each kind beside what the walk of `kept.ts` finds of it in the finished runs. */
function kindsOf(wf: string) {
  const rows = rowsOf(wf);
  const { left } = keptIn({ from: wf, at: Date.now(), json: undefined });
  const none: Rows = { rows: 0, there: 0, runs: 0, files: 0, bytes: 0, unmeasured: 0 };
  return Object.fromEntries(
    Object.entries(WALKED).map(([kind, group]) => {
      const { runs, files, bytes, unfinished } = left[group];
      const walked = { runs: runs - unfinished.runs, files: files - unfinished.files, bytes: bytes - unfinished.bytes };
      return [kind, { rows: rows.get(kind) ?? none, walked }];
    }),
  );
}

const mb = (bytes: number) => (bytes / 1e6).toFixed(1);

/**
 * The report as a person reads it.
 * @param report The measure just taken.
 */
export function foldersRendered({ runs, fill, sweeps, kinds, list, storage }: FoldersMeasure) {
  const sweep = (one: Swept) => `${(one.ms / 1000).toFixed(1)} s, ${one.names} names, longest hold ${one.held.toFixed(0)} ms`;
  return [
    `${runs} runs`,
    `the fill: ${(fill.ms / 1000).toFixed(1)} s in ${fill.passes.count} passes, a pass at most ${fill.passes.max.toFixed(0)} ms, longest hold ${fill.held.max.toFixed(0)} ms`,
    `the first sweep: ${sweep(sweeps.first)}`,
    `the second sweep: ${sweep(sweeps.second)}, ${sweeps.revisions} revisions`,
    `the run list: ${list.ms.toFixed(0)} ms, ${list.underWork} reads under a work folder; again ${storage.listAgainMs.toFixed(1)} ms`,
    `what the store takes: ${storage.ms.toFixed(1)} ms, again ${storage.againMs.toFixed(1)} ms, ${storage.listings} folders listed`,
    '',
    `| kind | MB of ${mb(storage.storeBytes)} |`,
    '|---|---|',
    ...Object.entries(storage.bytes).map(([kind, bytes]) => `| ${kind} | ${mb(bytes)} |`),
    '',
    '| kind | rows | there | runs | files | MB | not measured | finished runs walked | files walked | MB walked |',
    '|---|---|---|---|---|---|---|---|---|---|',
    ...Object.entries(kinds).map(
      ([kind, { rows, walked }]) =>
        `| ${kind} | ${rows.rows} | ${rows.there} | ${rows.runs} | ${rows.files} | ${mb(rows.bytes)} | ${rows.unmeasured} | ${walked.runs} | ${walked.files} | ${mb(walked.bytes)} |`,
    ),
  ].join('\n');
}

/** What the measure says wrong of itself, none where it holds. */
const faultsOf = ({ sweeps, list, storage, refusals }: FoldersMeasure) => [
  ...refusals.map((r) => `refused on a ${r.on}: ${r.kind} ${r.what}`),
  ...(sweeps.revisions === 0 ? [] : [`a second sweep moved the store by ${sweeps.revisions} revisions`]),
  ...(list.underWork === 0 ? [] : [`the run list made ${list.underWork} reads under a work folder`]),
  ...(storage.listings === 0 ? [] : [`the read of what the store takes listed ${storage.listings} folders`]),
];

/**
 * Run the command on `args`: the exit code.
 * @param args The command's arguments.
 */
export async function main(args: readonly string[]) {
  const asked = foldersArgsOf(args);
  const refused = (words: string, code: number) => {
    process.stderr.write(`store-measure folders: ${words}\n`);
    return code;
  };
  if (typeof asked === 'string') return refused(asked, 2);
  const inside = asked.from === undefined ? undefined : destinationRefusal(os.tmpdir(), [asked.from]);
  if (inside !== undefined) return refused(inside, 2);
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'store-measure-folders-'));
  try {
    await storeAt(root, asked.from);
    const fence = installFence([root]);
    let numbers: Awaited<ReturnType<typeof measured>>;
    try {
      numbers = await inTempDir(path.join(root, 'tmp'), () => inClaudeConfig(path.join(root, 'claude'), () => measured(root, fence)));
    } finally {
      fence.uninstall();
    }
    const from = asked.from === undefined ? null : rootAsWritten(asked.from);
    const said = { machine: machineNow(), commit: commitHere(), date: new Date().toISOString(), from };
    const report: FoldersMeasure = { ...said, ...numbers, kinds: kindsOf(path.join(root, 'wf')), refusals: fence.refusals };
    process.stdout.write(`${foldersRendered(report)}\n`);
    const faults = faultsOf(report);
    if (asked.json !== undefined) fs.writeFileSync(asked.json, `${JSON.stringify(report, null, 2)}\n`);
    return faults.length > 0 ? refused(faults.join('\n'), 1) : 0;
  } finally {
    removedStore(root);
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === import.meta.filename) process.exit(await main(process.argv.slice(2)));
