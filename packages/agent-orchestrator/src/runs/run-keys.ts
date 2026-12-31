/**
 * The keys a write of a run is announced under: a run's row at `/registry/runs/<id>`, which wakes the run controller, and its
 * forgetting marker at `/registry/run_forgetting/<id>`; its status write is announced at `/registry/runstatus/<id>`, which names no run.
 * The names a person reads are `run-names.ts`'s. Pure.
 */
import type { FirstSegment, RunOfKey } from '../../contracts/run-of-key.contract.ts';

/** Where every run's record is: a run's key is its id beneath it. */
export const RUNS_PREFIX = '/registry/runs/';

/**
 * Where every card's claim was in the old layout: a claim's key is its card's name beneath it, a key no record holds now.
 */
export const CLAIMS_PREFIX = '/registry/claims/';

/** Where every run's asks were in the old layout, each run's under its id: a key no record holds now. */
export const ASKS_PREFIX = '/registry/asks/';

/**
 * Where a write of every run's observed status is announced: a status's key is its run's id beneath it, written by the daemon's pass
 * alone.
 */
export const RUNSTATUS_PREFIX = '/registry/runstatus/';

/**
 * The key of a run's record.
 * @param id The run's id.
 */
export const runKey = (id: string) => `${RUNS_PREFIX}${id}`;

/**
 * The key of a run's observed status record.
 * @param id The run's id.
 */
export const runStatusKey = (id: string) => `${RUNSTATUS_PREFIX}${id}`;

/**
 * Where every run's markers are, each run's under its id: its cancellation, pruning, hold, assignee, labels, refresh ask and the words
 * said to its
 * steps.
 */
export const RUNMARKS_PREFIX = '/registry/runmarks/';

/**
 * Where the markers `nemia delete runs` kept of the runs it forgot were, before they were rows of `run_forgetting`: a key no record
 * holds now.
 */
export const FORGETTING_PREFIX = '/registry/forgetting/';

/** Where every marker `nemia delete runs` keeps of a run it forgets is announced: its key is the run's id beneath it. */
export const RUN_FORGETTING_PREFIX = '/registry/run_forgetting/';

/**
 * The markers a run carries by a key of their own, each the text its file held: called off, pruned, held, who lifted a hold,
 * the holds lifted, assigned, how an assignee ended, labelled, asked to refresh, released from its waiters' waits (`nemia release`), and
 * the transcripts let go of.
 */
export const RUN_MARKERS = [
  'letGo',
  'cancelled',
  'pruned',
  'hold',
  'unheld',
  'lifted',
  'assignee',
  'unassigned',
  'labels',
  'refresh',
  'released',
] as const;

/** One of a run's markers. */
export type RunMarker = (typeof RUN_MARKERS)[number];

/** The prefixes of the keys that name a run, its id the first segment after each. */
const RUN_NAMING_PREFIXES = [RUNS_PREFIX, RUN_FORGETTING_PREFIX] as const;

/**
 * The text of `rest` up to its first slash, or all of it where it has none (`contracts/run-of-key.contract.ts`).
 * @param rest A path.
 * @public
 */
export const firstSegment: FirstSegment = (rest) => {
  const slash = rest.indexOf('/');
  return slash < 0 ? rest : rest.slice(0, slash);
};

/**
 * Which run a key the store wrote names, if any (`contracts/run-of-key.contract.ts`): its first segment under a prefix of a run's records.
 * @param key The key the store wrote.
 */
export const runOfKey: RunOfKey = (key) => {
  for (const prefix of RUN_NAMING_PREFIXES) {
    if (!key.startsWith(prefix)) continue;
    const rest = key.slice(prefix.length);
    const id = firstSegment(rest);
    return id.length > 0 ? id : null;
  }
  return null;
};
