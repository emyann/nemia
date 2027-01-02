/**
 * The ceilings the last pass ran with, the one row of `pass_ceilings` in the store's database: the tick's alone to write
 * (`recordCeilings`), those of the process that ran it, `nemia up`'s or `nemia tick`'s. `nemia get runs` and `nemia decide` run in a shell
 * of their own, whose environment is not the daemon's: `WF_MAX_CONCURRENT=4 WF_MAX_RUNS=2 nemia up` sets the cap on the daemon alone, and
 * read from the shell, a run the daemon holds read as plain `waiting`. The table is no kind: a write moves no revision.
 */
import { Effect } from 'effect';
import { storeKeyspace, storeKeyspaceHeld } from '../keyspace/keyspace.store.ts';

/** What a pass runs with: the sessions a pool admits, and the runs in flight at once (0 for no cap). */
type PassCeilings = { readonly sessions: number; readonly runs: number };

/**
 * The ceilings the last pass ran with, or undefined before any pass has written them.
 * @param home The store's root folder.
 */
export const lastCeilings = Effect.fn('lastCeilings')(function* (home: string) {
  const keyspace = yield* storeKeyspaceHeld(home);
  const [last] = keyspace === undefined ? [] : yield* keyspace.rows.all<PassCeilings>('SELECT sessions, runs FROM pass_ceilings');
  return last === undefined ? undefined : { sessions: last.sessions, runs: last.runs };
});

/**
 * The ceilings a pass runs with, written down for `nemia get runs` and `nemia decide`, only when they differ from what is there. A store
 * that cannot be written loses only this, which the log says: a reader falls back to its own environment, and the pass goes on.
 * @param home The store's root folder.
 * @param c The ceilings the pass runs with.
 */
export const recordCeilings = Effect.fn('recordCeilings')(
  function* (home: string, c: PassCeilings) {
    const last = yield* lastCeilings(home);
    if (last !== undefined && last.sessions === c.sessions && last.runs === c.runs) return;
    const keyspace = yield* storeKeyspace(home);
    yield* keyspace.within((tx) =>
      tx.rows.run('INSERT OR REPLACE INTO pass_ceilings (id, sessions, runs) VALUES (1, ?, ?)', [c.sessions, c.runs]),
    );
  },
  Effect.catchDefect((err) => Effect.logWarning(`The ceilings of the pass were not kept: ${String(err)}`)),
  Effect.catch((err) => Effect.logWarning(`The ceilings of the pass were not kept: ${String(err)}`)),
);
