/**
 * The migration `0040_last_pass` of the keyspace (`schema.store.ts`): what the last pass cost and the ceilings it ran with are rows. It
 * makes their tables and, for the store being opened, makes rows once of what an earlier release kept in `tick-stats.json` and
 * `tick.json`. `src/meter/passes.store.ts` then writes and reads the cost, and `src/daemon/ceilings.store.ts` the ceilings.
 *
 * A file that reads is moved under `imported/state/`; one that does not stays where it is, and the feed says it (`state-files.store.ts`).
 */
import { Effect, Option, Schema } from 'effect';
import { SqlClient } from 'effect/sql';
import { PassCostSchema } from '../meter/passes.model.ts';
import { StoreOpened } from './headers-moved.store.ts';
import { filesTaken, importEnded, NONE_TAKEN, type Take } from './state-files.store.ts';

const jsonIn = Schema.decodeUnknownOption(Schema.fromJsonString(Schema.Unknown));
const isPassCost = Schema.is(PassCostSchema);
const ceilingsIn = Schema.decodeUnknownOption(Schema.fromJsonString(Schema.Struct({ sessions: Schema.Finite, runs: Schema.Natural })));

const costTaken: Take = (sql, text) => {
  const cost = Option.getOrUndefined(jsonIn(text));
  return isPassCost(cost)
    ? { rows: sql`INSERT INTO pass_cost (id, doc) VALUES (1, ${JSON.stringify(cost)})`, left: undefined }
    : NONE_TAKEN;
};

const ceilingsTaken: Take = (sql, text) =>
  Option.match(ceilingsIn(text), {
    onNone: () => NONE_TAKEN,
    onSome: ({ sessions, runs }) => ({
      rows: sql`INSERT INTO pass_ceilings (id, sessions, runs) VALUES (1, ${sessions}, ${runs})`,
      left: undefined,
    }),
  });

/** The old files, each from the store's root, with what takes it. */
const FILES: readonly (readonly [string, Take])[] = [
  ['tick-stats.json', costTaken],
  ['tick.json', ceilingsTaken],
];

/**
 * The tables of the last pass, neither a kind, so a write of one moves no revision, and each of one row: what it cost (`pass_cost`) and the
 * ceilings it ran with (`pass_ceilings`). Then the files of an earlier release, made rows.
 */
export const lastPass = Effect.gen(function* () {
  const sql = yield* SqlClient.SqlClient;
  yield* sql`CREATE TABLE pass_cost
(
	id INTEGER PRIMARY KEY CHECK (id = 1),
	doc TEXT NOT NULL
)`;
  yield* sql`CREATE TABLE pass_ceilings
(
	id INTEGER PRIMARY KEY CHECK (id = 1),
	sessions INTEGER NOT NULL,
	runs INTEGER NOT NULL
)`;
  const home = yield* StoreOpened;
  if (home !== undefined) yield* importEnded(home, yield* filesTaken(home, FILES));
});
