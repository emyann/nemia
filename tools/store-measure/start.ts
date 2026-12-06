/**
 * What a daemon's start costs in memory, measured on a copy of the store: `node tools/store-measure/start.ts [--from <wf-root>]
 * [--engine <ae-root>] [--boards N] [--within s] [--json <file>] [--compare <start.json>]`. Node's default heap limit follows the memory
 * the process may use: about 4.1 GB for the daemon on the server, but 2.35 GB in a step's session, whose memory limit is lower. So a
 * figure to compare is taken with the limit pinned, `node --max-old-space-size=4096 tools/store-measure/start.ts` (the report records
 * it as `node.heapLimitMb`, and a comparison is made only between reports of one limit); `--max-old-space-size=8192` is the same
 * start with room.
 *
 * It copies both stores as `report.ts` does (`copyStore`) and starts itself in a child (`--child <root>`, on this process's own Node
 * options), since a start that runs out of heap aborts its process and would print nothing. The child, fenced as `heap.ts` is, builds the
 * api's serving layer over the copy with every memo empty (`serving`), runs its first pass on the app's own engine (`passOf`) while
 * `--boards` boards send their reads over it (`board.ts`), and appends a line to `<root>/start.jsonl` for what it did: the heap limit,
 * a sample every 50 ms of the used heap and of the current resident memory (`process.memoryUsage.rss()`, never the process's high-water
 * mark, and with no collection forced), the first pass answered, and at the end the reads and the counts. The parent waits `--within`
 * seconds, kills the child past that, and reads the lines (`startReportOf`): the start completed only where the child answered its first
 * pass and every read in flight and exited 0; otherwise it `crashed` or `timedOut`, and the peaks are those of the samples written
 * before.
 *
 * It prints, and with `--json` writes, the report; with `--compare`, each figure beside the earlier report's. The sample is a timer's, so
 * a pass that holds the event loop hides its peak: `blindMs` says how blind it was and `maxRssMb` is the exact upper bound. It refuses
 * itself, exit 1, where the fence refused anything; a crashed start is a finding, not a failure of the tool, exit 0; exit 2 for what it
 * cannot be called with.
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import v8 from 'node:v8';
import { AE_LEFT_OUT, copyStore, destinationRefusal, installFence, type Fence } from './fence.ts';
import { boardsReading, type BoardsRead } from './board.ts';
import { commitHere, FINISHED, machineNow, rootAsWritten } from './report.ts';
import { gapOf, tabled, watchResident, type Resident } from './sample.ts';
import { inClaudeConfig, listedWithin, passOf, serving, tasksIn } from './served.ts';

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

/** One line the child appends to `start.jsonl`: its heap limit, a sample, its first pass answered, and its end. */
export type StartLine =
  | { kind: 'started'; heapLimitMb: number }
  | ({ kind: 'sample' } & Resident)
  | { kind: 'passAnswered'; ms: number }
  | ({ kind: 'done'; counts: StartCounts; maxRssMb: number; refusals: Fence['refusals'] } & BoardsRead)
  | { kind: 'failed'; message: string; refusals: Fence['refusals'] };

/** How the child ended: its exit code and signal, and whether the parent killed it for taking past `--within`. */
export type StartExit = { code: number | null; signal: string | null; timedOut: boolean };

/** What the start measure reports. */
export type StartMeasure = {
  machine: ReturnType<typeof machineNow>;
  commit: string;
  date: string;
  from: string;
  engine: string;
  node: { execArgv: string[]; heapLimitMb: number | null };
  boards: number;
  ended: 'answered' | 'crashed' | 'timedOut';
  completed: boolean;
  exit: { code: number | null; signal: string | null };
  firstPassMs: number | null;
  peak: { heapMb: number; rssMb: number; rssAtMs: number | null };
  samples: { count: number; blindMs: number };
  maxRssMb: number | null;
  reads: BoardsRead['reads'] | null;
  unanswered: BoardsRead['unanswered'];
  counts: StartCounts | null;
  refusals: Fence['refusals'];
};

/**
 * The lines of `start.jsonl`, read: a last line the child was killed in the middle of is left out.
 * @param text What the child appended.
 */
export function startLinesOf(text: string) {
  const lines: StartLine[] = [];
  for (const raw of text.split('\n')) {
    if (raw === '') continue;
    try {
      lines.push(JSON.parse(raw) as StartLine);
    } catch {
      break;
    }
  }
  return lines;
}

/** The highest used heap and resident memory among `samples`, and when the resident memory peaked; zeros where there are none. */
function peakOf(samples: readonly Resident[]) {
  const top = samples.reduce<Resident | undefined>((best, s) => (best === undefined || s.rssMb > best.rssMb ? s : best), undefined);
  return { heapMb: Math.max(0, ...samples.map((s) => s.heapMb)), rssMb: top?.rssMb ?? 0, rssAtMs: top?.t ?? null };
}

/**
 * The report a start's lines and exit say, apart from what the parent knows of the run (its machine, commit, stores and node options).
 * The start completed only where the child exited 0 and wrote `done`.
 * @param lines The lines the child wrote, in order.
 * @param exit How the child ended.
 */
export function startReportOf(lines: readonly StartLine[], exit: StartExit) {
  const samples = lines.filter((l): l is Extract<StartLine, { kind: 'sample' }> => l.kind === 'sample');
  const done = lines.find((l): l is Extract<StartLine, { kind: 'done' }> => l.kind === 'done');
  const failed = lines.find((l): l is Extract<StartLine, { kind: 'failed' }> => l.kind === 'failed');
  const passed = lines.find((l): l is Extract<StartLine, { kind: 'passAnswered' }> => l.kind === 'passAnswered');
  const started = lines.find((l): l is Extract<StartLine, { kind: 'started' }> => l.kind === 'started');
  const ended: StartMeasure['ended'] = exit.timedOut ? 'timedOut' : exit.code === 0 && done ? 'answered' : 'crashed';
  return {
    heapLimitMb: started?.heapLimitMb ?? null,
    ended,
    completed: ended === 'answered',
    exit: { code: exit.code, signal: exit.signal },
    firstPassMs: passed?.ms ?? null,
    peak: peakOf(samples),
    samples: { count: samples.length, blindMs: gapOf(samples.map((s) => s.t)) },
    maxRssMb: done?.maxRssMb ?? null,
    reads: done?.reads ?? null,
    unanswered: done?.unanswered ?? [],
    counts: done?.counts ?? null,
    refusals: (done ?? failed)?.refusals ?? [],
  };
}

const one = (n: number) => n.toFixed(1);

/** A read's tally as a cell: answered, refused and the median time. */
const tallied = (t: BoardsRead['reads'][keyof BoardsRead['reads']]) =>
  t ? `${t.answered} answered, ${t.refused} refused (p50 ${one(t.ms.p50)} ms)` : '—';

/**
 * The report as a person reads it, beside `before` where given.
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
    ['boards', (m) => String(m.boards)],
    ...(['runList', 'runFrame', 'level', 'readiness', 'factories', 'cards'] as const).map(
      (name) => [`read ${name}`, (m: StartMeasure) => tallied(m.reads?.[name])] satisfies [string, (m: StartMeasure) => string],
    ),
    ['reads unanswered', (m) => (m.unanswered.length === 0 ? 'none' : m.unanswered.map((u) => u.read).join(', '))],
  ];
  return tabled('start', rows, report, before);
}

/** The child of a start: the first pass over a cold app with the boards reading, its lines appended to `<root>/start.jsonl`. */
async function startedIn(root: string, boards: number) {
  const out = path.join(root, 'start.jsonl');
  const append = (line: StartLine) => fs.appendFileSync(out, `${JSON.stringify(line)}\n`);
  const fence = installFence([root]);
  append({ kind: 'started', heapLimitMb: v8.getHeapStatistics().heap_size_limit / 1e6 });
  const stop = watchResident((s) => append({ kind: 'sample', ...s }));
  try {
    const s = await serving(root, fence);
    try {
      s.orch.awaitingFirstPass(s.informer);
      const t0 = performance.now();
      const pass = passOf(s, fence)().then(() => append({ kind: 'passAnswered', ms: performance.now() - t0 }));
      const read = await Promise.all([pass, boardsReading(s.built.app, s.token, boards, pass)]).then(([, r]) => r);
      stop();
      const { listed } = await listedWithin(s);
      const runs = listed.items.length;
      const finishedRuns = listed.items.filter((r) => FINISHED.has(r.status.status)).length;
      const counts = { runs, finishedRuns, openRuns: runs - finishedRuns, tasks: tasksIn(root) };
      append({ kind: 'done', ...read, counts, maxRssMb: process.resourceUsage().maxRSS / 1024, refusals: fence.refusals });
    } catch (err) {
      stop();
      append({ kind: 'failed', message: String((err as Error).message).slice(0, 240), refusals: fence.refusals });
      throw err;
    } finally {
      await s.built.runtime.dispose();
    }
  } finally {
    fence.uninstall();
  }
}

/**
 * Runs the child on the copy at `root`, under `within` seconds: how it ended, and its last words on stderr.
 * @param root The folder holding the copy.
 * @param boards How many boards the child reads with.
 * @param within The seconds the child may take before it is killed.
 */
function childRun(root: string, boards: number, within: number) {
  const child = spawn(process.execPath, [...process.execArgv, import.meta.filename, '--child', root, '--boards', String(boards)], {
    stdio: ['ignore', 'ignore', 'pipe'],
  });
  let stderr = '';
  child.stderr.on('data', (chunk: Buffer) => {
    stderr = (stderr + chunk.toString()).slice(-1200);
  });
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    child.kill('SIGKILL');
  }, within * 1000);
  return new Promise<StartExit & { stderr: string }>((resolve) => {
    child.on('close', (code, signal) => {
      clearTimeout(timer);
      resolve({ code, signal, timedOut, stderr });
    });
  });
}

/**
 * Run the command on `args`: the exit code.
 * @param args The command's arguments.
 */
export async function main(args: readonly string[]) {
  if (args[0] === '--child') {
    const root = args[1] ?? '';
    await inClaudeConfig(path.join(root, 'claude'), () => startedIn(root, Number(args[3] ?? 0)));
    return 0;
  }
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
    const exit = await childRun(root, asked.boards, asked.within);
    const read = (() => {
      const file = path.join(root, 'start.jsonl');
      return fs.existsSync(file) ? startLinesOf(fs.readFileSync(file, 'utf8')) : [];
    })();
    const { heapLimitMb, ...said } = startReportOf(read, exit);
    const report: StartMeasure = {
      machine: machineNow(),
      commit,
      date: new Date().toISOString(),
      from: rootAsWritten(asked.from),
      engine: rootAsWritten(asked.engine),
      node: { execArgv: process.execArgv, heapLimitMb },
      boards: asked.boards,
      ...said,
    };
    process.stdout.write(`${startRendered(report, before)}\n`);
    if (!report.completed && exit.stderr !== '')
      process.stderr.write(`store-measure start: the child said, last: ${exit.stderr.trim().slice(-600)}\n`);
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
    fs.rmSync(root, { recursive: true, force: true });
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === import.meta.filename) process.exit(await main(process.argv.slice(2)));
