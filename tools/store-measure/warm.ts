/**
 * What a warm pass allocates, and what a warm daemon does, measured on a copy of the store: `node tools/store-measure/warm.ts [--from
 * <wf-root>] [--engine <ae-root>] [--warmup N] [--passes N] [--idle s] [--probes N] [--lists N] [--json <file>]
 * [--compare <warm.json>] [--against <warm.json>]`.
 *
 * It copies both stores as `report.ts` does (`copyStore`, fenced by `installFence`), builds the api's serving layer over the copy
 * (`serving`) and runs a first pass and `--warmup` more on the app's own engine (`passOf`). Then, on that one warm app, a pass's cost:
 * `--passes` passes back to back with nothing else running and nothing written between them, each under the inspector's sampling heap
 * profiler with the objects already collected counted (`allocation.ts`, no collection forced). It reports each pass's milliseconds (the
 * profiler slows it, so they are an upper bound) and bytes allocated, the top sites by the frame that allocated and by the nearest frame of
 * the checkout, the cost per run held, what each read of the disk and spawned, and the milliseconds of the pass's status step (the span
 * `runStatusesObserved`), timed by a tracer given to the pass.
 *
 * Then the real daemon, in a child on the same copy (`daemon.ts`): its resident memory and heap over the whole run, `--idle` seconds with
 * nothing written (the processor time and the reads of each second, by class: finished runs, runs in flight, the rest of the store),
 * `--probes` runs of a command node started one after another (queued to session started, session ended to the daemon acting, what
 * one run moving costs, and what each finished run holds under its folder apart from artifacts and inputs and in its record: bar 8; they
 * are runs of the seed's factory, so a store without it, as a copy of a real one, is measured with `--probes 0` and refused otherwise), and
 * `--lists` calls of each run read of the board (their answer times and what each read), and the bytes of the store's write-ahead log
 * after the passes and after the daemon's work (bar 9). The simulated
 * resident window an earlier measure ran (`--seconds`, `--every`, `--boards`) is gone: a daemon's own loop is what is measured now.
 * With `--idle 0 --probes 0 --lists 0` no daemon is started and no bar is judged: the passes alone are measured, as on a copy of a real
 * store, whose daemon would clone the volumes of its factories.
 *
 * It prints, and with `--json` writes, the report and the bars it reads (`bars.ts`); with `--compare`, each figure beside the earlier
 * report's; with `--against`, bar 3 (one run moving) is judged against that report, where it is one of the same store with no finished
 * run. The heap limit is
 * Node's, which a step's session sets lower than the server's (about 4.1 GB), so a baseline is taken with `--max-old-space-size=4096`,
 * recorded as `node.heapLimitMb`. It refuses itself, exit 1, where the fence refused anything; exit 2 for what it cannot be called with.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import v8 from 'node:v8';
import { Tracer } from 'effect';
import { allocationOf, SAMPLING_INTERVAL, sitesOf, type Site } from './allocation.ts';
import { barsOf, barsRendered, type BarRow } from './bars.ts';
import { daemonRun, figuresOf, logBytesOf, readsIn, type DaemonReport } from './daemon.ts';
import { AE_LEFT_OUT, copyStore, destinationRefusal, installFence, type Fence } from './fence.ts';
import { spreadOf, type Spread } from './loop.ts';
import { commitHere, FINISHED, machineNow, rootAsWritten } from './report.ts';
import { tabled } from './sample.ts';
import { removedStore } from './clean.ts';
import { countedNow, countsSaid, pathAsWritten, readsByKind, storesOf, type ReadsByKind } from './paths.ts';
import { SEEDED_FACTORY } from './seed.ts';
import { factoryHeld, inClaudeConfig, listedWithin, passOf, serving, tasksIn } from './served.ts';

/** What the warm measure was asked. */
export type WarmAsked = {
  from: string;
  engine: string;
  warmup: number;
  passes: number;
  idle: number;
  probes: number;
  lists: number;
  json?: string;
  compare?: string;
  against?: string;
};

const USAGE =
  'usage: node tools/store-measure/warm.ts [--from <wf-root>] [--engine <ae-root>] [--warmup N] [--passes N] [--idle s] [--probes N] [--lists N] [--json <file>] [--compare <warm.json>] [--against <warm.json>]';

const FLAGS = ['--from', '--engine', '--warmup', '--passes', '--idle', '--probes', '--lists', '--json', '--compare', '--against'];

/**
 * The arguments, each store an existing folder, or the words that say how to call it.
 * @param args The command's arguments.
 * @param env The environment its stores default from (`WF_ROOT`, `AE_ROOT`, `HOME`).
 */
export function warmArgsOf(args: readonly string[], env: NodeJS.ProcessEnv) {
  const given: Record<string, string> = {};
  for (let i = 0; i < args.length; i += 2) {
    const flag = args[i] ?? '';
    if (!FLAGS.includes(flag)) return `${flag} is not a flag of the warm measure. ${USAGE}`;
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
  const counts: Record<string, number> = {};
  for (const [flag, fallback, least] of [
    ['--warmup', '2', 0],
    ['--passes', '5', 1],
    ['--idle', '70', 0],
    ['--probes', '40', 0],
    ['--lists', '100', 0],
  ] as const) {
    const raw = given[flag] ?? fallback;
    if (!/^\d+$/.test(raw) || Number(raw) < least)
      return `${flag} ${raw} is not a whole number from ${least}: ${flag} ${fallback}. ${USAGE}`;
    counts[flag] = Number(raw);
  }
  const at = (flag: string) => (given[flag] === undefined ? undefined : path.resolve(given[flag]));
  return {
    from,
    engine,
    warmup: counts['--warmup'],
    passes: counts['--passes'],
    idle: counts['--idle'],
    probes: counts['--probes'],
    lists: counts['--lists'],
    json: at('--json'),
    compare: at('--compare'),
    against: at('--against'),
  } as WarmAsked;
}

/**
 * One profiled pass: its milliseconds and bytes, what it read of the disk (`reads`, by call), the paths it read most (`top`, from the
 * copy's root) and the commands it spawned, counted by their first two words (`spawned`).
 */
export type PassReads = {
  ms: number;
  bytes: number;
  reads: { readdir: number; lstat: number; stat: number };
  top: { call: string; path: string; count: number }[];
  spawned: Record<string, number>;
  /** Everything it read, by what each path is and by table (`paths.ts`); absent from a report written before it was counted. */
  kinds?: ReadsByKind;
};

/** What the warm measure reports. */
export type WarmMeasure = {
  machine: ReturnType<typeof machineNow>;
  commit: string;
  date: string;
  from: string;
  engine: string;
  node: { execArgv: string[]; heapLimitMb: number };
  counts: { runs: number; finishedRuns: number; openRuns: number; tasks: number };
  warmup: number;
  samplingIntervalBytes: number;
  passes: PassReads[];
  pass: { ms: Spread; bytes: Spread };
  perRun: { bytes: number; ms: number } | null;
  /** The milliseconds of the pass's status step, a span of each profiled pass. */
  statusStep: Spread;
  /** The runs the last warm pass judged in full: how many, and by each clause that held a run out of rest (`restBlockers`), their ids. */
  judgedInFull: { runs: number; byClause: Record<string, string[]> };
  /** The bytes of the store's write-ahead log after the warm passes, the app still open. */
  logBytes: number;
  sites: Site[];
  nemiaSites: Site[];
  daemon: DaemonReport | null;
  bars: BarRow[];
  refusals: Fence['refusals'];
};

/**
 * What the fence counted since `reads` and `spawned` were taken: the reads by call, the ten paths read most, as a report writes
 * them (`pathAsWritten`), and the commands spawned by their first two words.
 */
function readsSince(fence: Fence, reads: ReadonlyMap<string, number>, spawned: number, stores: readonly string[]) {
  const counted = [...fence.reads].map(([key, n]) => ({ key, n: n - (reads.get(key) ?? 0) })).filter((r) => r.n > 0);
  const total = (call: string) => counted.filter((r) => r.key.startsWith(`${call} `)).reduce((sum, r) => sum + r.n, 0);
  const top = [...counted]
    .sort((a, b) => b.n - a.n)
    .slice(0, 10)
    .map((r) => ({ call: r.key.split(' ')[0] ?? '', path: pathAsWritten(r.key.slice(r.key.indexOf(' ') + 1), stores), count: r.n }));
  const commands: Record<string, number> = {};
  for (const s of fence.spawned.slice(spawned)) {
    const name = s.command.split(' ').slice(0, 2).join(' ');
    commands[name] = (commands[name] ?? 0) + 1;
  }
  return { reads: { readdir: total('readdir'), lstat: total('lstat'), stat: total('stat') }, top, spawned: commands };
}

/** The name of the span that is the pass's status step. */
const STATUS_SPAN = 'runStatusesObserved';

/** A tracer that times each span named `name`, in ms, into `times`, and keeps nothing else. */
function spanTimer(name: string) {
  const times: number[] = [];
  const tracer = Tracer.make({
    span: (options) => ({
      _tag: 'Span',
      name: options.name,
      spanId: options.name,
      traceId: options.name,
      parent: options.parent,
      annotations: options.annotations,
      status: { _tag: 'Started', startTime: options.startTime },
      attributes: new Map(),
      links: options.links,
      sampled: options.sampled,
      kind: options.kind,
      end: (endTime) => {
        if (options.name === name) times.push(Number(endTime - options.startTime) / 1e6);
      },
      attribute: () => undefined,
      event: () => undefined,
      addLinks: () => undefined,
    }),
  });
  return { tracer, times };
}

/**
 * The runs a pass judged in full, off the clauses its answer carries for each (`blockers`): how many, and the ids each clause held out.
 * @param pass What the pass answered.
 */
function heldOut(pass: { runs?: { run: { id: string }; blockers?: string[] }[] }) {
  const byClause: Record<string, string[]> = {};
  const held = (pass.runs ?? []).filter((r) => r.blockers !== undefined);
  for (const r of held) for (const clause of r.blockers ?? []) (byClause[clause] ??= []).push(r.run.id);
  return { runs: held.length, byClause } satisfies WarmMeasure['judgedInFull'];
}

/** The passes of the allocation measure: each under the profiler, with nothing else running, and what each read and spawned. */
async function profiled(pass: () => Promise<unknown>, passes: number, fence: Fence, stores: readonly string[]) {
  const taken: (Awaited<ReturnType<typeof allocationOf>> & ReturnType<typeof readsSince> & { kinds: ReadsByKind })[] = [];
  for (let i = 0; i < passes; i++) {
    const reads = new Map(fence.reads);
    const was = countedNow(fence);
    const spawned = fence.spawned.length;
    const done = await allocationOf(pass);
    taken.push({ ...done, ...readsSince(fence, reads, spawned, stores), kinds: readsByKind(fence, was, stores) });
  }
  const checkout = path.resolve(import.meta.dirname, '..', '..');
  return {
    passes: taken.map((t) => ({ ms: t.ms, bytes: t.bytes, reads: t.reads, top: t.top, spawned: t.spawned, kinds: t.kinds })),
    ...sitesOf(
      taken.map((t) => t.profile),
      checkout,
    ),
  };
}

/** The measure of the copy at `root`: the first pass and the warm-up, then the profiled passes. */
async function measured(asked: WarmAsked, root: string, fence: Fence) {
  const s = await serving(root, fence);
  try {
    const timer = spanTimer(STATUS_SPAN);
    const pass = passOf(s, fence, timer.tracer);
    for (let i = 0; i <= asked.warmup; i++) await pass();
    const { listed } = await listedWithin(s);
    const runs = listed.items.length;
    const finishedRuns = listed.items.filter((r) => FINISHED.has(r.status.status)).length;
    const counts = { runs, finishedRuns, openRuns: runs - finishedRuns, tasks: await tasksIn(root) };
    timer.times.length = 0;
    const cost = await profiled(pass, asked.passes, fence, storesOf(root, asked.from, process.env));
    const statusStep = spreadOf(timer.times);
    const judgedInFull = heldOut(await pass());
    return { counts, ...cost, statusStep, judgedInFull, logBytes: logBytesOf(root) };
  } finally {
    await s.built.runtime.dispose();
  }
}

const one = (n: number) => n.toFixed(1);
const mb = (bytes: number) => (bytes / 1e6).toFixed(1);

/**
 * The report as a person reads it, beside `before` where given.
 * @param report The measure now.
 * @param before An earlier measure, read from `--compare`.
 */
export function warmRendered(report: WarmMeasure, before?: WarmMeasure) {
  return [warmTable(report, before), readsRendered(report, before)].join('\n\n');
}

/**
 * What the profiled passes read of the disk and spawned, as a person reads it: the median of each call per pass, the commands of the
 * first pass and its most-read paths, beside `before` where given.
 * @param report The measure now.
 * @param before An earlier measure, which may predate these figures.
 */
export function readsRendered(report: WarmMeasure, before?: WarmMeasure) {
  const median = (m: WarmMeasure, call: 'readdir' | 'lstat' | 'stat') => spreadOf((m.passes ?? []).map((p) => p.reads?.[call] ?? 0)).p50;
  const rows: [string, (m: WarmMeasure) => string][] = (['readdir', 'lstat', 'stat'] as const).map((call) => [
    `${call} per pass, p50`,
    (m) => (m.passes?.[0]?.reads ? String(median(m, call)) : '—'),
  ]);
  const commands = (m: WarmMeasure) => Object.entries(m.passes?.[0]?.spawned ?? {}).sort((a, b) => b[1] - a[1]);
  const commandRows = Array.from(
    { length: Math.min(8, Math.max(commands(report).length, before ? commands(before).length : 0)) },
    (_, i) => [
      `spawned ${i + 1}, first pass`,
      (m: WarmMeasure) => {
        const c = commands(m)[i];
        return c ? `${c[0]} x${c[1]}` : '—';
      },
    ],
  ) satisfies [string, (m: WarmMeasure) => string][];
  const paths = (m: WarmMeasure) => m.passes?.[0]?.top ?? [];
  const pathRows = Array.from({ length: Math.min(10, Math.max(paths(report).length, before ? paths(before).length : 0)) }, (_, i) => [
    `read most ${i + 1}, first pass`,
    (m: WarmMeasure) => {
      const p = paths(m)[i];
      return p ? `${p.call} ${p.path} x${p.count}` : '—';
    },
  ]) satisfies [string, (m: WarmMeasure) => string][];
  const kindRows = (
    [
      ['files and folders read, last pass', (k) => `${k.reads}: ${countsSaid(k.byKind, 6)}`],
      ['existence checks, last pass', (k) => `${k.looks}: ${countsSaid(k.looksByKind, 6)}`],
      ['database rows, last pass', (k) => `${k.rows}: ${countsSaid(k.byTable, 6)}`],
    ] satisfies [string, (k: ReadsByKind) => string][]
  ).map(([name, say]) => [
    name,
    (m: WarmMeasure) => {
      const k = m.passes?.at(-1)?.kinds;
      return k ? say(k) : '—';
    },
  ]) satisfies [string, (m: WarmMeasure) => string][];
  return tabled('disk and processes per warm pass', [...rows, ...commandRows, ...pathRows, ...kindRows], report, before);
}

/** The rows of the daemon child's figures: its memory, its start, its idle window, its probes and its lists. */
const DAEMON_ROWS: [string, (m: WarmMeasure) => string][] = [
  ['daemon ended (completed)', (m) => (m.daemon ? `${m.daemon.ended} (${m.daemon.completed})` : '—')],
  ['resident p50, MB', (m) => (m.daemon ? one(m.daemon.resident.rssMb.p50) : '—')],
  ['resident peak, MB', (m) => (m.daemon ? one(m.daemon.resident.rssMb.peak) : '—')],
  ['used heap p50, peak, MB', (m) => (m.daemon ? `${one(m.daemon.resident.heapMb.p50)}, ${one(m.daemon.resident.heapMb.peak)}` : '—')],
  ['samples (blind ms)', (m) => (m.daemon ? `${m.daemon.samples.count} (${one(m.daemon.samples.blindMs)})` : '—')],
  [
    'frozen conversion: ms, disk reads',
    (m) => (m.daemon?.converted ? `${one(m.daemon.converted.ms)}, ${readsIn(m.daemon.converted.reads)}` : '—'),
  ],
  ['start: first answer, ms', (m) => (m.daemon?.firstAnswerMs == null ? '—' : one(m.daemon.firstAnswerMs))],
  [
    'sessions started (of wanted), ms',
    (m) =>
      m.daemon?.sessions
        ? `${m.daemon.sessions.spawned} of ${m.daemon.sessions.wanted}, ${m.daemon.sessions.ms === null ? '—' : one(m.daemon.sessions.ms)}`
        : '—',
  ],
  [
    'idle: processor share of one core',
    (m) => (m.daemon?.idle ? `${(m.daemon.idle.cpuShare * 100).toFixed(2)}% over ${m.daemon.idle.seconds} s` : '—'),
  ],
  ['idle: resident p50, peak, MB', (m) => (m.daemon?.idle ? `${one(m.daemon.idle.rssMb.p50)}, ${one(m.daemon.idle.rssMb.peak)}` : '—')],
  ...(['finished', 'open', 'store'] as const).map(
    (c) =>
      [
        `idle: read of ${c === 'finished' ? 'finished runs' : c === 'open' ? 'runs in flight' : 'the rest of the store'}`,
        (m: WarmMeasure) => (m.daemon?.idle ? `${m.daemon.idle.reads[c].reads} reads, ${m.daemon.idle.reads[c].rows} rows` : '—'),
      ] satisfies [string, (m: WarmMeasure) => string],
  ),
  [
    'probe: run folder outside artifacts and inputs, record (largest), KB',
    (m) => {
      const k = m.daemon?.probes?.kept;
      return k ? `${one(k.diskBytes / 1024)}, ${one(k.recordBytes / 1024)}` : '—';
    },
  ],
  [
    'idle: passes, and what was read',
    (m) => {
      const idle = m.daemon?.idle;
      return idle?.kinds
        ? `${idle.passes ?? '—'} passes; ${idle.kinds.reads} reads: ${countsSaid(idle.kinds.byKind, 4)}; ${idle.kinds.rows} rows: ${countsSaid(idle.kinds.byTable, 4)}`
        : '—';
    },
  ],
  ['idle: seconds that read the store', (m) => (m.daemon?.idle ? String(m.daemon.idle.storeReadSeconds) : '—')],
  [
    'probe: queued to started, p50, p95 ms',
    (m) => (m.daemon?.probes ? `${one(m.daemon.probes.queuedToStarted.p50)}, ${one(m.daemon.probes.queuedToStarted.p95)}` : '—'),
  ],
  [
    'probe: ended to acted on, p50, p95 ms',
    (m) => (m.daemon?.probes ? `${one(m.daemon.probes.endedToActed.p50)}, ${one(m.daemon.probes.endedToActed.p95)}` : '—'),
  ],
  [
    'one run moving: processor ms, reads (p50)',
    (m) => (m.daemon?.probes ? `${one(m.daemon.probes.move.cpuMs.p50)}, ${m.daemon.probes.move.reads.p50}` : '—'),
  ],
  [
    'runs list: p50, p95 ms, reads p50',
    (m) =>
      m.daemon?.lists
        ? `${one(m.daemon.lists.runList.ms.p50)}, ${one(m.daemon.lists.runList.ms.p95)}, ${m.daemon.lists.runList.reads.p50}`
        : '—',
  ],
  [
    'runs in flight list: p50, p95 ms, reads p50',
    (m) =>
      m.daemon?.lists
        ? `${one(m.daemon.lists.runFrame.ms.p50)}, ${one(m.daemon.lists.runFrame.ms.p95)}, ${m.daemon.lists.runFrame.reads.p50}`
        : '—',
  ],
  [
    'spawned by the daemon',
    (m) =>
      m.daemon
        ? Object.entries(m.daemon.spawned)
            .map(([c, n]) => `${c} x${n}`)
            .join(', ') || 'none'
        : '—',
  ],
];

/** The table of the pass's cost and the daemon's figures, beside `before` where given. */
function warmTable(report: WarmMeasure, before?: WarmMeasure) {
  const rows: [string, (m: WarmMeasure) => string][] = [
    ['heap limit, MB', (m) => one(m.node.heapLimitMb)],
    ['runs held (finished, open)', (m) => `${m.counts.runs} (${m.counts.finishedRuns}, ${m.counts.openRuns})`],
    ['pass p50, ms (max)', (m) => `${one(m.pass.ms.p50)} (${one(m.pass.ms.max)})`],
    ['pass allocated p50, MB (max)', (m) => `${mb(m.pass.bytes.p50)} (${mb(m.pass.bytes.max)})`],
    ['per run held: KB, ms', (m) => (m.perRun ? `${one(m.perRun.bytes / 1e3)}, ${m.perRun.ms.toFixed(3)}` : '—')],
    ['status step p50, ms (n)', (m) => (m.statusStep ? `${one(m.statusStep.p50)} (${m.statusStep.count})` : '—')],
    [
      'runs judged in full (by clause)',
      (m) =>
        m.judgedInFull
          ? `${m.judgedInFull.runs} (${Object.entries(m.judgedInFull.byClause)
              .map(([clause, ids]) => `${clause} ${ids.length}`)
              .join(', ')})`
          : '—',
    ],
    [
      'write-ahead log after the passes, after the daemon, MB',
      (m) => [m.logBytes, m.daemon?.logBytes].map((b) => (b == null ? '—' : mb(b))).join(', '),
    ],
    ...DAEMON_ROWS,
  ];
  const site = (head: string, pick: (m: WarmMeasure) => Site[]) =>
    tabled(
      head,
      Array.from(
        { length: Math.min(10, Math.max(pick(report).length, before ? pick(before).length : 0)) },
        (_, i) =>
          [
            String(i + 1),
            (m: WarmMeasure) => {
              const s = pick(m)[i];
              return s ? `${s.functionName} ${s.at}: ${mb(s.bytes)} MB (${(s.share * 100).toFixed(1)}%)` : '—';
            },
          ] satisfies [string, (m: WarmMeasure) => string],
      ),
      report,
      before,
    );
  return [
    tabled('warm', rows, report, before),
    site(`top sites by nearest code of ours, MB over ${report.passes.length} passes`, (m) => m.nemiaSites),
    site(`top sites by allocating frame, MB over ${report.passes.length} passes`, (m) => m.sites),
    ...(report.bars.length ? [barsRendered(report.bars)] : []),
  ].join('\n\n');
}

/**
 * The daemon child's measure on the copy at `root`, and the figures of `open` where it is a report of the same store with no
 * finished run.
 * @param root The folder holding the copy.
 * @param asked What the warm measure was asked.
 * @param open The report read from `--against`, which bar 3 is judged against.
 * @param finishedRuns How many finished runs the store holds, which the bars are judged by.
 * @returns The child's report, its bars, and what to say of a child that failed; no report and no bar where nothing of it was asked
 * (`--idle 0 --probes 0 --lists 0`), and then no daemon is started.
 */
async function daemonMeasured(root: string, asked: WarmAsked, open: WarmMeasure | undefined, finishedRuns: number) {
  if (asked.idle + asked.probes + asked.lists === 0) return { daemon: null, bars: [], refusals: [], said: [] };
  const within = 900 + asked.idle + 30 * asked.probes + asked.lists;
  const ran = await daemonRun(
    root,
    { boards: 0, idle: asked.idle, probes: asked.probes, lists: asked.lists, stores: storesOf(root, asked.from, process.env) },
    within,
  );
  const against = open?.daemon && open.counts.finishedRuns === 0 ? figuresOf(open.daemon, 0) : undefined;
  const said: string[] = [];
  if (ran.report.failed !== null) said.push(`the daemon child failed: ${ran.report.failed}`);
  if (!ran.report.completed && ran.stderr !== '') said.push(`the daemon child said, last: ${ran.stderr.trim().slice(-600)}`);
  return { daemon: ran.report, bars: barsOf(figuresOf(ran.report, finishedRuns), against), refusals: ran.report.refusals, said };
}

/**
 * The warm report `file` names, undefined where none was named, or the words that refuse it.
 * @param flag The flag that named it.
 * @param file The file `--json` wrote, or undefined.
 */
function warmReportRead(flag: '--compare' | '--against', file: string | undefined) {
  if (file === undefined) return undefined;
  try {
    const read = JSON.parse(fs.readFileSync(file, 'utf8')) as WarmMeasure;
    if (!read.pass) throw new Error('it has no pass');
    return read;
  } catch (err) {
    return `${flag} ${file} does not read as a warm report: ${(err as Error).message}; name a file --json wrote`;
  }
}

/**
 * Run the command on `args`: the exit code.
 * @param args The command's arguments.
 */
export async function main(args: readonly string[]) {
  const asked = warmArgsOf(args, process.env);
  const refused = (words: string, code: number) => {
    process.stderr.write(`store-measure warm: ${words}\n`);
    return code;
  };
  if (typeof asked === 'string') return refused(asked, 2);
  const tmp = os.tmpdir();
  const inside = destinationRefusal(tmp, [asked.from, asked.engine]);
  if (inside) return refused(inside, 2);
  const before = warmReportRead('--compare', asked.compare);
  if (typeof before === 'string') return refused(before, 2);
  const open = warmReportRead('--against', asked.against);
  if (typeof open === 'string') return refused(open, 2);
  const commit = commitHere();
  const root = fs.mkdtempSync(path.join(tmp, 'store-measure-warm-'));
  try {
    copyStore(asked.from, path.join(root, 'wf'));
    copyStore(asked.engine, path.join(root, 'ae'), AE_LEFT_OUT);
    if (asked.probes > 0 && !(await factoryHeld(path.join(root, 'wf'), SEEDED_FACTORY)))
      return refused(
        `--probes ${asked.probes} starts runs of the seed's factory ${SEEDED_FACTORY}, which ${asked.from} does not hold: pass --probes 0, or measure a store seed.ts wrote`,
        2,
      );
    const fence = installFence([root]);
    let numbers: Awaited<ReturnType<typeof measured>>;
    try {
      numbers = await inClaudeConfig(path.join(root, 'claude'), () => measured(asked, root, fence));
    } finally {
      fence.uninstall();
    }
    const child = await daemonMeasured(root, asked, open, numbers.counts.finishedRuns);
    const { passes } = numbers;
    const p50 = (pick: (p: (typeof passes)[number]) => number) => spreadOf(passes.map(pick)).p50;
    const report: WarmMeasure = {
      machine: machineNow(),
      commit,
      date: new Date().toISOString(),
      from: rootAsWritten(asked.from),
      engine: rootAsWritten(asked.engine),
      node: { execArgv: process.execArgv, heapLimitMb: v8.getHeapStatistics().heap_size_limit / 1e6 },
      counts: numbers.counts,
      warmup: asked.warmup,
      samplingIntervalBytes: SAMPLING_INTERVAL,
      passes,
      pass: { ms: spreadOf(passes.map((p) => p.ms)), bytes: spreadOf(passes.map((p) => p.bytes)) },
      perRun:
        numbers.counts.runs === 0 ? null : { bytes: p50((p) => p.bytes) / numbers.counts.runs, ms: p50((p) => p.ms) / numbers.counts.runs },
      statusStep: numbers.statusStep,
      judgedInFull: numbers.judgedInFull,
      logBytes: numbers.logBytes,
      sites: numbers.sites,
      nemiaSites: numbers.nemiaSites,
      daemon: child.daemon,
      bars: child.bars,
      refusals: [...fence.refusals, ...child.refusals],
    };
    process.stdout.write(`${warmRendered(report, before)}\n`);
    for (const words of child.said) process.stderr.write(`store-measure warm: ${words}\n`);
    if (report.refusals.length) {
      for (const r of report.refusals) process.stderr.write(`store-measure warm: refused on a ${r.on}: ${r.kind} ${r.what}\n`);
      return refused('the measure refused itself: a read reached past the copy, as above. Find what asked it, and run it again', 1);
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
