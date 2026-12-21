/**
 * The runs the Run door composed, kept by the stamp of the row each was composed from (`keptRunOf`): a read of an unchanged row hands
 * back the run and parses no record. A cache of a pure read, in memory alone, never a source of truth, and held per keyspace handle,
 * since the door is built again on every method call and the handle is kept for the process. A run is frozen as it is kept, so a reader
 * that changes one in place is refused where it does.
 */
import type { Keyspace } from '../keyspace/keyspace.store.ts';
import type { Run } from '../record/record.ts';
import { keptRunOf } from './kept-run.ts';

/** A run with the stamp of the row it was composed from. */
type KeptRun = { readonly stamp: number; readonly run: Run };

const KEPT = new WeakMap<Keyspace, Map<string, KeptRun>>();

const heldBy = (ks: Keyspace) => {
  const held = KEPT.get(ks);
  if (held !== undefined) return held;
  const made = new Map<string, KeptRun>();
  KEPT.set(ks, made);
  return made;
};

// oxlint-disable-next-line landmines-types/no-explicit-return-types -- recursive: the checker cannot infer it
const frozen = <T>(value: T): T => {
  if (typeof value === 'object' && value !== null && !Object.isFrozen(value)) {
    for (const v of Object.values(value)) frozen(v);
    Object.freeze(value);
  }
  return value;
};

/**
 * `run` as one the caller may change in place: a run the door kept is frozen, so a pass that writes into its run (filing a step, moving a
 * base) works on a copy of its own. A run whose top is not frozen but whose steps are (`paused` copies the top of a run and shares the
 * rest) is copied too; any other is handed back as it is.
 * @param run The run as a read handed it.
 */
export const thawed = <R extends Run>(run: R) => (Object.isFrozen(run) || Object.isFrozen(run.steps) ? structuredClone(run) : run);

/**
 * The run kept for `id` where its row still has the stamp it was kept at, else undefined.
 * @param ks The keyspace the run is read from.
 * @param id The run's name.
 * @param stamp The row's `stamp_revision` as read now, none where the row is gone.
 * @param verify Whether the program verifies what memory answers (`WF_VERIFY_REST`), which reads every run afresh.
 */
export const keptRun = (ks: Keyspace, id: string, stamp: number | undefined, verify: boolean) => {
  const kept = heldBy(ks).get(id);
  if (stamp === undefined) heldBy(ks).delete(id);
  return keptRunOf({ kept: kept?.stamp, stamp, verify }) === 'kept' ? kept?.run : undefined;
};

/**
 * Keep `run`, frozen, as composed from the row stamped `stamp`.
 * @param ks The keyspace the run is read from.
 * @param id The run's name.
 * @param stamp The `stamp_revision` of the row the run was composed from.
 * @param run The run composed, before the store's pause.
 */
export const keepRun = (ks: Keyspace, id: string, stamp: number, run: Run) => {
  heldBy(ks).set(id, { stamp, run: frozen(run) });
  return run;
};

/**
 * Let go of every run kept that is not among `ids`: a run deleted or pruned from the store is not held.
 * @param ks The keyspace the runs are read from.
 * @param ids The names of the runs the store lists.
 */
export const sweepKept = (ks: Keyspace, ids: readonly string[]) => {
  const held = heldBy(ks);
  const listed = new Set(ids);
  for (const id of held.keys()) if (!listed.has(id)) held.delete(id);
};

/**
 * How many runs the memo of `ks` holds: what a test reads to see that a run let go is no longer held.
 * @param ks The keyspace the runs are read from.
 * @public
 */
export const keptCount = (ks: Keyspace) => heldBy(ks).size;
