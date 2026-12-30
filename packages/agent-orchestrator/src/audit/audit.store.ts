/**
 * The Audit door: the one way a program records and reads the writes the api took. One entry for each request that wrote
 * (`AuditEventRecord`), and one for each edit of a factory's files made outside Nemia (`ledger.store.ts`, which inserts it by
 * `entryInserted` with the ledger it is read from), a row of the `audit_events` table (its day, when it arrived, its id and its user as
 * columns, the entry itself as its `doc`), inserted once and never changed, and its old days deleted by the tick (`auditSwept`,
 * `audit.verb.ts`). Its rows are plain: no revision, no change log, and so no `tableWrite` (`src/keyspace/tables.store.ts`), which would
 * add a row to the log of `db/audit.db` for every request, a file nothing compacts and nothing watches. An Effect service, `AuditDoor`, its
 * default rooted (`rootedDoor`); a test gives it `auditDoorMemory()` (`memory.store.ts`), the same code over a keyspace in memory. No
 * record predates the door, so there is nothing to import. The programs over it are `audit.verb.ts`'s.
 */
import fs from 'node:fs';
import path from 'node:path';
import { Context, Effect, Result, Schema } from 'effect';
import { auditAt, isOutsideEdit } from 'objects';
import { rootedDoor } from '../door/door.store.ts';
import { keyspaceAt, type Keyspace, type KeyTxn } from '../keyspace/keyspace.store.ts';
import type { Refusal } from '../refusal/refusal.ts';
import { AuditEntrySchema, type AuditEntryRecord } from './audit.model.ts';

/** The Audit door's shape. */
export type AuditDoorShape = { readonly events: AuditEvents };

/** The door's one group: the entries recorded. */
type AuditEvents = {
  readonly record: (entry: AuditEntryRecord) => Effect.Effect<void, Refusal>;
  readonly since: (day: string | null, user: string | null) => Effect.Effect<readonly AuditEntryRecord[], Refusal>;
  readonly removeDaysBefore: (day: string) => Effect.Effect<number, Refusal>;
};

/**
 * The file the entries are kept in, a keyspace of its own beside the store's (`db/audit.db`): a record of every write is itself written
 * on every write, and kept in the store's own file each would move the revision every object is served at.
 * @param home The store's root folder.
 */
export const auditFile = (home: string) => path.join(home, 'db', 'audit.db');

/**
 * An entry inserted once in the transaction `tx`, dated when its request arrived or its edit was noticed; an edit made outside is no
 * user's.
 * @param tx The transaction the row is inserted in.
 * @param entry The entry.
 */
export const entryInserted = (tx: Pick<KeyTxn, 'rows'>, entry: AuditEntryRecord) =>
  tx.rows.run('INSERT OR IGNORE INTO audit_events (day, received_at, audit_id, username, doc) VALUES (?, ?, ?, ?, ?)', [
    auditAt(entry).slice(0, 10),
    auditAt(entry),
    entry.auditID,
    isOutsideEdit(entry) ? '' : entry.user.username,
    JSON.stringify(entry),
  ]);

/** The entry a text holds, or null where it does not read as one. */
const readAs = (text: string) => {
  const read = Schema.decodeUnknownResult(AuditEntrySchema)(text);
  return Result.isSuccess(read) ? read.success : null;
};

/**
 * The `WHERE` of a read of the entries, of the filters given alone, so each is searched by an index: a user's by theirs, and every user's
 * from a day by the primary key, whose `received_at` opens with the entry's day.
 */
const auditWhere = (day: string | null, user: string | null) => {
  if (user === null) return day === null ? { text: '', params: [] } : { text: 'WHERE received_at >= ?', params: [day] };
  return day === null ? { text: 'WHERE username = ?', params: [user] } : { text: 'WHERE username = ? AND day >= ?', params: [user, day] };
};

/**
 * The door over the keyspace `open` opens when a method runs; a read asks `held`, and answers none where it answers no keyspace.
 * @param open Opens the keyspace the entries are held in.
 * @param held The keyspace a read reads, or undefined where the store holds none yet.
 */
export function auditRecords(open: Effect.Effect<Keyspace, Refusal>, held: Effect.Effect<Keyspace | undefined, Refusal> = open) {
  const events = {
    record: (entry) =>
      Effect.gen(function* () {
        const keyspace = yield* open;
        yield* keyspace.within((tx) => entryInserted(tx, entry)).pipe(Effect.catchTag('KeyRefused', () => Effect.void));
      }),
    since: (day, user) =>
      Effect.gen(function* () {
        const keyspace = yield* held;
        if (keyspace === undefined) return [];
        const where = auditWhere(day, user);
        const rows = yield* keyspace.rows.all<{ readonly doc: string }>(
          `SELECT doc FROM audit_events ${where.text} ORDER BY received_at, audit_id`,
          where.params,
        );
        return rows.flatMap((row) => readAs(row.doc) ?? []);
      }),
    removeDaysBefore: (day) =>
      Effect.gen(function* () {
        const keyspace = yield* held;
        if (keyspace === undefined) return 0;
        return yield* keyspace
          .within((tx) =>
            Effect.gen(function* () {
              const [counted] = yield* tx.rows.all<{ readonly n: number }>('SELECT COUNT(*) AS n FROM audit_events WHERE day < ?', [day]);
              yield* tx.rows.run('DELETE FROM audit_events WHERE day < ?', [day]);
              return counted?.n ?? 0;
            }),
          )
          .pipe(Effect.catchTag('KeyRefused', () => Effect.succeed(0)));
      }),
  } satisfies AuditEvents;
  return { events } satisfies AuditDoorShape;
}

/** The Audit door, as the service a program yields: rooted, refused `Invalid` where the program was given no store root. */
export const AuditDoor = Context.Reference<AuditDoorShape>('agent-orchestrator/AuditDoor', {
  defaultValue: () =>
    rootedDoor((root) => {
      const file = auditFile(root);
      const open = keyspaceAt(file);
      const held = Effect.suspend(() => (fs.existsSync(file) ? open : Effect.succeed(undefined))) satisfies Effect.Effect<
        Keyspace | undefined,
        Refusal
      >;
      return auditRecords(open, held);
    }, 'Audit door'),
});
