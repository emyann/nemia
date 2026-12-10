/**
 * The keys a run's parts are named by: a run's row is announced at `/registry/runs/<id>` (what wakes the run controller, and the name of
 * its stats record, `/registry/runstats/<id>`, and of its forgetting marker, `/registry/run_forgetting/<id>`), its status write at
 * `/registry/runstatus/<id>`, which names no run. The rest are the places a person finds a part of a run by, as the keyspace of before the
 * tables laid them out and as the moved store's reader still answers them (`asks/<id>/<name>`, `runmarks/<id>/<marker>`, `claims/<card>`):
 * what `where`, `forget` and the files a refusal names say, and the prefixes the move (`moved.store.ts`) reads from Kine. Pure.
 */
import type { AskKey, AskOf } from '../record/record.ts';
import type { FirstSegment, RunOfKey } from '../../contracts/run-of-key.contract.ts';

/** Where every run's record is: a run's key is its id beneath it. */
export const RUNS_PREFIX = '/registry/runs/';

/** Where every card's claim was, and is named: a claim's key is its card's name beneath it. */
export const CLAIMS_PREFIX = '/registry/claims/';

/** Where every run's asks are, each run's under its id. */
export const ASKS_PREFIX = '/registry/asks/';

/**
 * Where a write of every run's observed status is announced: a status's key is its run's id beneath it, written by the daemon's pass
 * alone.
 */
export const RUNSTATUS_PREFIX = '/registry/runstatus/';

/** Where the writes the api took are recorded, a day's under its date (`audit.store.ts`): no loop is woken by one. */
export const AUDITEVENTS_PREFIX = '/registry/auditevents/';

/** Where every finished run's stats record is: a record's key is its run's id beneath it (`run-stats.store.ts`). */
export const RUNSTATS_PREFIX = '/registry/runstats/';

/**
 * The key of a run's record.
 * @param id The run's id.
 */
export const runKey = (id: string) => `${RUNS_PREFIX}${id}`;

/**
 * The key of a run's stats record.
 * @param id The run's id.
 */
export const runStatsKey = (id: string) => `${RUNSTATS_PREFIX}${id}`;

/**
 * The key of the claim a run's workflow node holds on the run it started: one child per node, or per part of the list a `forEach:` node
 * started a run for.
 * @param parent The id of the run the node is in.
 * @param node The workflow node's name.
 * @param part The name of the part the run was started for; absent for a node that starts one run.
 */
export const childClaimKey = (parent: string, node: string, part?: string) =>
  `${RUNMARKS_PREFIX}${parent}/started/${node}${part === undefined ? '' : `/${part}`}`;

/**
 * The key of a run's observed status record.
 * @param id The run's id.
 */
export const runStatusKey = (id: string) => `${RUNSTATUS_PREFIX}${id}`;

/**
 * The key of the claim a run holds on the card it was started from.
 * @param card The card's name.
 */
export const claimKey = (card: string) => `${CLAIMS_PREFIX}${card}`;

/**
 * Where a run's asks are, waiting and spent.
 * @param id The run's id.
 */
export const asksPrefix = (id: string) => `${ASKS_PREFIX}${id}/`;

/**
 * The key of a run's waiting ask.
 * @param id The run's id.
 * @param name The ask's name, as its file was named.
 */
export const askKeyOf = (id: string, name: string) => `${asksPrefix(id)}${name}`;

/**
 * The key of a run's spent ask, under `done/`.
 * @param id The run's id.
 * @param name The ask's name there, a `.<k>` after it where one spent before holds the plain name.
 */
export const askDoneKey = (id: string, name: string) => `${asksPrefix(id)}done/${name}`;

/** Each kind of ask by the word its name begins with, as its file was named. */
export const ASK_WORDS: Record<AskOf, string> = { try: 'retry', round: 'round', gate: 'approve', loop: 'accept', base: 'merge' };

/** The name of an ask, given which it is: its kind's word, its step and its number. */
export const askName = ({ of, step, n }: AskKey) => `${ASK_WORDS[of]}-${step}-${n}`;

/**
 * The key of a run's waiting ask, by which it is.
 * @param id The run's id.
 * @param key Which ask: its kind, its step and its number.
 */
export const askKey = (id: string, key: AskKey) => askKeyOf(id, askName(key));

/**
 * Where every run's markers are, each run's under its id: its cancellation, pruning, hold, assignee, labels, refresh ask and the words
 * said to its
 * steps.
 */
export const RUNMARKS_PREFIX = '/registry/runmarks/';

/**
 * Where the markers `nemia delete runs` kept of the runs it forgot were, before they were rows of `run_forgetting`: what the files' import
 * writes and the move reads.
 */
export const FORGETTING_PREFIX = '/registry/forgetting/';

/** Where every marker `nemia delete runs` keeps of a run it forgets is announced: its key is the run's id beneath it. */
export const RUN_FORGETTING_PREFIX = '/registry/run_forgetting/';

/**
 * The key of the marker `nemia delete runs` keeps of a run it forgets.
 * @param id The run's id.
 */
export const runForgettingKey = (id: string) => `${RUN_FORGETTING_PREFIX}${id}`;

/**
 * The markers a run carries by a key of their own, each the text its file held: called off, pruned, held, who lifted a hold, assigned,
 * how an assignee ended, labelled,
 * asked to refresh, and released from its waiters' waits (`nemia release`).
 */
export const RUN_MARKERS = ['cancelled', 'pruned', 'hold', 'unheld', 'assignee', 'unassigned', 'labels', 'refresh', 'released'] as const;

/** One of a run's markers. */
export type RunMarker = (typeof RUN_MARKERS)[number];

/**
 * Where a run's markers are.
 * @param id The run's id.
 */
export const runMarksPrefix = (id: string) => `${RUNMARKS_PREFIX}${id}/`;

/**
 * The key of one of a run's markers.
 * @param id The run's id.
 * @param marker Which marker.
 */
export const runMarkKey = (id: string, marker: RunMarker) => `${runMarksPrefix(id)}${marker}`;

/**
 * Where the words said to a run's steps before each was filed are, one record each.
 * @param id The run's id.
 */
export const saidPrefix = (id: string) => `${runMarksPrefix(id)}said/`;

/**
 * The key of the `n`th word said to a run's steps before it was filed.
 * @param id The run's id.
 * @param n The word's number, from 1 in the order kept.
 */
export const saidKey = (id: string, n: number) => `${saidPrefix(id)}${n}`;

/**
 * The key of the marker `nemia delete runs` wrote for a run it forgets.
 * @param id The run's id.
 */
export const forgettingKey = (id: string) => `${FORGETTING_PREFIX}${id}`;

/** The prefixes of the keys that name a run, its id the first segment after each. */
const RUN_NAMING_PREFIXES = [RUNS_PREFIX, RUNSTATS_PREFIX, RUN_FORGETTING_PREFIX] as const;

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
