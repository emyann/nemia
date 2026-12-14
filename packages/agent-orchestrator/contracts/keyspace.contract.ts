/**
 * The keyspace's decisions (agent-orchestrator, src/keyspace/keyspace.ts): what the store of records — one SQLite file at
 * `<store>/db/state.db`, opened through Effect's SQL client (`@effect/sql-sqlite-node`, over `node:sqlite`), a table for each kind, each
 * row keyed by (`namespace`, `name`) and holding its revision (`revision`) and its life's first (`created_revision`), every write logged
 * in the change log (`changes`) — does with a write, with a watch's start, with a compaction, with a file as it is opened, and with the
 * space a file holds free. Each is asked by `src/keyspace/keyspace.store.ts` or `src/keyspace/tables.store.ts` inside the SQLite
 * transaction (`sql.withTransaction`, which begins `BEGIN IMMEDIATE`) that read what it is handed, so the check and the write are one step.
 *
 * The six guarantees as etcd and Kubernetes state them, and which law holds each here:
 *
 * 1. A revision on every write: one number that only grows, store-wide (`store_revision`'s head, `revisionIsNextOfStore`); a row's
 *    `resourceVersion` is its revision, written as decimal digits and passed back unmodified.
 * 2. Change only if still at that revision: a write naming a revision its row no longer holds is refused `stale`, the door's `Conflict`,
 *    the api's 409 (`staleRevisionRefused`); a write naming none overwrites, as in Kubernetes (`writtenExactlyWhenNothingRefuses`).
 * 3. Watch from a revision, within the history compaction keeps, at least the last 5 minutes of it: `watchStart` and `compactTo`.
 * 4. A transaction across several rows: each write of it decided in turn against the head the one before it left, in one SQLite
 *    transaction, rolled back whole on the first refusal. Its writes take consecutive revisions committed together, where etcd assigns a
 *    transaction one revision: the owner's choice. Held by the store's tests, not by a law.
 * 5. Small records that point to their files: a row over the ceiling is never written (`overCeilingNeverWritten`); what is larger is a
 *    File, its own row of `files`, which a row names (a proposal's columns, a card's `card_files`), as a run's row names the frozen
 *    records it froze (`run_frozen`). A pointer never dangles (`pointersHold`): a row that names a File not there is never written
 *    (`danglingNeverWritten`), and a row another live row names is never deleted (`referencedNeverDeleted`); SQL's foreign keys stand
 *    behind it.
 * 6. A write that was answered is on disk: the file in write-ahead-log mode with `synchronous=FULL`, held by the store's tests.
 *
 * The tables change over releases by Effect's Migrator (`SqliteMigrator.run`, its table `effect_sql_migrations`), which applies the
 * code's migrations the file has not recorded and, of a file a newer release wrote, applies none and carries on: `schemaDue` is what
 * refuses that file, and a file older than the code still upgrades, asked by the Migrator's loader inside the Migrator's own transaction.
 * The file gives back the space deleted rows left only when it is rebuilt (SQLite's `VACUUM`): `shrinkDue` says when.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** The row a table holds at a place, as a write reads it: its life's first revision, and its own. A place with no row is `null`. */
export type Held = { readonly createRevision: number; readonly modRevision: number };

/** What a write does to its row: makes it, changes it, or deletes it. */
export type WriteVerb = 'create' | 'update' | 'delete';

/**
 * A write of one row: its verb, the revision the writer read the row at (`expected`, null where it names none: an update or a delete
 * that overwrites, and every create), and the size of the row's `doc` in bytes (0 for a delete).
 */
export type KeyWrite = { readonly verb: WriteVerb; readonly expected: number | null; readonly size: number };

/**
 * Why a write is refused: its row is over the ceiling (`too-large`, the door's `Invalid`), its place holds a row already (`exists`, a
 * create: `Conflict`), its place holds none (`missing`, an update or a delete: `NotFound`), or its row is no longer at the revision it
 * names (`stale`: `Conflict`, the api's 409).
 */
export type WriteRefusal = 'too-large' | 'exists' | 'missing' | 'stale';

/**
 * What a write leaves, as the row and its line of the change log hold it: its revision, its row's life's first revision, and whether it
 * deletes the row.
 */
export type RowWritten = { readonly revision: number; readonly createRevision: number; readonly deleted: boolean };

/** A write's answer: what it writes, or why it is refused. */
export type WriteDecision = { readonly written: RowWritten } | { readonly refused: WriteRefusal };

/** The largest whole number a double holds exactly, `Number.MAX_SAFE_INTEGER`, written out: the verifier reads no global's constant. */
const MAX_SAFE = 9_007_199_254_740_991;

/** Whether `n` is a whole number from 0 that a double holds exactly, as a revision, a size and a ceiling are. */
const whole = (n: number) => Number.isSafeInteger(n) && n >= 0;

/** Whether `write` carries a row over `ceiling`: a create or an update, whose `doc` is larger. */
const overCeiling = (write: KeyWrite, ceiling: number) => write.verb !== 'delete' && write.size > ceiling;

/** Whether `write` names a revision other than the one the row `held` is at. */
const namesOther = (held: Held | null, write: KeyWrite) => held !== null && write.expected !== null && write.expected !== held.modRevision;

/**
 * Whether `held` is a row the store can hold at `head`: whole revisions, its life's first at or before its own, its own at or before
 * the head.
 */
const heldAt = (held: Held | null, head: number) =>
  held === null ||
  (whole(held.createRevision) && whole(held.modRevision) && held.createRevision <= held.modRevision && held.modRevision <= head);

const keyspaceWriteSpec = spec<(held: Held | null, write: KeyWrite, head: number, ceiling: number) => WriteDecision>({
  requires: ({ input: [held, write, head, ceiling] }) =>
    whole(head) &&
    head < MAX_SAFE &&
    whole(ceiling) &&
    whole(write.size) &&
    heldAt(held, head) &&
    (write.expected === null || whole(write.expected)) &&
    (write.verb !== 'create' || write.expected === null),
  ensures: {
    overCeilingNeverWritten: {
      description: 'A create or an update whose row is over the ceiling is refused too-large, whatever its place holds',
      condition: ({ input: [, write, , ceiling], output }) =>
        !overCeiling(write, ceiling) || ('refused' in output && output.refused === 'too-large'),
    },
    createOnHeldPlaceRefused: {
      description: 'A create at a place that holds a row, its row within the ceiling, is refused exists',
      condition: ({ input: [held, write, , ceiling], output }) =>
        write.verb !== 'create' || overCeiling(write, ceiling) || held === null || ('refused' in output && output.refused === 'exists'),
    },
    changeOfAbsentRowRefused: {
      description: 'An update or a delete at a place that holds no row, its row within the ceiling, is refused missing',
      condition: ({ input: [held, write, , ceiling], output }) =>
        write.verb === 'create' || overCeiling(write, ceiling) || held !== null || ('refused' in output && output.refused === 'missing'),
    },
    staleRevisionRefused: {
      description:
        'An update or a delete of a row that names a revision other than the one the row is at, its row within the ceiling, is refused stale',
      condition: ({ input: [held, write, , ceiling], output }) =>
        write.verb === 'create' ||
        overCeiling(write, ceiling) ||
        held === null ||
        !namesOther(held, write) ||
        ('refused' in output && output.refused === 'stale'),
    },
    writtenExactlyWhenNothingRefuses: {
      description:
        'A write is written exactly when its row is within the ceiling, and it creates a row at a place that holds none, or changes a row naming no revision or the one it is at',
      condition: ({ input: [held, write, , ceiling], output }) =>
        'written' in output ===
        (!overCeiling(write, ceiling) && (write.verb === 'create' ? held === null : held !== null && !namesOther(held, write))),
    },
    revisionIsNextOfStore: {
      description: "A write takes the store's next revision: one past the head, so a revision only grows, store-wide",
      condition: ({ input: [, , head], output }) => !('written' in output) || output.written.revision === head + 1,
    },
    createStartsItsLife: {
      description: "A create starts its row's life at its own revision; an update or a delete keeps the life's first revision the row held",
      condition: ({ input: [held, write], output }) =>
        !('written' in output) ||
        (write.verb === 'create'
          ? output.written.createRevision === output.written.revision
          : held !== null && output.written.createRevision === held.createRevision),
    },
    deletesExactlyOnDelete: {
      description: 'A write deletes its row exactly when it is a delete, which the change log says',
      condition: ({ input: [, write], output }) => !('written' in output) || output.written.deleted === (write.verb === 'delete'),
    },
  },
});

/** `keyspaceWrite`'s type, which `src/keyspace/keyspace.ts` takes and `src/keyspace/tables.store.ts` asks before each row it writes. */
export type KeyspaceWrite = Implementation<typeof keyspaceWriteSpec>;

/**
 * Why a write is refused for its pointers: its row names a File that is not there (`dangling`, the door's `NotFound`, naming the file
 * to upload again), or it deletes a row another live row names (`referenced`, the door's `Conflict`, naming that row).
 */
export type PointerRefusal = 'dangling' | 'referenced';

/**
 * What the pointers of a write are judged on, read in the write's transaction once `keyspaceWrite` has decided it: its verb, how many
 * of the Files its row names are not there (`dangling`, 0 for a delete, which names none), and how many live rows of other places name
 * its row (`referrers`).
 */
export type PointerCheck = { readonly verb: WriteVerb; readonly dangling: number; readonly referrers: number };

/** A write's pointers judged: they hold, or why the write is refused. */
export type PointerDecision = { readonly held: true } | { readonly refused: PointerRefusal };

const pointersHoldSpec = spec<(check: PointerCheck) => PointerDecision>({
  requires: ({ input: [check] }) => whole(check.dangling) && whole(check.referrers) && (check.verb !== 'delete' || check.dangling === 0),
  ensures: {
    danglingNeverWritten: {
      description: 'A create or an update whose row names a File that is not there is refused dangling',
      condition: ({ input: [check], output }) =>
        check.verb === 'delete' || check.dangling === 0 || ('refused' in output && output.refused === 'dangling'),
    },
    referencedNeverDeleted: {
      description: 'A delete of a row a live row of another place names is refused referenced',
      condition: ({ input: [check], output }) =>
        check.verb !== 'delete' || check.referrers === 0 || ('refused' in output && output.refused === 'referenced'),
    },
    heldExactlyWhenNothingDangles: {
      description:
        'A write holds exactly when it deletes a row no other live row names, or makes or changes a row every File of which is there',
      condition: ({ input: [check], output }) =>
        'held' in output === (check.verb === 'delete' ? check.referrers === 0 : check.dangling === 0),
    },
  },
});

/**
 * `pointersHold`'s type, which `src/keyspace/keyspace.ts` takes and `src/keyspace/tables.store.ts` asks for each write `keyspaceWrite`
 * decided, before its row is written, so the pointer and the row are judged in one step.
 */
export type PointersHold = Implementation<typeof pointersHoldSpec>;

/** Why a watch cannot start where it asks: its revision is compacted away (`gone`, the api's 410) or past the head (`ahead`). */
export type WatchRefusal = 'gone' | 'ahead';

/** A watch's start: the revision after which every change is replayed, or why it cannot start there. */
export type WatchStart = { readonly replayAfter: number } | { readonly refused: WatchRefusal };

const watchStartSpec = spec<(from: number, compacted: number, head: number) => WatchStart>({
  requires: ({ input: [from, compacted, head] }) => whole(from) && whole(compacted) && whole(head) && compacted <= head,
  ensures: {
    goneExactlyBelowCompacted: {
      description: 'A watch from a revision the store compacted away is refused gone, and no other is',
      condition: ({ input: [from, compacted], output }) => ('refused' in output && output.refused === 'gone') === from < compacted,
    },
    aheadExactlyPastHead: {
      description: 'A watch from a revision past the head is refused ahead, and no other is',
      condition: ({ input: [from, , head], output }) => ('refused' in output && output.refused === 'ahead') === from > head,
    },
    replaysEverythingAfter: {
      description: 'A watch that starts replays every change after the revision it asked from, none before it and none skipped',
      condition: ({ input: [from], output }) => !('replayAfter' in output) || output.replayAfter === from,
    },
  },
});

/**
 * `watchStart`'s type, which `src/keyspace/keyspace.ts` takes and a kind's replay (`Keyspace.sinceKind`) asks, in the transaction that
 * read the head and the compacted revision, before it reads the change log.
 */
export type WatchStartOf = Implementation<typeof watchStartSpec>;

/** The head a sweep saw, as far as the store has it: never past the head, since a revision is never given back. */
const seenAt = (seen: number, head: number) => Math.min(seen, head);

const compactToSpec = spec<(head: number, compacted: number, seen: number) => number>({
  requires: ({ input: [head, compacted, seen] }) => whole(head) && whole(compacted) && whole(seen) && compacted <= head,
  ensures: {
    neverBack: {
      description: 'A compaction never moves the compacted revision back: a watch refused gone stays refused',
      condition: ({ input: [, compacted], output }) => output >= compacted,
    },
    keepsTheWindow: {
      description:
        'A compaction keeps every revision written after the head the last sweep of at least the window ago saw, so a watch can resume from any revision of the window',
      condition: ({ input: [head, compacted, seen], output }) => output <= Math.max(compacted, seenAt(seen, head)),
    },
    reachesWhatTheWindowLeft: {
      description: 'A compaction reaches every revision at or before the head the last sweep of at least the window ago saw',
      condition: ({ input: [head, , seen], output }) => output >= seenAt(seen, head),
    },
  },
});

/**
 * `compactTo`'s type, which `src/keyspace/keyspace.ts` takes: the revision a compaction deletes the change log up to, given the head
 * the latest sweep of at least the window ago saw (`seen`, 0 where none did), as Kubernetes compacts every 5 minutes to the revision of
 * the sweep before. The sweeps' heads and times are kept in the keyspace's file (`sweeps`), so a restart carries nothing.
 */
export type CompactTo = Implementation<typeof compactToSpec>;

/**
 * What opening the file asks of its tables: the migrations of the code to apply, those whose id is after the highest the file has
 * recorded (`effect_sql_migrations`, 0 for a new file) up to the code's highest, which the Migrator then runs in its transaction; or a
 * refusal, where the file has recorded a migration the code does not know, written by a newer release (`newer`: the door's `Invalid`,
 * naming `nemia upgrade`), or stops below the oldest the code can upgrade from (`older`, the `floor`: the door's `Invalid`, naming the
 * release to open it with first), which the loader raises as the Migrator's `MigrationError` so the transaction leaves the file as it is.
 */
export type SchemaDue = { readonly from: number; readonly to: number } | { readonly refused: 'newer' | 'older' };

const schemaDueSpec = spec<(file: number, code: number, floor: number) => SchemaDue>({
  requires: ({ input: [file, code, floor] }) => whole(file) && whole(code) && whole(floor) && floor >= 1 && floor <= code,
  ensures: {
    newerFileRefused: {
      description: 'A file whose schema is newer than the code knows is refused newer, and no other is',
      condition: ({ input: [file, code], output }) => ('refused' in output && output.refused === 'newer') === file > code,
    },
    olderFileRefused: {
      description:
        'A file whose schema stops below the oldest the code upgrades from is refused older, and no other is: a new file is no such file',
      condition: ({ input: [file, , floor], output }) => ('refused' in output && output.refused === 'older') === (file > 0 && file < floor),
    },
    appliesWhatTheFileLacks: {
      description:
        "Opening a file it does not refuse applies every migration after the file's highest, up to the code's, and none it holds already",
      condition: ({ input: [file, code], output }) => 'refused' in output || (output.from === file && output.to === code),
    },
  },
});

/** `schemaDue`'s type, which `src/keyspace/keyspace.ts` takes and the Migrator's loader in `src/keyspace/keyspace.store.ts` asks. */
export type SchemaDueOf = Implementation<typeof schemaDueSpec>;

/**
 * The space of the keyspace's file as SQLite says it, in bytes: the whole file (`page_count` times `page_size`) and what its free
 * pages hold (`freelist_count` times `page_size`), which deleted rows and dropped tables leave and only a rebuild gives back.
 */
export type FileSpace = { readonly size: number; readonly free: number };

/**
 * The largest file the rebuild's rule is asked of, in bytes: a petabyte, far past any SQLite file a store holds. Under it four times
 * the free space is still a whole number a double holds exactly, so the laws that compare a quarter of the file are proved, not bounded.
 */
const LARGEST_FILE = 1_000_000_000_000_000;

const shrinkDueSpec = spec<(file: FileSpace, floor: number) => boolean>({
  requires: ({ input: [file, floor] }) =>
    whole(file.size) && file.size <= LARGEST_FILE && whole(file.free) && file.free <= file.size && whole(floor) && floor >= 1,
  ensures: {
    notBelowTheFloor: {
      description: 'The file is not rebuilt for less free space than the floor: a rebuild costs more than it gives back',
      condition: ({ input: [file, floor], output }) => file.free >= floor || output === false,
    },
    notWhileMostlyUsed: {
      description: 'The file is not rebuilt while less than a quarter of it is free',
      condition: ({ input: [file], output }) => file.free * 4 >= file.size || output === false,
    },
    dueOnceAQuarterIsFree: {
      description: 'The file is rebuilt once a quarter of it or more is free and the free space reaches the floor',
      condition: ({ input: [file, floor], output }) => !(file.free >= floor && file.free * 4 >= file.size) || output === true,
    },
  },
});

/**
 * `shrinkDue`'s type, which `src/keyspace/keyspace.ts` takes and the daemon's compaction (`src/keyspace/compact.verb.ts`) asks on each
 * sweep, from the file's space as SQLite says it now: a file is rebuilt when what it holds free says so, whatever freed it, so a restart
 * or a rebuild SQLite refused is asked again on the next sweep, and a rebuilt file, its free space given back, is not rebuilt again.
 */
export type ShrinkDue = Implementation<typeof shrinkDueSpec>;
