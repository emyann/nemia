/**
 * What a path of the store is, told by the path alone (`storeKindOf`): a file a step handed over, a run's work folder, a transcript, a
 * part of the runtime's own store. The fence classes a read by the seed's run ids (`readClassOf`), so on a copy of a real store nearly
 * every read is `store`; these kinds are what the walk (`kept.ts`) sizes by and what the measures count reads of the disk by. Pure.
 */
import os from 'node:os';
import path from 'node:path';

/** The checkout this code runs from, whose own files a process reads as it loads: on a server it may sit inside the store. */
const CHECKOUT = path.resolve(import.meta.dirname, '..', '..');

/**
 * The roots a path of the store may start with in what a fence counted: the copy's two, the store it was copied from, and the store of the
 * environment, whose paths a copied record still names.
 * @param root The folder holding the copy's `wf` and `ae`.
 * @param from The store that was copied, where one was.
 * @param env The environment the measure runs in.
 */
export const storesOf = (root: string, from: string | undefined, env: NodeJS.ProcessEnv) =>
  [
    path.join(root, 'wf'),
    path.join(root, 'ae'),
    ...(from === undefined ? [] : [from]),
    env.WF_ROOT ?? path.join(env.HOME ?? os.homedir(), '.agent-workflows'),
  ].map((at) => path.resolve(at));

/** Under the runtime's folder, what a file of a task is, by the end of its name after its attempt's number. */
const RUNTIME_ENDS: Readonly<Record<string, string>> = {
  '.request.json': 'requests',
  '.schema.json': 'closeout schemas',
  '.log': 'supervisor logs',
  '.stdout': 'output',
  '.stderr': 'output',
  '.order': 'stream orders',
  '.json': 'run files',
};

/** The kind of a path inside the runtime's `runs/`, by its names after that: the harness's folder, then a file or a folder of a task. */
const runtimeKind = ([harness = '', name, ...inside]: readonly string[]) => {
  if (name === undefined) return 'runtime runs: folders';
  if (name.endsWith('.own')) return `runtime ${harness}: own folders`;
  const end = Object.keys(RUNTIME_ENDS).find((e) => name.endsWith(e));
  return `runtime ${harness}: ${(end === undefined || inside.length > 0 ? undefined : RUNTIME_ENDS[end]) ?? 'marks'}`;
};

/** The kind of a path inside a run's folder, `rest` its names after the run's id. */
const runKind = (rest: readonly string[]) => {
  const [folder = '', , ...inside] = rest;
  if (folder === 'artifacts') {
    if (rest.length < 3) return 'step files: folders';
    if (inside[0] === 'closeout.json' && inside.length === 1) return 'step files: closeouts';
    return inside[0] === 'checks' && inside.length > 1 ? 'step files: check logs' : 'step files: handed over';
  }
  const named: Readonly<Record<string, string>> = { work: 'work folders', inputs: 'inputs', cache: 'run caches', home: 'session homes' };
  return (Object.hasOwn(named, folder) ? named[folder] : undefined) ?? 'run folders: the rest';
};

/** The kind of a path inside a factory's folder, `rest` its names after the factory's. */
const factoryKind = (rest: readonly string[]) => {
  if (rest[0] !== 'harness') return rest[0] === 'tree' ? 'factory trees' : 'factory folders: the rest';
  return rest[2] === 'projects' ? 'transcripts' : 'harness folders: the rest';
};

/**
 * What the path `rel` of the store is.
 * @param rel A path from the store's root, with `/` between its names; the root itself is the empty one.
 */
export function storeKindOf(rel: string) {
  const [top = '', second, ...rest] = rel.split('/');
  if (top === '') return 'store root';
  if (second === undefined) return `<store>/${top}`;
  if (top === 'runs') return second.includes('.') ? 'run marks' : runKind(rest);
  if (top === 'worktrees') return rest.includes('node_modules') ? 'installed dependencies' : 'worktrees';
  if (top === 'checks') return 'check closeouts';
  if (top === 'factories') return factoryKind(rest);
  if (top === 'engine') return second === 'runs' ? runtimeKind(rest) : `runtime ${second}`;
  return `<store>/${top}/…`;
}

/** Counts by a word, the largest first. */
export type Counts = Record<string, number>;

/**
 * `counts` with the largest first, and by name where two are the same.
 * @param counts The counts, in any order.
 */
const largestFirst = (counts: Counts) =>
  Object.fromEntries(Object.entries(counts).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))) satisfies Counts;

/**
 * What `now` counted beyond `was`, by key.
 * @param now The counts later.
 * @param was The counts earlier.
 */
const countsSince = (now: ReadonlyMap<string, number>, was: ReadonlyMap<string, number>) =>
  new Map([...now].map(([key, n]) => [key, n - (was.get(key) ?? 0)] as const).filter(([, n]) => n > 0));

/** The kind of `at` under `store`, or outside every one. */
const inStore = (store: string | undefined, at: string) =>
  store === undefined ? 'outside the store' : storeKindOf(path.relative(store, at).split(path.sep).join('/'));

/**
 * The kind of the path `at` of no copied store: the checkout's, else one beside the copy, by the name there, where the measure keeps its
 * home, its volume and the board it serves.
 */
const besides = (at: string, checkout: boolean, beside: string) =>
  checkout ? 'the code running' : `beside the copy: ${path.relative(beside, at).split(path.sep)[0] ?? ''}`;

/** The kind of the path `at` among `stores`, as `kindsOf` says it. */
function kindOfPath(at: string, stores: readonly string[]) {
  const under = (root: string) => at === root || at.startsWith(`${root}${path.sep}`);
  const store = stores.find(under);
  const copied = store !== undefined && stores.indexOf(store) < 2;
  const beside = path.dirname(stores[0] ?? at);
  return copied || !(under(beside) || under(CHECKOUT)) ? inStore(store, at) : besides(at, under(CHECKOUT), beside);
}

const pathOf = (key: string) => path.resolve(key.slice(key.indexOf(' ') + 1));

/**
 * Counts of the fence by `<call> <path>`, summed by what each path is (`storeKindOf`): a path under one of `stores` by its kind there, one
 * of this checkout's own `the code running`, one beside the copy `beside the copy: <name>`, any other `outside the store`.
 * @param counted The fence's counts.
 * @param stores The roots a path of the store may start with (`storesOf`), the copy's first.
 */
export function kindsOf(counted: ReadonlyMap<string, number>, stores: readonly string[]) {
  const kinds: Counts = {};
  for (const [key, n] of counted) {
    const kind = kindOfPath(pathOf(key), stores);
    kinds[kind] = (kinds[kind] ?? 0) + n;
  }
  return largestFirst(kinds);
}

/** How many of the largest kinds have their paths kept, and how many paths of each. */
const NAMED = { kinds: 8, paths: 6 };

/**
 * A path as a report writes it, naming no folder of one machine: `<checkout>/…`, a path under the copy from its folder, one of the store it
 * came from `<store>/…`, and one of the home `~/…`.
 * @param at The path, whole.
 * @param stores The roots a path of the store may start with (`kindsOf`).
 */
export function pathAsWritten(at: string, stores: readonly string[]) {
  const roots: (readonly [string, string])[] = [
    [`${path.dirname(stores[0] ?? path.sep)}${path.sep}`, ''],
    [`${CHECKOUT}${path.sep}`, '<checkout>/'],
    ...stores.slice(2).map((store) => [`${store}${path.sep}`, '<store>/'] as const),
    [`${os.homedir()}${path.sep}`, '~/'],
  ];
  const [root, word] = roots.find(([folder]) => at.startsWith(folder)) ?? ['', ''];
  return `${word}${at.slice(root.length)}`;
}

/**
 * The most counted paths of each of the largest kinds of `counted`, as the fence keys them, each path as a report writes it
 * (`pathAsWritten`).
 * @param counted The fence's counts.
 * @param stores The roots a path of the store may start with (`kindsOf`).
 */
export function mostOf(counted: ReadonlyMap<string, number>, stores: readonly string[]) {
  const keys = [...counted].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  const named = (kind: string) => keys.filter(([key]) => kindOfPath(pathOf(key), stores) === kind).slice(0, NAMED.paths);
  const written = (key: string) => `${key.slice(0, key.indexOf(' '))} ${pathAsWritten(pathOf(key), stores)}`;
  return Object.fromEntries(
    Object.keys(kindsOf(counted, stores))
      .slice(0, NAMED.kinds)
      .map((kind) => [kind, Object.fromEntries(named(kind).map(([key, n]) => [written(key), n]))]),
  ) satisfies Record<string, Counts>;
}

/** The calls asked of one path more than once: how many there are, and those asked most, as `<call> <path>` with their counts. */
type Repeated = { paths: number; most: Counts };

/** How many repeated calls a report names. */
const REPEATED_NAMED = 40;

/**
 * The calls of `counted` asked of one path more than once, each path as a report writes it (`pathAsWritten`).
 * @param counted The fence's counts, reads and existence checks alike.
 * @param stores The roots a path of the store may start with (`kindsOf`).
 */
export function repeatedOf(counted: ReadonlyMap<string, number>, stores: readonly string[]) {
  const twice = [...counted].filter(([, n]) => n > 1);
  const written = (key: string) => `${key.slice(0, key.indexOf(' '))} ${pathAsWritten(pathOf(key), stores)}`;
  const all = largestFirst(Object.fromEntries(twice.map(([key, n]) => [written(key), n])));
  return { paths: twice.length, most: Object.fromEntries(Object.entries(all).slice(0, REPEATED_NAMED)) } satisfies Repeated;
}

/** Counts of the fence by `<call> <path>`, summed by the call. */
const byCallOf = (counted: ReadonlyMap<string, number>) => {
  const calls: Counts = {};
  for (const [key, n] of counted) {
    const call = key.slice(0, key.indexOf(' '));
    calls[call] = (calls[call] ?? 0) + n;
  }
  return largestFirst(calls);
};

/**
 * What was read between two moments: the disk's reads and existence checks by kind of path, the paths read most of the largest kinds
 * (`most`), the reads by the call made (`byCall`) and the calls asked of one path more than once (`repeated`), both absent from a
 * report written before they were counted, and the database's rows by table.
 */
export type ReadsByKind = {
  reads: number;
  byCall?: Counts;
  repeated?: Repeated;
  byKind: Counts;
  most: Record<string, Counts>;
  looks: number;
  looksByKind: Counts;
  rows: number;
  byTable: Counts;
};

/** The three counters of a fence, taken at one moment. */
export type Counted = Record<'reads' | 'looks' | 'tables', ReadonlyMap<string, number>>;

/**
 * A copy of a fence's counters now.
 * @param fence The fence, or its counters.
 */
export const countedNow = (fence: Counted) =>
  ({ reads: new Map(fence.reads), looks: new Map(fence.looks), tables: new Map(fence.tables) }) satisfies Counted;

const sum = (counts: Iterable<number>) => [...counts].reduce((total, n) => total + n, 0);

/**
 * The first `most` of `counts` in words, `none` where there is none.
 * @param counts The counts, the largest first (`largestFirst`).
 * @param most How many are said.
 */
export const countsSaid = (counts: Counts, most: number) =>
  Object.entries(counts)
    .slice(0, most)
    .map(([kind, n]) => `${kind} ${n}`)
    .join(', ') || 'none';

/**
 * What was read since `was`.
 * @param now The fence's counters later.
 * @param was The counters earlier.
 * @param stores The roots a path of the store may start with (`kindsOf`).
 */
export function readsByKind(now: Counted, was: Counted, stores: readonly string[]) {
  const reads = countsSince(now.reads, was.reads);
  const looks = countsSince(now.looks, was.looks);
  const tables = countsSince(now.tables, was.tables);
  return {
    reads: sum(reads.values()),
    byCall: byCallOf(reads),
    repeated: repeatedOf(new Map([...reads, ...looks]), stores),
    byKind: kindsOf(reads, stores),
    most: mostOf(reads, stores),
    looks: sum(looks.values()),
    looksByKind: kindsOf(looks, stores),
    rows: sum(tables.values()),
    byTable: largestFirst(Object.fromEntries(tables)),
  } satisfies ReadsByKind;
}
