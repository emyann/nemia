/**
 * What a daemon's start costs, measured on a copy of the store: `node tools/store-measure/start.ts [--from <wf-root>] [--engine <ae-root>]
 * [--boards N] [--within s] [--json <file>] [--compare <start.json>]`. Node's default heap limit follows the memory the process may use:
 * about 4.1 GB for the daemon on the server, but 2.35 GB in a step's session, whose memory limit is lower. So a figure to compare is taken
 * with the limit pinned, `node --max-old-space-size=4096 tools/store-measure/start.ts` (the report records it as `node.heapLimitMb`, and a
 * comparison is made only between reports of one limit); `--max-old-space-size=8192` is the same start with room.
 *
 * It copies both stores as `report.ts` does (`copyStore`) and runs the real daemon on the copy in a child (`daemon.ts`: `up`, with the
 * api's app beside it, fenced), asking its first phase only: from the daemon's start until the runs list first answers, which the informer
 * holds back until the first pass has ended, while `--boards` boards send their reads over it (`board.ts`). The child samples the used heap
 * and the current resident memory every 50 ms, with no collection forced, and counts what it read by class (`readClassOf`: finished runs,
 * runs in flight, and the rest of the store). The parent waits `--within` seconds, kills the child past that, and reads its lines
 * (`daemonReportOf`): the start completed only where the child exited 0 having written its end; otherwise it `crashed` or `timedOut`, and
 * the peaks are those of the samples written before. A seeded store (`seed.ts`) is what a start is measured on at 10,000 runs.
 *
 * It prints, and with `--json` writes, the report with the bars it reads (`bars.ts`: resident memory and what a start reads of finished
 * runs; bars 8 and 9, what a finished run adds and the log at rest, are unmeasured by a start, which does no work after it); with
 * `--compare`, each figure beside the earlier report's. The sample is a timer's, so a pass that holds the event loop hides its
 * peak: `blindMs` says how blind it was and `maxRssMb` is the exact upper bound. It refuses itself, exit 1, where the fence refused
 * anything; a crashed start is a finding, not a failure of the tool, exit 0; exit 2 for what it cannot be called with.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { barsOf, barsRendered, type BarRow } from './bars.ts';
import { daemonRun, figuresOf, type DaemonReport, type Totals } from './daemon.ts';
import { AE_LEFT_OUT, copyStore, destinationRefusal, type Fence } from './fence.ts';
import type { BoardsRead } from './board.ts';
import { commitHere, machineNow, rootAsWritten } from './report.ts';
import { removedStore } from './clean.ts';
import { tabled } from './sample.ts';

/** What the start measure was asked. */
export type StartAsked = { from: string; engine: string; boards: number; within: number; json?: string; compare?: string };

const USAGE =
  'usage: node tools/store-measure/start.ts [--from <wf-root>] [--engine <ae-root>] [--boards N] [--within s] [--json <file>] [--compare <start.json>]';

const FLAGS = ['--from', '--engine', '--boards', '--within', '--json', '--compare'];

/**
 * The arguments, each store an existing folder, or the words that say how to call it.
 * @param args The command's arguments.
 * @param env The environment its stores default from (`WF_ROOT`, `AE_ROOT`, `HOME`).
 */
export function startArgsOf(args: readonly string[], env: NodeJS.ProcessEnv) {
  const given: Record<string, string> = {};
  for (let i = 0; i < args.length; i += 2) {
    const flag = args[i] ?? '';
    if (!FLAGS.includes(flag)) return `${flag} is not a flag of the start measure. ${USAGE}`;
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
    ['--boards', '2', 0],
    ['--within', '900', 1],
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
    boards: counts['--boards'],
    within: counts['--within'],
    json: at('--json'),
    compare: at('--compare'),
  } as StartAsked;
}

/** What the start's counts say of the copy. */
export type StartCounts = { runs: number; finishedRuns: number; openRuns: number; tasks: number };

/** What the start measure reports. */
export type StartMeasure = {
  machine: ReturnType<typeof machineNow>;
  commit: string;
  date: string;
  from: string;
  engine: string;
  node: { execArgv: string[]; heapLimitMb: number | null };
  boards: number;
  ended: DaemonReport['ended'];
  completed: boolean;
  exit: { code: number | null; signal: string | null };
  firstPassMs: number | null;
  peak: DaemonReport['peak'];
  samples: DaemonReport['samples'];
  maxRssMb: number | null;
  reads: BoardsRead['reads'] | null;
  unanswered: BoardsRead['unanswered'];
  counts: StartCounts | null;
  startReads: Totals | null;
  bars: BarRow[];
  refusals: Fence['refusals'];
};

/**
 * What a start reports, off the daemon child's report.
 * @param d What the daemon child's lines and exit said.
 */
export function startReportOf(d: DaemonReport) {
  return {
    ended: d.ended,
    completed: d.completed,
    exit: d.exit,
    firstPassMs: d.firstAnswerMs,
    peak: d.peak,
    samples: d.samples,
    maxRssMb: d.maxRssMb,
    reads: d.boards?.reads ?? null,
    unanswered: d.boards?.unanswered ?? [],
    counts: d.counts,
    startReads: d.startReads,
    bars: barsOf(figuresOf(d, d.counts?.finishedRuns ?? 0)),
    refusals: d.refusals,
  } satisfies Partial<StartMeasure>;
}

const one = (n: number) => n.toFixed(1);

/** A read's tally as a cell: answered, refused and the median time. */
const tallied = (t: BoardsRead['reads'][keyof BoardsRead['reads']]) =>
  t ? `${t.answered} answered, ${t.refused} refused (p50 ${one(t.ms.p50)} ms)` : '—';

/** What a start read of one class, as a cell: its disk reads and its keyspace rows. */
const classed = (m: StartMeasure, c: keyof Totals) => {
  const t: Totals[keyof Totals] | undefined = m.startReads?.[c];
  return t === undefined ? '—' : `${t.reads} reads, ${t.rows} rows`;
};

/**
 * The report as a person reads it, beside `before` where given, and the bars after it.
 * @param report The measure now.
 * @param before An earlier measure, read from `--compare`.
 */
export function startRendered(report: StartMeasure, before?: StartMeasure) {
  const rows: [string, (m: StartMeasure) => string][] = [
    ['ended (completed)', (m) => `${m.ended} (${m.completed})`],
    ['heap limit, MB', (m) => (m.node.heapLimitMb === null ? '—' : one(m.node.heapLimitMb))],
    ['peak used heap, MB', (m) => one(m.peak.heapMb)],
    ['peak resident, MB', (m) => `${one(m.peak.rssMb)}${m.peak.rssAtMs === null ? '' : ` at ${one(m.peak.rssAtMs / 1000)} s`}`],
    ['max RSS (whole process), MB', (m) => (m.maxRssMb === null ? '—' : one(m.maxRssMb))],
    ['first pass, ms', (m) => (m.firstPassMs === null ? '—' : one(m.firstPassMs))],
    ['samples (blind ms)', (m) => `${m.samples.count} (${one(m.samples.blindMs)})`],
    ['runs (finished, open)', (m) => (m.counts ? `${m.counts.runs} (${m.counts.finishedRuns}, ${m.counts.openRuns})` : '—')],
    ['start read, finished runs', (m) => classed(m, 'finished')],
    ["start read, settled tasks' journals (apart)", (m) => classed(m, 'journal')],
    ["start read, finished runs' status records (apart)", (m) => classed(m, 'status')],
    ["start read, finished runs' key rows (apart)", (m) => classed(m, 'keys')],
    ['start read, runs in flight', (m) => classed(m, 'open')],
    ['start read, the rest of the store', (m) => classed(m, 'store')],
    ['boards', (m) => String(m.boards)],
    ...(['runList', 'runFrame', 'level', 'readiness', 'factories', 'cards'] as const).map(
      (name) => [`read ${name}`, (m: StartMeasure) => tallied(m.reads?.[name])] satisfies [string, (m: StartMeasure) => string],
    ),
    ['reads unanswered', (m) => (m.unanswered.length === 0 ? 'none' : m.unanswered.map((u) => u.read).join(', '))],
  ];
  return `${tabled('start', rows, report, before)}\n\n${barsRendered(report.bars)}`;
}

/**
 * Run the command on `args`: the exit code.
 * @param args The command's arguments.
 */
export async function main(args: readonly string[]) {
  const asked = startArgsOf(args, process.env);
  const refused = (words: string, code: number) => {
    process.stderr.write(`store-measure start: ${words}\n`);
    return code;
  };
  if (typeof asked === 'string') return refused(asked, 2);
  const tmp = os.tmpdir();
  const inside = destinationRefusal(tmp, [asked.from, asked.engine]);
  if (inside) return refused(inside, 2);
  let before: StartMeasure | undefined;
  if (asked.compare !== undefined) {
    try {
      before = JSON.parse(fs.readFileSync(asked.compare, 'utf8')) as StartMeasure;
      if (!before.ended || !before.peak) throw new Error('it has no ended or peak');
    } catch (err) {
      return refused(`--compare ${asked.compare} does not read as a start report: ${(err as Error).message}; name a file --json wrote`, 2);
    }
  }
  const commit = commitHere();
  const root = fs.mkdtempSync(path.join(tmp, 'store-measure-start-'));
  try {
    copyStore(asked.from, path.join(root, 'wf'));
    copyStore(asked.engine, path.join(root, 'ae'), AE_LEFT_OUT);
    const ran = await daemonRun(root, { boards: asked.boards, idle: 0, probes: 0, lists: 0 }, asked.within);
    const report: StartMeasure = {
      machine: machineNow(),
      commit,
      date: new Date().toISOString(),
      from: rootAsWritten(asked.from),
      engine: rootAsWritten(asked.engine),
      node: { execArgv: process.execArgv, heapLimitMb: ran.report.heapLimitMb },
      boards: asked.boards,
      ...startReportOf(ran.report),
    };
    process.stdout.write(`${startRendered(report, before)}\n`);
    if (ran.report.failed !== null) process.stderr.write(`store-measure start: the child failed: ${ran.report.failed}\n`);
    if (!report.completed && ran.stderr !== '')
      process.stderr.write(`store-measure start: the child said, last: ${ran.stderr.trim().slice(-600)}\n`);
    if (report.refusals.length) {
      for (const r of report.refusals) process.stderr.write(`store-measure start: refused on a ${r.on}: ${r.kind} ${r.what}\n`);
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
