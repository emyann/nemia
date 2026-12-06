/**
 * What a warm pass allocates, and what a daemon of warm passes holds in memory, measured on a copy of the store: `node
 * tools/store-measure/warm.ts [--from <wf-root>] [--engine <ae-root>] [--warmup N] [--passes N] [--seconds N] [--every ms] [--boards N]
 * [--json <file>] [--compare <warm.json>]`.
 *
 * It copies both stores as `report.ts` does (`copyStore`, fenced by `installFence`), builds the api's serving layer over the copy
 * (`serving`) and runs a first pass and `--warmup` more on the app's own engine (`passOf`). Then two measures on that one warm app,
 * neither forcing a collection (a forced collection is what made the heap measure's figures say less than a daemon holds):
 *
 * - a pass's cost: `--passes` passes back to back with nothing else running and nothing written between them, each under the inspector's
 *   sampling heap profiler with the objects already collected counted (`allocation.ts`). It reports each pass's milliseconds (the
 *   profiler slows it, so they are an upper bound) and bytes allocated, the top sites by the frame that allocated and by the nearest
 *   frame of the checkout, and the cost per run held;
 *   It reports too the milliseconds of the pass's status step (the span `runStatusesObserved`), timed by a tracer given to the pass;
 * - resident memory: for `--seconds`, a pass every `--every` ms with `--boards` boards reading meanwhile (`board.ts`), the used heap and
 *   the current resident memory sampled every 50 ms, reported by p50 and peak.
 *
 * It prints, and with `--json` writes, the report; with `--compare`, each figure beside the earlier report's. The heap limit is
 * Node's, which a step's session sets lower than the server's (about 4.1 GB), so a baseline is taken with `--max-old-space-size=4096`,
 * recorded as `node.heapLimitMb`: a first pass over a store this size may not complete under a smaller one, as a start's does not
 * (`start.ts`). It refuses itself, exit 1, where the fence refused anything; exit 2 for what it cannot be called with.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import v8 from 'node:v8';
import { setTimeout as sleep } from 'node:timers/promises';
import { Tracer } from 'effect';
import { allocationOf, SAMPLING_INTERVAL, sitesOf, type Site } from './allocation.ts';
import { boardsReading, type BoardsRead } from './board.ts';
import { AE_LEFT_OUT, copyStore, destinationRefusal, installFence, type Fence } from './fence.ts';
import { spreadOf, type Spread } from './loop.ts';
import { commitHere, FINISHED, machineNow, rootAsWritten } from './report.ts';
import { gapOf, tabled, watchResident, type Resident } from './sample.ts';
import { inClaudeConfig, listedWithin, passOf, serving, tasksIn, type Served } from './served.ts';

/**
 * The daemon's pass interval, in ms: the orchestrator's `DEFAULT_EVERY_MS`, held equal by the guard test, since a value of the
 * orchestrator loads after the fence.
 */
export const WARM_EVERY_MS = 4_000;

/** What the warm measure was asked. */
export type WarmAsked = {
  from: string;
  engine: string;
  warmup: number;
  passes: number;
  seconds: number;
  every: number;
  boards: number;
  json?: string;
  compare?: string;
};

const USAGE =
  'usage: node tools/store-measure/warm.ts [--from <wf-root>] [--engine <ae-root>] [--warmup N] [--passes N] [--seconds N] [--every ms] [--boards N] [--json <file>] [--compare <warm.json>]';

const FLAGS = ['--from', '--engine', '--warmup', '--passes', '--seconds', '--every', '--boards', '--json', '--compare'];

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
    ['--seconds', '300', 1],
    ['--every', String(WARM_EVERY_MS), 0],
    ['--boards', '2', 0],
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
    seconds: counts['--seconds'],
    every: counts['--every'],
    boards: counts['--boards'],
    json: at('--json'),
    compare: at('--compare'),
  } as WarmAsked;
}

/** What the resident window saw: its passes, the resident memory and heap by p50 and peak, how blind the samples were, and the reads. */
export type WarmResident = {
  seconds: number;
  every: number;
  boards: number;
  passes: Spread;
  rssMb: { p50: number; peak: number };
  heapMb: { p50: number; peak: number };
  samples: number;
  blindMs: number;
  reads: BoardsRead['reads'];
  unanswered: BoardsRead['unanswered'];
};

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
  sites: Site[];
  nemiaSites: Site[];
  resident: WarmResident;
  refusals: Fence['refusals'];
};

/**
 * What the fence counted since `reads` and `spawned` were taken: the reads by call, the ten paths read most, relative to `root`, and
 * the commands spawned by their first two words.
 */
function readsSince(fence: Fence, reads: ReadonlyMap<string, number>, spawned: number, root: string) {
  const counted = [...fence.reads].map(([key, n]) => ({ key, n: n - (reads.get(key) ?? 0) })).filter((r) => r.n > 0);
  const total = (call: string) => counted.filter((r) => r.key.startsWith(`${call} `)).reduce((sum, r) => sum + r.n, 0);
  const top = [...counted]
    .sort((a, b) => b.n - a.n)
    .slice(0, 10)
    .map((r) => ({ call: r.key.split(' ')[0] ?? '', path: path.relative(root, r.key.slice(r.key.indexOf(' ') + 1)), count: r.n }));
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
async function profiled(pass: () => Promise<unknown>, passes: number, fence: Fence, root: string) {
  const taken: (Awaited<ReturnType<typeof allocationOf>> & ReturnType<typeof readsSince>)[] = [];
  for (let i = 0; i < passes; i++) {
    const reads = new Map(fence.reads);
    const spawned = fence.spawned.length;
    const done = await allocationOf(pass);
    taken.push({ ...done, ...readsSince(fence, reads, spawned, root) });
  }
  const checkout = path.resolve(import.meta.dirname, '..', '..');
  return {
    passes: taken.map((t) => ({ ms: t.ms, bytes: t.bytes, reads: t.reads, top: t.top, spawned: t.spawned })),
    ...sitesOf(
      taken.map((t) => t.profile),
      checkout,
    ),
  };
}

/** The resident window: passes every `every` ms for `seconds`, the boards reading, the heap and the resident memory sampled. */
async function windowed(s: Served, pass: () => Promise<unknown>, asked: WarmAsked) {
  const samples: Resident[] = [];
  const times: number[] = [];
  const stop = watchResident((sample) => samples.push(sample));
  const end = performance.now() + asked.seconds * 1000;
  const run = (async () => {
    do {
      const t0 = performance.now();
      await pass();
      times.push(performance.now() - t0);
      await sleep(Math.max(0, Math.min(asked.every - (performance.now() - t0), end - performance.now())));
    } while (performance.now() < end);
  })();
  const { reads, unanswered } = await Promise.all([run, boardsReading(s.built.app, s.token, asked.boards, run)]).then(([, r]) => r);
  stop();
  const of = (pick: (r: Resident) => number) => {
    const spread = spreadOf(samples.map(pick));
    return { p50: spread.p50, peak: spread.max };
  };
  return {
    seconds: asked.seconds,
    every: asked.every,
    boards: asked.boards,
    passes: spreadOf(times),
    rssMb: of((r) => r.rssMb),
    heapMb: of((r) => r.heapMb),
    samples: samples.length,
    blindMs: gapOf(samples.map((r) => r.t)),
    reads,
    unanswered,
  } satisfies WarmResident;
}

/** The measure of the copy at `root`: the first pass and the warm-up, the profiled passes, then the resident window. */
async function measured(asked: WarmAsked, root: string, fence: Fence) {
  const s = await serving(root, fence);
  try {
    const timer = spanTimer(STATUS_SPAN);
    const pass = passOf(s, fence, timer.tracer);
    for (let i = 0; i <= asked.warmup; i++) await pass();
    const { listed } = await listedWithin(s);
    const runs = listed.items.length;
    const finishedRuns = listed.items.filter((r) => FINISHED.has(r.status.status)).length;
    const counts = { runs, finishedRuns, openRuns: runs - finishedRuns, tasks: tasksIn(root) };
    timer.times.length = 0;
    const cost = await profiled(pass, asked.passes, fence, root);
    const statusStep = spreadOf(timer.times);
    const resident = await windowed(s, pass, asked);
    const judgedInFull = heldOut(await pass());
    return { counts, ...cost, statusStep, judgedInFull, resident };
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
  return tabled('disk and processes per warm pass', [...rows, ...commandRows, ...pathRows], report, before);
}

/** The table of the pass's cost and the resident window, beside `before` where given. */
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
    ['resident p50, MB', (m) => one(m.resident.rssMb.p50)],
    ['resident peak, MB', (m) => one(m.resident.rssMb.peak)],
    ['used heap p50, peak, MB', (m) => `${one(m.resident.heapMb.p50)}, ${one(m.resident.heapMb.peak)}`],
    ['window passes p50, ms (n)', (m) => `${one(m.resident.passes.p50)} (${m.resident.passes.count})`],
    ['samples (blind ms)', (m) => `${m.resident.samples} (${one(m.resident.blindMs)})`],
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
  ].join('\n\n');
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
  let before: WarmMeasure | undefined;
  if (asked.compare !== undefined) {
    try {
      before = JSON.parse(fs.readFileSync(asked.compare, 'utf8')) as WarmMeasure;
      if (!before.resident || !before.pass) throw new Error('it has no resident or pass');
    } catch (err) {
      return refused(`--compare ${asked.compare} does not read as a warm report: ${(err as Error).message}; name a file --json wrote`, 2);
    }
  }
  const commit = commitHere();
  const root = fs.mkdtempSync(path.join(tmp, 'store-measure-warm-'));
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
      sites: numbers.sites,
      nemiaSites: numbers.nemiaSites,
      resident: numbers.resident,
      refusals: fence.refusals,
    };
    process.stdout.write(`${warmRendered(report, before)}\n`);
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
    fs.rmSync(root, { recursive: true, force: true });
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === import.meta.filename) process.exit(await main(process.argv.slice(2)));
