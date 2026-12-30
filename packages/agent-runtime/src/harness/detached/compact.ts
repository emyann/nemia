/**
 * The output a detached harness keeps of its ended runs, reduced: the pass over every run of a spec that an ended run's worker, or the read
 * of its output, does for itself (`bin/ae-worker.ts`, `said.ts`), for the runs kept before either did, and for one whose worker was killed
 * first. Each capture is rewritten to what its readers read, where the spec keeps less of one (`HarnessSpec.keepOutput`), then the run's
 * output is kept once: its log, and the order of its streams (`kept-once.ts`). One run at a time, the thread given back after each it
 * opens.
 */
import { Effect } from 'effect';
import fs from 'node:fs';
import path from 'node:path';
import { readText } from '../../core/engine/tally.ts';
import { RunnerError, type RunnerOps, type SessionsCompacted } from '../seam.ts';
import type { HarnessSpec } from './detached.ts';
import { keepOnce, outputFilesAt, type KeptApart, type OutputFiles, type OutputWriter } from './kept-once.ts';
import { runFileIn, type RunFile } from './run-file.ts';
import { captureAt, keepSaid, keptText, replaceCapture, saidFilesAt } from './said.ts';
import { alive as pidAlive } from '../../process/alive.ts';

/** What a run's output files hold, by their ends. */
type End = keyof OutputFiles;

const ENDS = ['log', 'stdout', 'stderr', 'order'] as const satisfies readonly End[];

/** The ends of the captures a spec's readers read: the log, and stdout. */
const READ_ENDS = ['log', 'stdout'] as const;

/** Why a run's streams stay in files of their own, in words. */
const APART_WORDS = {
  NoRunFile: 'no run file names it',
  AtWork: 'its worker is at work',
  InParts: "its output is kept in parts, as a long-lived run's is",
  OtherBytes: 'its log is not its two streams and no more, so each stays in its own file',
  Changed: 'it changed while it was read',
} as const satisfies Record<KeptApart | 'Changed', string>;

/** The ends of the output files in `dir`, by the name of their run, which is kept with no dot (`safe`): a part's file is no end's. */
const listed = (dir: string) => {
  const runs = new Map<string, Set<End>>();
  for (const f of fs.existsSync(dir) ? fs.readdirSync(dir).sort() : []) {
    const base = f.slice(0, Math.max(0, f.indexOf('.')));
    const end = ENDS.find((e) => f === `${base}.${e}`);
    if (base && end) runs.set(base, (runs.get(base) ?? new Set()).add(end));
  }
  return runs;
};

/** The run file at `file`, or undefined where there is none or it does not read. */
const runAt = (file: string) => {
  try {
    const run = runFileIn(readText(file));
    return typeof run === 'string' ? undefined : run;
  } catch {
    return undefined;
  }
};

/** The size of `file`, or 0 when it is gone. */
const sizeOf = (file: string) => fs.statSync(file, { throwIfNoEntry: false })?.size ?? 0;

/** Where the worker of `run` is: one that says it works has ended once its pid is not there, and one with no pid yet has not started. */
const writerOf = (run: RunFile | undefined, alive: (pid: number) => boolean) => {
  if (!run) return 'Unknown' satisfies OutputWriter as OutputWriter;
  const isAtWork = run.state === 'working' && (run.pid <= 0 || alive(run.pid));
  return (isAtWork ? 'AtWork' : 'Ended') satisfies OutputWriter as OutputWriter;
};

/** What a spec cuts a capture by: its reader, and what it keeps. */
type Cut = Required<Pick<HarnessSpec, 'readOutput' | 'keepOutput'>>;

/**
 * One capture `file` cut to what `cut` keeps of it, unless `dry` (`keptText`, `replaceCapture`): the kept text, undefined where it kept all
 * of it already, or why it is left whole, and whether the cut is still owed (`isOwed`): a later pass may make it.
 * `saidFile`, for a log, is kept anew.
 */
const cutOne = (cut: Cut, file: string, dry: boolean, saidFile: string | undefined) => {
  const capture = captureAt(file);
  if (!capture) return { why: 'it could not be read', isOwed: true };
  const told = keptText(cut.readOutput, cut.keepOutput, capture.text);
  if ('why' in told) return { why: told.why };
  if (told.kept === capture.text) return undefined;
  const kept = Buffer.from(told.kept);
  if (dry) return { kept };
  const now = replaceCapture(file, capture.key, told.kept);
  if (!now) return { why: 'it changed while it was read, or could not be written', isOwed: true };
  if (saidFile) keepSaid(saidFile, now, told.read);
  return { kept };
};

/** `keepOnce`, its failure said as why the run's streams stay: one run that cannot be read or written stops no other's. */
const onceOne = (...asked: Parameters<typeof keepOnce>) => {
  try {
    return keepOnce(...asked);
  } catch (e) {
    return { why: `it could not be read or written: ${e instanceof Error ? e.message : String(e)}` };
  }
};

/** What the pass was asked, and what it has found so far. */
type Pass = {
  readonly spec: HarnessSpec;
  readonly dir: string;
  readonly dry: boolean;
  readonly alive: (pid: number) => boolean;
  readonly report: SessionsCompacted;
};

/**
 * One run as the pass finds it: its name, its files and the ends there, where its worker is, whether it is in parts, and its bytes by end.
 */
type Found = {
  readonly base: string;
  readonly files: OutputFiles;
  readonly ends: ReadonlySet<End>;
  readonly at: { readonly writer: OutputWriter; readonly inParts: boolean };
  /** What each end holds, as the pass leaves it. */
  readonly sizes: Map<End, number>;
  /** The ends it rewrote or removed. */
  readonly reduced: Set<End>;
};

/** Says that the `end` of a run is left, and why. */
const leave = ({ report }: Pass, { base }: Found, end: End, why: string) => void report.left.push({ name: `${base}.${end}`, why });

/**
 * Cuts the captures of an ended run whose spec keeps less of one, unless an order is read against its log; answers what each holds now, or
 * nothing where a cut is still owed: once an order is written, no pass could make it.
 */
const cutRun = (pass: Pass, found: Found) => {
  const { readOutput, keepOutput } = pass.spec;
  const { files, ends, at, sizes, reduced } = found;
  const cut: { log?: Buffer; stdout?: Buffer } = {};
  let isOwed = false;
  if (!readOutput || !keepOutput || at.writer !== 'Ended' || at.inParts || ends.has('order')) return cut;
  for (const end of READ_ENDS.filter((e) => ends.has(e))) {
    const saidFile = end === 'log' ? saidFilesAt(path.join(pass.dir, found.base)).kept : undefined;
    const told = cutOne({ readOutput, keepOutput }, files[end], pass.dry, saidFile);
    if (told?.why !== undefined) leave(pass, found, end, told.why);
    isOwed ||= told?.isOwed === true;
    if (told?.kept === undefined) continue;
    cut[end] = told.kept;
    sizes.set(end, told.kept.length);
    reduced.add(end);
  }
  return isOwed ? undefined : cut;
};

/** Keeps the output of a run once, or, dry, says what that would leave, its captures as `cut`. */
const onceRun = (pass: Pass, found: Found, cut: { log?: Buffer; stdout?: Buffer }) => {
  const { files, at, sizes, reduced } = found;
  const streams = streamsOf(found.ends);
  const said = pass.spec.streams ? onceOne(files, at, pass.dry ? { dry: cut } : {}) : undefined;
  if (said === undefined) {
    if (at.writer !== 'Ended') leave(pass, found, 'log', APART_WORDS[at.writer === 'AtWork' ? 'AtWork' : 'NoRunFile']);
    return;
  }
  if ('why' in said || said.word !== 'Once') {
    const end = at.writer === 'Ended' ? (streams[0] ?? 'log') : 'log';
    return leave(pass, found, end, 'why' in said ? said.why : APART_WORDS[said.word]);
  }
  for (const end of streams) {
    sizes.delete(end);
    reduced.add(end);
  }
  sizes.set('order', said.orderBytes);
};

/** The streams that have a file of their own among `ends`. */
const streamsOf = (ends: ReadonlySet<End>) => (['stdout', 'stderr'] as const).filter((end) => ends.has(end));

/** The bytes of every end in `sizes`. */
const totalOf = (sizes: ReadonlyMap<End, number>) => [...sizes.values()].reduce((sum, size) => sum + size, 0);

/**
 * The run `base` of `pass`, whose output files have the ends `ends`, reduced and counted; answers whether a file of it was opened. One kept
 * once already, by its names alone, is counted and passed over.
 */
const compactRun = (pass: Pass, base: string, ends: ReadonlySet<End>) => {
  const { dir, report } = pass;
  const files = outputFilesAt(path.join(dir, base));
  const sizes = new Map([...ends].map((end) => [end, sizeOf(files[end])]));
  const isDone = ends.has('order') && streamsOf(ends).length === 0;
  report.captures += ends.size - (ends.has('order') ? 1 : 0);
  report.before += totalOf(sizes);
  if (!isDone) {
    const run = runAt(path.join(dir, `${base}.json`));
    const at = { writer: writerOf(run, pass.alive), inParts: run?.keep !== undefined };
    const found: Found = { base, files, ends, at, sizes, reduced: new Set() };
    const cut = cutRun(pass, found);
    if (cut) onceRun(pass, found, cut);
    report.compacted += found.reduced.size;
  }
  report.after += totalOf(sizes);
  return !isDone;
};

/** What `f` returns, or what it threw as the failure. */
const thrown = <A>(f: () => A) => Effect.try({ try: f, catch: (cause) => cause });

/**
 * Reduces the output of every run of `spec` in `dir` whose worker has ended, or with `dry` says what it would, and answers what it found
 * (`SessionsCompacted`): each capture cut to what `keepOutput` keeps of it, where the spec has one, what was read of a log kept anew under
 * its kept key (`.said`); then, for a spec that keeps its `streams`, the run's output kept once (`keepOnce`), unless a cut is still owed.
 * A run file's worker has ended
 * when it says so, or says `working` with a pid `alive` does not find. Left, and named: a capture its reader refuses, or reads otherwise
 * once kept; output whose worker is at work, or has no pid yet; what no run file names; output in parts; a log that is not its two streams;
 * and what changed while it was read, or could not be. A run already kept once is not opened. The thread is given back after each run
 * opened. Exported only for the tests that import it.
 * @param spec The harness whose output is reduced, by its `readOutput`, `keepOutput` and `streams`.
 * @param dir The folder of the harness's runs, its run files and their output.
 */
export const compactRuns = (
  spec: HarnessSpec,
  dir: string,
  { dry, alive = pidAlive }: { dry: boolean; alive?: (pid: number) => boolean },
) =>
  Effect.gen(function* () {
    const report: SessionsCompacted = { captures: 0, compacted: 0, before: 0, after: 0, left: [] };
    const pass = { spec, dir, dry, alive, report };
    for (const [base, ends] of yield* thrown(() => listed(dir)))
      if (yield* thrown(() => compactRun(pass, base, ends))) yield* Effect.yieldNow;
    return report;
  });

/**
 * A detached runner's `compact`, for a spec whose ended runs keep less than they printed twice over: one that keeps its streams, which are
 * then kept once, or less of a capture (`keepOutput`). Its runs' output reduced (`compactRuns`).
 * @param spec The harness whose output is reduced.
 * @param dir The folder of the harness's runs, its run files and their output.
 */
export const compactOps = (spec: HarnessSpec, dir: string) =>
  (spec.keepOutput || spec.streams
    ? {
        compact: ({ dry }) =>
          compactRuns(spec, dir, { dry }).pipe(
            Effect.mapError((cause) => new RunnerError({ verb: 'compact', message: `${spec.name}: ${String(cause)}` })),
          ),
      }
    : {}) satisfies Pick<RunnerOps, 'compact'>;
