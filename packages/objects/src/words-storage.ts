/**
 * The closed words of what the store takes on the disk: its parts, the kinds inside each, and what becomes of one. A file of its own beside
 * `words.ts`, which holds the rest.
 */
/**
 * The parts a reading of the store's disk is said by: the runs' worktrees, their records and files, the content they froze and share
 * (`frozen`), the folder handed to the runtime (`engine`), `sessions`, what the harnesses keep of a factory's sessions and for it, the
 * checks' output, the series, and `other` for every other name of the store's root and the root itself.
 */
export const DISK_PARTS = ['worktrees', 'runs', 'frozen', 'engine', 'sessions', 'checks', 'series', 'other'] as const;

/** One of `DISK_PARTS`. */
export type DiskPart = (typeof DISK_PARTS)[number];

/**
 * The kinds of each part, each kind inside one part, so a part's kinds add up to the part:
 *
 * - `worktrees`: a run's `checkout`, and its `dependencies`, everything under a name `node_modules`;
 * - `runs`: a step's handed files, `pictures` by their image type and the rest `handed`; the `inputs` frozen for a run;
 *   its `records`; a person's words and `marks` beside them (`<id>.asks`, `.pruned`, `.cancelled`); `work`, the folders its steps worked in
 *   and its cache, which a run on a repository loses sooner, with its dependencies; and `runs-other`, any other name;
 * - `frozen`: the content runs share, one kind (`frozen`), which no run owns;
 * - `engine`, as the runtime says what each file is: a session's output (`session-output`) and a check's (`check-output`), the rest
 *   a session keeps (`session-files`), the `journals`, the `bodies`, and `engine-other`, what no task names;
 * - `sessions`: the harnesses' own records of the sessions in the store (`harness-records`), the rest of what a factory's harness folder
 *   holds (`harness`), and the records in the harness folder of the machine's user, outside the store (`home-records`);
 * - `checks` and `series`: one kind each, of the part's name;
 * - `other`: the `clones` of repositories and the repositories made in the store, the `tools` Nemia installed, the `release` in use and
 *   each other installed one (`old-release`), the old files earlier releases moved aside (`imported`), what a person uploaded (`uploads`),
 *   the `caches`, the `database`, the factories' own files (`factories`), the names Nemia does not know (`unknown`), and `other`, the rest
 *   it knows.
 */
export const DISK_KINDS = {
  worktrees: ['checkout', 'dependencies'],
  runs: ['pictures', 'handed', 'inputs', 'records', 'marks', 'work', 'runs-other'],
  frozen: ['frozen'],
  engine: ['session-output', 'check-output', 'session-files', 'journals', 'bodies', 'engine-other'],
  sessions: ['harness-records', 'harness', 'home-records'],
  checks: ['checks'],
  series: ['series'],
  other: ['clones', 'tools', 'release', 'old-release', 'imported', 'uploads', 'caches', 'database', 'factories', 'unknown', 'other'],
} as const satisfies Record<DiskPart, readonly string[]>;

/** A kind of `DISK_KINDS`. */
export type DiskKind = (typeof DISK_KINDS)[DiskPart][number];

/** Every kind, in the parts' order. */
export const ALL_KINDS: readonly DiskKind[] = DISK_PARTS.flatMap((part) => DISK_KINDS[part]);

/**
 * What becomes of a part of the store: Nemia uses it, and clears from it only what nothing needs any more (`Kept`), Nemia
 * removes it by itself (`Leaves`), or nothing does unless a person decides (`Yours`).
 */
export const STORAGE_FATES = ['Kept', 'Leaves', 'Yours'] as const;

/** @public One of `STORAGE_FATES`, which the glossary's row names. */
export type StorageFate = (typeof STORAGE_FATES)[number];

/**
 * What a part that leaves waits for: the days of its factory after its run's last activity (`Days`), its run at rest a while (`Idle`), a
 * newer release installed (`Newer`), nothing running on it any more (`Unused`), or the end of its notice (`Notice`).
 */
export const STORAGE_UNTIL = ['Days', 'Idle', 'Newer', 'Unused', 'Notice'] as const;

/** @public One of `STORAGE_UNTIL`, which the glossary's row names. */
export type StorageUntil = (typeof STORAGE_UNTIL)[number];

/**
 * Where the last scan of what Nemia fills outside the store stands: none was ever started (`None`), it runs (`Running`), it read all it
 * was asked (`Succeeded`), a person stopped it (`Stopped`), or it could not go on (`Failed`).
 */
export const SCAN_PHASES = ['None', 'Running', 'Succeeded', 'Stopped', 'Failed'] as const;

/** One of `SCAN_PHASES`. */
export type ScanPhaseWord = (typeof SCAN_PHASES)[number];

/**
 * What a folder a scan is asked is: a factory's `Volume`, the store of the `Runtime` where it is apart from Nemia's, or the cache of the
 * command line (`Client`).
 */
export const SCAN_KINDS = ['Volume', 'Runtime', 'Client'] as const;

/** One of `SCAN_KINDS`. */
export type ScanKind = (typeof SCAN_KINDS)[number];

/**
 * Why a folder a scan is asked has no size: it is the person's home or holds it (`Home`), it is in a harness's own folder, which is the
 * person's (`Harness`), it is not there (`Missing`), or it did not read (`Unread`).
 */
export const SCAN_UNSIZED = ['Home', 'Harness', 'Missing', 'Unread'] as const;

/** One of `SCAN_UNSIZED`. */
export type ScanUnsized = (typeof SCAN_UNSIZED)[number];
