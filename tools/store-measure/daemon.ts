/**
 * The real daemon's loop, measured in a child on a copy of the store, which `start.ts` and `warm.ts` both run: `up` (the daemon of
 * `nemia up`) on the copy, with the api's app beside it in the same process, as the api's own process runs both.
 *
 * The child (`--child <root> <json>`) forgets the copy's tasks of the factories' programs (`programsForgotten`), which the real daemon
 * keeps at work, and installs the fence over the copy (`installFence`, armed for a read, so the runtime's
 * workers may spawn and a write outside the copy, a git that writes or a signal to a process it did not start is refused), then
 * builds the app (`serving`) and runs `up` on it with its own interval (`DEFAULT_EVERY_MS`), a quota that is never asked and
 * models that list none, so no harness is asked anything. It appends a line to `<root>/daemon.jsonl` for each of its phases, each
 * optional by what it was asked:
 *
 * - **start**: from `up` until the runs list first answers, which the informer holds back until the first pass has ended; the boards read
 *   meanwhile (`boardsReading`), and the reads of the start are counted by class (`readClassOf`);
 * - **idle**: once every run in flight has its session spawned, `idle` seconds with nothing written by the measure and no board: the
 *   processor time and the reads of each second;
 * - **probes**: `probes` runs of the factory's `measure-probe` (a command node), one after another, each started by `POST
 *   /api/namespaces/measure/runs`: the time from the request to the session's spawn (the journal's `spawned`), from the session's end
 *   (the journal's `ended`) to the run read finished (polled every `POLL_MS`, so a reading is up to that late), and the processor time and
 *   reads the move cost, which include what the polling costs;
 * - **lists**: `lists` calls of each run read the board makes, timed, with the reads made during each.
 *
 * After any phase but the start, the bytes of the store's write-ahead log as that work left it, the daemon still up (`logBytesOf`).
 *
 * It samples the used heap and the current resident memory every 50 ms, with the processor time, and never forces a collection. At the end
 * it lets `up` go, kills what it started, and writes `done`; the parent kills, by the folder it worked in, whatever the child left.
 * A child that runs out of heap dies with its lines written: the parent reads them (`daemonReportOf`) and calls it `crashed`.
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import v8 from 'node:v8';
import { setTimeout as sleep } from 'node:timers/promises';
import { Effect, Layer } from 'effect';
import { boardsReading, type BoardsRead } from './board.ts';
import type { Figures } from './bars.ts';
import { emptyTotals, FINISHED_CLASSES, installFence, type ClassTotals, type Fence, type ReadClass, type Refusal } from './fence.ts';
import { spreadOf, type Spread } from './loop.ts';
import { FINISHED, getJson } from './report.ts';
import { gapOf, watchResident, type Resident } from './sample.ts';
import { listedWithin, serving, tasksIn, type Served } from './served.ts';
import { bytesUnder, PROBE_WORKFLOW, SEEDED_FACTORY } from './seed.ts';
import { countedNow, readsByKind, type ReadsByKind } from './paths.ts';
import type { Entry } from './test/store.ts';

/** What the daemon child is asked to measure. */
export type DaemonAsked = {
  boards: number;
  idle: number;
  probes: number;
  lists: number;
  /** The roots a path of the store may start with (`storesOf`), what the idle window read being said by kind of path under them. */
  stores?: readonly string[];
};

/** How often a probe's run is read for its end, in ms. */
export const POLL_MS = 50;

/** The longest the child waits for every run in flight to have its session, in ms. */
const SPAWN_WAIT_MS = 60_000;

/** How many disk reads and keyspace rows were counted for each class of read (`readClassOf`). */
export type Totals = ClassTotals;

const CLASSES = ['finished', 'journal', 'status', 'keys', 'open', 'probe', 'store'] as const satisfies readonly ReadClass[];

/**
 * What the fence has counted so far, by class: each read of a path under the copy, and each row by its key. Reads of paths outside the
 * copy (the factory's volume, `node_modules`) are not the store's and are not counted here.
 * @param fence The fence over the child.
 */
export function totalsOf(fence: Pick<Fence, 'totals'>) {
  return structuredClone(fence.totals);
}

/**
 * What `now` counted beyond `was`.
 * @param now The totals later.
 * @param was The totals earlier.
 */
export function totalsSince(now: Totals, was: Totals) {
  const delta = emptyTotals();
  for (const c of CLASSES) {
    delta[c].reads = now[c].reads - was[c].reads;
    delta[c].rows = now[c].rows - was[c].rows;
  }
  return delta;
}

/** Every read and row of `totals` in one figure. */
export const readsIn = (totals: Totals) => CLASSES.reduce((sum, c) => sum + totals[c].reads + totals[c].rows, 0);

/** One second of the idle window: the processor time in ms, and what was read. */
export type IdleSecond = { cpuMs: number; rssMb: number; reads: Totals };

/** One probe run: the times in ms, the processor time of the move, what it read. */
export type ProbeMove = {
  queuedToStartedMs: number;
  endedToActedMs: number;
  cpuMs: number;
  wallMs: number;
  reads: Totals;
  kept: RunKept;
};

/** What a finished run holds: the bytes of its folder apart from artifacts and inputs, the bytes of its record, the top-level names met. */
export type RunKept = { diskBytes: number; recordBytes: number; names: string[] };

/** One timed list: its answer time in ms and what was read meanwhile. */
export type ListedRead = { read: 'runList' | 'runFrame'; ms: number; reads: Totals };

/** What the child appends to `daemon.jsonl`. */
export type DaemonLine =
  | { kind: 'started'; heapLimitMb: number }
  | ({ kind: 'sample'; cpuMs: number } & Resident)
  | ({
      kind: 'answered';
      ms: number;
      startReads: Totals;
      counts: { runs: number; finishedRuns: number; openRuns: number; tasks: number };
    } & BoardsRead)
  | { kind: 'converted'; ms: number; reads: Totals }
  | { kind: 'sessions'; ms: number | null; spawned: number; wanted: number; why?: string }
  | { kind: 'idle'; seconds: IdleSecond[]; passes?: number; kinds?: ReadsByKind }
  | ({ kind: 'probe' } & ProbeMove)
  | ({ kind: 'listed' } & ListedRead)
  | { kind: 'log'; bytes: number }
  | { kind: 'done'; maxRssMb: number; spawned: Record<string, number>; refusals: Refusal[] }
  | { kind: 'failed'; message: string; refusals: Refusal[] };

/** How the child ended. */
export type DaemonExit = { code: number | null; signal: string | null; timedOut: boolean };

/** What the daemon measure reports of the child. */
export type DaemonReport = {
  ended: 'answered' | 'crashed' | 'timedOut';
  completed: boolean;
  exit: { code: number | null; signal: string | null };
  /** What the child said stopped it, by its `failed` line; null where it wrote none. */
  failed: string | null;
  heapLimitMb: number | null;
  firstAnswerMs: number | null;
  startReads: Totals | null;
  /** The one-off conversion of the runs written before the frozen store, alone: its time and reads, counted apart from the start. */
  converted: { ms: number; reads: Totals } | null;
  boards: BoardsRead | null;
  counts: { runs: number; finishedRuns: number; openRuns: number; tasks: number } | null;
  peak: { heapMb: number; rssMb: number; rssAtMs: number | null };
  resident: { rssMb: { p50: number; peak: number }; heapMb: { p50: number; peak: number } };
  samples: { count: number; blindMs: number };
  sessions: { ms: number | null; spawned: number; wanted: number; why?: string } | null;
  idle: {
    seconds: number;
    cpuShare: number;
    rssMb: { p50: number; peak: number };
    perSecond: IdleSecond[];
    reads: Totals;
    storeReadSeconds: number;
    /** The passes the daemon recorded in the window (`tick-recent.json`), and all the window read by kind of path and by table. */
    passes?: number;
    kinds?: ReadsByKind;
  } | null;
  probes: {
    queuedToStarted: Spread;
    endedToActed: Spread;
    move: { cpuMs: Spread; reads: Spread; wallMs: Spread };
    kept: RunKept;
  } | null;
  lists: Record<ListedRead['read'], { ms: Spread; reads: Spread }> | null;
  /** The bytes of the store's write-ahead log once the phases after the start had ended; null where none was asked. */
  logBytes: number | null;
  spawned: Record<string, number>;
  maxRssMb: number | null;
  refusals: Refusal[];
};

/**
 * The lines of `daemon.jsonl`, read: a last line the child was killed in the middle of is left out.
 * @param text What the child appended.
 */
export function daemonLinesOf(text: string) {
  const lines: DaemonLine[] = [];
  for (const raw of text.split('\n')) {
    if (raw === '') continue;
    try {
      lines.push(JSON.parse(raw) as DaemonLine);
    } catch {
      break;
    }
  }
  return lines;
}

const of = <K extends DaemonLine['kind']>(lines: readonly DaemonLine[], kind: K) =>
  lines.filter((l): l is Extract<DaemonLine, { kind: K }> => l.kind === kind);

const sumOfTotals = (totals: Totals) => readsIn(totals);

/** The p50 and the peak of what `pick` reads off `samples`. */
const spreadOfSamples = <S extends { rssMb: number }>(samples: readonly S[], pick: (s: S) => number) => {
  const s = spreadOf(samples.map(pick));
  return { p50: s.p50, peak: s.max };
};

/** What the idle window said, as the report holds it; null where it was not asked. */
function idleOf(idle: Extract<DaemonLine, { kind: 'idle' }> | undefined) {
  if (!idle) return null;
  const reads = emptyTotals();
  for (const s of idle.seconds)
    for (const c of CLASSES) {
      reads[c].reads += s.reads[c].reads;
      reads[c].rows += s.reads[c].rows;
    }
  return {
    seconds: idle.seconds.length,
    cpuShare: idle.seconds.reduce((sum, s) => sum + s.cpuMs, 0) / (idle.seconds.length * 1000),
    rssMb: spreadOfSamples(idle.seconds, (x) => x.rssMb),
    perSecond: idle.seconds,
    reads,
    storeReadSeconds: idle.seconds.filter((s) => s.reads.store.reads + s.reads.store.rows > 0).length,
    ...(idle.passes === undefined ? {} : { passes: idle.passes }),
    ...(idle.kinds === undefined ? {} : { kinds: idle.kinds }),
  } satisfies NonNullable<DaemonReport['idle']>;
}

/** What the probes said, as the report holds it; null where none ran. */
function probesOf(probes: readonly Extract<DaemonLine, { kind: 'probe' }>[]) {
  if (probes.length === 0) return null;
  return {
    queuedToStarted: spreadOf(probes.map((p) => p.queuedToStartedMs)),
    endedToActed: spreadOf(probes.map((p) => p.endedToActedMs)),
    move: {
      cpuMs: spreadOf(probes.map((p) => p.cpuMs)),
      reads: spreadOf(probes.map((p) => sumOfTotals(p.reads))),
      wallMs: spreadOf(probes.map((p) => p.wallMs)),
    },
    kept: {
      diskBytes: Math.max(...probes.map((p) => p.kept.diskBytes)),
      recordBytes: Math.max(...probes.map((p) => p.kept.recordBytes)),
      names: [...new Set(probes.flatMap((p) => p.kept.names))].sort(),
    },
  } satisfies NonNullable<DaemonReport['probes']>;
}

/** What the timed lists said, as the report holds it; null where none was asked. */
function listsOf(listed: readonly Extract<DaemonLine, { kind: 'listed' }>[]) {
  if (listed.length === 0) return null;
  const by = (read: ListedRead['read']) => {
    const mine = listed.filter((l) => l.read === read);
    return { ms: spreadOf(mine.map((l) => l.ms)), reads: spreadOf(mine.map((l) => sumOfTotals(l.reads))) };
  };
  return { runList: by('runList'), runFrame: by('runFrame') } satisfies NonNullable<DaemonReport['lists']>;
}

/** The highest used heap and resident memory among `samples`, and when the resident memory peaked. */
function peakOf(samples: readonly Resident[]) {
  const top = samples.reduce<Resident | undefined>((best, s) => (best === undefined || s.rssMb > best.rssMb ? s : best), undefined);
  return { heapMb: Math.max(0, ...samples.map((s) => s.heapMb)), rssMb: top?.rssMb ?? 0, rssAtMs: top?.t ?? null };
}

/** What the child's `started` and `answered` lines say of its start. */
function startOf(lines: readonly DaemonLine[]) {
  const answered = of(lines, 'answered')[0];
  const converted = of(lines, 'converted')[0];
  return {
    heapLimitMb: of(lines, 'started')[0]?.heapLimitMb ?? null,
    firstAnswerMs: answered?.ms ?? null,
    startReads: answered?.startReads ?? null,
    converted: converted === undefined ? null : { ms: converted.ms, reads: converted.reads },
    boards: answered ? { reads: answered.reads as never, unanswered: answered.unanswered } : null,
    counts: answered?.counts ?? null,
  };
}

/**
 * The report a child's lines and exit say. It completed only where the child exited 0 and wrote `done`; the peaks are those of the
 * samples written, so a child that died at its heap bound still has them.
 * @param lines The lines the child wrote, in order.
 * @param exit How the child ended.
 */
export function daemonReportOf(lines: readonly DaemonLine[], exit: DaemonExit) {
  const samples = of(lines, 'sample');
  const done = of(lines, 'done')[0];
  const ended: DaemonReport['ended'] = exit.timedOut ? 'timedOut' : exit.code === 0 && done ? 'answered' : 'crashed';
  return {
    ended,
    completed: ended === 'answered',
    exit: { code: exit.code, signal: exit.signal },
    failed: of(lines, 'failed')[0]?.message ?? null,
    ...startOf(lines),
    peak: peakOf(samples),
    resident: { rssMb: spreadOfSamples(samples, (s) => s.rssMb), heapMb: spreadOfSamples(samples, (s) => s.heapMb) },
    samples: { count: samples.length, blindMs: gapOf(samples.map((s) => s.t)) },
    sessions: of(lines, 'sessions')[0] ?? null,
    idle: idleOf(of(lines, 'idle')[0]),
    probes: probesOf(of(lines, 'probe')),
    lists: listsOf(of(lines, 'listed')),
    logBytes: of(lines, 'log')[0]?.bytes ?? null,
    spawned: done?.spawned ?? {},
    maxRssMb: done?.maxRssMb ?? null,
    refusals: (done ?? of(lines, 'failed')[0])?.refusals ?? [],
  } satisfies DaemonReport;
}

/**
 * The figures the bars read off a daemon report.
 * @param d What the daemon measure reported.
 * @param finishedRuns The finished runs the measured store holds.
 */
export function figuresOf(d: DaemonReport, finishedRuns: number) {
  const cost = d.probes?.move;
  const counted = (t: Totals, classes: readonly ReadClass[]) => classes.reduce((sum, c) => sum + t[c].reads + t[c].rows, 0);
  const swept = (t: Totals) => counted(t, FINISHED_CLASSES);
  return {
    finishedRuns,
    residentPeakMb: d.samples.count === 0 ? null : d.peak.rssMb,
    idle: d.idle
      ? {
          seconds: d.idle.seconds,
          cpuShare: d.idle.cpuShare,
          finishedReads: swept(d.idle.reads),
          storeReadSeconds: d.idle.storeReadSeconds,
        }
      : null,
    move: cost && d.probes ? { cpuMs: cost.cpuMs.p50, reads: cost.reads.p50 } : null,
    probes: d.probes ? { queuedToStartedP95Ms: d.probes.queuedToStarted.p95, endedToActedP95Ms: d.probes.endedToActed.p95 } : null,
    lists: d.lists ? { p95Ms: d.lists.runList.ms.p95 } : null,
    finishedRun: d.probes?.kept ?? null,
    logBytes: d.logBytes ?? null,
    startFinishedReads: d.startReads ? counted(d.startReads, ['finished']) : null,
    startApart: d.startReads
      ? { journal: counted(d.startReads, ['journal']), status: counted(d.startReads, ['status']), keys: counted(d.startReads, ['keys']) }
      : null,
  } satisfies Figures;
}

/**
 * The pids whose working folder, or whose environment's store, is under `root`: what a measure on that copy started and left.
 * @param root The folder holding the copy.
 */
export function leftoverPids(root: string) {
  const found: number[] = [];
  const resolved = (p: string) => {
    try {
      return fs.realpathSync(p);
    } catch {
      return path.resolve(p);
    }
  };
  const folders = [path.resolve(root), resolved(root)];
  const ancestors = new Set<number>([process.pid]);
  for (let pid = process.ppid; pid > 1 && !ancestors.has(pid);) {
    ancestors.add(pid);
    try {
      pid = Number(
        fs
          .readFileSync(`/proc/${pid}/stat`, 'latin1')
          .replace(/^.*\) \S+ /, '')
          .split(' ')[0],
      );
    } catch {
      break;
    }
  }
  for (const name of fs.readdirSync('/proc')) {
    if (!/^\d+$/.test(name) || ancestors.has(Number(name))) continue;
    try {
      const cwd = fs.readlinkSync(`/proc/${name}/cwd`);
      if (folders.some((f) => cwd === f || cwd.startsWith(`${f}/`))) {
        found.push(Number(name));
        continue;
      }
      const environ = fs.readFileSync(`/proc/${name}/environ`, 'latin1');
      if (folders.some((f) => environ.includes(`WF_ROOT=${f}/wf\0`))) found.push(Number(name));
    } catch {
      continue;
    }
  }
  return found;
}

/**
 * Kills what `leftoverPids` finds for `root`.
 * @param root The folder holding the copy.
 */
export function leftoversKilled(root: string) {
  for (const pid of leftoverPids(root))
    try {
      process.kill(pid, 'SIGKILL');
    } catch {
      continue;
    }
}

/** What each step of a run's status says of itself, in words, for a message that names why a run did not go on. */
const stepsSaid = (status: unknown) =>
  ((status as { steps?: { name: string; message: string; attempts?: { latest?: { reason?: string } } }[] }).steps ?? [])
    .map((step) => `${step.name}: ${step.message}${step.attempts?.latest?.reason ? ` (${step.attempts.latest.reason})` : ''}`)
    .join('; ');

/** What the child's phases share: where it works, what it measures with, and how it writes and waits. */
type Child = {
  root: string;
  ae: string;
  fence: Fence;
  s: Served;
  asked: DaemonAsked;
  append: (line: DaemonLine) => void;
  cpu: () => number;
  within: <T>(work: Promise<T>) => Promise<T>;
};

/** `read` with the fence set aside, so what the child itself reads is not counted among what the daemon read. */
const quietly = <T>(fence: Fence, read: () => T) => {
  fence.disarm();
  try {
    return read();
  } finally {
    fence.arm('read');
  }
};

/**
 * The bytes of the regular files under a run's folder, apart from its top-level `artifacts` and `inputs`, and the top-level names
 * that held any such file or folder.
 * @param runDir The run's folder, `runs/<id>`.
 */
export function runKeptOf(runDir: string) {
  const names = fs.existsSync(runDir) ? fs.readdirSync(runDir).filter((n) => n !== 'artifacts' && n !== 'inputs') : [];
  const bytesOf = (n: string) => {
    const at = path.join(runDir, n);
    return fs.lstatSync(at).isDirectory() ? bytesUnder(at) : fs.lstatSync(at).isFile() ? fs.lstatSync(at).size : 0;
  };
  return { diskBytes: names.reduce((sum, n) => sum + bytesOf(n), 0), names: names.sort() };
}

/**
 * The bytes of a run's record as the database holds it: the `doc` of the run's row in the `runs` table, 0 where it has none.
 * @param dbFile The store's `db/state.db`.
 * @param id The run's id.
 */
export function recordBytesOf(dbFile: string, id: string) {
  const db = new DatabaseSync(dbFile, { readOnly: true });
  try {
    const row = db.prepare("SELECT length(doc) AS bytes FROM runs WHERE namespace = '' AND name = ?").get(id) as
      | { bytes: number | bigint | null }
      | undefined;
    return Number(row?.bytes ?? 0);
  } finally {
    db.close();
  }
}

/**
 * The bytes of the store's write-ahead log, 0 where the store has none.
 * @param root The folder holding the copy's `wf`.
 */
export function logBytesOf(root: string) {
  return fs.statSync(path.join(root, 'wf', 'db', 'state.db-wal'), { throwIfNoEntry: false })?.size ?? 0;
}

/** The entries of a task's journal, in order, none where it has none. */
const journalOf = async (c: Child, task: string) => {
  const { entriesIn } = await import('./test/store.ts');
  return quietly(c.fence, () => entriesIn(path.join(c.root, 'wf'), task));
};

/** The time of the first entry of `kind` in a journal, in ms since the epoch, or null. */
const timeOf = (journal: readonly Entry[], kind: string) => {
  const at = Date.parse(journal.find((entry) => entry.kind === kind)?.at ?? '');
  return Number.isFinite(at) ? at : null;
};

/**
 * The runs of the child's store as the list says them: how many, finished and in flight, and the names of those in flight. The list
 * shows the runs the daemon's controller has recorded, so it is asked again until it shows every run the store holds, the daemon's first
 * pass recording the runs in flight.
 */
async function countedRuns(c: Child) {
  const held = await quietly(c.fence, () => c.s.built.runtime.runPromise(Effect.flatMap(c.s.orch.RunDoor, (door) => door.runs.ids())));
  const began = performance.now();
  let listed = (await quietly(c.fence, () => listedWithin(c.s))).listed;
  while (listed.items.length < held.length && performance.now() - began < SPAWN_WAIT_MS) {
    await c.within(sleep(250));
    listed = (await quietly(c.fence, () => listedWithin(c.s))).listed;
  }
  const finished = listed.items.filter((r) => FINISHED.has(r.status.status));
  const open = listed.items.filter((r) => !FINISHED.has(r.status.status)).map((r) => r.metadata.name);
  const counts = { runs: listed.items.length, finishedRuns: finished.length, openRuns: open.length, tasks: await tasksIn(c.root) };
  return { counts, open };
}

/**
 * The conversion phase: the runs written before the frozen store converted (`frozenConverted`), as the daemon's first pass does, apart
 * from the start and the fill: its time and the reads it made, counted by class. A store already converted reads one key.
 */
async function convertedPhase(c: Pick<Child, 'fence' | 's' | 'append'>) {
  const was = totalsOf(c.fence);
  const t0 = performance.now();
  await c.s.built.runtime.runPromise(c.s.orch.frozenConverted([]));
  c.append({ kind: 'converted', ms: performance.now() - t0, reads: totalsSince(totalsOf(c.fence), was) });
}

/** The start phase: until the runs list first answers, the boards reading meanwhile; what was read is counted by class. */
async function startPhase(c: Child) {
  const t0 = performance.now();
  const first = getJson(c.s.built.app, '/api/runs?limit=1', c.s.token);
  const read = await c.within(Promise.all([first, boardsReading(c.s.built.app, c.s.token, c.asked.boards, first)]).then(([, r]) => r));
  const ms = performance.now() - t0;
  const startReads = totalsOf(c.fence);
  const { counts, open } = await countedRuns(c);
  c.append({ kind: 'answered', ms, startReads, counts, ...read });
  return open;
}

/** The sessions phase: waits until each run in flight has its session spawned, or `SPAWN_WAIT_MS`, and says how many did. */
async function sessionsPhase(c: Child, open: readonly string[]) {
  const { taskIdsIn } = await import('./test/store.ts');
  const spawnedOf = async () => {
    const tasks = await quietly(c.fence, () => taskIdsIn(path.join(c.root, 'wf')));
    const spawned = new Set<string>();
    for (const id of open)
      for (const task of tasks.filter((name) => name.startsWith(`${id}-`)))
        if (!spawned.has(id) && timeOf(await journalOf(c, task), 'spawned') !== null) spawned.add(id);
    return spawned.size;
  };
  const began = performance.now();
  let spawned = await spawnedOf();
  while (spawned < open.length && performance.now() - began < SPAWN_WAIT_MS) {
    await c.within(sleep(250));
    spawned = await spawnedOf();
  }
  const all = spawned === open.length;
  const named = `/api/runs/${open[0]}`;
  const why = all ? undefined : stepsSaid(((await getJson(c.s.built.app, named, c.s.token)) as { status: unknown }).status);
  c.append({ kind: 'sessions', ms: all ? performance.now() - began : null, spawned, wanted: open.length, ...(why ? { why } : {}) });
}

/** The passes the daemon of the store `wf` recorded since `began`, in ms since the epoch, by its own file of recent passes. */
function passesSince(wf: string, began: number) {
  const file = path.join(wf, 'tick-recent.json');
  if (!fs.existsSync(file)) return 0;
  return (JSON.parse(fs.readFileSync(file, 'utf8')) as { at: string }[]).filter((pass) => Date.parse(pass.at) >= began).length;
}

/** The idle phase: `idle` seconds of nothing, each second's processor time, memory and reads written down, and the whole by kind. */
async function idlePhase(c: Child) {
  const seconds: IdleSecond[] = [];
  let cpuWas = c.cpu();
  let was = totalsOf(c.fence);
  const counted = countedNow(c.fence);
  const began = Date.now();
  for (let i = 0; i < c.asked.idle; i++) {
    await c.within(sleep(1000));
    const cpuNow = c.cpu();
    const now = totalsOf(c.fence);
    seconds.push({ cpuMs: cpuNow - cpuWas, rssMb: process.memoryUsage.rss() / 1e6, reads: totalsSince(now, was) });
    was = now;
    cpuWas = cpuNow;
  }
  const kinds = readsByKind(c.fence, counted, c.asked.stores ?? [path.join(c.root, 'wf')]);
  c.append({ kind: 'idle', seconds, passes: quietly(c.fence, () => passesSince(path.join(c.root, 'wf'), began)), kinds });
}

/** The run `id` read until it is finished, polled every `POLL_MS`: the time it was first read finished, in ms since the epoch. */
async function finishedAt(c: Child, id: string, queued: number) {
  for (;;) {
    await c.within(sleep(POLL_MS));
    const run = (await c.within(getJson(c.s.built.app, `/api/namespaces/${SEEDED_FACTORY}/runs/${id}`, c.s.token))) as {
      status: { status: string };
    };
    if (FINISHED.has(run.status.status)) return Date.now();
    if (Date.now() - queued > SPAWN_WAIT_MS)
      throw new Error(
        `probe ${id} was not finished ${SPAWN_WAIT_MS / 1000} s after it was started: ${stepsSaid(run.status)}. Run again with fewer --probes, or --probes 0, and name the step that held it.`,
      );
  }
}

/**
 * One probe: a run of the probe workflow started, followed to its end, and what it cost the daemon written down. The folder the
 * run's command node works in (`wf/runs/<id>/work`) is made by hand after the request, since the daemon does not make it for a run
 * whose only node is a command: without it the task is refused as unstartable (`cwd is not a directory`) and the probe never runs.
 * That is a gap of the product the measure steps over, not one it measures; the sign-off names it.
 */
async function probePhase(c: Child) {
  const was = totalsOf(c.fence);
  const cpuWas = c.cpu();
  const queued = Date.now();
  const request = c.s.built.app.request(`/api/namespaces/${SEEDED_FACTORY}/runs`, {
    method: 'POST',
    headers: { authorization: `Bearer ${c.s.token}`, 'content-type': 'application/json' },
    body: JSON.stringify({ workflow: PROBE_WORKFLOW, brief: PROBE_WORKFLOW }),
  });
  const res = await c.within(Promise.resolve(request));
  const text = await res.text();
  if (res.status !== 201)
    throw new Error(
      `starting a probe answered ${res.status}: ${text.slice(0, 300)}. Run again with --probes 0 to measure without probes, and name this answer in the report.`,
    );
  const id = (JSON.parse(text) as { id: string }).id;
  fs.mkdirSync(path.join(c.root, 'wf', 'runs', id, 'work'), { recursive: true });
  const acted = await finishedAt(c, id, queued);
  const journal = await journalOf(c, `${id}-probe`);
  const spawnedAt = timeOf(journal, 'spawned');
  const endedAt = timeOf(journal, 'ended');
  if (spawnedAt === null || endedAt === null)
    throw new Error(
      `probe ${id}'s journal holds no spawned and ended: ${JSON.stringify(journal).slice(0, 300)}. Run again with --probes 0 to measure without probes, and name this journal in the report.`,
    );
  c.append({
    kind: 'probe',
    queuedToStartedMs: spawnedAt - queued,
    endedToActedMs: Math.max(0, acted - endedAt),
    cpuMs: c.cpu() - cpuWas,
    wallMs: acted - queued,
    reads: totalsSince(totalsOf(c.fence), was),
    kept: quietly(c.fence, () => ({
      ...runKeptOf(path.join(c.root, 'wf', 'runs', id)),
      recordBytes: recordBytesOf(path.join(c.root, 'wf', 'db', 'state.db'), id),
    })),
  });
  await c.within(sleep(200));
}

/** The lists phase: each run read of the board, `lists` times, timed with the reads made meanwhile. */
async function listsPhase(c: Child) {
  for (let i = 0; i < c.asked.lists; i++)
    for (const [read, url] of [
      ['runList', '/api/runs?limit=50'],
      ['runFrame', '/api/runs?fieldSelector=status.state!%3Dfinished'],
    ] as const) {
      const was = totalsOf(c.fence);
      const t = performance.now();
      await c.within(getJson(c.s.built.app, url, c.s.token));
      c.append({ kind: 'listed', read, ms: performance.now() - t, reads: totalsSince(totalsOf(c.fence), was) });
      await c.within(sleep(100));
    }
}

/** `up` on the app, as the api's process runs it, in the background until `signal` aborts: how it ended. */
function upRunning(s: Served, root: string, signal: AbortSignal) {
  const program = s.orch
    .up(s.engine as never, {
      every: s.orch.DEFAULT_EVERY_MS,
      repo: root,
      holder: 'api',
      quota: () => Effect.fail(new Error('a measure asks no harness for its quota')),
      models: () => Effect.succeed(undefined),
    })
    .pipe(
      Effect.scoped,
      Effect.provide(Layer.merge(s.orch.PlaceService.layer(s.place), s.orch.storeConfigLayer(s.env))),
      Effect.provideContext(s.context),
    );
  return Effect.runPromiseExit(program as Effect.Effect<never>, { signal });
}

/**
 * The child: the daemon of the copy at `root` and the phases `asked`, its lines appended to `<root>/daemon.jsonl`.
 * @param root The folder holding the copy's `wf` and `ae`.
 * @param asked What to measure.
 */
export async function daemonIn(root: string, asked: DaemonAsked) {
  const out = path.join(root, 'daemon.jsonl');
  const append = (line: DaemonLine) => fs.appendFileSync(out, `${JSON.stringify(line)}\n`);
  const fence = installFence([root]);
  append({ kind: 'started', heapLimitMb: v8.getHeapStatistics().heap_size_limit / 1e6 });
  const cpu = () => {
    const u = process.cpuUsage();
    return (u.user + u.system) / 1000;
  };
  const stop = watchResident((s) => append({ kind: 'sample', cpuMs: cpu(), ...s }));
  const control = new AbortController();
  let upExit: Promise<unknown> = Promise.resolve();
  try {
    const { programsForgotten } = await import('./test/store.ts');
    await programsForgotten(path.join(root, 'wf'));
    const s = await serving(root, fence, true);
    try {
      s.orch.awaitingFirstPass(s.informer);
      await convertedPhase({ fence, s, append });
      upExit = upRunning(s, root, control.signal);
      const failedEarly = upExit.then((exit) => {
        throw new Error(
          `the daemon (up) ended before the measure did: ${JSON.stringify(exit).slice(0, 400)}. Run the measure again; if it ends the same way, read the daemon's own log in the copy's daemon.jsonl.`,
        );
      });
      const within = <T>(work: Promise<T>) => Promise.race([work, failedEarly]) as Promise<T>;
      const c: Child = { root, ae: path.join(root, 'wf', 'engine'), fence, s, asked, append, cpu, within };
      const open = await startPhase(c);
      const worked = asked.idle > 0 || asked.probes > 0 || asked.lists > 0;
      if (worked) await sessionsPhase(c, open);
      if (asked.idle > 0) await idlePhase(c);
      for (let i = 0; i < asked.probes; i++) await probePhase(c);
      await listsPhase(c);
      fence.disarm();
      if (worked) append({ kind: 'log', bytes: logBytesOf(root) });
      stop();
      control.abort();
      await Promise.race([upExit, sleep(10_000)]);
      leftoversKilled(root);
      const spawned: Record<string, number> = {};
      for (const run of fence.spawned) {
        const name = run.command
          .split(' ')
          .slice(0, 2)
          .map((word) => (path.isAbsolute(word) ? path.basename(word) : word))
          .join(' ');
        spawned[name] = (spawned[name] ?? 0) + 1;
      }
      append({ kind: 'done', maxRssMb: process.resourceUsage().maxRSS / 1024, spawned, refusals: fence.refusals });
    } catch (err) {
      stop();
      fence.disarm();
      control.abort();
      leftoversKilled(root);
      append({ kind: 'failed', message: String((err as Error).message).slice(0, 400), refusals: fence.refusals });
      throw err;
    } finally {
      await s.built.runtime.dispose();
    }
  } finally {
    fence.uninstall();
  }
}

/**
 * A `claude` that answers `--version` and `auth status` and nothing else, written under `root`: a daemon asks the harness whether it is
 * installed and signed in before it starts a run whose steps name it, and a measure must not ask the person's own Claude Code, nor have its
 * credentials. It starts no session: what a step runs here is a command.
 * @param root The folder holding the copy.
 */
function stubbed(root: string) {
  const file = path.join(root, 'bin', 'claude');
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(
    file,
    '#!/bin/sh\ncase "$1" in\n  --version) echo "2.1.322 (Claude Code)";;\n  auth) echo \'{"loggedIn": true, "authMethod": "measure"}\';;\n  *) echo "the store measure starts no Claude Code session" >&2; exit 1;;\nesac\n',
    { mode: 0o755 },
  );
  return file;
}

/** The sessions at work per pool the owner's daemon allows (`WF_MAX_CONCURRENT=50`), pinned so ten runs in flight all start. */
const OWNER_CONCURRENT = 50;

/**
 * The environment the child runs in: this process's, less what would reach the person's account or telemetry or a session's own
 * variables, with the home folders and the temp folder of the copy in its place (the daemon renders agents into a temp folder,
 * and the fence allows writes only inside the copy).
 * @param root The folder holding the copy.
 * @param sessionVariables The variables a session is given, which a child that is none is not.
 */
export function childEnvOf(root: string, sessionVariables: readonly string[]) {
  const drop = new Set([...sessionVariables, 'CLAUDE_CODE_OAUTH_TOKEN', 'ANTHROPIC_API_KEY']);
  const env: Record<string, string | undefined> = Object.fromEntries(
    Object.entries(process.env).filter(([key]) => !key.startsWith('OTEL_') && !drop.has(key)),
  );
  Object.assign(env, {
    HOME: path.join(root, 'home'),
    XDG_CONFIG_HOME: path.join(root, 'home', '.config'),
    CLAUDE_CONFIG_DIR: path.join(root, 'claude'),
    NEMIA_RELEASE_CHECK: 'off',
    WF_MAX_CONCURRENT: String(OWNER_CONCURRENT),
    WF_ROOT: path.join(root, 'wf'),
    AE_ROOT: path.join(root, 'ae'),
    AE_CLAUDE_EXECUTABLE: stubbed(root),
    TMPDIR: path.join(root, 'tmp'),
  });
  env.PATH = `${path.join(root, 'bin')}${path.delimiter}${env.PATH ?? ''}`;
  fs.mkdirSync(path.join(root, 'home', '.config'), { recursive: true });
  fs.mkdirSync(path.join(root, 'tmp'), { recursive: true });
  fs.mkdirSync(path.join(root, 'wf'), { recursive: true });
  fs.writeFileSync(path.join(root, 'wf', 'bare.json'), `${JSON.stringify({ at: new Date().toISOString(), by: 'store-measure' })}\n`);
  return env;
}

/**
 * Runs the child on the copy at `root` under `within` seconds: how it ended, and its last words on stderr; what it left running is killed.
 * @param root The folder holding the copy.
 * @param asked What the child measures.
 * @param within The seconds the child may take before it is killed.
 */
export async function daemonRun(root: string, asked: DaemonAsked, within: number) {
  const orch = await import('agent-orchestrator');
  const env = childEnvOf(root, [...orch.SESSION_VARIABLES, ...orch.SERVING_VARIABLES]);
  const child = spawn(process.execPath, [...process.execArgv, import.meta.filename, '--child', root, JSON.stringify(asked)], {
    stdio: ['ignore', 'ignore', 'pipe'],
    env,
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
  const exit = await new Promise<DaemonExit & { stderr: string }>((resolve) => {
    child.on('close', (code, signal) => {
      clearTimeout(timer);
      resolve({ code, signal, timedOut, stderr });
    });
  });
  leftoversKilled(root);
  const file = path.join(root, 'daemon.jsonl');
  const lines = fs.existsSync(file) ? daemonLinesOf(fs.readFileSync(file, 'utf8')) : [];
  return { report: daemonReportOf(lines, exit), stderr: exit.stderr };
}

/**
 * The child's entry: `daemon.ts --child <root> <json>`.
 * @param args The arguments after the script's name.
 */
export async function main(args: readonly string[]) {
  if (args[0] !== '--child') {
    process.stderr.write('store-measure daemon: this file is run by start.ts and warm.ts, as their child\n');
    return 2;
  }
  await daemonIn(args[1] ?? '', JSON.parse(args[2] ?? '{}') as DaemonAsked);
  return 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === import.meta.filename) process.exit(await main(process.argv.slice(2)));
