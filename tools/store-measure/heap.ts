/**
 * What the daemon's heap holds and which memo holds it, measured on a copy of the store: `node --expose-gc tools/store-measure/heap.ts
 * [--from <wf-root>] [--engine <ae-root>] [--passes N] [--json <file>] [--compare <heap.json>] [--snapshot <file>]`.
 *
 * It copies both stores as `report.ts` does (`copyStore`, fenced by `installFence`, read through `readOnlyPlace`) and builds the api's
 * serving layer as the daemon does (`liveOf`: one app, with its engine, its tick memo, `ReadMemo` and the informer), and runs its passes
 * on that app's own engine with the app's context given (`up(e, …)` in the api's `main.ts`), not on an engine of its own, fenced as
 * its reads are, and with Claude Code's own config folder (`CLAUDE_CONFIG_DIR`) in the copy, where a read that trusts a folder writes
 * it. One pass
 * first, then `--passes` − 1 rounds of a pass and the board's reads (`HEAP_READS`: the run list, a run's page, a step's recent runs, the
 * stats), with a gc between rounds. While each pass and read runs, the heap is sampled (`sample.ts`: `heapPeakMb` is a lower bound
 * where `blindMs` is large; `maxRssMb` is the whole process's exact mark). After the last round it puts the app's holders on
 * `globalThis[REGISTRY]` under readable names, writes a V8 heap snapshot (outside the checkout and both stores: the temp folder, or
 * `--snapshot`, which a person deletes, since it holds the stores' text), removes the registry and reads the snapshot in a child
 * process (`snapshot.ts`): each holder's retained size, the largest objects no holder names, and the strings of 4 KB or more by the field
 * that points at them, with how many copies of one text there are.
 *
 * It prints, and with `--json` writes, the report; with `--compare`, each value beside the earlier report's. The snapshot needs about twice
 * the heap's size: run it alone, with `--max-old-space-size` raised (`node --expose-gc --max-old-space-size=8192`). The report keeps
 * the first 24 characters of a text at most. It refuses itself, exit 1, where the fence refused anything; exit 2 for what it cannot be
 * called with.
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import v8 from 'node:v8';
import { Context, Effect, Layer } from 'effect';
import { AE_LEFT_OUT, copyStore, destinationRefusal, installFence, readOnlyPlace, type Fence } from './fence.ts';
import { passEngine } from './reads.ts';
import { appOver, commitHere, copyEnvOf, FINISHED, getJson, machineNow, rootAsWritten, seatedOn } from './report.ts';
import { spreadOf } from './loop.ts';
import { sampled, type Sampled } from './sample.ts';
import { findingsRendered, REGISTRY, type Findings } from './snapshot.ts';

/** The passes and reads the measure samples, in the order a round runs them. */
export const HEAP_READS = [
  'pass',
  'runList',
  'runFrame',
  'runObjectFinished',
  'runObjectOpen',
  'stepRead',
  'recordLines',
  'stepRecentRuns',
  'stats',
] as const;

/** One of `HEAP_READS`. */
export type HeapRead = (typeof HEAP_READS)[number];

/** What the measure saw of one pass or read over every round: its time, and the heap during it. */
export type ReadHeap = {
  ms: ReturnType<typeof spreadOf>;
  heapPeakMb: number;
  heapGrowthMb: number;
  blindMs: number;
  maxRssMb: number;
  raisedMaxRss: boolean;
};

/** Which run, step and factory the reads asked of: none where the copy has no such run. */
export type HeapAsked = {
  listLimit: number;
  finishedRun: string | null;
  openRun: string | null;
  factory: string | null;
  workflow: string | null;
  step: string | null;
};

/** What the heap measure reports. */
export type HeapMeasure = {
  machine: ReturnType<typeof machineNow>;
  commit: string;
  date: string;
  from: string;
  engine: string;
  counts: { runs: number; finishedRuns: number; openRuns: number; tasks: number };
  passes: number;
  heapLimitMb: number;
  heapMb: { built: number; afterOne: number; afterEach: number[]; afterN: number };
  reads: Record<HeapRead, ReadHeap | null>;
  unanswered: { read: HeapRead; message: string }[];
  asked: HeapAsked;
  holders: Findings['holders'];
  unnamed: Findings['unnamed'];
  closures: Findings['closures'];
  texts: Findings['texts'];
  consStrings: number;
  snapshot: { mb: number; nodes: number; edges: number; ms: number; kept: string | null };
  refusals: Fence['refusals'];
};

const USAGE =
  'usage: node --expose-gc tools/store-measure/heap.ts [--from <wf-root>] [--engine <ae-root>] [--passes N] [--json <file>] [--compare <heap.json>] [--snapshot <file>]';

const FLAGS = ['--from', '--engine', '--passes', '--json', '--compare', '--snapshot'];

/**
 * The arguments, each store an existing folder, or the words that say how to call it.
 * @param args The command's arguments.
 * @param env The environment its stores default from (`WF_ROOT`, `AE_ROOT`, `HOME`).
 */
export function heapArgsOf(args: readonly string[], env: NodeJS.ProcessEnv) {
  const given: Record<string, string> = {};
  for (let i = 0; i < args.length; i += 2) {
    const flag = args[i];
    if (!FLAGS.includes(flag)) return `${flag} is not a flag of the heap measure. ${USAGE}`;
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
  const raw = given['--passes'] ?? '6';
  if (!/^\d+$/.test(raw) || Number(raw) < 2) return `--passes ${raw} is not a whole number from 2: --passes 6. ${USAGE}`;
  const at = (flag: string) => (given[flag] === undefined ? undefined : path.resolve(given[flag]));
  return { from, engine, passes: Number(raw), json: at('--json'), compare: at('--compare'), snapshot: at('--snapshot') };
}

type Served = Awaited<ReturnType<typeof serving>>;

/** The api's serving layer over the copy at `root`, as the daemon builds it, and the services a measure reads off its context. */
async function serving(root: string, fence: Fence) {
  const { wf, env } = copyEnvOf(root);
  const token = seatedOn(wf);
  fence.arm('read');
  const orch = await import('agent-orchestrator');
  const api = await import('api/app');
  const place = readOnlyPlace(orch.builtinGitPlace);
  const built = await appOver(api, orch, place, env);
  const context = await built.runtime.runPromise(Effect.context());
  const services = context.mapUnsafe as Map<string, unknown>;
  const engine = services.get('api/Engine') as Record<string, unknown> | undefined;
  const memo = services.get('api/ReadMemo') as ReadMemoShape | undefined;
  const informer = Context.get(context, orch.Informer);
  if (!engine || !memo || !informer)
    throw new Error('the api no longer gives its engine, ReadMemo and informer under these names: read layer.ts of the api');
  return { wf, env, token, orch, place, built, context, engine, memo, informer };
}

type MapLike = { runs: Map<string, unknown> };
type ReadMemoShape = { stats: MapLike; said: Map<string, unknown>; records: { factories: MapLike; pause: MapLike; step: MapLike } };

/** The newest run of `listing`, by its creation, finished or not; null where there is none. */
const newestOf = (listing: { id: string; status: string; createdAt: string }[], finished: boolean) =>
  listing
    .filter((r) => FINISHED.has(r.status) === finished)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .at(0)?.id ?? null;

type Item = {
  metadata: { name: string; namespace?: string; creationTimestamp: string; labels?: Record<string, string> };
  status: { status: string };
};

/** One page of the run list: its items, and the word that asks for the next, absent on the last. */
type Page = { items: Item[]; metadata?: { continue?: string } };

/**
 * Every run of the store, a page at a time: the largest page the api answers (it refuses an answer past its bound), from 500 down, then
 * each page after it by the word the one before gave.
 */
async function listedWithin(s: Served) {
  for (const listLimit of [500, 200, 100, 50, 20, 5]) {
    try {
      const items: Item[] = [];
      let page = (await getJson(s.built.app, `/api/runs?limit=${listLimit}`, s.token)) as Page;
      items.push(...page.items);
      while (page.metadata?.continue) {
        const next = `/api/runs?limit=${listLimit}&continue=${encodeURIComponent(page.metadata.continue)}`;
        page = (await getJson(s.built.app, next, s.token)) as Page;
        items.push(...page.items);
      }
      return { listed: { items }, listLimit };
    } catch (err) {
      if (listLimit === 5) throw err;
    }
  }
  throw new Error('no page of the run list was asked');
}

/** How many tasks the engine's store holds: the folders of its `tasks`, none where it has none. */
const tasksIn = (root: string) => {
  const dir = path.join(root, 'ae', 'tasks');
  return fs.existsSync(dir) ? fs.readdirSync(dir).length : 0;
};

/** What the reads ask of, chosen on an app of its own so the measured app starts with empty memos. */
async function chosen(root: string, fence: Fence) {
  const s = await serving(root, fence);
  try {
    const { listed, listLimit } = await listedWithin(s);
    const runs = listed.items.map((r) => ({ id: r.metadata.name, status: r.status.status, createdAt: r.metadata.creationTimestamp }));
    const finishedRun = newestOf(runs, true);
    const openRun = newestOf(runs, false);
    const of = listed.items.find((r) => r.metadata.name === (finishedRun ?? openRun));
    let step: string | null = null;
    const id = finishedRun ?? openRun;
    if (id !== null) {
      const named = (await getJson(s.built.app, `/api/runs/${encodeURIComponent(id)}/record`, s.token)) as {
        record?: { workflow?: { name?: string }[] };
      };
      step = named.record?.workflow?.[0]?.name ?? null;
    }
    const asked: HeapAsked = {
      listLimit,
      finishedRun,
      openRun,
      factory: of?.metadata.namespace ?? null,
      workflow: of?.metadata.labels?.workflow ?? null,
      step,
    };
    return {
      asked,
      counts: {
        runs: runs.length,
        finishedRuns: runs.filter((r) => FINISHED.has(r.status)).length,
        openRuns: runs.filter((r) => !FINISHED.has(r.status)).length,
        tasks: tasksIn(root),
      },
    };
  } finally {
    await s.built.runtime.dispose();
  }
}

/**
 * The url each read asks, null where the copy has no run, step or factory to ask it of.
 * @param asked The run, step and factory the reads ask of, and the page the run list is asked in.
 */
export function readsAsked(asked: HeapAsked) {
  const run = (id: string | null) => (id === null ? null : `/api/runs/${encodeURIComponent(id)}`);
  const finished = run(asked.finishedRun);
  const named = asked.step === null ? null : encodeURIComponent(asked.step);
  const page =
    asked.factory && asked.workflow && named
      ? `/api/namespaces/${encodeURIComponent(asked.factory)}/workflows/${encodeURIComponent(asked.workflow)}/steps/${named}`
      : null;
  const any = finished ?? run(asked.openRun);
  return {
    runList: `/api/runs?limit=${asked.listLimit}`,
    runFrame: '/api/runs?fieldSelector=status.state!%3Dfinished',
    runObjectFinished: finished,
    runObjectOpen: run(asked.openRun),
    stepRead: any !== null && named !== null ? `${any}/steps/${named}?include=tries` : null,
    recordLines: any === null ? null : `${any}/record?include=lines`,
    stepRecentRuns: page,
    stats: '/api/stats',
  };
}

const gc = () => (globalThis as { gc?: () => void }).gc?.();
const heapNow = () => {
  gc();
  return v8.getHeapStatistics().used_heap_size / 1e6;
};

/**
 * The pass the daemon runs, once, on the app's own engine, the app's context given, under the fence armed `read`, not `pass`: the pass
 * of the daemon runs each factory's machine checks (`checkRan`, as the api's own reads do), which a fence armed `pass` refuses as any
 * child but git, and `passEngine` already refuses each verb that would start, answer or stop a session. The one read of a server's
 * state, which opens a Claude Code session, fails as the engine fails a refused one, so the pass goes on.
 */
function passOf(s: Served, fence: Fence) {
  const { orch } = s;
  const pe = {
    ...passEngine(s.engine, fence),
    mcpState: () => Effect.fail({ _tag: 'McpStateRefused', message: 'the heap measure opens no Claude Code session to read a server' }),
  };
  const program = orch
    .withProposalsPass(orch.tickRun({ repo: s.wf, verifyRest: false }))
    .pipe(Effect.provide(Layer.merge(orch.PlaceService.layer(s.place), orch.storeConfigLayer(s.env))), Effect.provideContext(s.context));
  return () => orch.runWith(pe as never, program);
}

/** What each pass and read did over the rounds, folded: the spread of its times, its highest peak and its largest growth. */
function readHeapOf(rounds: Sampled[]) {
  return {
    ms: spreadOf(rounds.map((r) => r.ms)),
    heapPeakMb: Math.max(...rounds.map((r) => r.peakMb)),
    heapGrowthMb: Math.max(...rounds.map((r) => r.peakMb - r.beforeMb)),
    blindMs: Math.max(...rounds.map((r) => r.blindMs)),
    maxRssMb: Math.max(...rounds.map((r) => r.maxRssMb)),
    raisedMaxRss: rounds.some((r) => r.raisedMaxRss),
  } satisfies ReadHeap;
}

/** One pass, then the rounds of a pass and the board's reads, the heap collected between them. */
async function rounded(s: Served, fence: Fence, asked: HeapAsked, passes: number) {
  const pass = passOf(s, fence);
  const urls = readsAsked(asked);
  const seen: Partial<Record<HeapRead, Sampled[]>> = {};
  const unanswered: { read: HeapRead; message: string }[] = [];
  const watch = async (name: HeapRead, run: () => Promise<unknown>) => (seen[name] ??= []).push(await sampled(run));
  const tried = async (name: HeapRead, run: () => Promise<unknown>) => {
    try {
      await watch(name, run);
    } catch (err) {
      if (!unanswered.some((u) => u.read === name)) unanswered.push({ read: name, message: String((err as Error).message).slice(0, 240) });
    }
  };
  const built = heapNow();
  await watch('pass', pass);
  const afterOne = heapNow();
  const afterEach: number[] = [];
  for (let round = 1; round < passes; round++) {
    await watch('pass', pass);
    for (const name of HEAP_READS.slice(1)) {
      const url = urls[name as keyof typeof urls];
      if (url !== null) await tried(name, () => getJson(s.built.app, url, s.token));
    }
    afterEach.push(heapNow());
  }
  const reads = Object.fromEntries(HEAP_READS.map((name) => [name, seen[name] ? readHeapOf(seen[name]) : null])) as HeapMeasure['reads'];
  return { reads, unanswered, heapMb: { built, afterOne, afterEach, afterN: afterEach.at(-1) ?? afterOne } };
}

/** Puts the app's holders on the registry under readable names, and says how many entries each Map holds. */
function registered(s: Served) {
  const { memo } = s;
  const holders: Record<string, unknown> = {
    informer: s.informer,
    'informer.runs': s.informer.runs,
    'readMemo.stats.runs': memo.stats.runs,
    'readMemo.records.step.runs': memo.records.step.runs,
    'readMemo.records.factories.runs': memo.records.factories.runs,
    'readMemo.records.pause.runs': memo.records.pause.runs,
    'readMemo.said': memo.said,
    engine: s.engine,
  };
  (globalThis as Record<string, unknown>)[REGISTRY] = holders;
  return Object.fromEntries(
    Object.entries(holders)
      .filter(([, v]) => v instanceof Map)
      .map(([k, v]) => [k, (v as Map<unknown, unknown>).size]),
  );
}

const SNAPSHOT_CHILD = path.join(import.meta.dirname, 'snapshot.ts');

/** The findings of the snapshot at `file`, read in a child that has the room to hold it. */
function readSnapshot(file: string, into: string) {
  const out = path.join(into, 'findings.json');
  const ran = spawnSync(process.execPath, ['--max-old-space-size=8192', SNAPSHOT_CHILD, file, '--json', out], {
    encoding: 'utf8',
    maxBuffer: 1 << 24,
  });
  if (ran.status !== 0)
    throw new Error(
      `reading the snapshot failed (${ran.status ?? ran.signal}): ${ran.stderr.slice(-600)}\nread it again alone: node --max-old-space-size=8192 ${SNAPSHOT_CHILD} ${file}`,
    );
  return JSON.parse(fs.readFileSync(out, 'utf8')) as Findings;
}

/** The measure of the copy at `root`: the rounds, then the snapshot written and read. */
async function measured(asked: HeapAskedArgs, root: string, fence: Fence) {
  const choice = await chosen(root, fence);
  const s = await serving(root, fence);
  let numbers: Awaited<ReturnType<typeof rounded>>;
  let entries: Record<string, number>;
  const file = asked.snapshot ?? path.join(root, 'heap.heapsnapshot');
  let snapshotMs: number;
  try {
    numbers = await rounded(s, fence, choice.asked, asked.passes);
    fence.disarm();
    entries = registered(s);
    const { exactStrings } = await import('./snapshot.ts');
    exactStrings();
    gc();
    const t0 = performance.now();
    v8.writeHeapSnapshot(file);
    snapshotMs = performance.now() - t0;
  } finally {
    delete (globalThis as Record<string, unknown>)[REGISTRY];
    await s.built.runtime.dispose();
  }
  const heapLimitMb = v8.getHeapStatistics().heap_size_limit / 1e6;
  return { ...choice, ...numbers, heapLimitMb, file, entries, snapshotMs, kept: asked.snapshot === undefined ? null : rootAsWritten(file) };
}

/** The snapshot `done` wrote, read: its findings with each Map's entries, and the snapshot's own figures. */
function snapshotOf(done: Awaited<ReturnType<typeof measured>>, root: string) {
  const findings = readSnapshot(done.file, root);
  for (const h of findings.holders) if (done.entries[h.name] !== undefined) h.entries = done.entries[h.name];
  const snapshot = {
    mb: fs.statSync(done.file).size / 1e6,
    nodes: findings.nodes,
    edges: findings.edges,
    ms: done.snapshotMs,
    kept: done.kept,
  };
  return { findings, snapshot };
}

/**
 * `run` with Claude Code's config folder at `dir`, then as it was.
 * @param dir The folder Claude Code's `.claude.json` is read and written in meanwhile.
 * @param run What is measured.
 */
async function inClaudeConfig<T>(dir: string, run: () => Promise<T>) {
  const was = process.env.CLAUDE_CONFIG_DIR;
  process.env.CLAUDE_CONFIG_DIR = dir;
  try {
    return await run();
  } finally {
    if (was === undefined) delete process.env.CLAUDE_CONFIG_DIR;
    else process.env.CLAUDE_CONFIG_DIR = was;
  }
}

type HeapAskedArgs = Exclude<ReturnType<typeof heapArgsOf>, string>;

const one = (n: number) => n.toFixed(1);

/**
 * The report as a person reads it, beside `before` where given.
 * @param report The measure now.
 * @param before An earlier measure, read from `--compare`.
 */
export function heapRendered(report: HeapMeasure, before?: HeapMeasure) {
  const both = (head: string, rows: [string, (m: HeapMeasure) => string][]) => {
    const header = before ? `| ${head} | before | now |\n|---|---|---|` : `| ${head} | now |\n|---|---|`;
    return [header, ...rows.map(([name, of]) => `| ${name} | ${before ? `${of(before)} | ` : ''}${of(report)} |`)].join('\n');
  };
  const heap = both('heap', [
    ['runs (finished, open)', (m) => `${m.counts.runs} (${m.counts.finishedRuns}, ${m.counts.openRuns})`],
    ['built, MB', (m) => one(m.heapMb.built)],
    ['after one pass, MB', (m) => one(m.heapMb.afterOne)],
    [`after N passes, MB`, (m) => `${one(m.heapMb.afterN)} (N ${m.passes})`],
    ['snapshot, MB', (m) => one(m.snapshot.mb)],
  ]);
  const reads = both(
    'read: heap peak, growth (MB); blind ms; maxRSS MB',
    HEAP_READS.map((name) => [
      name,
      (m: HeapMeasure) => {
        const r = m.reads[name];
        return r
          ? `${one(r.heapPeakMb)}, +${one(r.heapGrowthMb)}; ${one(r.blindMs)}; ${one(r.maxRssMb)}${r.raisedMaxRss ? ' ↑' : ''} (p50 ${one(r.ms.p50)} ms)`
          : '—';
      },
    ]),
  );
  return [heap, reads, findingsRendered(report, before)].join('\n\n');
}

/**
 * Run the command on `args`: the exit code.
 * @param args The command's arguments.
 */
export async function main(args: readonly string[]) {
  const asked = heapArgsOf(args, process.env);
  const refused = (words: string, code: number) => {
    process.stderr.write(`store-measure heap: ${words}\n`);
    return code;
  };
  if (typeof asked === 'string') return refused(asked, 2);
  if (typeof (globalThis as { gc?: unknown }).gc !== 'function')
    return refused(
      `run node with --expose-gc, which the heap is measured after: node --expose-gc ${path.relative(process.cwd(), import.meta.filename)}`,
      2,
    );
  const tmp = os.tmpdir();
  const inside = destinationRefusal(tmp, [asked.from, asked.engine]);
  if (inside) return refused(inside, 2);
  const checkout = path.resolve(import.meta.dirname, '..', '..');
  if (asked.snapshot !== undefined) {
    const within = [checkout, asked.from, asked.engine].find((dir) => asked.snapshot === dir || asked.snapshot?.startsWith(dir + path.sep));
    if (within)
      return refused(`--snapshot ${asked.snapshot} is inside ${within}, and a snapshot holds the stores' text: name a file outside it`, 2);
  }
  let before: HeapMeasure | undefined;
  if (asked.compare !== undefined) {
    try {
      before = JSON.parse(fs.readFileSync(asked.compare, 'utf8')) as HeapMeasure;
      if (!before.heapMb || !before.reads) throw new Error('it has no heapMb or reads');
    } catch (err) {
      return refused(`--compare ${asked.compare} does not read as a heap report: ${(err as Error).message}; name a file --json wrote`, 2);
    }
  }
  const commit = commitHere();
  const root = fs.mkdtempSync(path.join(tmp, 'store-measure-heap-'));
  try {
    copyStore(asked.from, path.join(root, 'wf'));
    copyStore(asked.engine, path.join(root, 'ae'), AE_LEFT_OUT);
    const fence = installFence([root]);
    let numbers: Awaited<ReturnType<typeof measured>>;
    try {
      numbers = await inClaudeConfig(path.join(root, 'claude'), () => measured(asked, root, fence));
    } finally {
      fence.uninstall();
    }
    const { findings, snapshot } = snapshotOf(numbers, root);
    const { file: _file, entries: _entries, snapshotMs: _ms, kept: _kept, ...rest } = numbers;
    const report: HeapMeasure = {
      machine: machineNow(),
      commit,
      date: new Date().toISOString(),
      from: rootAsWritten(asked.from),
      engine: rootAsWritten(asked.engine),
      passes: asked.passes,
      ...rest,
      snapshot,
      holders: findings.holders,
      unnamed: findings.unnamed,
      closures: findings.closures,
      texts: findings.texts,
      consStrings: findings.consStrings,
      refusals: fence.refusals,
    };
    process.stdout.write(`${heapRendered(report, before)}\n`);
    if (report.refusals.length) {
      for (const r of report.refusals) process.stderr.write(`store-measure heap: refused on a ${r.on}: ${r.kind} ${r.what}\n`);
      return refused('the measure refused itself: a read reached past the copy, as above. Find what asked it, and run it again', 1);
    }
    if (asked.json !== undefined) {
      fs.mkdirSync(path.dirname(asked.json), { recursive: true });
      fs.writeFileSync(asked.json, `${JSON.stringify(report, null, 2)}\n`);
    }
    return 0;
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === import.meta.filename) process.exit(await main(process.argv.slice(2)));
