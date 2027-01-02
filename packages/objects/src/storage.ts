/**
 * What a run and a factory hold on the disk, off the rows the store keeps (`Storage`): the files their steps left, the folders their work
 * left behind, and what a person handed them, each apart. And what a folder step left in its work folder when it signed off (`WorkLeft`),
 * with the one line that warns of it (`workLeftWords`). And what the whole store takes, each part with what becomes of it, off the last
 * sweep of the disk (`StoreStorage`). And what Nemia's work fills outside the store, off the last scan a person started (`StorageScan`).
 */
import { Schema } from 'effect';
import { Retention } from './retention.ts';
import { ALL_KINDS, DISK_PARTS, SCAN_KINDS, SCAN_PHASES, SCAN_UNSIZED, STORAGE_FATES, STORAGE_UNTIL } from './words-storage.ts';

/** Folders and what they hold: how many, their bytes, and how many have no size yet. */
const FoldersHeld = Schema.Struct({
  count: Schema.Finite.annotate({ description: 'How many folders there are.' }),
  size: Schema.Finite.annotate({
    description:
      'The bytes of those that were measured, summed: a transcript by the disk it takes, any other folder by the sizes of its files.',
  }),
  unmeasured: Schema.Finite.annotate({
    description: 'How many of them have no size yet, and are in no byte: a folder is measured once its run is at rest.',
  }),
});

const ofStorage = {
  products: Schema.Struct({
    count: Schema.Finite.annotate({ description: 'How many files there are.' }),
    size: Schema.Finite.annotate({ description: 'Their bytes, summed.' }),
  }).annotate({ description: 'The files steps left in their files folders, those kept.' }),
  byproducts: FoldersHeld.annotate({
    description:
      "The folders the work left behind: steps' work folders, worktrees and the dependencies installed in them, the run's cache and home, sessions' transcripts, and the checks' logs and closeouts.",
  }),
  uploads: FoldersHeld.annotate({ description: 'The folders of what a person handed the run as it started.' }),
};

/** What a run holds on the disk. The runtime's own files, its journals and its sessions' output, are in none of the sums. */
export const Storage = Schema.Struct(ofStorage).annotate({ identifier: 'Storage' });
export type Storage = typeof Storage.Type;

/** What the runs of a factory hold on the disk together, and those that hold the most. */
export const FactoryStorage = Schema.Struct({
  ...ofStorage,
  largest: Schema.Array(
    Schema.Struct({
      run: Schema.String.annotate({ description: 'The run, by its name.' }),
      size: Schema.Finite.annotate({ description: 'The bytes of its files and folders, summed.' }),
    }),
  ).annotate({ description: 'The runs that hold the most, the largest first, at most five.' }),
  retention: Retention,
}).annotate({ identifier: 'FactoryStorage' });
export type FactoryStorage = typeof FactoryStorage.Type;

/** The work folder of a folder run, once it was removed. */
export const WorkGone = Schema.Struct({
  at: Schema.String.annotate({ description: 'When it was removed, an ISO 8601 time.' }),
  bytes: Schema.Finite.annotate({ description: 'The bytes it held.' }),
}).annotate({ description: 'The work folder of a folder run, removed once its days were over; absent on any other.' });

/** What a folder step left in its work folder as it signed off: the files neither copied in by the run nor kept in its files folder. */
export const WorkLeft = Schema.Struct({
  files: Schema.Finite.annotate({ description: 'How many files.' }),
  size: Schema.Finite.annotate({ description: 'Their bytes, summed.' }),
  goesAt: Schema.optionalKey(
    Schema.String.annotate({ description: 'When the work folder goes, with them, an ISO 8601 time; absent where it has no date yet.' }),
  ),
}).annotate({ identifier: 'WorkLeft' });
export type WorkLeft = typeof WorkLeft.Type;

/** The days of one clock of a factory, null for never, absent where the clock has no say over the part. */
const ClockDays = (which: string) =>
  Schema.optionalKey(Schema.NullOr(Schema.Finite).annotate({ description: `The days ${which}, null where it never goes.` }));

/** One part of the store: what it holds, and what becomes of it. */
const StorageRow = Schema.Struct({
  part: Schema.Literals(DISK_PARTS).annotate({ description: 'The part of the store.' }),
  kind: Schema.Literals(ALL_KINDS).annotate({
    description:
      'What it is, inside the part. harness is what the folder of a factory’s harness holds beside the records of its sessions, and unknown a name of the store Nemia does not know. work is the folders a run worked in and its cache; the cache of a run on a repository goes sooner than its days, with its dependencies.',
  }),
  factory: Schema.optionalKey(Schema.String.annotate({ description: 'The factory it belongs to; absent where it belongs to none.' })),
  name: Schema.optionalKey(
    Schema.String.annotate({
      description:
        'The release, or the name Nemia does not know, from the store’s root; absent on any other part, and on what the names not listed hold together.',
    }),
  ),
  bytes: Schema.NullOr(Schema.Finite).annotate({
    description:
      'What it takes on the disk, in bytes, as the blocks the file system gives it. A file with two names in the store counts once; one that has a name outside the store too counts in no part. null where it did not read.',
  }),
  unread: Schema.Finite.annotate({ description: 'How many names in it did not read, and are in no byte.' }),
  fate: Schema.Literals(STORAGE_FATES).annotate({
    description:
      'What becomes of it: Kept, in use, where Nemia clears only what nothing needs any more, such as an upload no card names; Leaves, removed by Nemia by itself; Yours, removed by nothing unless a person does.',
  }),
  until: Schema.optionalKey(
    Schema.Literals(STORAGE_UNTIL).annotate({
      description:
        'What a part that leaves waits for: Days, those of its factory after its run’s last activity; Idle, its run at rest a while; Newer, a newer release installed; Unused, nothing running on it; Notice, the date said on the feed.',
    }),
  ),
  days: Schema.optionalKey(
    Schema.Struct({
      succeeded: ClockDays('kept after a run that succeeded'),
      failed: ClockDays('kept after a run that failed or was cancelled'),
      transcripts: ClockDays('a transcript is kept'),
    }).annotate({
      description:
        'The days its factory keeps it, by how its run ended. Where one is null and the other is not, a part of it stays for ever and the rest leaves. Absent where no day decides.',
    }),
  ),
  at: Schema.optionalKey(
    Schema.String.annotate({
      description: 'When its notice ends, as an ISO 8601 time; absent where it waits for no date, or none was said yet.',
    }),
  ),
  deletedWith: Schema.optionalKey(
    Schema.Literal('Run').annotate({
      description: 'Run where it stays until a person deletes the run it belongs to; absent on any other part.',
    }),
  ),
});
/** See `StorageRow`. */
export type StorageRow = typeof StorageRow.Type;

/** What the whole store takes on the disk, part by part, as the last sweep of the disk read it. */
export const StoreStorage = Schema.Struct({
  at: Schema.NullOr(Schema.String).annotate({
    description: 'When it was measured, as an ISO 8601 time; null where nothing was measured yet, and then every other figure is null too.',
  }),
  free: Schema.NullOr(Schema.Finite).annotate({ description: 'The bytes free on the file system that holds the store.' }),
  size: Schema.NullOr(Schema.Finite).annotate({ description: 'The size of that file system, in bytes.' }),
  bytes: Schema.NullOr(Schema.Finite).annotate({ description: 'What the store takes in all: the bytes of the parts that read, summed.' }),
  unread: Schema.NullOr(Schema.Finite).annotate({ description: 'How many names of the store did not read, and are in no byte.' }),
  parts: Schema.Array(StorageRow).annotate({
    description: 'Each part of the store, with what becomes of it. Empty before the first measure.',
  }),
  strays: Schema.NullOr(
    Schema.Struct({
      leave: Schema.Struct({
        count: Schema.Finite.annotate({ description: 'How many leave by themselves.' }),
        bytes: Schema.Finite.annotate({ description: 'The bytes of those measured, summed.' }),
        unmeasured: Schema.Finite.annotate({ description: 'How many of them have no size yet, and are in no byte.' }),
        at: Schema.optionalKey(
          Schema.String.annotate({ description: 'When the first of them goes, as an ISO 8601 time; absent with none.' }),
        ),
      }).annotate({ description: 'Those Nemia removes by itself, 7 days after the feed said them.' }),
      wait: Schema.Struct({
        count: Schema.Finite.annotate({ description: 'How many wait.' }),
        bytes: Schema.Finite.annotate({ description: 'The bytes of those measured, summed.' }),
        unmeasured: Schema.Finite.annotate({ description: 'How many of them have no size yet, and are in no byte.' }),
      }).annotate({ description: 'Those that stay until a person decides.' }),
    }),
  ).annotate({
    description:
      'The files and folders no run, card or proposal names, which the sweep found. Their bytes are in the parts already. null before the first measure.',
  }),
}).annotate({
  identifier: 'StoreStorage',
  description:
    'What the store takes on the disk, part by part, as the daemon last measured it. The records of sessions in the harness folder of the machine’s own user are outside the store and left out.',
});
/** See `StoreStorage`. */
export type StoreStorage = typeof StoreStorage.Type;

/** A folder outside the store, as a scan read it. */
const ScanFolder = Schema.Struct({
  kind: Schema.Literals(SCAN_KINDS).annotate({
    description:
      'What it is: Volume, a folder a factory mounts; Runtime, the store of the runtime where it is kept apart from Nemia’s; Client, the cache of the command line.',
  }),
  path: Schema.String.annotate({ description: 'The folder, its links followed where it is there.' }),
  mounts: Schema.Array(
    Schema.Struct({
      factory: Schema.String.annotate({ description: 'The factory that mounts it, by its name.' }),
      volume: Schema.String.annotate({ description: 'The volume, by its name in that factory.' }),
      readOnly: Schema.Boolean.annotate({ description: 'Whether its steps may only read it.' }),
    }),
  ).annotate({ description: 'Each volume it is mounted as, as it was when the scan ran. Empty where no factory mounts it.' }),
  bytes: Schema.NullOr(Schema.Finite).annotate({
    description:
      'What it takes on the disk, in bytes, as the blocks the file system gives it. A file with several names counts once in the whole scan, at the first met, and one that also has a name in the store is counted here alone. A folder inside it that was asked too is in its own row, and the store is in none. null where it has no size, as unsized says.',
  }),
  unsized: Schema.optionalKey(
    Schema.Literals(SCAN_UNSIZED).annotate({
      description:
        'Why it has no size: Home, it is your home folder or holds it, which is never walked; Harness, it is in a harness’s own folder, which is yours; Missing, it is not there; Unread, it did not read. Absent where it has one.',
    }),
  ),
  names: Schema.Finite.annotate({ description: 'How many files and folders were read in it.' }),
  unread: Schema.Finite.annotate({ description: 'How many names in it did not read, and are in no byte.' }),
  elsewhere: Schema.Finite.annotate({
    description:
      'How many folders inside it were not entered, and are in no byte: each is on another file system, or is a harness’s own folder nobody mounted.',
  }),
  fate: Schema.Literals(STORAGE_FATES).annotate({
    description:
      'What becomes of it. Nothing of Nemia removes a folder outside the store, so it is never Leaves: Yours, for you to decide, a volume every factory only reads and that is no git repository; Kept, any other.',
  }),
  judgedAt: Schema.optionalKey(
    Schema.Literal('Root').annotate({
      description:
        'Root where its fate is Yours though a git repository is further down in it: the fate was judged by what is directly in the folder. Absent on any other.',
    }),
  ),
});

/** What a scan that read all it was asked found. */
export const ScanResult = Schema.Struct({
  startedAt: Schema.String.annotate({ description: 'When the scan started, as an ISO 8601 time.' }),
  elapsedMs: Schema.Finite.annotate({ description: 'How long it took, in milliseconds.' }),
  names: Schema.Finite.annotate({ description: 'How many files and folders it read.' }),
  bytes: Schema.Finite.annotate({ description: 'The bytes of the folders that have a size, summed.' }),
  unread: Schema.Finite.annotate({ description: 'How many names did not read, and are in no byte.' }),
  factoriesUnread: Schema.Array(Schema.String).annotate({
    description: 'The factories whose record did not read, so whose volumes are not among the folders.',
  }),
  folders: Schema.Array(ScanFolder).annotate({
    description:
      'Each folder asked that is outside the store: the volumes of the factories, and the folders Nemia’s own tools keep that are there.',
  }),
}).annotate({ identifier: 'ScanResult', description: 'What the last scan that read all it was asked found.' });
/** See `ScanResult`. */
export type ScanResult = typeof ScanResult.Type;

/** Where the last scan of what Nemia fills outside the store stands, and what the last whole one found. */
export const StorageScan = Schema.Struct({
  phase: Schema.Literals(SCAN_PHASES).annotate({
    description:
      'Where the last scan stands: None, none was ever started; Running; Succeeded, it read all it was asked; Stopped, a person stopped it; Failed, it could not go on, or ended with the daemon.',
  }),
  startedAt: Schema.NullOr(Schema.String).annotate({ description: 'When it started, as an ISO 8601 time; null before any.' }),
  elapsedMs: Schema.NullOr(Schema.Finite).annotate({
    description: 'How long it has run, or ran, in milliseconds; null before any.',
  }),
  names: Schema.NullOr(Schema.Finite).annotate({
    description:
      'How many files and folders it has read, within a second or so. How many there are is not known ahead, so no share is said; the last result’s count is what to hold it to. null before any.',
  }),
  folders: Schema.NullOr(
    Schema.Struct({
      read: Schema.Finite.annotate({ description: 'How many of the folders it is done with.' }),
      total: Schema.Finite.annotate({ description: 'How many folders it was asked; 0 until it has found them.' }),
    }),
  ).annotate({ description: 'The folders it is asked, and how many are done; null before any.' }),
  message: Schema.optionalKey(Schema.String.annotate({ description: 'Why it failed, as a sentence; absent where it did not.' })),
  last: Schema.NullOr(ScanResult).annotate({
    description:
      'What the last scan that read all it was asked found, which a scan that runs, was stopped or failed leaves as it is; null before any.',
  }),
}).annotate({
  identifier: 'StorageScan',
  description:
    'The scan of what Nemia’s work fills outside the store: each factory’s volumes there, the runtime’s own store where it is apart, and the command line’s cache, on the daemon’s machine. A harness’s own folder, such as ~/.claude or ~/.codex, is yours, and is left out unless you mount it as a volume.',
});
/** See `StorageScan`. */
export type StorageScan = typeof StorageScan.Type;

/**
 * Bytes as a person reads them.
 * @param bytes How many.
 */
export const bytesWords = (bytes: number) => {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 ** 2) return `${(bytes / 1024).toFixed(1)} KB`;
  return bytes < 1024 ** 3 ? `${(bytes / 1024 ** 2).toFixed(1)} MB` : `${(bytes / 1024 ** 3).toFixed(2)} GB`;
};

/**
 * The line that warns of what a step left in its work folder.
 * @param goes The day the folder goes as its reader says it, or undefined where it has no date.
 */
export const workLeftWords = ({ files, size }: Pick<WorkLeft, 'files' | 'size'>, goes?: string) =>
  `${files} file${files === 1 ? '' : 's'} left in its work folder · ${bytesWords(size)}${goes === undefined ? '' : ` · goes ${goes}`}`;

/**
 * What folders come to as a person reads it: how many, their size, and how many have none yet.
 */
export const foldersWords = ({ count, size, unmeasured }: Storage['byproducts']) =>
  [`${count} folder${count === 1 ? '' : 's'}`, bytesWords(size), ...(unmeasured === 0 ? [] : [`${unmeasured} not measured`])].join(' · ');

/**
 * What files come to as a person reads it.
 */
export const filesWords = ({ count, size }: Storage['products']) => `${count} file${count === 1 ? '' : 's'} · ${bytesWords(size)}`;

/** What the sums leave out, said beside them. */
export const STORAGE_LEAVES_OUT = "The runtime's own files are left out.";
