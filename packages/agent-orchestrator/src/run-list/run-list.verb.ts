/**
 * The runs as a list of objects (`RunList`, from `objects`), and one run read in its namespace. A run's namespace is its factory,
 * `default` for one that names none (`runNamespace`, run-list.ts). A list is answered by queries of the `runs` table, whose rows hold the
 * status the run controller wrote (`run-status/`) in columns a query selects, counts, orders and pages by: it judges no run and decodes
 * only the status of each run of the page it returns.
 *
 * A list keeps the runs of its namespace (every run where none is given, its `run_namespace` column), then those its label selectors
 * take (`labelsWhere`, over the `labels` table the status write fills with the run's whole map), sorts them by name and cuts its page
 * (`pageOf`'s rule, as a keyset: `name > <token's>`), and only then decodes the statuses of the page into their objects, each at its row's
 * revision, the list's own at the store's head. A run the controller could not judge is no `Run`: it is left out of `items` and named in
 * `unjudged` with why, never dropped with no word.
 *
 * A list asked by a field (`?fieldSelector=status.state…`, `runStateSelector`, or `status.outcome…`, `runOutcomeSelector`) is the board's:
 * it counts the runs its namespace and labels keep by state (`metadata.counts`, `GROUP BY state`) before it selects
 * (`takenBy`) and pages, orders by name — or, for a selector that takes finished runs alone (`status.state=finished`,
 * `status.outcome=<outcome>`), newest first by when their work stopped (`finished_ms`, its own token) — and lays the frame's parts on each
 * run's status, measured to `metadata.asOf` (`servedStatus`). A plain list carries none of it.
 */
import { Effect } from 'effect';
import type { RunPhase } from '../phase/phase.ts';
import { teardownIn } from '../runs/run-lists.store.ts';
import { RunDoor } from '../runs/runs.store.ts';
import { teardownOf } from '../teardown/index.ts';
import { StoreRoot } from '../config/root.store.ts';
import { keyspaceAt, keyspaceFile, type Cell } from '../keyspace/keyspace.store.ts';
import { labelsWhere } from '../keyspace/labels.store.ts';
import { LIST_PAGE, RUN_OUTCOMES, RUN_STATES, type Run as RunObject, type RunList, type RunState, type RunUnjudged } from 'objects';
import { Invalid, NotFound } from '../refusal/refusal.ts';
import { parseSelectors } from '../watch/selector.ts';
import { listOf, selectorsRefused } from '../object/listed.verb.ts';
import { badLimit, continuedAfter, continueToken, pageSizeOf } from '../object/page.ts';
import { recordIn } from '../run-status/run-status.store.ts';
import { servedStatus } from '../run-status/index.ts';
import { finishedAfter, finishedToken, runNamespace, runOutcomeSelector, type RunSelector, runStateSelector } from './run-list.ts';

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
      details: { causes: [{ reason: 'FieldValueNotSupported', field: 'query.fieldSelector' }] },
      message: `fieldSelector ${JSON.stringify(query.fieldSelector)} is no selector of the runs: pass one term, on the run's state, status.state=<state>, status.state==<state> or status.state!=<state>, the state one of ${oneOf(RUN_STATES)}, or on a finished run's outcome, status.outcome=<outcome>, status.outcome==<outcome> or status.outcome!=<outcome>, the outcome one of ${oneOf(RUN_OUTCOMES)}; or leave fieldSelector out to list every run`,
    })
  );
};

/** A run of a page as its row holds it: its name and revision, its namespace, its state, and its status, the one column a page decodes. */
type PageRow = {
  readonly name: string;
  readonly revision: number;
  readonly run_namespace: string;
  readonly state: RunState;
  readonly status: string;
  readonly finished_ms: number | null;
  readonly phase: RunPhase;
  readonly teardown: string | null;
};

/**
 * The condition and parameters that keep the runs of `query.namespace` its label selectors take and that have a status, or `Invalid`
 * for a selector that is not one.
 */
const keptOf = (query: RunQuery) => {
  const selectors = query.labelSelector ?? [];
  const refused = selectorsRefused(selectors, 'run');
  if (refused !== undefined) return refused;
  const labels = labelsWhere('runs', 'r', parseSelectors(selectors));
  const params: Cell[] = [];
  const parts = ['r.status IS NOT NULL'];
  if (query.namespace !== undefined) {
    parts.push('r.run_namespace = ?');
    params.push(query.namespace);
  }
  parts.push(labels.text);
  params.push(...labels.params);
  return { text: parts.join(' AND '), params };
};

/** A run of a page: its object, decoded off its status at the row's revision, or why it is none. */
type Answered = { readonly item: RunObject } | { readonly unjudged: RunUnjudged };

/**
 * One run of a page answered off its row: a status decoded and served as the list says it (`servedStatus`, the frame laid where `asOf`
 * is given) with where its teardown stands laid over it, or a run left unjudged named with why.
 * @param row The run's row.
 * @param asOf The instant a list asked by state is read at, in epoch ms, or undefined for a plain list.
 */
const answeredOf = (row: PageRow, asOf: number | undefined) => {
  const record = recordIn(row.status);
  if (record === null || 'unjudged' in record)
    return {
      unjudged: {
        name: row.name,
        namespace: row.run_namespace,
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
      status: {
        ...servedStatus(record, asOf),
        teardown: teardownOf({
          ended: row.state === 'finished' || row.phase === 'failed' || row.phase === 'stopped',
          cuts: record.spec.isolate === true,
          found: teardownIn(row.teardown),
        }),
      },
    },
  } satisfies Answered;
};

/** The objects and the unjudged runs of the page `rows`, each decoded in the order of `names`. */
const pageAnswered = (names: readonly string[], rows: readonly PageRow[], asOf: number | undefined) => {
  const byName = new Map(rows.map((row) => [row.name, row]));
  const items: RunObject[] = [];
  const unjudged: RunUnjudged[] = [];
  for (const name of names) {
    const row = byName.get(name);
    if (row === undefined) continue;
    const answer = answeredOf(row, asOf);
    if (answer.item !== undefined) items.push(answer.item);
    else if (answer.unjudged !== undefined) unjudged.push(answer.unjudged);
  }
  return { items, unjudged };
};

/** The finished state of a row as a query says it: its outcome where it is finished, none for a run not finished. */
const OUTCOME = "(CASE WHEN r.state = 'finished' THEN r.outcome END)";

/** The condition and parameters of the runs a field selector takes. */
const takenBy = (field: RunSelector) => {
  if ('state' in field) return { text: field.equal ? 'r.state = ?' : 'r.state != ?', params: [field.state] as Cell[] };
  return {
    text: field.equal ? `${OUTCOME} = ?` : `(${OUTCOME} IS NULL OR ${OUTCOME} != ?)`,
    params: [field.outcome] as Cell[],
  };
};

/** The condition and parameters of the runs past the place a page starts after: none where it starts at the first. */
const pastOf = (after: string | { readonly name: string; readonly finishedAt: string } | undefined) => {
  if (after === undefined) return { text: [] as string[], params: [] as Cell[] };
  if (typeof after === 'string') return { text: ['r.name > ?'], params: [after] as Cell[] };
  const at = Date.parse(after.finishedAt);
  return { text: ['(r.finished_ms < ? OR (r.finished_ms = ? AND r.name > ?))'], params: [at, at, after.name] as Cell[] };
};

/** The place a page continues after, as its token says it, or why the token is refused. */
const continuedPast = (token: string, finishedOrder: boolean) => (finishedOrder ? finishedAfter(token) : continuedAfter(token));

/** One page of the runs kept and taken, read as queries: the names of the page, its rows, what is after it and the token of the next. */
const pagedOf = Effect.fnUntraced(function* (
  keyspace: { readonly rows: { readonly all: <A extends object>(text: string, params?: readonly Cell[]) => Effect.Effect<readonly A[]> } },
  where: { readonly text: string; readonly params: readonly Cell[] },
  asked: { readonly limit: number | null; readonly continue: string | undefined },
  finishedOrder: boolean,
) {
  const size = pageSizeOf(asked.limit, LIST_PAGE);
  if (size === undefined) return badLimit(asked.limit);
  const after = asked.continue === undefined ? undefined : continuedPast(asked.continue, finishedOrder);
  if (after instanceof Invalid) return after;
  const past = pastOf(after);
  const cond: string[] = [where.text, ...past.text];
  const params: Cell[] = [...where.params, ...past.params];
  const order = finishedOrder ? 'r.finished_ms DESC, r.name' : 'r.name';
  const listed = yield* keyspace.rows.all<{ readonly name: string; readonly finished_ms: number | null }>(
    `SELECT r.name, r.finished_ms FROM runs AS r WHERE ${cond.join(' AND ')} ORDER BY ${order} LIMIT ?`,
    [...params, size + 1],
  );
  const more = listed.length > size;
  const page = listed.slice(0, size);
  const last = page.at(-1);
  let remaining = 0;
  if (more && last !== undefined) {
    const tail = pastOf(finishedOrder ? { name: last.name, finishedAt: new Date(last.finished_ms ?? 0).toISOString() } : last.name);
    const [count] = yield* keyspace.rows.all<{ readonly n: number }>(
      `SELECT COUNT(*) AS n FROM runs AS r WHERE ${[where.text, ...tail.text].join(' AND ')}`,
      [...where.params, ...tail.params],
    );
    remaining = count?.n ?? 0;
  }
  const rows: PageRow[] = [];
  const names = page.map((one) => one.name);
  if (names.length > 0)
    rows.push(
      ...(yield* keyspace.rows.all<PageRow>(
        `SELECT r.name, r.revision, r.run_namespace, r.state, r.status, r.finished_ms, r.phase, r.teardown FROM runs AS r WHERE r.namespace = '' AND r.name IN (${names.map(() => '?').join(', ')})`,
        names,
      )),
    );
  const next =
    more && last !== undefined
      ? finishedOrder
        ? finishedToken({ name: last.name, finishedAt: new Date(last.finished_ms ?? 0).toISOString() })
        : continueToken(last.name)
      : undefined;
  return { names, rows, remainingItemCount: remaining, ...(next === undefined ? {} : { continue: next }) };
});

/**
 * A page of the runs (`RunList`), answered by queries of the `runs` table: no run is read or judged, no file of the store read, and only
 * the status of each run of the page decoded. `Invalid` for a selector, a limit or a token that is not one. Asked by a field
 * (`fieldSelector`), every run the namespace and labels keep is counted by state, then those the selector takes are ordered and paged, and
 * each of the page is laid with the frame.
 * @param query What the list is asked: its namespace, limit, continue token, label selectors and field selector.
 */
export const runList = Effect.fn('runList')(function* (query: RunQuery) {
  const field = fieldSelectorOf(query);
  if (field instanceof Invalid) return yield* Effect.fail(field);
  const kept = keptOf(query);
  if (kept instanceof Invalid) return yield* Effect.fail(kept);
  const keyspace = yield* keyspaceAt(keyspaceFile(yield* StoreRoot)).pipe(Effect.orDie);
  const head = yield* keyspace.head;
  const asked = { limit: query.limit ?? null, continue: query.continue };
  if (field === undefined) {
    const page = yield* pagedOf(keyspace, kept, asked, false);
    if (page instanceof Invalid) return yield* Effect.fail(page);
    const { items, unjudged } = pageAnswered(page.names, page.rows, undefined);
    const answered: RunList = { ...listOf('Run', page, items, String(head)), ...(unjudged.length ? { unjudged } : {}) };
    return answered;
  }
  const now = Date.now();
  const counts = { waiting: 0, inFlight: 0, finished: 0 };
  for (const row of yield* keyspace.rows.all<{ readonly state: RunState; readonly n: number }>(
    `SELECT r.state, COUNT(*) AS n FROM runs AS r WHERE ${kept.text} GROUP BY r.state`,
    kept.params,
  ))
    counts[row.state] = row.n;
  const taken = takenBy(field);
  const finishedOrder = field.equal && ('outcome' in field || field.state === 'finished');
  const page = yield* pagedOf(
    keyspace,
    { text: `${kept.text} AND ${taken.text}`, params: [...kept.params, ...taken.params] },
    asked,
    finishedOrder,
  );
  if (page instanceof Invalid) return yield* Effect.fail(page);
  const { items, unjudged } = pageAnswered(page.names, page.rows, now);
  const list = listOf('Run', page, items, String(head));
  return {
    ...list,
    metadata: { ...list.metadata, counts, asOf: new Date(now).toISOString() },
    ...(unjudged.length ? { unjudged } : {}),
  } satisfies RunList;
});

/**
 * How many runs wait on the person across every factory, as the board's list counts them (`metadata.counts.waiting`): one count of the
 * `runs` table by its state, no run read or judged, so it is asked as often as a run moves.
 */
export const runsWaiting = Effect.flatMap(RunDoor, (door) => door.runs.count({ waiting: true }));

/**
 * Whether `run` is in `namespace`: `NotFound` where it is not, in the words of a run no name matches, since a run is in exactly one
 * namespace and a read or an action addressed under another finds none.
 * @param run The run read: its id, and the factory its record names.
 * @param namespace The namespace a read or an action addressed the run under.
 */
export const runIn = (run: { readonly id: string; readonly factory?: string | undefined }, namespace: string) =>
  runNamespace(run.factory) === namespace
    ? Effect.void
    : Effect.fail(
        new NotFound({
          details: { kind: 'Run', name: run.id },
          message: `no run ${run.id} in the namespace ${namespace}: it is in ${runNamespace(run.factory)}, its factory's — address it under /api/namespaces/${runNamespace(run.factory)}/runs/${run.id}, or list the runs at /api/runs`,
        }),
      );
