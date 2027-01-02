/**
 * The recent passes of the tick, a row of `passes` in the store's database for each: the tick's alone to write (`recordRecentPass`), at
 * most `RECENT_KEPT` of them and, older than those, the last that holds a reading of the disk; read by `nemia daemon --include passes` and
 * the api (`recentPasses`), and for that reading (`lastDiskReading`). Kept so that a restarted daemon and the command line read what the
 * daemon's passes cost and what the store takes; nothing reads them to decide, and a write moves no revision.
 *
 * Beside them, in the one row of `pass_cost`, what the last pass cost whole (`lastPassCost`): each phase's calls, bytes and processes and
 * each harness's observes, which a row of `passes` leaves out. It is written over by each pass, in the transaction that keeps the pass.
 */
import { Effect, Option, Schema } from 'effect';
import { storeKeyspace, storeKeyspaceHeld } from '../keyspace/keyspace.store.ts';
import { RECENT_KEPT, type PassCost, type RecentPass } from './meter.ts';
import { PassCostSchema, RecentPassSchema } from './passes.model.ts';

const isRecentPass = Schema.is(RecentPassSchema);
const isPassCost = Schema.is(PassCostSchema);
const jsonIn = Schema.decodeUnknownOption(Schema.fromJsonString(Schema.Unknown));

/** The pass a row's text holds, none where it does not read as one. */
const passIn = (doc: string) => {
  const json = jsonIn(doc);
  const pass: RecentPass[] = json._tag === 'Some' && isRecentPass(json.value) ? [json.value as RecentPass] : [];
  return pass;
};

/** The rows whose pass holds a reading of the disk that says its names apart, and so answers what becomes of each part. */
const WITH_READING = "CASE WHEN json_valid(doc) THEN json_type(doc, '$.disk.items') END = 'array'";

/**
 * The recent passes, oldest first, at most `RECENT_KEPT`: none before any pass kept one. A row that does not read as a pass is left out,
 * and the log says how many were.
 * @param home The store's root folder.
 */
export const recentPasses = Effect.fn('recentPasses')(function* (home: string) {
  const keyspace = yield* storeKeyspaceHeld(home);
  const rows =
    keyspace === undefined
      ? []
      : yield* keyspace.rows.all<{ doc: string }>('SELECT doc FROM (SELECT id, doc FROM passes ORDER BY id DESC LIMIT ?) ORDER BY id', [
          RECENT_KEPT,
        ]);
  const passes = rows.flatMap(({ doc }) => passIn(doc));
  if (passes.length < rows.length)
    yield* Effect.logWarning(`${rows.length - passes.length} of the recent passes the store keeps did not read and were left out.`);
  return passes;
});

/**
 * The last reading of the store's disk a pass kept, and the names it says apart: undefined before any, and where the newest does not read
 * as one, as after a newer `nemia` wrote it.
 * @param home The store's root folder.
 */
export const lastDiskReading = Effect.fn('lastDiskReading')(function* (home: string) {
  const keyspace = yield* storeKeyspaceHeld(home);
  if (keyspace === undefined) return undefined;
  const rows = yield* keyspace.rows.all<{ doc: string }>(`SELECT doc FROM passes WHERE ${WITH_READING} ORDER BY id DESC LIMIT 1`);
  const reading = rows.flatMap(({ doc }) => passIn(doc))[0]?.disk;
  return reading?.items === undefined ? undefined : { ...reading, items: reading.items };
});

/**
 * What the last pass cost, phase by phase, as `nemia up --stats` and the api say it: undefined before any pass kept one, or where the row
 * does not read as one.
 * @param home The store's root folder.
 */
export const lastPassCost = Effect.fn('lastPassCost')(function* (home: string) {
  const keyspace = yield* storeKeyspaceHeld(home);
  const rows = keyspace === undefined ? [] : yield* keyspace.rows.all<{ doc: string }>('SELECT doc FROM pass_cost');
  const cost = Option.getOrUndefined(jsonIn(rows[0]?.doc));
  return isPassCost(cost) ? cost : undefined;
});

/**
 * A pass kept after those there, and the oldest removed past `keep` but the last that holds a reading of the disk, with what it cost
 * written over the last pass's, in one transaction. A store that cannot be written loses this pass alone, which the log says: what a pass
 * cost is never worth the pass.
 * @param home The store's root folder.
 * @param pass The pass, as `recentOf` keeps it.
 * @param also What the pass cost whole, which `lastPassCost` then reads, the last one's left where absent; and the most passes kept,
 * `RECENT_KEPT` by default.
 */
export const recordRecentPass = Effect.fn('recordRecentPass')(
  function* (home: string, pass: RecentPass, { cost, keep = RECENT_KEPT }: { cost?: PassCost; keep?: number } = {}) {
    const keyspace = yield* storeKeyspace(home);
    yield* keyspace.within((tx) =>
      Effect.gen(function* () {
        yield* tx.rows.run('INSERT INTO passes (at, doc) VALUES (?, ?)', [pass.at, JSON.stringify(pass)]);
        yield* tx.rows.run(
          `DELETE FROM passes WHERE id <= (SELECT id FROM passes ORDER BY id DESC LIMIT 1 OFFSET ?)
           AND id IS NOT (SELECT id FROM passes WHERE ${WITH_READING} ORDER BY id DESC LIMIT 1)`,
          [keep],
        );
        if (cost !== undefined) yield* tx.rows.run('INSERT OR REPLACE INTO pass_cost (id, doc) VALUES (1, ?)', [JSON.stringify(cost)]);
      }),
    );
  },
  Effect.catchDefect((err) => Effect.logWarning(`The pass was not kept among the recent ones: ${String(err)}`)),
  Effect.catch((err) => Effect.logWarning(`The pass was not kept among the recent ones: ${String(err)}`)),
);
