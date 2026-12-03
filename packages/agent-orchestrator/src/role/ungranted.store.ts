/**
 * The Ungranted door: the one way a program records and reads the calls the api answered that no role granted. One record per distinct
 * call of a caller (`UngrantedRecord`), kept where its caller's run goes with it or its day sweeps it: a run's at
 * `/registry/ungranted/runs/<run>/<digest>`, any other at `/registry/ungranted/days/<YYYY-MM-DD>/<digest>`. A record is written by
 * `create`, so a key that exists means the call was recorded already and writes nothing. An Effect service, `UngrantedDoor`, its default
 * rooted (`rootedDoor`); a test gives it `ungrantedDoorMemory()` (`memory.store.ts`), the same code over a keyspace in memory. No record
 * predates the door, so there is nothing to import.
 */
import { Context, Effect, Result, Schema } from 'effect';
import { RESOURCE_VERBS } from 'objects';
import { rootedDoor } from '../door/door.store.ts';
import type { Keyspace } from '../keyspace/keyspace.store.ts';
import type { Refusal } from '../refusal/refusal.ts';
import { rootedKeyspace } from './role.store.ts';

/** What a call is, as it is recorded: the subject that made it, where it ran, and the request the api answered. */
export const UngrantedRecordSchema = Schema.Struct({
  subject: Schema.Struct({ holds: Schema.Literals(['agent', 'step', 'program']), name: Schema.String }),
  factory: Schema.NullOr(Schema.String),
  run: Schema.NullOr(Schema.String),
  workflow: Schema.NullOr(Schema.String),
  step: Schema.NullOr(Schema.String),
  request: Schema.Struct({
    verb: Schema.Literals(RESOURCE_VERBS),
    resource: Schema.String,
    subresource: Schema.NullOr(Schema.String),
    name: Schema.NullOr(Schema.String),
    factory: Schema.NullOr(Schema.String),
    command: Schema.NullOr(Schema.String),
  }),
  at: Schema.String,
});

/** One call no role granted, as the door keeps it. */
export type UngrantedRecord = typeof UngrantedRecordSchema.Type;

/** A record with the key it is kept under. */
export type UngrantedKept = { readonly key: string; readonly record: UngrantedRecord };

/** The Ungranted door's shape. */
export type UngrantedDoorShape = { readonly calls: UngrantedCalls };

/** The door's one group: the calls recorded. */
type UngrantedCalls = {
  readonly record: (record: UngrantedRecord, digest: string) => Effect.Effect<boolean, Refusal>;
  readonly list: () => Effect.Effect<readonly UngrantedKept[], Refusal>;
  readonly forgetRun: (run: string) => Effect.Effect<number, Refusal>;
  readonly removeDaysBefore: (day: string) => Effect.Effect<number, Refusal>;
};

const ROOT = '/registry/ungranted/';
const RUNS = `${ROOT}runs/`;
const DAYS = `${ROOT}days/`;

/** The key a record is kept under: its run's folder, or its day's. */
const keyOf = (record: UngrantedRecord, digest: string) =>
  record.run !== null ? `${RUNS}${record.run}/${digest}` : `${DAYS}${record.at.slice(0, 10)}/${digest}`;

/** The record a text holds, or null where it does not read as one. */
const readAs = (text: string) => {
  const read = Schema.decodeUnknownResult(Schema.fromJsonString(UngrantedRecordSchema))(text);
  return Result.isSuccess(read) ? read.success : null;
};

/**
 * The door over the keyspace `open` opens when a method runs; a read asks `held`, and answers none where it answers no keyspace.
 * @param open Opens the keyspace the records are held in.
 * @param held The keyspace a read reads, or undefined where the store holds none yet.
 */
export function ungrantedRecords(open: Effect.Effect<Keyspace, Refusal>, held: Effect.Effect<Keyspace | undefined, Refusal> = open) {
  const removed = (prefix: string, keep: (key: string) => boolean) =>
    Effect.gen(function* () {
      const keyspace = yield* held;
      if (keyspace === undefined) return 0;
      const keys = (yield* keyspace.keys(prefix)).filter((key) => !keep(key));
      if (keys.length === 0) return 0;
      yield* keyspace.within((tx) => Effect.forEach(keys, (key) => tx.write(key, { verb: 'delete', expected: null, value: '' }), { discard: true })).pipe(
        Effect.catchTag('KeyRefused', () => Effect.void),
      );
      return keys.length;
    });
  const calls = {
    record: (record, digest) =>
      Effect.gen(function* () {
        const keyspace = yield* open;
        const key = keyOf(record, digest);
        return yield* keyspace
          .within((tx) =>
            Effect.flatMap(tx.get(key), (there) =>
              there !== undefined
                ? Effect.succeed(false)
                : Effect.as(tx.write(key, { verb: 'create', expected: null, value: JSON.stringify(record) }), true),
            ),
          )
          .pipe(Effect.catchTag('KeyRefused', () => Effect.succeed(false)));
      }),
    list: () =>
      Effect.gen(function* () {
        const keyspace = yield* held;
        if (keyspace === undefined) return [];
        const { records } = yield* keyspace.list(ROOT);
        return records.flatMap((r) => {
          const record = readAs(r.value);
          return record === null ? [] : [{ key: r.key, record }];
        });
      }),
    forgetRun: (run) => removed(`${RUNS}${run}/`, () => false),
    removeDaysBefore: (day) => removed(DAYS, (key) => key.slice(DAYS.length, DAYS.length + 10) >= day),
  } satisfies UngrantedCalls;
  return { calls } satisfies UngrantedDoorShape;
}

/** The Ungranted door, as the service a program yields: rooted, refused `Invalid` where the program was given no store root. */
export const UngrantedDoor = Context.Reference<UngrantedDoorShape>('agent-orchestrator/UngrantedDoor', {
  defaultValue: () =>
    rootedDoor((root) => {
      const { open, held } = rootedKeyspace(root);
      return ungrantedRecords(open, held);
    }, 'Ungranted door'),
});
