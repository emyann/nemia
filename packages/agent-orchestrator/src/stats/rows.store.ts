/**
 * The stats' and the costs' one reader of a run's rows (`tries`, `checks`, `run_facts`) in the keyspace of the
 * store `StoreRoot` names, and the pass's read of what the rows of one run hold; and the long-lived sessions' rows (`session_attempts`),
 * which it reads for the stats and the pass and writes for the pass alone (`attemptsWritten`). A run's rows it only reads, and no journal
 * is opened. A run's facts come back as `statsOf` takes them (`factsOfRows`); only a run whose `run_facts` row is there, one that is over,
 * counts.
 */
import { Effect, Schema } from 'effect';
import { StoreRoot } from '../config/root.store.ts';
import { keyspaceAt, keyspaceFile } from '../keyspace/keyspace.store.ts';
import { costsOf, RECENT_RUNS } from '../costs/index.ts';
import type { Run } from '../record/record.ts';
import { dayOf, keysOf, type Facts } from './stats.ts';
import type { RunClock } from '../timeline/index.ts';
import { attemptKey, type SeenAttempt, type SessionAttemptRow, type SessionIdentity } from './session-attempts.ts';
import { factsOfRows, type CheckRowHeld, type RunDoc, type RunFactsHeld, type TryDocHeld, type TryRowHeld } from './try-rows.ts';

const docIn = Schema.decodeUnknownSync(Schema.fromJsonString(Schema.Unknown));

const RUN_COLUMNS =
  'run, factory, workflow, repo, created_at AS createdAt, day, unreadable, cost_usd AS costUsd, merged, doc';
const TRY_COLUMNS =
  'run, step, try, ended, agent, day, ran_ms AS ranMs, check_ms AS checkMs, cost_usd AS costUsd, input_tokens AS inputTokens, output_tokens AS outputTokens, cache_read_tokens AS cacheReadTokens, cache_write_tokens AS cacheWriteTokens, uncached_tokens AS uncachedTokens, tool_calls AS toolCalls, verdict, gate_wait_ms AS gateWaitMs, denials, doc';
const CHECK_COLUMNS = 'run, step, try, name, ms, verdict';

/** The SQL of the rows still open and of the ended rows of the tasks a JSON array names: each half over its own index, and no row twice. */
export const ATTEMPTS_HELD_SQL =
  'SELECT task, filed_at AS filedAt, attempt, ended FROM session_attempts WHERE ended = 0 UNION ALL SELECT task, filed_at AS filedAt, attempt, ended FROM session_attempts WHERE ended = 1 AND task IN (SELECT value FROM json_each(?))';

type RunRowRead = Omit<RunFactsHeld, 'merged' | 'doc'> & { readonly merged: number | null; readonly doc: string };

type TryRowRead = Omit<TryRowHeld, 'doc'> & { readonly doc: string | null };

const grouped = <T extends { readonly run: string }>(rows: readonly T[]) => {
  const by = new Map<string, T[]>();
  for (const row of rows) by.set(row.run, [...(by.get(row.run) ?? []), row]);
  return by;
};

/** The facts of the runs `runs` names, off their rows, the rows of their tries and checks read in the same transaction. */
const factsRead = Effect.fnUntraced(function* (runs: readonly RunRowRead[]) {
  const home = yield* StoreRoot;
  const keyspace = yield* keyspaceAt(keyspaceFile(home)).pipe(Effect.orDie);
  const of = 'run IN (SELECT value FROM json_each(?))';
  const ids = JSON.stringify(runs.map((r) => r.run));
  const tries = yield* keyspace.rows.all<TryRowRead>(`SELECT ${TRY_COLUMNS} FROM tries WHERE ended = 1 AND ${of} ORDER BY run, rowid`, [
    ids,
  ]);
  const checks = yield* keyspace.rows.all<CheckRowHeld>(`SELECT ${CHECK_COLUMNS} FROM checks WHERE ${of} ORDER BY run, rowid`, [ids]);
  const triesBy = grouped(tries.map((t) => ({ ...t, doc: t.doc === null ? null : (docIn(t.doc) as TryDocHeld) }) satisfies TryRowHeld));
  const checksBy = grouped(checks);
  const facts: Facts = { tries: [], runs: [], frozen: [] };
  const unreadable: string[] = [];
  for (const run of runs) {
    const own = factsOfRows(
      { ...run, merged: run.merged === null ? null : run.merged === 1, doc: docIn(run.doc) as RunDoc },
      run.unreadable === 1 ? [] : (triesBy.get(run.run) ?? []),
      checksBy.get(run.run) ?? [],
    );
    facts.frozen.push(own.frozen);
    facts.tries.push(...own.tries);
    facts.runs.push(...own.runs);
    if (run.unreadable === 1) unreadable.push(run.run);
  }
  return { facts, unreadable };
});

/**
 * The facts of every run the rows hold a `run_facts` row of, in id order, and the ids of those a journal of which did not read. A run with
 * no such row is not counted yet.
 */
export const statsRowsRead = Effect.fnUntraced(function* () {
  const home = yield* StoreRoot;
  const keyspace = yield* keyspaceAt(keyspaceFile(home)).pipe(Effect.orDie);
  const runs = yield* keyspace.rows.all<RunRowRead>(`SELECT ${RUN_COLUMNS} FROM run_facts ORDER BY run`);
  return yield* factsRead(runs);
});

/**
 * The facts the costs read of the newest finished runs of a workflow in a factory, `except` one run: their `run_facts` rows, newest first,
 * at most `RECENT_RUNS`, with the tries and checks of those runs.
 * @param of The factory and workflow whose runs are read.
 * @param except The run asking, left out.
 */
export const costRowsRead = Effect.fnUntraced(function* (of: { readonly factory: string; readonly workflow: string }, except: string) {
  const home = yield* StoreRoot;
  const keyspace = yield* keyspaceAt(keyspaceFile(home)).pipe(Effect.orDie);
  const runs = yield* keyspace.rows.all<RunRowRead>(
    `SELECT ${RUN_COLUMNS} FROM run_facts WHERE factory = ? AND workflow = ? AND run != ? AND unreadable = 0 AND json_extract(doc, '$.run') IS NOT NULL ORDER BY created_at DESC, run DESC LIMIT ${RECENT_RUNS}`,
    [of.factory, of.workflow, except],
  );
  const { facts } = yield* factsRead(runs);
  return { tries: facts.tries, runs: facts.runs };
});

/**
 * The tasks a session may have run for since `since`, whenever they were filed, the newest filed first: those of the tries not ended, and
 * of those that spent tokens and ended on its UTC day or a later one, the row holding no closer time.
 * @param since The moment, as an ISO 8601 time.
 */
export const triesSince = Effect.fnUntraced(function* (since: string) {
  const home = yield* StoreRoot;
  const keyspace = yield* keyspaceAt(keyspaceFile(home)).pipe(Effect.orDie);
  const rows = yield* keyspace.rows.all<{ readonly task: string }>(
    'SELECT task FROM tries WHERE task IS NOT NULL AND (ended = 0 OR (input_tokens IS NOT NULL AND day >= ?)) ORDER BY rowid DESC',
    [dayOf(since)],
  );
  return rows.map((row) => row.task);
});

/**
 * What the rows of one run hold, as the pass asks it: each try's row (`ended`, whether its gate wait is known), each check's verdict,
 * whether its `run_facts` row is there, and the clock that row holds, null for none.
 */
type RowsHeld = {
  readonly tries: ReadonlyMap<string, { readonly ended: boolean; readonly gateKnown: boolean }>;
  readonly checks: ReadonlyMap<string, { readonly verdict: boolean }>;
  readonly facts: boolean;
  readonly clock: RunClock | null;
};

/**
 * What the rows of the run `id` hold.
 * @param id The run's id.
 */
export const rowsHeldOf = Effect.fnUntraced(function* (id: string) {
  const home = yield* StoreRoot;
  const keyspace = yield* keyspaceAt(keyspaceFile(home)).pipe(Effect.orDie);
  const tries = yield* keyspace.rows.all<{
    readonly step: string;
    readonly try: number;
    readonly ended: number;
    readonly gate: number;
  }>('SELECT step, try, ended, gate_wait_ms IS NOT NULL AS gate FROM tries WHERE run = ?', [id]);
  const checks = yield* keyspace.rows.all<{
    readonly step: string;
    readonly try: number;
    readonly name: string;
    readonly verdict: number;
  }>('SELECT step, try, name, verdict IS NOT NULL AS verdict FROM checks WHERE run = ?', [id]);
  const facts = yield* keyspace.rows.all<{ readonly clock: string | null }>(
    "SELECT json_extract(doc, '$.clock') AS clock FROM run_facts WHERE run = ?",
    [id],
  );
  const clock = facts[0]?.clock ?? null;
  return {
    tries: new Map(tries.map((t) => [`${t.step}/${t.try}`, { ended: t.ended === 1, gateKnown: t.gate === 1 }])),
    checks: new Map(checks.map((c) => [`${c.step}/${c.try}/${c.name}`, { verdict: c.verdict === 1 }])),
    facts: facts.length > 0,
    clock: clock === null ? null : (docIn(clock) as RunClock),
  } satisfies RowsHeld;
});

/** A row of `session_attempts` as the pass asks it: the attempt it is of, by its key, and whether it says the attempt ended. */
export type AttemptHeld = {
  readonly key: string;
  readonly task: string;
  readonly filedAt: string;
  readonly attempt: number;
  readonly ended: boolean;
};

/**
 * The rows of the attempts still open and of every attempt of `tasks`, over the index of each.
 * @param tasks The tasks whose rows are read whole.
 */
export const attemptsHeld = Effect.fnUntraced(function* (tasks: readonly string[]) {
  const home = yield* StoreRoot;
  const keyspace = yield* keyspaceAt(keyspaceFile(home)).pipe(Effect.orDie);
  const rows = yield* keyspace.rows.all<Omit<AttemptHeld, 'key' | 'ended'> & { readonly ended: number }>(ATTEMPTS_HELD_SQL, [
    JSON.stringify(tasks),
  ]);
  return rows.map((row) => ({ ...row, key: attemptKey(row), ended: row.ended === 1 }) satisfies AttemptHeld);
});

/**
 * The rows of the long-lived sessions' attempts written, in one transaction: those `made`, those of an attempt that `ended` while its row
 * was open, and those of an attempt `lost`, closed on their day with nothing measured. A row another process made first is written over.
 * @param due What the pass found due.
 */
export const attemptsWritten = Effect.fnUntraced(function* (due: {
  readonly made: readonly (SeenAttempt & SessionIdentity)[];
  readonly ended: readonly SeenAttempt[];
  readonly lost: readonly (AttemptHeld & { readonly day: string })[];
}) {
  const home = yield* StoreRoot;
  const keyspace = yield* keyspaceAt(keyspaceFile(home)).pipe(Effect.orDie);
  yield* keyspace
    .within((tx) =>
      Effect.gen(function* () {
        for (const a of due.made)
          yield* tx.rows.run(
            'INSERT OR REPLACE INTO session_attempts (task, filed_at, attempt, kind, name, factory, ended, day, asked_bytes, peak_bytes, in_use_peak_bytes) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
            [a.task, a.filedAt, a.attempt, a.kind, a.name, a.factory, a.ended ? 1 : 0, a.day, a.askedBytes, a.peakBytes, a.inUsePeakBytes],
          );
        for (const a of due.ended)
          yield* tx.rows.run(
            'UPDATE session_attempts SET ended = 1, day = ?, asked_bytes = ?, peak_bytes = ?, in_use_peak_bytes = ? WHERE task = ? AND filed_at = ? AND attempt = ?',
            [a.day, a.askedBytes, a.peakBytes, a.inUsePeakBytes, a.task, a.filedAt, a.attempt],
          );
        for (const a of due.lost)
          yield* tx.rows.run('UPDATE session_attempts SET ended = 1, day = ? WHERE task = ? AND filed_at = ? AND attempt = ?', [
            a.day,
            a.task,
            a.filedAt,
            a.attempt,
          ]);
      }),
    )
    .pipe(Effect.orDie);
});

/**
 * The long-lived sessions' attempts that ended between two UTC days, both included, the oldest filed first.
 * @param from The first day, `YYYY-MM-DD`, or null from the first held.
 * @param to The last day, `YYYY-MM-DD`.
 */
export const sessionRowsRead = Effect.fnUntraced(function* (from: string | null, to: string) {
  const home = yield* StoreRoot;
  const keyspace = yield* keyspaceAt(keyspaceFile(home)).pipe(Effect.orDie);
  return yield* keyspace.rows.all<SessionAttemptRow>(
    'SELECT kind, name, factory, day, asked_bytes AS askedBytes, peak_bytes AS peakBytes, in_use_peak_bytes AS inUsePeakBytes FROM session_attempts WHERE ended = 1 AND day >= ? AND day <= ? ORDER BY filed_at, task, attempt',
    [from ?? '', to],
  );
});

/**
 * What the newest finished runs of `run`'s workflow in its factory cost (`costsOf`), `run` itself left out, read off their rows
 * (`costRowsRead`): no journal is opened.
 * @param run The run asking.
 */
export const costsRead = Effect.fn('costsRead')(function* (run: Run) {
  const of = keysOf(run);
  return costsOf(yield* costRowsRead(of, run.id), of);
});
