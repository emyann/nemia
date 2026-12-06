/**
 * The Audit door: the one way a program records and reads the writes the api took. One entry for each request that wrote
 * (`AuditEventRecord`), kept by day at `/registry/auditevents/<YYYY-MM-DD>/<requestReceivedTimestamp>-<auditID>`, written by `create`
 * and never changed, and its old days swept by the tick (`auditSwept`, `audit.verb.ts`). An Effect service, `AuditDoor`, its default
 * rooted (`rootedDoor`); a test gives it `auditDoorMemory()` (`memory.store.ts`), the same code over a keyspace in memory. No record
 * predates the door, so there is nothing to import. The programs over it are `audit.verb.ts`'s.
 */
import fs from 'node:fs';
import path from 'node:path';
import { Context, Effect, Result, Schema } from 'effect';
import { AUDITEVENTS_PREFIX } from '../runs/run-keys.ts';
import { rootedDoor } from '../door/door.store.ts';
import { keyspaceAt, type Keyspace } from '../keyspace/keyspace.store.ts';
import type { Refusal } from '../refusal/refusal.ts';
import { AuditEventSchema, type AuditEventRecord } from './audit.model.ts';

/** The Audit door's shape. */
export type AuditDoorShape = { readonly events: AuditEvents };

/** The door's one group: the entries recorded. */
type AuditEvents = {
  readonly record: (event: AuditEventRecord) => Effect.Effect<void, Refusal>;
  readonly since: (day: string | null) => Effect.Effect<readonly AuditEventRecord[], Refusal>;
  readonly removeDaysBefore: (day: string) => Effect.Effect<number, Refusal>;
};

const ROOT = AUDITEVENTS_PREFIX;

/**
 * The file the entries are kept in, a keyspace of its own beside the store's (`db/audit.db`): a record of every write is itself written
 * on every write, and kept in the store's own file each would move the revision every object is served at.
 * @param home The store's root folder.
 */
const auditFile = (home: string) => path.join(home, 'db', 'audit.db');

/** The day a key is kept under, `YYYY-MM-DD`. */
const dayOf = (key: string) => key.slice(ROOT.length, ROOT.length + 10);

/** The entry a text holds, or null where it does not read as one. */
const readAs = (text: string) => {
  const read = Schema.decodeUnknownResult(AuditEventSchema)(text);
  return Result.isSuccess(read) ? read.success : null;
};

/**
 * The door over the keyspace `open` opens when a method runs; a read asks `held`, and answers none where it answers no keyspace.
 * @param open Opens the keyspace the entries are held in.
 * @param held The keyspace a read reads, or undefined where the store holds none yet.
 */
export function auditRecords(open: Effect.Effect<Keyspace, Refusal>, held: Effect.Effect<Keyspace | undefined, Refusal> = open) {
  const events = {
    record: (event) =>
      Effect.gen(function* () {
        const keyspace = yield* open;
        const key = `${ROOT}${event.requestReceivedTimestamp.slice(0, 10)}/${event.requestReceivedTimestamp}-${event.auditID}`;
        yield* keyspace
          .within((tx) => tx.write(key, { verb: 'create', expected: null, value: JSON.stringify(event) }))
          .pipe(Effect.catchTag('KeyRefused', () => Effect.void));
      }),
    since: (day) =>
      Effect.gen(function* () {
        const keyspace = yield* held;
        if (keyspace === undefined) return [];
        const days = [...new Set((yield* keyspace.keys(ROOT)).map(dayOf))].filter((d) => day === null || d >= day);
        const found = yield* Effect.forEach(days, (d) => keyspace.list(`${ROOT}${d}/`));
        return found.flatMap(({ records }) => records.flatMap((r) => readAs(r.value) ?? []));
      }),
    removeDaysBefore: (day) =>
      Effect.gen(function* () {
        const keyspace = yield* held;
        if (keyspace === undefined) return 0;
        const keys = (yield* keyspace.keys(ROOT)).filter((key) => dayOf(key) < day);
        if (keys.length === 0) return 0;
        yield* keyspace
          .within((tx) => Effect.forEach(keys, (key) => tx.write(key, { verb: 'delete', expected: null, value: '' }), { discard: true }))
          .pipe(Effect.catchTag('KeyRefused', () => Effect.void));
        return keys.length;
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
