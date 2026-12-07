/**
 * The runs as a list of objects (`RunList`, from `objects`), and one run read in its namespace. A run's namespace is its factory,
 * `default` for one that names none (`runNamespace`, run-list.ts). A list is answered from the status cache (`statusSnapshot`,
 * status-cache.store.ts), the memory of every run's last observed status record (`/registry/runstatus/<id>`, `run-status/`) that the
 * run controller writes: it makes no read of the store, and judges no run.
 *
 * A list keeps the runs of its namespace (every run where none is given), then those its label selectors take off the record's whole
 * map (`labels`), sorts them by name and cuts its page (`pageOf`) off the cache's rows, and only then decodes the records of the page
 * into their objects, each at its record's revision, the list's own at the revision the cache stands at. A run the controller could not
 * judge is no `Run`: it is left out of `items` and named in `unjudged` with why, never dropped with no word.
 *
 * A list asked by a field (`?fieldSelector=status.state…`, `runStateSelector`, or `status.outcome…`, `runOutcomeSelector`) is the board's:
 * it counts the runs its namespace and labels keep by state (`metadata.counts`) before it selects (`selectorTakes`) and pages, orders
 * by name — or, for a selector that takes finished runs alone (`status.state=finished`, `status.outcome=<outcome>`), newest first by
 * when their work stopped (`finishedBefore`, its own token) — and lays the frame's parts on each run's status, measured to
 * `metadata.asOf` (`servedStatus`). A plain list carries none of it.
 */
import { Effect } from 'effect';
import { RUN_OUTCOMES, RUN_STATES, type Run as RunObject, type RunList, type RunOutcome, type RunState, type RunUnjudged } from 'objects';
import { Invalid, Missing } from '../refusal/refusal.ts';
import { parseSelectors, selectsLabels } from '../watch/selector.ts';
import { listOf, selectorsRefused } from '../object/listed.verb.ts';
import { pageOf } from '../object/page.ts';
import { recordIn } from '../run-status/run-status.store.ts';
import { servedStatus } from '../run-status/index.ts';
import { statusSnapshot, type StatusEntry } from '../run-status/status-cache.store.ts';
import {
  byFinishedPlace,
  finishedPageOf,
  runNamespace,
  runOutcomeSelector,
  type RunSelector,
  runStateSelector,
  selectorTakes,
} from './run-list.ts';

export { runNamespace };

/**
 * What a list of runs is asked: its namespace (none for every run), `?limit=`, `?continue=`, its label selectors, OR'd, and its
 * `?fieldSelector=`, the runs in one state (`runStateSelector`) or the finished runs of one outcome (`runOutcomeSelector`).
 */
export type RunQuery = {
  readonly namespace?: string | undefined;
  readonly limit?: number | null | undefined;
  readonly continue?: string | undefined;
  readonly labelSelector?: readonly string[] | undefined;
  readonly fieldSelector?: string | undefined;
};

/** The words of `words` said as a person lists them: `a, b or c`. */
const oneOf = (words: readonly string[]) => `${words.slice(0, -1).join(', ')} or ${words.at(-1)}`;

/** The selector `query.fieldSelector` spells, none where it is not given, or `Invalid` naming every form it takes. */
const fieldSelectorOf = (query: RunQuery) => {
  if (query.fieldSelector === undefined) return undefined;
  return (
    runStateSelector(query.fieldSelector) ??
    runOutcomeSelector(query.fieldSelector) ??
    new Invalid({
      message: `fieldSelector ${JSON.stringify(query.fieldSelector)} is no selector of the runs: pass one term, on the run's state, status.state=<state>, status.state==<state> or status.state!=<state>, the state one of ${oneOf(RUN_STATES)}, or on a finished run's outcome, status.outcome=<outcome>, status.outcome==<outcome> or status.outcome!=<outcome>, the outcome one of ${oneOf(RUN_OUTCOMES)}; or leave fieldSelector out to list every run`,
    })
  );
};

/** A run of a list as the cache holds it: its id, its entry, and what a list asked by state selects, orders and counts by. */
type Listed = {
  readonly id: string;
  readonly entry: StatusEntry;
  readonly state: RunState;
  readonly outcome: RunOutcome | null;
  readonly name: string;
  readonly finishedAt: string;
};

/** The runs the cache holds, as a list reads them: a finished run's outcome and finish, a run not finished carrying neither. */
const listedOf = (entries: ReadonlyMap<string, StatusEntry>) =>
  [...entries].map(([id, entry]) => {
    const { row } = entry;
    const finished = row.state === 'finished';
    return {
      id,
      entry,
      state: row.state,
      outcome: finished ? row.outcome : null,
      name: id,
      finishedAt: finished ? (row.finishedAt ?? row.creationTimestamp) : row.creationTimestamp,
    } satisfies Listed;
  });

/**
 * The runs of `query.namespace` (every run where none is given) that its label selectors keep, sorted by name, or `Invalid` for a label
 * selector that is not one.
 */
const keptOf = (runs: readonly Listed[], query: RunQuery) => {
  const selectors = query.labelSelector ?? [];
  const refused = selectorsRefused(selectors, 'run');
  if (refused !== undefined) return refused;
  const { namespace } = query;
  const parsed = parseSelectors(selectors);
  return runs
    .filter(
      ({ entry: { row } }) =>
        (namespace === undefined || row.namespace === namespace) && (parsed.length === 0 || selectsLabels(parsed, row.labels)),
    )
    .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
};

/** A run of a page: its object, decoded off its record at the record's revision, or why it is none. */
type Answered = { readonly item: RunObject } | { readonly unjudged: RunUnjudged };

/**
 * One run of a page answered off its entry: a status decoded and served as the list says it (`servedStatus`, the frame laid where `asOf`
 * is given), or a run left unjudged named with why.
 * @param one The run as the cache holds it.
 * @param asOf The instant a list asked by state is read at, in epoch ms, or undefined for a plain list.
 */
const answeredOf = (one: Listed, asOf: number | undefined) => {
  const { row, text } = one.entry;
  const record = recordIn(text);
  if (record === null || 'unjudged' in record)
    return {
      unjudged: {
        name: one.id,
        namespace: row.namespace,
        error: record !== null && 'unjudged' in record ? record.unjudged.error : 'its record of the observed status does not read',
        ...(record !== null && 'unjudged' in record ? { steps: [...record.unjudged.steps] } : {}),
        ...(asOf === undefined ? {} : { state: row.state }),
      },
    } satisfies Answered;
  return {
    item: {
      apiVersion: 'nemia/v1',
      kind: 'Run',
      metadata: { ...record.metadata, resourceVersion: String(row.revision) },
      spec: record.spec,
      status: servedStatus(record, asOf),
    },
  } satisfies Answered;
};

/** The objects and the unjudged runs `page` answers. */
const pageAnswered = (page: readonly Listed[], asOf: number | undefined) => {
  const items: RunObject[] = [];
  const unjudged: RunUnjudged[] = [];
  for (const one of page) {
    const answer = answeredOf(one, asOf);
    if (answer.item !== undefined) items.push(answer.item);
    else if (answer.unjudged !== undefined) unjudged.push(answer.unjudged);
  }
  return { items, unjudged };
};

/** How many of `listed` are in each state. */
const countsOf = (listed: readonly Listed[]) => {
  const counts = { waiting: 0, inFlight: 0, finished: 0 };
  for (const { state } of listed) counts[state]++;
  return counts;
};

/**
 * A page of the runs (`RunList`), answered from the status cache alone (`statusSnapshot`): no run is read or judged, no file of the store
 * read. `Invalid` for a selector, a limit or a token that is not one. Asked by a field (`fieldSelector`), every run the namespace and
 * labels keep is counted by state, then those the selector takes are ordered and paged, and each of the page is laid with the frame.
 * Everything between the snapshot and the answer is synchronous, so the cache cannot move under it.
 * @param query What the list is asked: its namespace, limit, continue token, label selectors and field selector.
 */
export const runList = Effect.fn('runList')(function* (query: RunQuery) {
  const field = fieldSelectorOf(query);
  if (field instanceof Invalid) return yield* Effect.fail(field);
  const { entries, head } = yield* statusSnapshot();
  const kept = keptOf(listedOf(entries), query);
  if (kept instanceof Invalid) return yield* Effect.fail(kept);
  const asked = { limit: query.limit ?? null, continue: query.continue };
  if (field === undefined) {
    const page = pageOf(kept, ({ name }) => name, asked);
    if (page instanceof Invalid) return yield* Effect.fail(page);
    const { items, unjudged } = pageAnswered(page.items, undefined);
    const answered: RunList = { ...listOf('Run', page, items, String(head)), ...(unjudged.length ? { unjudged } : {}) };
    return answered;
  }
  return yield* byState(kept, asked, field, head);
});

/** The list asked by a field: counted by state, selected, ordered and paged, each run of the page laid with the frame at `now`. */
const byState = Effect.fnUntraced(function* (
  kept: readonly Listed[],
  asked: { readonly limit: number | null; readonly continue: string | undefined },
  field: RunSelector,
  head: number,
) {
  const now = Date.now();
  const counts = countsOf(kept);
  const selected = kept.filter((one) => selectorTakes(field, one));
  const finishedOrder = field.equal && ('outcome' in field || field.state === 'finished');
  const page = finishedOrder ? finishedPageOf([...selected].sort(byFinishedPlace), asked) : pageOf(selected, ({ name }) => name, asked);
  if (page instanceof Invalid) return yield* Effect.fail(page);
  const { items, unjudged } = pageAnswered(page.items, now);
  const list = listOf('Run', page, items, String(head));
  return {
    ...list,
    metadata: { ...list.metadata, counts, asOf: new Date(now).toISOString() },
    ...(unjudged.length ? { unjudged } : {}),
  } satisfies RunList;
});

/**
 * Whether `run` is in `namespace`: `Missing` where it is not, in the words of a run no name matches, since a run is in exactly one
 * namespace and a read or an action addressed under another finds none.
 * @param run The run read: its id, and the factory its record names.
 * @param namespace The namespace a read or an action addressed the run under.
 */
export const runIn = (run: { readonly id: string; readonly factory?: string | undefined }, namespace: string) =>
  runNamespace(run.factory) === namespace
    ? Effect.void
    : Effect.fail(
        new Missing({
          message: `no run ${run.id} in the namespace ${namespace}: it is in ${runNamespace(run.factory)}, its factory's — address it under /api/namespaces/${runNamespace(run.factory)}/runs/${run.id}, or list the runs at /api/runs`,
        }),
      );
