/**
 * What the store takes on the disk, the pure half: which part a name of the store's root is (`partOf`), of which kind inside it
 * (`otherKind`) and the kind of a name by its parent's (`kindAt`, `kindIn`), which run a name under a part kept
 * by run is (`runOf`), a walk's answers summed into a reading by part, factory and kind (`readingOf`), what the
 * runtime keeps by task laid over it (`withKept`), the runs that take the most (`largestOf`), and the label sets said before that a
 * reading no longer has (`vanished`) and which roots a sweep walks again (`diskWalked`). The listing is `disk.store.ts`'s and the
 * sweep `disk.verb.ts`'s.
 */
import { ALL_KINDS, DISK_KINDS, DISK_PARTS, type DiskKind, type DiskPart } from 'objects';
import type { DiskWalked } from '../../contracts/disk-walked.contract.ts';
import type { ReleaseStands } from '../../contracts/release-stands.contract.ts';
import type { FolderMeasure } from '../store-files/index.ts';

/** The parts whose names each belong to a run, and through it to a factory. */
export const PER_RUN: readonly DiskPart[] = ['worktrees', 'runs'];

/** How many runs a sweep names, the largest first. */
export const DISK_RUNS_NAMED = 10;

/** The part each folder of the store's root is, for those that are a part of their own. */
const PART_OF: Readonly<Record<string, DiskPart>> = {
  worktrees: 'worktrees',
  runs: 'runs',
  frozen: 'frozen',
  engine: 'engine',
  checks: 'checks',
  metrics: 'series',
};

/**
 * The part a name of the store's root is: its own for a part's folder, `other` for any other.
 * @param name A name directly under the store's root.
 */
export const partOf = (name: string) => (Object.hasOwn(PART_OF, name) ? PART_OF[name] : undefined) ?? 'other';

/** The kind of each folder of a run: its handed files, its frozen inputs, and the folders its steps worked in with its cache. */
const RUN_FOLDERS: Readonly<Record<string, DiskKind>> = { artifacts: 'handed', inputs: 'inputs', work: 'work', cache: 'work' };

/** The kind of each name of the store's root in `other` that is a kind of its own, but `releases/`, each release of which is one. */
const OTHER_KINDS: Readonly<Record<string, DiskKind>> = {
  clones: 'clones',
  repositories: 'clones',
  tools: 'tools',
  imported: 'imported',
  files: 'uploads',
  caches: 'caches',
  db: 'database',
  factories: 'factories',
};

/**
 * The kind of a name of the store's root in `other`: its own, `unknown` for one Nemia does not know, and `other` for the rest.
 * @param name The name, directly under the store's root.
 * @param known Whether Nemia knows it (`storeNameKnown`).
 */
export const otherKind = (name: string, known: boolean) =>
  (Object.hasOwn(OTHER_KINDS, name) ? OTHER_KINDS[name] : undefined) ?? (known ? 'other' : 'unknown');

/** The ends of a name that is a picture, by its image type, in lower case. */
const PICTURE_ENDS = ['.png', '.jpg', '.jpeg', '.gif', '.webp', '.avif', '.bmp', '.svg'];

/** Whether `name` is a picture's, by its end, whatever its case. */
const isPicture = (name: string) => {
  const lower = name.toLowerCase();
  return PICTURE_ENDS.some((end) => lower.endsWith(end));
};

/**
 * The kind of a root of `part` (`DiskRoot`): `name` is its name under a part kept by run, absent for the part's folder itself or a
 * part walked whole. Under `runs`, a name with a dot is beside a record, `<id>.json` the record and any other a person's mark; a
 * name with none is a run's folder, whose own blocks are `runs-other` and whose names are each told by `kindIn`.
 * @param part The root's part.
 * @param name Its name under a part kept by run, or undefined for the part's folder or a part walked whole.
 */
export function kindAt(part: DiskPart, name?: string) {
  if (part === 'worktrees') return name === 'node_modules' ? 'dependencies' : 'checkout';
  if (part === 'runs') {
    if (name === undefined || !name.includes('.')) return 'runs-other';
    return name.endsWith('.json') ? 'records' : 'marks';
  }
  if (part === 'engine') return 'engine-other';
  if (part === 'sessions') return 'harness-records';
  return part;
}

/**
 * The kind of the name `name` inside a folder of kind `kind`: under `runs-other`, a run's folder, `artifacts`, `inputs`, `work` and
 * `cache` are their kinds; under the handed files a picture by its end is `pictures` and any other name `handed`; under a checkout a name
 * `node_modules` is `dependencies`, and everything under it; any other name keeps its folder's kind.
 * @param kind The kind of the folder the name is in.
 * @param name The name inside it.
 */
export function kindIn(kind: DiskKind, name: string) {
  if (kind === 'runs-other') return (Object.hasOwn(RUN_FOLDERS, name) ? RUN_FOLDERS[name] : undefined) ?? 'runs-other';
  if (kind === 'handed' || kind === 'pictures') return isPicture(name) ? 'pictures' : 'handed';
  if (kind === 'checkout') return name === 'node_modules' ? 'dependencies' : 'checkout';
  return kind;
}

/**
 * Where a name of the store is, as one word a walk carries: its kind, and after a space its spot, absent where neither it nor anything in
 * it is of a folder of a run that has a row. A spot is such a folder, `<kind>/<name>` (`RunFolder`), or one on the way to it: `trees`, the
 * run's folder of worktrees; `run`, its own; `steps`, that of its work folders; `files` and `step-files`, those of its steps' files, and
 * `step-file`, what is in one of these; `uploads`, that of the uploads and what is in it; and `closeouts`, the checks' folder. What is in a
 * worktree is at `worktree/<name>/`, so the `node_modules` at its root alone is the folder of its dependencies, as it is the one a clearing
 * takes, and one deeper is the worktree's. The closeouts of a run's checks stand together under `check-closeouts/<run>`.
 */
const placed = (kind: DiskKind, spot: string | undefined) => (spot === undefined ? kind : `${kind} ${spot}`);

/** The kind of a place, and its spot where it has one. */
const partsOf = (place: string) => {
  const space = place.indexOf(' ');
  return (space < 0 ? { kind: place, spot: undefined } : { kind: place.slice(0, space), spot: place.slice(space + 1) }) as {
    kind: DiskKind;
    spot: string | undefined;
  };
};

/** The spot of a name directly in a folder of a run, by the folder's name. */
const RUN_SPOTS: Readonly<Record<string, string>> = {
  artifacts: 'files',
  work: 'steps',
  cache: 'cache/',
  inputs: 'inputs/',
};

/** The end of the name of a check's closeout, after its task's. */
const CLOSEOUT_END = '.closeout.json';

/** The spot of what is in a step's files folder, at any depth, but its checks' logs. */
const STEP_FILE = 'step-file';

/** The spot of the folder of the uploads and of what is in it, at any depth: their bytes, which `other` counts and no run's folder is. */
export const UPLOADS_SPOT = 'uploads';

/** The spot of a name in each spot that is on the way to a folder, or the one folder its parts are of. */
const SPOTS: Readonly<Record<string, (name: string, runOfTask: ReadonlyMap<string, string>) => string | undefined>> = {
  trees: (name) => (name.startsWith('.') ? undefined : `worktree/${name}`),
  run: (name) => (Object.hasOwn(RUN_SPOTS, name) ? RUN_SPOTS[name] : undefined),
  steps: (name) => `work/${name}`,
  files: () => 'step-files',
  'step-files': (name) => (name === 'checks' ? 'check-logs/' : STEP_FILE),
  [STEP_FILE]: () => STEP_FILE,
  [UPLOADS_SPOT]: () => UPLOADS_SPOT,
  closeouts: (name, runOfTask) => {
    const run = name.endsWith(CLOSEOUT_END) ? runOfTask.get(name.slice(0, -CLOSEOUT_END.length)) : undefined;
    return run === undefined ? undefined : `check-closeouts/${run}`;
  },
};

/** The spot of the name `name` in the spot `spot`, `runOfTask` telling whose a check's closeout is. */
const spotIn = (spot: string | undefined, name: string, runOfTask: ReadonlyMap<string, string>) => {
  if (spot === undefined) return undefined;
  const inner = Object.hasOwn(SPOTS, spot) ? SPOTS[spot] : undefined;
  if (inner !== undefined) return inner(name, runOfTask);
  if (!spot.startsWith('worktree/') || spot.endsWith('/')) return spot;
  return name === 'node_modules' ? `dependencies/${spot.slice('worktree/'.length)}` : `${spot}/`;
};

/**
 * The place of a root of a walk.
 * @param root The root.
 */
export const placeAt = (root: Pick<DiskRoot, 'part' | 'kind' | 'name' | 'spot'>) => {
  if (root.spot !== undefined) return placed(root.kind, root.spot);
  if (root.part === 'checks') return placed(root.kind, 'closeouts');
  if (root.name === undefined || root.name.includes('.')) return placed(root.kind, undefined);
  return placed(root.kind, root.part === 'worktrees' ? 'trees' : 'run');
};

/**
 * The place of the name `name` inside a folder at `place`.
 * @param place The folder's place.
 * @param name The name inside it.
 * @param runOfTask The run of each task, by which a check's closeout is its run's.
 */
export const placeIn = (place: string, name: string, runOfTask: ReadonlyMap<string, string>) => {
  const { kind, spot } = partsOf(place);
  return placed(kindIn(kind, name), spotIn(spot, name, runOfTask));
};

/**
 * The bytes of each kind, off the bytes of each place.
 * @param places The bytes a walk read of each place.
 */
export const kindsOf = (places: Readonly<Record<string, number>>) => {
  const kinds: Record<string, number> = {};
  for (const [place, bytes] of Object.entries(places)) {
    const { kind } = partsOf(place);
    kinds[kind] = (kinds[kind] ?? 0) + bytes;
  }
  return kinds;
};

/**
 * Whether a name at `place` may be one no row names (`strayPlaceOf`, which judges it): a folder of a run, a file of a step, an upload's
 * bytes or a name among the checks' closeouts. It spares the judgement to every other name of the store.
 * @param place The name's place.
 */
export const mayStray = (place: string) =>
  place.endsWith(' run') ||
  place.endsWith(' trees') ||
  place.endsWith(` ${STEP_FILE}`) ||
  place.endsWith(` ${UPLOADS_SPOT}`) ||
  place.startsWith('checks');

/** The folder of a run the spot `spot` is of: a worktree's for what is in it. */
const folderAt = (spot: string) => (spot.startsWith('worktree/') && spot.endsWith('/') ? spot.slice(0, -1) : spot);

/**
 * What a walk read of each folder of a run it met, by the folder's spot (`<kind>/<name>`), its places of several kinds summed: null for
 * one a name of which did not read.
 * @param places What the walk read of the files of each place.
 */
export const foldersOf = (places: Readonly<Record<string, { readonly size: number; readonly files: number; readonly unread: number }>>) => {
  const folders = new Map<string, FolderMeasure | null>();
  for (const [place, { size, files, unread }] of Object.entries(places)) {
    const { spot } = partsOf(place);
    if (spot === undefined || !spot.includes('/')) continue;
    const folder = folderAt(spot);
    const held = folders.has(folder) ? folders.get(folder) : { size: 0, files: 0 };
    folders.set(folder, held == null || unread > 0 ? null : { size: held.size + size, files: (held.files ?? 0) + files });
  }
  return folders;
};

/**
 * The run a name under a part kept by run belongs to, among `ids`: the id the name is, else the longest id the name starts with before
 * a `.`, as the files beside a record are named. Undefined for a name of no run known.
 * @param name A name under a part kept by run.
 * @param ids The ids of the runs known.
 */
export function runOf(name: string, ids: ReadonlySet<string>) {
  if (ids.has(name)) return name;
  for (let dot = name.lastIndexOf('.'); dot > 0; dot = name.lastIndexOf('.', dot - 1)) {
    if (ids.has(name.slice(0, dot))) return name.slice(0, dot);
  }
  return undefined;
}

/**
 * One thing a sweep sizes: its part, its kind (`kindAt`), its name where it is one name under a part kept by run, its spot where neither
 * says it (`placed`), and its path. `factory` is there where the root is a factory's and no run's, and `item` where the reading names it
 * (`DiskItem`). One with `own` is a folder counted for itself alone, `own` its bytes, and not walked: the names under it are roots of their
 * own.
 */
export type DiskRoot = {
  readonly part: DiskPart;
  readonly kind: DiskKind;
  readonly name?: string;
  readonly spot?: string;
  readonly factory?: string;
  readonly item?: { readonly name: string; readonly stands?: ReleaseStands };
  readonly path: string;
  readonly own?: number;
};

/**
 * What was read of each root, in the roots' order: its bytes, the names under it that did not read, whether it read itself, and its
 * bytes by kind (`kinds`), which add up to its bytes; a root with no `kinds` holds its bytes in its own kind.
 */
export type Walked = {
  readonly bytes: readonly number[];
  readonly unread: readonly number[];
  readonly read: readonly boolean[];
  readonly kinds?: readonly (Readonly<Record<string, number>> | undefined)[];
};

/**
 * What one kind of a part holds for one factory, or for none: `bytes`, absent where none of its roots read, and the names that did
 * not read (`unread`), which are in no byte. A pass written before the kinds has none (`kind` absent).
 */
export type DiskEntry = { part: DiskPart; kind?: DiskKind; factory?: string; bytes?: number; unread: number };

/**
 * One name a reading says apart, its bytes in its kind's entry already: an installed release, with where it stood for the sweep that
 * removes releases (`stands`), or a name Nemia does not know. `bytes` is absent where it did not read.
 */
export type DiskItem = { kind: DiskKind; name: string; bytes?: number; unread: number; stands?: ReleaseStands };

/**
 * One reading of the store's disk: when, the bytes free on its file system and the file system's size, each part's entries, and the names
 * said apart, absent in a pass an earlier release kept.
 */
export type DiskReading = { at: string; free: number; size: number; entries: DiskEntry[]; items?: DiskItem[] };

/** How many names Nemia does not know a reading says apart, the largest first: the rest are in their kind's entry alone. */
export const UNKNOWN_NAMED = 20;

/** A run a reading names: its id, or the name of a folder of no run known; its factory where known; and its bytes over its parts. */
export type DiskRun = { run: string; factory?: string; bytes: number };

/**
 * The roots with what was read of each (`walked`), its bytes by kind among them, and the run and factory of each that has one
 * (`factoryOf`, by a run's id); a root the walk says nothing of read nothing, its bytes zero.
 */
const told = (roots: readonly DiskRoot[], walked: Walked, ids: ReadonlySet<string>, factoryOf: (id: string) => string | undefined) =>
  roots.map((root, k) => {
    const run = root.name === undefined ? undefined : runOf(root.name, ids);
    const bytes = walked.bytes[k] ?? 0;
    return {
      root,
      run,
      factory: run === undefined ? root.factory : factoryOf(run),
      bytes,
      kinds: Object.entries(walked.kinds?.[k] ?? { [root.kind]: bytes }) as [DiskKind, number][],
      unread: walked.unread[k] ?? 0,
      read: walked.read[k] ?? false,
    };
  });

/** The names a reading says apart: each release, in the roots' order, and the `UNKNOWN_NAMED` largest names Nemia does not know. */
const itemsOf = (roots: readonly DiskRoot[], walked: Walked) => {
  const items = roots.flatMap((root, k) => {
    if (root.item === undefined) return [];
    const bytes = walked.read[k] === true ? { bytes: walked.bytes[k] ?? 0 } : {};
    return [{ kind: root.kind, ...root.item, ...bytes, unread: walked.unread[k] ?? 0 } satisfies DiskItem];
  });
  const unknown = items
    .filter((item) => item.kind === 'unknown')
    .sort((a, b) => (b.bytes ?? 0) - (a.bytes ?? 0) || a.name.localeCompare(b.name));
  return [...items.filter((item) => item.kind !== 'unknown'), ...unknown.slice(0, UNKNOWN_NAMED)];
};

/**
 * The reading of `roots` as `walked` read them, at `at`, with `space` free: an entry a part, factory and kind met, in `DISK_PARTS`'
 * order and then the order met, each the sum of its roots' bytes of that kind; and the names said apart (`items`). A root of a run among
 * `ids` is its factory's (`factoryOf`), one that says its factory is that one's, and any other is its part's alone. What did not read under
 * a root is on its own kind's entry, and an entry none of whose roots read has no `bytes`, never zero.
 * @param roots The roots of the walk.
 * @param walked What the walk read of each root, in the roots' order.
 * @param runs The ids of the runs known, and the factory of each by its id, undefined where it has none.
 * @param space The bytes free on the store's file system and the file system's size.
 * @param at When the reading was taken, an ISO stamp.
 */
export function readingOf(
  roots: readonly DiskRoot[],
  walked: Walked,
  runs: { ids: ReadonlySet<string>; factoryOf: (id: string) => string | undefined },
  space: { free: number; size: number },
  at: string,
) {
  const entries = new Map<string, DiskEntry & { read: boolean }>();
  const add = (at: Pick<DiskEntry, 'part' | 'kind' | 'factory'>, bytes: number, unread: number, read: boolean) => {
    const entry = entries.get(entryKey(at)) ?? { ...at, bytes: 0, unread: 0, read: false };
    entries.set(entryKey(at), { ...entry, bytes: (entry.bytes ?? 0) + bytes, unread: entry.unread + unread, read: entry.read || read });
  };
  for (const { root, factory, kinds, unread, read } of told(roots, walked, runs.ids, runs.factoryOf)) {
    const at = (kind: DiskKind) => ({ part: root.part, kind, ...(factory === undefined ? {} : { factory }) });
    add(at(root.kind), 0, unread, read);
    for (const [kind, bytes] of kinds) add(at(kind), bytes, 0, read);
  }
  const said = [...entries.values()].map(({ read, bytes, ...entry }) => (read ? { ...entry, bytes } : entry));
  const reading: DiskReading = {
    at,
    ...space,
    entries: DISK_PARTS.flatMap((part) => said.filter((entry) => entry.part === part)),
    items: itemsOf(roots, walked),
  };
  return reading;
}

/** The kinds of the folder handed to the runtime that the runtime names by task: all of `engine` but what no task names. */
type EngineKind = Exclude<(typeof DISK_KINDS)['engine'][number], 'engine-other'>;

/**
 * What the runtime keeps of one task, as the sweep reads its answer: the bytes under the folder handed to the runtime by kind
 * (`engine`); the bytes of the harness's records of its sessions, in the store (`handed`) and outside it, as in the harness folder of the
 * machine's user (`home`), each absent where none is kept; and how many things did not read.
 */
export type TaskKept = {
  readonly taskId: string;
  readonly engine: Readonly<Partial<Record<EngineKind, number>>>;
  readonly handed?: number;
  readonly home?: number;
  readonly unread: number;
};

/** `entry` with `bytes` more, absent where both are, and `unread` more names that did not read. */
const plus = (entry: DiskEntry, bytes: number | undefined, unread: number) => ({
  ...entry,
  ...(bytes === undefined ? {} : { bytes: (entry.bytes ?? 0) + bytes }),
  unread: entry.unread + unread,
});

/**
 * `entries` in order: by part in `DISK_PARTS`' order; within a part the entries of no factory first, then each factory in the order
 * first met; within a factory by kind, in `DISK_KINDS`' order.
 */
const inOrder = (entries: readonly DiskEntry[]) => {
  const met = new Map<string, number>();
  for (const entry of entries) if (!met.has(entry.factory ?? '')) met.set(entry.factory ?? '', entry.factory === undefined ? -1 : met.size);
  const rank = (entry: DiskEntry) =>
    [
      DISK_PARTS.indexOf(entry.part),
      met.get(entry.factory ?? '') ?? 0,
      entry.kind === undefined ? -1 : ALL_KINDS.indexOf(entry.kind),
    ] satisfies [part: number, factory: number, kind: number];
  return entries
    .map((entry) => ({ entry, rank: rank(entry) }))
    .sort((a, b) => a.rank[0] - b.rank[0] || a.rank[1] - b.rank[1] || a.rank[2] - b.rank[2])
    .map(({ entry }) => entry);
};

/** Takes up to `bytes` off the entry `at` among `made`, never below zero: how many it took, none where it is not there or did not read. */
const takenOff = (made: Map<string, DiskEntry>, at: Pick<DiskEntry, 'part' | 'factory' | 'kind'>, bytes: number) => {
  const entry = made.get(entryKey(at));
  if (entry?.bytes === undefined) return 0;
  const taken = Math.min(entry.bytes, bytes);
  made.set(entryKey(at), { ...entry, bytes: entry.bytes - taken });
  return taken;
};

/**
 * `entries`, a walk's, with what the runtime keeps by task (`kept`) laid over them, each task its run's factory's (`factoryOf`, by a
 * task's id) or no factory's:
 *
 * - each kind of `engine` a task names (`TaskKept.engine`), by its factory or alone, the sum of its tasks' bytes of it; and
 *   `engine-other` alone, the walked whole less every byte the tasks named in it, never below zero since the two were read at two moments:
 *   what no task names;
 * - the records of sessions by factory, and alone for the tasks of no factory: those in the store (`harness-records`, the sum of
 *   `handed`) come off what the walk read of the folders that hold them, the factory's `harness` entry first and then `engine-other`,
 *   neither ever below zero, so each byte is in one entry; those outside it (`home-records`, the sum of `home`) come off nothing. A task
 *   with neither adds to none, so a record nobody keeps has no entry, never one at zero;
 * - a task's `unread` on its factory's `session-files`, or that kind alone, which holds no bytes for it.
 *
 * A kind a task holds nothing of adds no entry. With `kept` undefined, an ask that failed, `engine` stays whole in `engine-other`, each
 * `harness` stays whole too, and `harness-records` is one entry with no bytes and one name unread. In order (`inOrder`).
 * @param entries A walk's entries.
 * @param kept What the runtime keeps of each task, or undefined where the ask failed.
 * @param factoryOf The factory of a task's run, by the task's id, or undefined where it has none.
 */
export function withKept(
  entries: readonly DiskEntry[],
  kept: readonly TaskKept[] | undefined,
  factoryOf: (taskId: string) => string | undefined,
) {
  const made = new Map<string, DiskEntry>(entries.map((entry) => [entryKey(entry), entry]));
  const add = (part: DiskPart, kind: DiskKind, factory: string | undefined, bytes: number | undefined, unread: number) => {
    const at = { part, kind, ...(factory === undefined ? {} : { factory }) };
    made.set(entryKey(at), plus(made.get(entryKey(at)) ?? { ...at, unread: 0 }, bytes, unread));
  };
  if (kept === undefined) add('sessions', 'harness-records', undefined, undefined, 1);
  let named = 0;
  for (const task of kept ?? []) {
    const factory = factoryOf(task.taskId);
    for (const [kind, bytes] of Object.entries(task.engine) as [EngineKind, number][]) {
      if (bytes > 0) add('engine', kind, factory, bytes, 0);
      named += bytes;
    }
    if (task.unread) add('engine', 'session-files', factory, undefined, task.unread);
    if (task.home !== undefined) add('sessions', 'home-records', factory, task.home, 0);
    if (task.handed === undefined) continue;
    add('sessions', 'harness-records', factory, task.handed, 0);
    named +=
      task.handed - takenOff(made, { part: 'sessions', kind: 'harness', ...(factory === undefined ? {} : { factory }) }, task.handed);
  }
  takenOff(made, { part: 'engine', kind: 'engine-other' }, named);
  return inOrder([...made.values()]);
}

/**
 * The `DISK_RUNS_NAMED` runs that hold the most among `roots`, largest first: each named root's bytes summed by its run over the parts
 * kept by run, a name of no run among `ids` under its own name. One that holds nothing is left out.
 * @param roots The roots of the walk.
 * @param walked What the walk read of each root, in the roots' order.
 * @param runs The ids of the runs known, and the factory of each by its id, undefined where it has none.
 */
export function largestOf(
  roots: readonly DiskRoot[],
  walked: Walked,
  runs: { ids: ReadonlySet<string>; factoryOf: (id: string) => string | undefined },
) {
  const sums = new Map<string, DiskRun>();
  for (const { root, run, factory, bytes } of told(roots, walked, runs.ids, runs.factoryOf)) {
    if (root.name === undefined) continue;
    const id = run ?? root.name;
    const sum = sums.get(id) ?? { run: id, ...(factory === undefined ? {} : { factory }), bytes: 0 };
    sums.set(id, { ...sum, bytes: sum.bytes + bytes });
  }
  return [...sums.values()]
    .filter((sum) => sum.bytes > 0)
    .sort((a, b) => b.bytes - a.bytes || a.run.localeCompare(b.run))
    .slice(0, DISK_RUNS_NAMED);
}

/**
 * An entry's part, factory and kind as one key, and back.
 * @param entry The entry's part, factory and kind.
 */
export const entryKey = (entry: Pick<DiskEntry, 'part' | 'factory' | 'kind'>) =>
  JSON.stringify([entry.part, entry.factory ?? null, entry.kind ?? null]);

/**
 * The part, factory and kind a key of `entryKey` names.
 * @param key A key `entryKey` made.
 */
export const entryOf = (key: string) => {
  const [part, factory, kind] = JSON.parse(key) as [DiskPart, string | null, DiskKind | null];
  return { part, ...(factory === null ? {} : { factory }), ...(kind === null ? {} : { kind }) };
};

/**
 * The keys of `said` (`entryKey`) that no entry of `entries` has: the label sets said before and gone now. One whose entry is there and
 * did not read is not gone: it is unread, and keeps what was last said of it; nor is any kind of a part and factory one of whose entries
 * did not read, since what that root held, by kind, is not known.
 * @param said The keys said before.
 * @param entries The entries of the reading now.
 */
export const vanished = (said: ReadonlySet<string>, entries: readonly DiskEntry[]) => {
  const now = new Set(entries.map(entryKey));
  const unknown = new Set(entries.filter((entry) => entry.bytes === undefined).map(({ part, factory }) => entryKey({ part, factory })));
  return [...said].filter((key) => {
    const { part, factory } = entryOf(key);
    return !now.has(key) && !unknown.has(entryKey({ part, factory }));
  });
};

/**
 * The names that did not read in each part of `entries`, every part said, zero where all read.
 * @param entries The entries of a reading.
 */
export const unreadByPart = (entries: readonly DiskEntry[]) =>
  DISK_PARTS.map((part) => ({ part, unread: entries.reduce((n, entry) => n + (entry.part === part ? entry.unread : 0), 0) }));

/**
 * The roots a sweep walks, by path, in their order: every root but one of a run at rest whose stamp is the one its kept tally was
 * walked at, less than `again` milliseconds ago (`contracts/disk-walked.contract.ts`). Pure. A root of no run, of a run at work,
 * never walked, or whose stamp cannot be read, is walked on every sweep.
 * @param roots The roots of the sweep, each with its run, its run's stamp now and whether the run is at rest.
 * @param kept The tallies an earlier sweep kept, each with the stamp it was walked at and when.
 * @param now The time now, in milliseconds.
 * @param again How long a tally answers for a root, in milliseconds, whatever the stamp says.
 */
export const diskWalked: DiskWalked = (roots, kept, now, again) =>
  roots
    .filter(
      (root) =>
        !(
          root.run !== null &&
          root.atRest &&
          root.stamp !== null &&
          kept.some((k) => k.path === root.path && k.stamp === root.stamp && now - k.at < again)
        ),
    )
    .map((root) => root.path);
