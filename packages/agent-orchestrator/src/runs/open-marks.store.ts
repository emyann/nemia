/**
 * The open mark of a run, written beside every write that names the run: a mark at `/registry/openruns/<id>` says the run is not yet
 * over, so a daemon reads the runs it works on from the marks, never from every run the store holds.
 */
import { Effect } from 'effect';
import type { Keyspace, KeyTxn, KeyWriteOf } from '../keyspace/keyspace.store.ts';
import { create, racedOn } from './marks.store.ts';
import { ASKS_PREFIX, OPEN_MARKS_BUILT, OPENRUNS_PREFIX, openKey, runOfKey, RUNMARKS_PREFIX, RUNS_PREFIX } from './run-keys.ts';

/**
 * The ids of the runs the store holds open, from the marks: the first time, the marks are made for every run the store holds, in one
 * transaction, and the store says so (`OPEN_MARKS_BUILT`), so a store written before the marks existed gets them once.
 * @param ks The keyspace the Run door writes.
 */
export const openedRuns = (ks: Keyspace) =>
  Effect.gen(function* () {
    if ((yield* ks.get(OPEN_MARKS_BUILT)) === undefined) {
      const ids = (yield* ks.keys(RUNS_PREFIX)).map((key) => key.slice(RUNS_PREFIX.length));
      yield* racedOn(
        ks.within((tx) =>
          Effect.gen(function* () {
            for (const id of ids) if ((yield* tx.get(openKey(id))) === undefined) yield* tx.write(openKey(id), create(''));
            yield* tx
              .write(OPEN_MARKS_BUILT, create(''))
              .pipe(Effect.catchTag('KeyRefused', (err) => (err.refusal === 'exists' ? Effect.void : Effect.fail(err))));
          }),
        ),
      );
    }
    return (yield* ks.keys(OPENRUNS_PREFIX)).map((key) => key.slice(OPENRUNS_PREFIX.length)).sort();
  });

/** The run a write of `key` opens: the run a key of its record, asks or markers names; none for any other key. */
const openedBy = (key: string) =>
  key.startsWith(RUNS_PREFIX) || key.startsWith(ASKS_PREFIX) || key.startsWith(RUNMARKS_PREFIX) ? runOfKey(key) : null;

/** The open mark of the run `key` names, put in `tx` where the run has none: after a write of `key` that is not a delete. */
const openedIn = (tx: KeyTxn, key: string, verb: KeyWriteOf['verb']) =>
  Effect.gen(function* () {
    const id = verb === 'delete' ? null : openedBy(key);
    if (id === null || (yield* tx.get(openKey(id))) !== undefined) return;
    yield* tx.write(openKey(id), create(''));
  });

/**
 * `ks` with every write that names a run (its record, an ask, a marker) putting the run's open mark in the same transaction, so a run
 * a daemon closed comes back by any write that names it, from any process. A delete puts none.
 * @param ks The keyspace the Run door writes.
 */
export const withOpenMarks = (ks: Keyspace) => {
  const marked = (tx: KeyTxn) =>
    ({
      ...tx,
      write: (key, write) => Effect.tap(tx.write(key, write), () => openedIn(tx, key, write.verb)),
    }) satisfies KeyTxn as KeyTxn;
  const within: Keyspace['within'] = (body) => ks.within((tx) => body(marked(tx)));
  return {
    ...ks,
    within,
    write: (key, write) => within((tx) => tx.write(key, write)),
    txn: (writes) => within((tx) => Effect.forEach(writes, ([key, write]) => tx.write(key, write))),
  } satisfies Keyspace as Keyspace;
};
