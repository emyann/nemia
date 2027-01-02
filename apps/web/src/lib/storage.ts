/**
 * What the Storage page says of what the store holds (`StoreStorage`): its rows sorted into named blocks, each of one fate, the read's own;
 * the sums by fate; when a thing leaves, in words; round sizes; and how long finished runs are kept (`retentionLine`, proved by
 * `contracts/retention-line.contract.ts`). No fate is worked out here. Pure.
 */
import { type DiskKind, type StorageFate, STORAGE_FATES, type StorageRow } from 'objects';
import { dayWords } from 'ui/facts/instant';
import type { ClockDays, LineDays, RetentionLineOf } from '../../contracts/retention-line.contract.ts';

/** The block of what no run owns any more. */
const LEFT_BEHIND = 'Left behind';

/** The block each kind falls in, by the name it shows. A kind with no line does not compile. */
const BLOCK_OF: Readonly<Record<DiskKind, string>> = {
  checkout: 'Worktrees',
  dependencies: 'Worktrees',
  work: 'Work folders',
  pictures: 'Run files',
  handed: 'Run files',
  inputs: 'Run files',
  records: 'Run files',
  marks: 'Run files',
  'runs-other': 'Run files',
  frozen: 'Run files',
  'session-output': 'Engine',
  'check-output': 'Engine',
  'session-files': 'Engine',
  journals: 'Engine',
  bodies: 'Engine',
  'engine-other': 'Engine',
  checks: 'Engine',
  'harness-records': 'Sessions',
  'home-records': 'Sessions',
  harness: 'Harness files',
  clones: 'Clones',
  tools: 'Tools',
  release: 'Release',
  'old-release': 'Old release',
  imported: 'Imported records',
  uploads: 'Uploads',
  caches: 'Caches',
  database: 'Database',
  factories: 'Other',
  series: 'Other',
  other: 'Other',
  unknown: 'Unknown names',
};

/** What some blocks hold, in a few words; a block with no line is said by its name. */
const HOLDS: Readonly<Record<string, string>> = {
  Worktrees: 'Checkouts of runs',
  'Work folders': 'Where steps work',
  'Run files': 'With their run',
  Engine: 'Output and journals',
  Sessions: 'Transcripts',
  Clones: 'Repositories',
  Tools: 'Harnesses',
  Release: 'In use',
  'Imported records': 'From an upgrade',
  Uploads: 'What people gave',
  [LEFT_BEHIND]: 'No run owns it',
};

/** A named part of the store, of one fate. */
export type StorageBlock = {
  readonly id: string;
  readonly name: string;
  /** Whether its name is one a person gave, which keeps its own case. */
  readonly given?: boolean;
  /** What it holds, or which release it is; absent where its name says it. */
  readonly holds?: string;
  /** What else is to say of it, a line each. */
  readonly notes?: readonly string[];
  readonly fate: StorageFate;
  /** What it takes; null where nothing of it read. */
  readonly bytes: number | null;
  /** When it leaves, in words; absent on what does not. */
  readonly when?: string;
};

/** The block a row falls in: its name, and the release or the unknown name it is alone. */
const placeOf = (row: StorageRow) => {
  if (row.part !== 'other' && (row.until === 'Notice' || row.fate === 'Yours')) return { name: LEFT_BEHIND };
  const own = row.kind === 'old-release' || row.kind === 'unknown';
  return { name: BLOCK_OF[row.kind], ...(own && row.name !== undefined ? { item: row.name } : {}) };
};

/** A number of days. */
const inDays = (days: number) => `${days} day${days === 1 ? '' : 's'}`;

/** When what a run leaves goes, by how the run ended, null where it never does. */
const afterRun = (succeeded: number | null, failed: number | null) => {
  if (succeeded === null) return failed === null ? 'Never by its days' : `${inDays(failed)} after a run fails, else kept`;
  if (failed === null) return `${inDays(succeeded)} after a run succeeds, else kept`;
  return succeeded === failed
    ? `${inDays(succeeded)} after its run ends`
    : `${inDays(succeeded)} after a run succeeds, ${failed} after it fails`;
};

/** When rows that wait for days leave: the days where their factories keep the same, else that each has its own. */
const daysWhen = (said: readonly LineDays[]) => {
  const line = retentionLine(said);
  if (line.says !== 'Days') return 'By its factory’s days';
  const { succeeded, failed, transcripts } = line.days;
  return transcripts === undefined
    ? afterRun(succeeded ?? null, failed ?? null)
    : transcripts === null
      ? 'Never by its days'
      : `${inDays(transcripts)} after its run ends`;
};

/** The days a row says, with the clocks it does not. */
const lineDaysOf = ({ days }: StorageRow) =>
  ({ succeeded: days?.succeeded, failed: days?.failed, transcripts: days?.transcripts }) satisfies LineDays;

/**
 * When the rows of a block leave: by days where a row has them, else by what they wait for, the soonest date said.
 * @param rows The rows, each of which leaves.
 */
export const whenWords = (rows: readonly StorageRow[]) => {
  const waits = (until: StorageRow['until']) => rows.some((row) => row.until === until);
  if (waits('Days')) return daysWhen(rows.filter((row) => row.until === 'Days').map(lineDaysOf));
  if (waits('Notice')) {
    const [soonest] = rows.flatMap((row) => row.at ?? []).sort();
    return soonest === undefined ? 'After a week’s notice' : `From ${dayWords(soonest.slice(0, 10))}`;
  }
  if (waits('Newer')) return 'Once a newer one is installed';
  return waits('Unused') ? 'Once nothing runs on it' : 'After its run rests';
};

/** The bytes of the rows that read, null where none did. */
const bytesOf = (rows: readonly StorageRow[]) => {
  const read = rows.flatMap((row) => row.bytes ?? []);
  return read.length === 0 ? null : read.reduce((sum, bytes) => sum + bytes, 0);
};

/** One block, off its rows, which share their place and their fate. */
const blockOf = (id: string, rows: readonly [StorageRow, ...StorageRow[]]) => {
  const [first] = rows;
  const { name, item } = { item: undefined, ...placeOf(first) };
  const isUnknown = first.kind === 'unknown' && item !== undefined;
  const holds = isUnknown ? 'Not a name Nemia knows' : (item ?? HOLDS[name]);
  return {
    id,
    name: isUnknown ? item : name,
    ...(isUnknown ? { given: true } : {}),
    ...(holds === undefined ? {} : { holds }),
    fate: first.fate,
    bytes: bytesOf(rows),
    ...(first.fate === 'Leaves' ? { when: whenWords(rows) } : {}),
  } satisfies StorageBlock as StorageBlock;
};

/**
 * The store's blocks, the largest first: the rows of one name, one release or unknown name, and one fate together, so none mixes two fates.
 * @param parts The rows of the read.
 */
export const storageBlocks = (parts: readonly StorageRow[]) => {
  const held = new Map<string, [StorageRow, ...StorageRow[]]>();
  for (const row of parts) {
    const { name, item } = { item: undefined, ...placeOf(row) };
    const id = JSON.stringify([row.fate, name, item ?? null]);
    const rows = held.get(id);
    if (rows) rows.push(row);
    else held.set(id, [row]);
  }
  return [...held].map(([id, rows]) => blockOf(id, rows)).sort((a, b) => (b.bytes ?? -1) - (a.bytes ?? -1));
};

/**
 * What some blocks take together.
 * @param blocks The blocks; one that did not read adds nothing.
 */
export const bytesIn = (blocks: readonly StorageBlock[]) => blocks.reduce((sum, block) => sum + (block.bytes ?? 0), 0);

const UNITS = ['B', 'KB', 'MB', 'GB', 'TB'] as const;

/**
 * A size as the page says it, rounder than `bytesWords`: one decimal under 10, none from there up.
 * @param bytes How many bytes.
 */
export const roundSize = (bytes: number) => {
  let [value, unit] = [bytes, 0];
  const shown = () => (unit === 0 || value >= 9.95 ? Math.round(value) : Math.round(value * 10) / 10);
  while (shown() >= 1024 && unit < UNITS.length - 1) {
    value /= 1024;
    unit += 1;
  }
  return `${shown()} ${UNITS[unit]}`;
};

/** A block as the map draws it: what it weighs in kibibytes, and what is said of it beside its name. */
type MapBlock = {
  readonly id: string;
  readonly name: string;
  readonly given?: boolean;
  readonly line?: string;
  readonly more?: string;
  readonly notes?: readonly string[];
  readonly size: string;
  readonly weight: number;
  readonly fate: StorageFate;
};

/** The share of the map under which a block is too small to be read: a two-hundredth. */
const SMALL = 1 / 200;

/** A small part in the words of the block that sums it: its name and size, and, where it has notes, what it is and each of them. */
const partWords = ({ name, holds, notes, bytes }: StorageBlock) =>
  [`${name} ${roundSize(bytes ?? 0)}`, ...(notes === undefined ? [] : [holds, ...notes])].filter((part) => part !== undefined).join(', ');

/** The small parts of one fate as one block, its count beside its name; those kept, which no list of the page names, each in its words. */
const smallParts = (fate: StorageFate, blocks: readonly StorageBlock[]) => {
  const names = blocks.map(partWords).join(blocks.some(({ notes }) => notes !== undefined) ? ' · ' : ', ');
  const bytes = bytesIn(blocks);
  return {
    id: `small ${fate}`,
    name: 'Small parts',
    line: `${blocks.length} parts`,
    more: fate === 'Kept' ? names : 'Each is listed',
    size: roundSize(bytes),
    weight: Math.ceil(bytes / 1024),
    fate,
  } satisfies MapBlock;
};

/**
 * The blocks as the map draws them: those too small to be read summed by fate, so what is drawn adds up to what they hold. One
 * that did not read, or holds nothing, is not drawn.
 * @param blocks The blocks of one map: the store's, or those beside it.
 */
export const mapBlocks = (blocks: readonly StorageBlock[]) => {
  const drawn = blocks.filter((block) => (block.bytes ?? 0) > 0);
  const least = bytesIn(drawn) * SMALL;
  const small = drawn.filter((block) => (block.bytes ?? 0) < least);
  const summed = STORAGE_FATES.map((fate) => [fate, small.filter((block) => block.fate === fate)] as const).filter(
    ([, held]) => held.length > 1,
  );
  const inSum = new Set(summed.flatMap(([, held]) => held.map((block) => block.id)));
  return [
    ...drawn
      .filter((block) => !inSum.has(block.id))
      .map(({ id, name, given, holds, when, notes, bytes, fate }) => ({
        id,
        name,
        ...(given === undefined ? {} : { given }),
        ...(holds === undefined ? {} : { line: holds }),
        ...(when === undefined ? {} : { more: when }),
        ...(notes === undefined ? {} : { notes }),
        size: roundSize(bytes ?? 0),
        weight: Math.ceil((bytes ?? 0) / 1024),
        fate,
      })),
    ...summed.map(([fate, held]) => smallParts(fate, held)),
  ] satisfies MapBlock[] as MapBlock[];
};

/** Whether any clock is said. */
const isSaid = (days: LineDays) => days.succeeded !== undefined || days.failed !== undefined || days.transcripts !== undefined;

/** Whether two factories agree on a clock: one that says nothing of it agrees with any. */
const agree = (a: ClockDays, b: ClockDays) => a === undefined || b === undefined || a === b;

/** Whether two factories keep different days for the same thing. */
const disagree = (a: LineDays, b: LineDays) =>
  !agree(a.succeeded, b.succeeded) || !agree(a.failed, b.failed) || !agree(a.transcripts, b.transcripts);

/**
 * What the page says of how long finished runs are kept: the days where every factory that says them keeps the same, that they differ,
 * or nothing.
 * @param factories The days of each factory.
 */
export const retentionLine: RetentionLineOf = (factories) => {
  if (!factories.some(isSaid)) return { says: 'Nothing' };
  if (factories.some((one) => factories.some((other) => disagree(one, other)))) return { says: 'Differ' };
  return {
    says: 'Days',
    days: {
      succeeded: factories.find((one) => one.succeeded !== undefined)?.succeeded,
      failed: factories.find((one) => one.failed !== undefined)?.failed,
      transcripts: factories.find((one) => one.transcripts !== undefined)?.transcripts,
    },
  };
};

/** The days of one factory. */
export type FactoryDays = { readonly factory: string; readonly days: LineDays };

/**
 * The days of each factory the rows say any of, by its name.
 * @param parts The rows of the read.
 */
export const factoryDays = (parts: readonly StorageRow[]) => {
  const held = new Map<string, LineDays>();
  for (const row of parts) {
    if (row.factory === undefined || row.days === undefined) continue;
    const before = held.get(row.factory);
    const said = lineDaysOf(row);
    held.set(row.factory, {
      succeeded: said.succeeded === undefined ? before?.succeeded : said.succeeded,
      failed: said.failed === undefined ? before?.failed : said.failed,
      transcripts: said.transcripts === undefined ? before?.transcripts : said.transcripts,
    });
  }
  return [...held].map(([factory, days]) => ({ factory, days })).sort((a, b) => a.factory.localeCompare(b.factory)) satisfies FactoryDays[];
};

/** How long a run's folders are kept, and a failed one's where it differs. */
const runsKept = ({ succeeded, failed }: LineDays) => {
  const first = succeeded === undefined ? [] : [succeeded === null ? 'for good' : inDays(succeeded)];
  return [...first, ...(failed === succeeded || failed === undefined ? [] : [`${failed ?? 'for good'} if failed`])];
};

/**
 * Days in words: `3 days, 7 if failed, transcripts 30`.
 * @param days The days of the three clocks; one not said is left out.
 */
export const daysWords = (days: LineDays) =>
  [...runsKept(days), ...(days.transcripts === undefined ? [] : [`transcripts ${days.transcripts ?? 'for good'}`])].join(', ');
