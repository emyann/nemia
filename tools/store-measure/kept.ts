/**
 * What a store keeps in files, by one walk of it: `node tools/store-measure/kept.ts --from <wf-root> [--at <iso>] [--json <file>]`.
 *
 * It reads and never writes the store: names and sizes of every file (a hollow file of a reduced copy counts its size), the closeouts the
 * steps left, and the database, opened read-only. It walks the store where it is, so it is meant for a copy, and takes no store of its own
 * accord: `--from` names it. It says
 *
 * - the files and bytes of each kind of path (`storeKindOf`), the runtime's own folder among them;
 * - the files steps handed over (`runs/<id>/artifacts/<step>/`, their closeouts and the checks' logs apart), and how many of them a
 *   closeout names: the one in the step's folder, or that of any try in the runtime's journal;
 * - what each kind of folder a run leaves behind holds, how many runs hold one, and how much of it is of runs finished more than 3, 7 and
 *   30 days before `--at` (now, unless a copy's own time is given), of runs not finished, and of no run the database knows;
 * - the runs whose factory is gone, the names under `runs/` and `worktrees/` of no run, and the uploads of no factory.
 *
 * Sizes are the files' own, not the blocks they take. Exit 2 for what it cannot be called with.
 */
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { destinationRefusal } from './fence.ts';
import { storeKindOf } from './paths.ts';
import { commitHere, machineNow, rootAsWritten } from './report.ts';
import { journalsOfPack } from './test/store.ts';

/** What the walk was asked. */
export type KeptAsked = { from: string; at: number; json: string | undefined };

const USAGE = 'usage: node tools/store-measure/kept.ts --from <wf-root> [--at <iso>] [--json <file>]';

/**
 * The arguments, or the words that say how to call the walk.
 * @param args The command's arguments.
 */
export function keptArgsOf(args: readonly string[]) {
  const given: Record<string, string> = {};
  for (let i = 0; i < args.length; i += 2) {
    const flag = args[i] ?? '';
    if (!['--from', '--at', '--json'].includes(flag)) return `${flag} is not a flag of the walk. ${USAGE}`;
    const value = args[i + 1];
    if (value === undefined || value.startsWith('--')) return `${flag} takes a value. ${USAGE}`;
    given[flag] = value;
  }
  if (given['--from'] === undefined) return `the walk reads a store where it is: name a copy with --from <folder>. ${USAGE}`;
  const from = path.resolve(given['--from']);
  if (!fs.existsSync(path.join(from, 'db', 'state.db')))
    return `${from} holds no db/state.db: name a store, or a copy of one, with --from <folder>. ${USAGE}`;
  const at = given['--at'] === undefined ? Date.now() : Date.parse(given['--at']);
  if (!Number.isFinite(at)) return `--at ${given['--at']} is no time: --at 2026-12-30T06:00:00Z. ${USAGE}`;
  const json = given['--json'] === undefined ? undefined : path.resolve(given['--json']);
  const inside = json === undefined ? undefined : destinationRefusal(path.dirname(json), [from]);
  if (inside !== undefined) return `--json ${json} is inside the store it reads: name a file outside ${from}. ${USAGE}`;
  return { from, at, json } satisfies KeptAsked;
}

/** Files and their bytes. */
export type Held = { files: number; bytes: number };

/** What the runs of one age hold of one kind: how many of them hold any, their files and bytes. */
export type HeldBy = Held & { runs: number };

/** The ages told apart, in days since the run finished. */
const AGES = [3, 7, 30] as const;

/** One kind of what runs leave behind: the whole, the part of runs finished longer ago than each age, unfinished ones' and nobody's. */
export type LeftBehind = HeldBy & { over: Record<`${(typeof AGES)[number]}`, HeldBy>; unfinished: HeldBy; noRun: Held & { names: number } };

/** What the walk reports. */
export type KeptMeasure = {
  machine: ReturnType<typeof machineNow>;
  commit: string;
  date: string;
  from: string;
  at: string;
  whole: Held;
  kinds: Record<string, Held>;
  /** The files steps handed over: how many a closeout names or none does, the names with no file, and the steps that left a file. */
  handed: Held & { named: Held; unnamed: Held; namedAndGone: number; closeouts: number; steps: number };
  left: Record<string, LeftBehind>;
  transcripts: { sessions: number };
  runs: { known: number; finished: number; folderRuns: number; ofNoFactory: number };
  /** Names directly under `runs/` and `worktrees/` that are no run's the database knows. */
  strays: { runFolders: number; runMarks: number; worktrees: number };
  uploadsOfNoFactory: Held;
};

/** The kinds a run leaves behind, and the group each is said under. */
const LEFT: Readonly<Record<string, string>> = {
  'work folders': 'work folders',
  worktrees: 'worktrees',
  'installed dependencies': 'installed dependencies',
  'run caches': 'run caches',
  'session homes': 'session homes',
  inputs: 'inputs',
  'step files: check logs': 'check logs',
  'check closeouts': 'check closeouts',
  transcripts: 'transcripts',
  'step files: handed over': 'handed files',
};

/** The group of what the runtime keeps of a run's tasks. */
const RUNTIME_FILES = 'runtime files of its tasks';

/** The group a kind of path is said under among what runs leave behind, or undefined for what no run leaves. */
const leftAs = (kind: string) => (/^runtime (claude|check|command|program|machine)/.test(kind) ? RUNTIME_FILES : LEFT[kind]);

/** A run as the walk reads it: when it finished, null while it has not. */
type RunRead = { finished: number | null };

/** What the walk takes from the database: the runs, the factories, the run each session is of, and the files each closeout names. */
type Known = {
  runs: Map<string, RunRead>;
  folderRuns: number;
  ofNoFactory: number;
  factories: Set<string>;
  sessions: Map<string, string>;
  named: Set<string>;
};

/**
 * The store's path of a file a closeout names: under the step's folder where the path is relative or reaches into it, or undefined for
 * one elsewhere and for an artifact that is a value and no file.
 * @param artifact One entry of a closeout's `artifacts`.
 * @param folder The step's folder from the store's root, `runs/<id>/artifacts/<step>`.
 */
export function namedFile(artifact: unknown, folder: string) {
  const said = typeof artifact === 'string' ? artifact : (artifact as { path?: unknown } | null)?.path;
  if (typeof said !== 'string') return undefined;
  if (!path.isAbsolute(said)) return path.posix.join(folder, said);
  const at = said.indexOf(`/${folder}/`);
  return at < 0 ? undefined : path.posix.normalize(said.slice(at + 1));
}

/** The files the closeout `closeout` of the step whose folder is `folder` names, added to `named`. */
function namesAdded(named: Set<string>, closeout: unknown, folder: string) {
  const artifacts = (closeout as { artifacts?: unknown } | null | undefined)?.artifacts;
  for (const artifact of Array.isArray(artifacts) ? artifacts : []) {
    const file = namedFile(artifact, folder);
    if (file !== undefined) named.add(file);
  }
}

/** An attempt's end as a journal says it, as far as the walk reads it. */
type Ended = { kind?: unknown; nativeId?: unknown; closeout?: unknown };

/**
 * Every attempt's end in the runtime's journals with its task: those in rows of their own, then those packed. The walk opens a store as it
 * is and never migrates it, so one from before the packs has no table of them, and all its journals are rows.
 */
function* endsIn(db: DatabaseSync) {
  const rows = db.prepare("SELECT task, doc FROM task_events WHERE json_extract(doc, '$.kind') = 'ended'").iterate();
  for (const row of rows as Iterable<{ task: string; doc: string }>) yield { task: row.task, ended: JSON.parse(row.doc) as Ended };
  if (db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'task_packs'").get() === undefined) return;
  for (const row of db.prepare('SELECT doc FROM task_packs').iterate() as Iterable<{ doc: Uint8Array }>)
    for (const [task, docs] of journalsOfPack(row.doc))
      for (const doc of docs) {
        const ended = JSON.parse(doc) as Ended | null;
        if (ended?.kind === 'ended') yield { task, ended };
      }
}

/** The store's database read once, read-only. */
function knownOf(from: string) {
  const db = new DatabaseSync(path.join(from, 'db', 'state.db'), { readOnly: true });
  try {
    const factories = new Set((db.prepare('SELECT name FROM factories').all() as { name: string }[]).map((row) => row.name));
    const known: Known = { runs: new Map(), folderRuns: 0, ofNoFactory: 0, factories, sessions: new Map(), named: new Set() };
    for (const row of db
      .prepare("SELECT name, factory, state, finished_ms AS finished, json_extract(doc, '$.repo') AS repo FROM runs")
      .iterate() as Iterable<{
      name: string;
      factory: string | null;
      state: string | null;
      finished: number | null;
      repo: string | null;
    }>) {
      known.runs.set(row.name, { finished: row.state === 'finished' ? row.finished : null });
      if (row.repo === null) known.folderRuns += 1;
      if (row.factory === null || !factories.has(row.factory)) known.ofNoFactory += 1;
    }
    const steps = new Map<string, { run: string; step: string }>();
    for (const row of db.prepare('SELECT task, run, step FROM tries WHERE task IS NOT NULL').iterate() as Iterable<{
      task: string;
      run: string;
      step: string;
    }>)
      steps.set(row.task, row);
    for (const { task, ended } of endsIn(db)) {
      const of = steps.get(task);
      const run = of?.run ?? runBefore(task, known.runs);
      if (run !== undefined && typeof ended.nativeId === 'string') known.sessions.set(ended.nativeId, run);
      if (of !== undefined) namesAdded(known.named, ended.closeout, `runs/${of.run}/artifacts/${of.step}`);
    }
    return known;
  } finally {
    db.close();
  }
}

/**
 * The run whose id `name` starts with, the longest where two do: a task, a check's file and a harness's folder are each named by a run's
 * id and more after a hyphen.
 * @param name The name read.
 * @param runs The runs known, by id.
 */
export function runBefore(name: string, runs: ReadonlyMap<string, unknown>) {
  if (runs.has(name)) return name;
  for (let end = name.lastIndexOf('-'); end > 0; end = name.lastIndexOf('-', end - 1)) {
    const id = name.slice(0, end);
    if (runs.has(id)) return id;
  }
  return undefined;
}

/** The run a name under `runs/` or `worktrees/` is of: the id it is, or the id before a dot, as a mark beside a run is named. */
const runNamed = (name: string, runs: ReadonlyMap<string, unknown>) => {
  if (runs.has(name)) return name;
  for (let dot = name.lastIndexOf('.'); dot > 0; dot = name.lastIndexOf('.', dot - 1))
    if (runs.has(name.slice(0, dot))) return name.slice(0, dot);
  return undefined;
};

/** The run a file of the store is of, by its path: its folder, its task's name, or its session; undefined for none known. */
function ownerOf(names: readonly string[], known: Known) {
  const [top, second = '', third = '', fourth = ''] = names;
  if (top === 'runs' || top === 'worktrees') return runNamed(second, known.runs);
  if (top === 'checks') return runBefore(second.split('.')[0] ?? '', known.runs);
  if (top === 'engine') return runBefore(fourth.replace(/^ae_/, '').split('.')[0]?.replaceAll('_', '-') ?? '', known.runs);
  if (top !== 'factories' || third !== 'harness') return undefined;
  const project = names[5] ?? '';
  const session = known.sessions.get((names[6] ?? '').replace(/\.jsonl$/, ''));
  return session ?? runBefore(project.replace(/^.*?-(?:runs|worktrees)-/, ''), known.runs);
}

const nothing = () => ({ files: 0, bytes: 0 }) satisfies Held;
const add = (held: Held, bytes: number) => {
  held.files += 1;
  held.bytes += bytes;
};

/** Every file under `from` told to `see`, its path from the root in names and its size; a link and anything else passed over. */
function walked(from: string, see: (names: readonly string[], bytes: number) => void) {
  const walk = (names: readonly string[]) => {
    const at = path.join(from, ...names);
    for (const entry of fs.readdirSync(at, { withFileTypes: true })) {
      const here = [...names, entry.name];
      if (entry.isDirectory()) walk(here);
      else if (entry.isFile()) see(here, fs.lstatSync(path.join(at, entry.name)).size);
    }
  };
  walk([]);
}

/** The names of the folder `at`, none where it is not there. */
const namesIn = (at: string) => (fs.existsSync(at) ? fs.readdirSync(at) : []);

/** How many closeouts the steps' folders hold, the files each names added to `named`. */
function closeoutsRead(from: string, named: Set<string>) {
  let closeouts = 0;
  for (const run of namesIn(path.join(from, 'runs')).filter((name) => fs.existsSync(path.join(from, 'runs', name, 'artifacts'))))
    for (const step of namesIn(path.join(from, 'runs', run, 'artifacts'))) {
      const file = path.join(from, 'runs', run, 'artifacts', step, 'closeout.json');
      if (!fs.existsSync(file)) continue;
      closeouts += 1;
      namesAdded(named, JSON.parse(fs.readFileSync(file, 'utf8')), `runs/${run}/artifacts/${step}`);
    }
  return closeouts;
}

const DAY_MS = 86_400_000;

/** What one kind holds, by its owner (`owned`) and for each name of none (`noRun`), said by the runs' ages at `at`. */
function leftOf(owned: ReadonlyMap<string, Held>, noRun: ReadonlyMap<string, Held>, runs: Known['runs'], at: number) {
  const of = (pick: (finished: number | null) => boolean) => {
    const held: HeldBy = { runs: 0, ...nothing() };
    for (const [id, one] of owned) {
      if (!pick(runs.get(id)?.finished ?? null)) continue;
      held.runs += 1;
      held.files += one.files;
      held.bytes += one.bytes;
    }
    return held;
  };
  const over = Object.fromEntries(AGES.map((days) => [String(days), of((finished) => finished !== null && at - finished > days * DAY_MS)]));
  const stray = [...noRun.values()].reduce((all, one) => ({ files: all.files + one.files, bytes: all.bytes + one.bytes }), nothing());
  return {
    ...of(() => true),
    over: over as LeftBehind['over'],
    unfinished: of((finished) => finished === null),
    noRun: { names: noRun.size, ...stray },
  } satisfies LeftBehind;
}

/** `map`'s entry for `key`, made by `make` where it has none. */
const entry = <K, V>(map: Map<K, V>, key: K, make: () => V) => {
  const held = map.get(key) ?? make();
  map.set(key, held);
  return held;
};

/** The name a file of no run is counted under: the run's folder, the harness's folder, the runtime's task, or the file's own. */
const strayName = (names: readonly string[]) =>
  names[0] === 'engine' ? (names[3] ?? '').split('.')[0] : names.slice(0, names[0] === 'factories' ? 6 : 2).join('/');

/**
 * The walk of the store at `asked.from`.
 * @param asked What the walk was asked.
 */
export function keptIn(asked: KeptAsked) {
  const { from } = asked;
  const known = knownOf(from);
  const closeouts = closeoutsRead(from, known.named);
  const whole = nothing();
  const kinds = new Map<string, Held>();
  const heldBy = () => ({ owned: new Map<string, Held>(), noRun: new Map<string, Held>() });
  const left = new Map([...new Set(Object.values(LEFT)), RUNTIME_FILES].map((group) => [group, heldBy()] as const));
  const named = nothing();
  const unnamed = nothing();
  const found = new Set<string>();
  const steps = new Set<string>();
  const sessions = new Set<string>();
  const uploadsOfNoFactory = nothing();
  walked(from, (names, bytes) => {
    const rel = names.join('/');
    const kind = storeKindOf(rel);
    add(whole, bytes);
    add(entry(kinds, kind, nothing), bytes);
    if (kind === 'step files: handed over') {
      steps.add(names.slice(0, 4).join('/'));
      if (known.named.has(rel)) found.add(rel);
      add(known.named.has(rel) ? named : unnamed, bytes);
    }
    if (kind === 'transcripts' && names.length === 7 && rel.endsWith('.jsonl')) sessions.add(rel);
    if (names[0] === 'files' && names.length > 2 && !known.factories.has(names[1] ?? '')) add(uploadsOfNoFactory, bytes);
    const group = leftAs(kind);
    if (group === undefined) return;
    const held = entry(left, group, heldBy);
    const run = ownerOf(names, known);
    add(run === undefined ? entry(held.noRun, strayName(names), nothing) : entry(held.owned, run, nothing), bytes);
  });
  const stray = (folder: string) => namesIn(path.join(from, folder)).filter((name) => runNamed(name, known.runs) === undefined);
  const strayRuns = stray('runs');
  const bySize = <V extends { bytes: number }>(entries: readonly (readonly [string, V])[]) =>
    Object.fromEntries([...entries].sort((a, b) => b[1].bytes - a[1].bytes)) as Record<string, V>;
  const report: KeptMeasure = {
    machine: machineNow(),
    commit: commitHere(),
    date: new Date().toISOString(),
    from: rootAsWritten(from),
    at: new Date(asked.at).toISOString(),
    whole,
    kinds: bySize([...kinds]),
    handed: {
      files: named.files + unnamed.files,
      bytes: named.bytes + unnamed.bytes,
      named,
      unnamed,
      namedAndGone: [...known.named].filter((file) => !found.has(file) && !fs.existsSync(path.join(from, file))).length,
      closeouts,
      steps: steps.size,
    },
    left: bySize([...left].map(([group, held]) => [group, leftOf(held.owned, held.noRun, known.runs, asked.at)] as const)),
    transcripts: { sessions: sessions.size },
    runs: {
      known: known.runs.size,
      finished: [...known.runs.values()].filter((run) => run.finished !== null).length,
      folderRuns: known.folderRuns,
      ofNoFactory: known.ofNoFactory,
    },
    strays: {
      runFolders: strayRuns.filter((name) => !name.includes('.')).length,
      runMarks: strayRuns.filter((name) => name.includes('.')).length,
      worktrees: stray('worktrees').length,
    },
    uploadsOfNoFactory,
  };
  return report;
}

const mb = (bytes: number) => (bytes / 1e6).toFixed(1);
const table = (head: readonly string[], rows: readonly (readonly (string | number)[])[]) =>
  [`| ${head.join(' | ')} |`, `| --- |${' ---: |'.repeat(head.length - 1)}`, ...rows.map((row) => `| ${row.join(' | ')} |`)].join('\n');

/**
 * The walk as a person reads it.
 * @param m What the walk reported.
 */
export function keptRendered(m: KeptMeasure) {
  const by = (held: HeldBy) => `${held.runs}, ${mb(held.bytes)}`;
  return [
    `The store ${m.from} at ${m.at}: ${m.whole.files} files, ${mb(m.whole.bytes)} MB. ${m.runs.known} runs (${m.runs.finished} finished, ${m.runs.folderRuns} in folders of their own), ${m.runs.ofNoFactory} of a factory that is gone.`,
    `Handed over by ${m.handed.steps} steps: ${m.handed.files} files, ${mb(m.handed.bytes)} MB; a closeout names ${m.handed.named.files} (${mb(m.handed.named.bytes)} MB), none names ${m.handed.unnamed.files} (${mb(m.handed.unnamed.bytes)} MB), and ${m.handed.namedAndGone} are named and not there. ${m.handed.closeouts} closeouts beside them.`,
    `Of no run the database knows: ${m.strays.runFolders} folders and ${m.strays.runMarks} marks under runs/, ${m.strays.worktrees} names under worktrees/. Uploads of no factory: ${m.uploadsOfNoFactory.files}, ${mb(m.uploadsOfNoFactory.bytes)} MB. Transcripts: ${m.transcripts.sessions} sessions.`,
    `What runs leave behind, each as runs, MB:\n\n${table(
      ['kind', 'files', 'all', ...AGES.map((days) => `finished over ${days} days ago`), 'not finished', 'of no run (names, MB)'],
      Object.entries(m.left).map(([kind, l]) => [
        kind,
        l.files + l.noRun.files,
        by(l),
        ...AGES.map((days) => by(l.over[`${days}`])),
        by(l.unfinished),
        `${l.noRun.names}, ${mb(l.noRun.bytes)}`,
      ]),
    )}`,
    `Every file, by what it is:\n\n${table(
      ['kind', 'files', 'MB'],
      Object.entries(m.kinds).map(([kind, held]) => [kind, held.files, mb(held.bytes)]),
    )}`,
  ].join('\n\n');
}

/**
 * Run the command on `args`: the exit code.
 * @param args The command's arguments.
 */
export function main(args: readonly string[]) {
  const asked = keptArgsOf(args);
  if (typeof asked === 'string') {
    process.stderr.write(`store-measure kept: ${asked}\n`);
    return 2;
  }
  const report = keptIn(asked);
  process.stdout.write(`${keptRendered(report)}\n`);
  if (asked.json !== undefined) fs.writeFileSync(asked.json, `${JSON.stringify(report, null, 2)}\n`);
  return 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === import.meta.filename) process.exit(main(process.argv.slice(2)));
