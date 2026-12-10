/**
 * A store's stats records of before the tries were rows: each finished run's `/registry/runstats/<id>`, kept in Kine's table, become the
 * run's rows in `tries`, `checks` and `run_facts`, so what the stats showed before is shown after. The old key layout is read here alone
 * (`run-keys.ts` names it).
 *
 * Level-triggered, as `runsMoved` is: each run moves in one transaction of its own, and an open at any time finds what Kine still holds
 * and moves it, so a restart finishes a move cut short and a second open moves nothing. A record of a run with no row, and a record
 * written for a run not yet finished (its stamp begins `partial:`), is dropped: the pass writes the rows of a run when it is over. A row
 * the pass already wrote is kept over the record's. The records hold no try number: a step's tries are numbered by their order in the
 * record, which is the order they ended in.
 */
import { Effect, Option, Schema } from 'effect';
import { isObject } from 'effect/Predicate';
import { Conflict } from '../refusal/refusal.ts';
import { KeyRefused, type Keyspace, type KeyTxn } from '../keyspace/keyspace.store.ts';
import type { RunFrozen } from '../stats/marks.ts';
import type { RunFact, TryFact } from '../stats/stats.ts';
import { checkRowsOf, runFactsRowOf, tryRowOf } from '../stats/try-rows.ts';
import { runRow } from './rows.store.ts';
import { RUNSTATS_PREFIX } from './run-keys.ts';

const unknownIn = Schema.decodeUnknownOption(Schema.fromJsonString(Schema.Unknown));

/** What a record of any version holds of itself that the move reads. */
type Former = {
  readonly stamp: string;
  readonly keys: { readonly factory: string; readonly workflow: string; readonly repo: string | null };
  readonly frozen: Record<string, unknown>;
  readonly tries: ReadonlyArray<Record<string, unknown>>;
  readonly runs: ReadonlyArray<Record<string, unknown>>;
  readonly unreadable?: unknown;
};

/**
 * The record `value` is of whatever version, or null where it is no record of any: not JSON, not an object, or without a field every
 * version has.
 * @param value The text of a record of `/registry/runstats/`.
 */
const formerIn = (value: string) => {
  const decoded = unknownIn(value);
  if (Option.isNone(decoded)) return null;
  const read = decoded.value;
  if (!isObject(read) || typeof read['version'] !== 'number' || typeof read['stamp'] !== 'string') return null;
  if (!isObject(read['keys']) || !isObject(read['frozen']) || !Array.isArray(read['tries']) || !Array.isArray(read['runs'])) return null;
  return read as unknown as Former;
};

/** The rows of a record read: its tries numbered by their order in the step, its checks, and its run's. */
const rowsOfRecord = (id: string, read: Former) => {
  const keys = { run: id, ...read.keys };
  const frozen = { ...read.frozen, ...keys } as unknown as RunFrozen;
  const counted = new Map<string, number>();
  const tries = read.tries.map((t) => {
    const step = String(t['step']);
    const n = (counted.get(step) ?? 0) + 1;
    counted.set(step, n);
    const bare = {
      denied: null,
      deniedCommands: null,
      offered: null,
      listingBudget: null,
      skills: null,
      due: null,
      rules: null,
      tallies: [],
    };
    return { ...bare, ...t, ...keys, try: n } as unknown as TryFact;
  });
  const fact = read.runs[0] === undefined ? null : ({ ...read.runs[0], ...keys } as unknown as RunFact);
  return {
    at: frozen.at,
    run: runFactsRowOf(keys, frozen, fact, read.unreadable === true),
    tries: tries.map(tryRowOf),
    checks: tries.flatMap(checkRowsOf),
  };
};

/** A record's rows written beside what the pass already wrote, which stands over the record's. */
const rowsWritten = (tx: KeyTxn, id: string, read: Former) =>
  Effect.gen(function* () {
    const { at, run, tries, checks } = rowsOfRecord(id, read);
    yield* tx.rows.run(
      `INSERT OR IGNORE INTO run_facts (run, factory, workflow, repo, created_at, day, unreadable, cost_usd, wall_ms, merged, doc)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        run.factory,
        run.workflow,
        run.repo,
        run.createdAt,
        run.day,
        run.unreadable ? 1 : 0,
        run.costUsd,
        run.wallMs,
        run.merged === null ? null : run.merged ? 1 : 0,
        run.doc,
      ],
    );
    for (const t of tries)
      yield* tx.rows.run(
        `INSERT OR IGNORE INTO tries (run, step, try, task, filed_at, ended, agent, day, ran_ms, check_ms, cost_usd, verdict, gate_wait_ms, denials, doc)
         VALUES (?, ?, ?, NULL, ?, 1, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [id, t.step, t.try, at, t.agent, t.day, t.ranMs, t.checkMs, t.costUsd, t.verdict, t.gateWaitMs, t.denials, t.doc],
      );
    for (const c of checks)
      yield* tx.rows.run('INSERT OR IGNORE INTO checks (run, step, try, name, task, ms, verdict) VALUES (?, ?, ?, ?, NULL, ?, ?)', [
        id,
        c.step,
        c.try,
        c.name,
        c.ms,
        c.verdict,
      ]);
  });

/** One run's record moved into rows, and its key deleted, in `tx`; false where the key held nothing. */
const recordMoved = (tx: KeyTxn, id: string, key: string) =>
  Effect.gen(function* () {
    const held = yield* tx.get(key);
    if (held === undefined) return false;
    const read = formerIn(held.value);
    if (read !== null && !read.stamp.startsWith('partial:') && (yield* runRow(tx, id)) !== undefined) yield* rowsWritten(tx, id, read);
    yield* tx.write(key, { verb: 'delete', expected: null, value: '' });
    return true;
  });

/** Every stats record under the old prefix moved into rows, each run in a transaction of its own; answers how many. */
const moving = Effect.fnUntraced(function* (keyspace: Keyspace) {
  const held = yield* keyspace.revisions(RUNSTATS_PREFIX);
  let moved = 0;
  for (const key of [...held.keys()].sort()) {
    const done = yield* keyspace.within((tx) => recordMoved(tx, key.slice(RUNSTATS_PREFIX.length), key));
    if (done) moved += 1;
  }
  return moved;
});

/**
 * The stats records Kine's table still holds moved into rows, each run in one transaction. Answers how many it moved. Cheap where Kine
 * holds none: one read of the keys under the old prefix.
 * @param keyspace The store's keyspace.
 */
export const triesMoved = (keyspace: Keyspace) =>
  Effect.mapError(moving(keyspace), (err) =>
    err instanceof KeyRefused ? new Conflict({ message: `${err.key} was written while it was moved: run again.` }) : err,
  );
