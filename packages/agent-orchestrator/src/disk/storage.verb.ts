/**
 * What the whole store takes on the disk and what becomes of each part (`storageNow`), off the last reading a sweep left with a pass: no
 * folder is listed and nothing is walked. Each sweep's own rule says the fate: the retention of each factory, the rows of the strays, what
 * the sweep does next with `imported/`, and where each release stood when it was read (`storage-fate.ts`).
 */
import { Effect, Exit } from 'effect';
import type { DiskKind, StorageRow, StoreStorage } from 'objects';
import type { StorageFacts } from '../../contracts/storage-fate.contract.ts';
import { setting } from '../config/config.store.ts';
import { StoreRoot } from '../config/root.store.ts';
import { lastDiskReading } from '../meter/passes.store.ts';
import { RunDoor } from '../runs/runs.store.ts';
import { importedNext } from '../store-files/imported-folder.store.ts';
import { STRAY_KEPT } from '../store-files/index.ts';
import type { Stray } from '../store-files/strays.store.ts';
import { factoryRetention } from '../teardown/retention.verb.ts';
import { kindAt, type DiskEntry, type DiskItem } from './disk.ts';
import { goesWithRun, removerOf, storageFate, strayOf } from './storage-fate.ts';

/** What is said where no sweep kept a reading yet: nothing, and never zero. */
const UNMEASURED: StoreStorage = { at: null, free: null, size: null, bytes: null, unread: null, parts: [], strays: null };

const stamp = (ms: number) => new Date(ms).toISOString();

/** What some strays come to: how many, the bytes of those measured, and how many have no size. */
const sumOf = (held: readonly Stray[]) => ({
  count: held.length,
  bytes: held.reduce((sum, one) => sum + (one.size ?? 0), 0),
  unmeasured: held.filter((one) => one.size === null).length,
});

/** The strays as they are served: those that leave, with when the first goes, and those that wait on a person. */
const straysServed = (strays: readonly Stray[]) => {
  const [wait, leave] = [strays.filter((one) => one.waits), strays.filter((one) => !one.waits)];
  return {
    leave: {
      ...sumOf(leave),
      ...(leave.length === 0 ? {} : { at: stamp(Math.min(...leave.map((one) => one.foundMs)) + STRAY_KEPT) }),
    },
    wait: sumOf(wait),
  } satisfies StoreStorage['strays'];
};

/** What the sweeps answer, read once for a whole reading. */
type Answers = {
  /** The days of each factory, undefined for one whose days do not read, whose sweep then removes nothing. */
  readonly days: ReadonlyMap<string, Required<NonNullable<StorageRow['days']>> | undefined>;
  /** Whether the server keeps every folder of its runs (`WF_KEEP_WORKTREES`). */
  readonly off: boolean;
  readonly strays: readonly Stray[];
  readonly imported: Effect.Success<ReturnType<typeof importedNext>>;
};

/** An entry of a reading whose kind is said. */
type Entry = DiskEntry & { readonly kind: DiskKind };

/** The days that may hold for an entry, by clock: a transcript's, or those of a run that succeeded and of one that failed. */
const daysOf = (entry: Entry, { days, off }: Answers) => {
  const held = entry.factory === undefined || off || removerOf(entry) !== 'Days' ? undefined : days.get(entry.factory);
  if (held === undefined) return undefined;
  const { succeeded, failed, transcripts } = held;
  return (entry.kind === 'harness-records' ? { transcripts } : { succeeded, failed }) satisfies StorageRow['days'];
};

/** What the findings of the strays an entry may hold come to: one that waits is enough for all to wait, else the first to go says when. */
const foundOf = (entry: Entry, strays: readonly Stray[]) => {
  const held = strays.filter((one) => one.kind === strayOf(entry));
  return held.length === 0 ? null : { atMs: Math.min(...held.map((one) => one.foundMs)), waits: held.some((one) => one.waits) };
};

/** What the sweep that removes an entry answers of it, `item` the release it is. */
const factsOf = (entry: Entry, item: DiskItem | undefined, answers: Answers) => {
  const { off, strays, imported } = answers;
  const none: StorageFacts = { clock: 'None' };
  const clock = removerOf(entry);
  const asked: Readonly<Record<StorageFacts['clock'], () => StorageFacts>> = {
    None: () => none,
    Unknown: () => ({ clock: 'Unknown' }),
    Days: () => {
      const days = daysOf(entry, answers);
      return days === undefined ? none : { clock: 'Days', days: Object.values(days), off };
    },
    Idle: () => ({ clock: 'Idle', off }),
    Release: () => (item?.stands === undefined ? none : { clock: 'Release', stands: item.stands }),
    Imported: () => (imported === undefined ? none : { clock: 'Imported', ...imported }),
    Stray: () => ({ clock: 'Stray', found: foundOf(entry, strays) }),
  };
  return asked[clock]();
};

/** One row: what `held` holds, a whole entry or one name of it, with what becomes of it. */
const rowOf = (entry: Entry, held: Pick<DiskEntry, 'bytes' | 'unread'>, item: DiskItem | undefined, answers: Answers) => {
  const fate = storageFate(factsOf(entry, item, answers), STRAY_KEPT);
  const days = daysOf(entry, answers);
  return {
    part: entry.part,
    kind: entry.kind,
    ...(entry.factory === undefined ? {} : { factory: entry.factory }),
    ...(item === undefined ? {} : { name: item.name }),
    bytes: held.bytes ?? null,
    unread: held.unread,
    fate: fate.fate,
    ...(fate.fate === 'Leaves' ? { until: fate.until } : {}),
    ...(days === undefined ? {} : { days }),
    ...(fate.fate === 'Leaves' && fate.until === 'Notice' && fate.atMs !== null ? { at: stamp(fate.atMs) } : {}),
    ...(goesWithRun(entry) ? { deletedWith: 'Run' as const } : {}),
  } satisfies StorageRow as StorageRow;
};

/**
 * The rows of an entry: one, or one a name said apart and one for what the names not said hold together, whose bytes are none where nothing
 * of them read.
 */
const rowsOf = (entry: Entry, items: readonly DiskItem[], answers: Answers) => {
  const named = items.filter((item) => item.kind === entry.kind);
  if (named.length === 0) return [rowOf(entry, entry, undefined, answers)];
  const bytes = (entry.bytes ?? 0) - named.reduce((sum, item) => sum + (item.bytes ?? 0), 0);
  const rest = {
    ...(bytes > 0 ? { bytes } : {}),
    unread: entry.unread - named.reduce((sum, item) => sum + item.unread, 0),
  };
  const isLeft = bytes > 0 || rest.unread > 0;
  return [...named.map((item) => rowOf(entry, item, item, answers)), ...(isLeft ? [rowOf(entry, rest, undefined, answers)] : [])];
};

/** The days of `factory`, undefined where they do not read: its sweep removes nothing until they do. */
const daysRead = Effect.fnUntraced(function* (factory: string) {
  const exit = yield* Effect.exit(factoryRetention(factory));
  if (!Exit.isSuccess(exit)) return undefined;
  const { succeeded, failed, transcripts } = exit.value;
  return { succeeded: succeeded.days, failed: failed.days, transcripts: transcripts.days };
});

/**
 * What the store takes on the disk, part by part, and what becomes of each, off the last reading a pass kept: with no reading yet it says
 * so, and with no daemon it answers the last one. The records outside the store are left out, and so is `imported/` once it is gone.
 */
export const storageNow = Effect.fn('storageNow')(function* () {
  const home = yield* StoreRoot;
  const reading = yield* lastDiskReading(home);
  if (reading === undefined) return UNMEASURED;
  const { products } = yield* RunDoor;
  const factories = [...new Set(reading.entries.flatMap((entry) => entry.factory ?? []))];
  const answers: Answers = {
    days: new Map(yield* Effect.forEach(factories, (factory) => Effect.map(daysRead(factory), (days) => [factory, days] as const))),
    off: yield* setting('keepWorktrees'),
    strays: (yield* products.strays()) ?? [],
    imported: yield* importedNext(home),
  };
  const parts = reading.entries
    .map((entry) => ({ ...entry, kind: entry.kind ?? kindAt(entry.part) }))
    .filter((entry) => entry.kind !== 'home-records' && (entry.kind !== 'imported' || answers.imported !== undefined))
    .flatMap((entry) => rowsOf(entry, reading.items, answers));
  return {
    at: reading.at,
    free: reading.free,
    size: reading.size,
    bytes: parts.reduce((sum, row) => sum + (row.bytes ?? 0), 0),
    unread: parts.reduce((sum, row) => sum + row.unread, 0),
    parts,
    strays: straysServed(answers.strays),
  } satisfies StoreStorage;
});
