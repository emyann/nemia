/**
 * A run's tries, checks and own figures (`tries`, `checks`, `run_facts`; migration `0009_tries`), the rows that hang from its row as its
 * asks do, written and read inside a transaction of the keyspace (`KeyTxn`). A write of the run's record files a row for each try and
 * check it names that no row holds (`triesFiled`, as `filedDue` decides); a pass's settle fills in the figures (`triesSettled`); the run's
 * forgetting removes them (`triesForgotten`). They carry no revision and publish no key.
 */
import { Effect } from 'effect';
import type { KeyTxn } from '../keyspace/keyspace.store.ts';
import type { Run, SpentRows } from '../record/record.ts';
import { filedDue, filedOf } from '../stats/index.ts';

/**
 * The tries and checks `run`'s record names that the tables hold no row of, or hold under another task, written in `tx`: a try's row with
 * the time it was filed, a check's with its task; a row held under another task is pointed at the new one and its figures cleared, as a
 * try filed again starts over, and a row with no task (one moved from the old layout, `tries-moved.store.ts`) is given its task and keeps
 * its figures.
 * @param tx The transaction.
 * @param run The run, as its record is written.
 */
export const triesFiled = (tx: KeyTxn, run: Run) =>
  Effect.gen(function* () {
    const named = filedOf(run);
    if (named.length === 0) return;
    const tries = yield* tx.rows.all<{ readonly step: string; readonly try: number; readonly task: string | null }>(
      'SELECT step, try, task FROM tries WHERE run = ?',
      [run.id],
    );
    const checks = yield* tx.rows.all<{ readonly step: string; readonly try: number; readonly name: string; readonly task: string | null }>(
      'SELECT step, try, name, task FROM checks WHERE run = ?',
      [run.id],
    );
    const held = [
      ...tries.map((t) => ({ key: `${t.step}/${t.try}`, task: t.task })),
      ...checks.map((c) => ({ key: `${c.step}/${c.try}/${c.name}`, task: c.task })),
    ];
    for (const due of filedDue(named, held)) {
      const parts = due.key.split('/');
      const n = Number(parts[1]);
      const step = parts[0] ?? '';
      const there = held.find((h) => h.key === due.key);
      if (parts.length === 2) {
        if (there === undefined)
          yield* tx.rows.run(
            "INSERT INTO tries (run, step, try, task, filed_at, ended) VALUES (?, ?, ?, ?, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), 0)",
            [run.id, step, n, due.task],
          );
        else if (there.task === null)
          yield* tx.rows.run('UPDATE tries SET task = ? WHERE run = ? AND step = ? AND try = ?', [due.task, run.id, step, n]);
        else
          yield* tx.rows.run(
            `UPDATE tries SET task = ?, ended = 0, verdict = NULL, cost_usd = NULL, input_tokens = NULL, output_tokens = NULL, cache_read_tokens = NULL, cache_write_tokens = NULL, uncached_tokens = NULL, tool_calls = NULL, ran_ms = NULL, check_ms = NULL, gate_wait_ms = NULL,
               denials = NULL, day = NULL, doc = NULL WHERE run = ? AND step = ? AND try = ?`,
            [due.task, run.id, step, n],
          );
      } else {
        const name = parts.slice(2).join('/');
        if (there === undefined)
          yield* tx.rows.run('INSERT INTO checks (run, step, try, name, task) VALUES (?, ?, ?, ?, ?)', [run.id, step, n, name, due.task]);
        else if (there.task === null)
          yield* tx.rows.run('UPDATE checks SET task = ? WHERE run = ? AND step = ? AND try = ? AND name = ?', [
            due.task,
            run.id,
            step,
            n,
            name,
          ]);
        else
          yield* tx.rows.run('UPDATE checks SET task = ?, ms = NULL, verdict = NULL WHERE run = ? AND step = ? AND try = ? AND name = ?', [
            due.task,
            run.id,
            step,
            n,
            name,
          ]);
      }
    }
  });

/**
 * The figures a pass read of the run's tries and checks written over their rows, and the run's own row where it is over, in `tx`.
 * @param tx The transaction.
 * @param id The run's id.
 * @param rows What the pass read.
 */
export const triesSettled = (tx: KeyTxn, id: string, rows: SpentRows) =>
  Effect.gen(function* () {
    for (const t of rows.tries)
      yield* tx.rows.run(
        `INSERT INTO tries (run, step, try, task, filed_at, ended, agent, day, ran_ms, check_ms, cost_usd, input_tokens, output_tokens, cache_read_tokens, cache_write_tokens, uncached_tokens, tool_calls,
           verdict, gate_wait_ms, denials, doc)
         VALUES (?, ?, ?, NULL, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT (run, step, try) DO UPDATE SET ended = excluded.ended, agent = excluded.agent, day = excluded.day,
           ran_ms = excluded.ran_ms, check_ms = excluded.check_ms, cost_usd = excluded.cost_usd,
           input_tokens = excluded.input_tokens, output_tokens = excluded.output_tokens, cache_read_tokens = excluded.cache_read_tokens, cache_write_tokens = excluded.cache_write_tokens, uncached_tokens = excluded.uncached_tokens, tool_calls = excluded.tool_calls, verdict = excluded.verdict,
           gate_wait_ms = excluded.gate_wait_ms, denials = excluded.denials, doc = excluded.doc`,
        [
          id,
          t.step,
          t.try,
          t.ended ? 1 : 0,
          t.agent,
          t.day,
          t.ranMs,
          t.checkMs,
          t.costUsd,
          t.inputTokens,
          t.outputTokens,
          t.cacheReadTokens,
          t.cacheWriteTokens,
          t.uncachedTokens,
          t.toolCalls,
          t.verdict,
          t.gateWaitMs,
          t.denials,
          t.doc,
        ],
      );
    for (const c of rows.checks)
      yield* tx.rows.run(
        `INSERT INTO checks (run, step, try, name, task, ms, verdict) VALUES (?, ?, ?, ?, NULL, ?, ?)
         ON CONFLICT (run, step, try, name) DO UPDATE SET ms = excluded.ms, verdict = excluded.verdict`,
        [id, c.step, c.try, c.name, c.ms, c.verdict],
      );
    const r = rows.runFacts;
    if (r !== undefined)
      yield* tx.rows.run(
        `INSERT INTO run_facts (run, factory, workflow, repo, created_at, day, unreadable, cost_usd, wall_ms, merged, doc)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT (run) DO UPDATE SET factory = excluded.factory, workflow = excluded.workflow, repo = excluded.repo,
           created_at = excluded.created_at, day = excluded.day, unreadable = excluded.unreadable, cost_usd = excluded.cost_usd,
           wall_ms = excluded.wall_ms, merged = excluded.merged, doc = excluded.doc`,
        [
          id,
          r.factory,
          r.workflow,
          r.repo,
          r.createdAt,
          r.day,
          r.unreadable ? 1 : 0,
          r.costUsd,
          r.wallMs,
          r.merged === null ? null : r.merged ? 1 : 0,
          r.doc,
        ],
      );
  });

/**
 * Every row of the run's tries, checks and figures removed, in `tx`.
 * @param tx The transaction.
 * @param id The run's id.
 */
export const triesForgotten = (tx: KeyTxn, id: string) =>
  Effect.gen(function* () {
    for (const table of ['tries', 'checks', 'run_facts']) yield* tx.rows.run(`DELETE FROM ${table} WHERE run = ?`, [id]);
  });
