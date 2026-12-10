/**
 * The Ungranted door: the one way a program records and reads the calls the api answered that no role granted. One row of
 * `ungranted_calls` per distinct call of a caller (`UngrantedRecord` as its `doc`), kept where its caller's run goes with it or its day
 * sweeps it: a run's call once per run (`run` and `digest` unique), any other once per day (`day` and `digest` unique). A call recorded
 * already writes nothing. Its rows are plain, as the audit's are: no revision and no change log, since nothing watches them. An Effect
 * service, `UngrantedDoor`, its default rooted (`rootedDoor`); a test gives it `ungrantedDoorMemory()` (`memory.store.ts`), the same code
 * over a keyspace in memory. The programs over it are `ungranted.verb.ts`'s.
 */
import { Context, Effect, Result, Schema } from 'effect';
import { rootedDoor } from '../door/door.store.ts';
import type { Keyspace } from '../keyspace/keyspace.store.ts';
import type { Refusal } from '../refusal/refusal.ts';
import { rootedKeyspace } from './role.store.ts';
import { UngrantedRecordSchema, type UngrantedRecord } from './ungranted.model.ts';

/** The Ungranted door's shape. */
export type UngrantedDoorShape = { readonly calls: UngrantedCalls };

/** The door's one group: the calls recorded. */
type UngrantedCalls = {
  readonly record: (record: UngrantedRecord, digest: string) => Effect.Effect<boolean, Refusal>;
  readonly list: (factory?: string) => Effect.Effect<readonly UngrantedRecord[], Refusal>;
  readonly forgetRun: (run: string) => Effect.Effect<number, Refusal>;
  readonly removeDaysBefore: (day: string) => Effect.Effect<number, Refusal>;
};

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
  const removed = (where: string, params: readonly string[]) =>
    Effect.gen(function* () {
      const keyspace = yield* held;
      if (keyspace === undefined) return 0;
      return yield* keyspace
        .within((tx) =>
          Effect.gen(function* () {
            const [counted] = yield* tx.rows.all<{ readonly n: number }>(
              `SELECT COUNT(*) AS n FROM ungranted_calls WHERE ${where}`,
              params,
            );
            yield* tx.rows.run(`DELETE FROM ungranted_calls WHERE ${where}`, params);
            return counted?.n ?? 0;
          }),
        )
        .pipe(Effect.catchTag('KeyRefused', () => Effect.succeed(0)));
    });
  const calls = {
    record: (record, digest) =>
      Effect.gen(function* () {
        const keyspace = yield* open;
        const day = record.at.slice(0, 10);
        return yield* keyspace
          .within((tx) =>
            Effect.gen(function* () {
              const there = yield* tx.rows.all(
                record.run === null
                  ? 'SELECT 1 AS one FROM ungranted_calls WHERE run IS NULL AND day = ? AND digest = ?'
                  : 'SELECT 1 AS one FROM ungranted_calls WHERE run = ? AND digest = ?',
                record.run === null ? [day, digest] : [record.run, digest],
              );
              if (there.length > 0) return false;
              yield* tx.rows.run('INSERT INTO ungranted_calls (digest, run, day, at, request_factory, doc) VALUES (?, ?, ?, ?, ?, ?)', [
                digest,
                record.run,
                day,
                record.at,
                record.request.factory,
                JSON.stringify(record),
              ]);
              return true;
            }),
          )
          .pipe(Effect.catchTag('KeyRefused', () => Effect.succeed(false)));
      }),
    list: (factory) =>
      Effect.gen(function* () {
        const keyspace = yield* held;
        if (keyspace === undefined) return [];
        const rows = yield* keyspace.rows.all<{ readonly doc: string }>(
          factory === undefined
            ? 'SELECT doc FROM ungranted_calls ORDER BY at, digest'
            : 'SELECT doc FROM ungranted_calls WHERE request_factory = ? ORDER BY at, digest',
          factory === undefined ? [] : [factory],
        );
        return rows.flatMap((row) => readAs(row.doc) ?? []);
      }),
    forgetRun: (run) => removed('run = ?', [run]),
    removeDaysBefore: (day) => removed('run IS NULL AND day < ?', [day]),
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
