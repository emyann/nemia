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
 * A list asked by a field (`?fieldSelector=status.state…`, `runStateSelector`, `status.outcome…`, `runOutcomeSelector`, or
 * `status.owes=<duty>`, `runOwesSelector`) is the board's, and a program's that looks for its work:
 * it counts the runs its namespace and labels keep by state (`metadata.counts`, `GROUP BY state`) before it selects
 * (`takenBy`) and pages, orders by name — or, for a selector that takes finished runs alone (`status.state=finished`,
 * `status.outcome=<outcome>`), newest first by when their work stopped (`finished_ms`, its own token) — and lays the frame's parts on each
 * run's status, measured to `metadata.asOf` (`servedStatus`). A plain list carries none of it.
 */
import { Effect, Schema } from 'effect';
import { ENDED } from '../runs/ended.ts';
import { OWES, OWES_OF, teardownIn } from '../runs/run-lists.store.ts';
import { DUTIES_OF, dutiesFrom } from '../runs/duties.store.ts';
import { dutyTelling } from '../duty/duty.verb.ts';
import type { DutyTold } from '../duty/index.ts';
import { RunDoor } from '../runs/runs.store.ts';
import { leftGoing, teardownOf } from '../teardown/index.ts';
import { StoreRoot } from '../config/root.store.ts';
import { keyspaceAt, keyspaceFile, type Cell } from '../keyspace/keyspace.store.ts';
import { labelsWhere } from '../keyspace/labels.store.ts';
import {
  LIST_PAGE,
  RUN_OUTCOMES,
  RUN_STATES,
  type Run as RunObject,
  type RunList,
  type RunState,
  type RunUnjudged,
  WorkLeft,
} from 'objects';
import { Invalid, NotFound } from '../refusal/refusal.ts';
import { parseSelectors } from '../watch/selector.ts';
import { listOf, selectorsRefused } from '../object/listed.verb.ts';
import { badLimit, continuedAfter, continueToken, pageSizeOf } from '../object/page.ts';
import { WORK_LEFT_OF } from '../store-files/folders.store.ts';
import { ASKS_OF, stepsAsked } from '../runs/asks-beside.store.ts';
import { recordIn } from '../run-status/run-status.store.ts';
import { servedStatus } from '../run-status/index.ts';
import {
  finishedAfter,
  finishedToken,
  runNamespace,
  runOutcomeSelector,
  runOwesSelector,
  type RunSelector,
  runStateSelector,
} from './run-list.ts';

export { runNamespace };

/**
 * What a list of runs is asked: its namespace (none for every run), `?limit=`, `?continue=`, its label selectors, OR'd, and its
 * `?fieldSelector=`, the runs in one state (`runStateSelector`) the finished runs of one outcome (`runOutcomeSelector`) or those that owe
 * a duty (`runOwesSelector`); and the `names` of the runs it keeps to, none of them for an empty list, which a watch that knows what
 * moved asks alone.
 */
export type RunQuery = {
  readonly namespace?: string | undefined;
  readonly limit?: number | null | undefined;
  readonly continue?: string | undefined;
  readonly labelSelector?: readonly string[] | undefined;
  readonly fieldSelector?: string | undefined;
  readonly names?: readonly string[] | undefined;
};

/** The words of `words` said as a person lists them: `a, b or c`. */
const oneOf = (words: readonly string[]) => `${words.slice(0, -1).join(', ')} or ${words.at(-1)}`;

/** The selector `query.fieldSelector` spells, none where it is not given, or `Invalid` naming every form it takes. */
const fieldSelectorOf = (query: RunQuery) => {
  if (query.fieldSelector === undefined) return undefined;
  return (
    runStateSelector(query.fieldSelector) ??
    runOutcomeSelector(query.fieldSelector) ??
    runOwesSelector(query.fieldSelector) ??
    new Invalid({
      details: { causes: [{ reason: 'FieldValueNotSupported', field: 'query.fieldSelector' }] },
      message: `fieldSelector ${JSON.stringify(query.fieldSelector)} is no selector of the runs: pass one term, on the run's state, status.state=<state>, status.state==<state> or status.state!=<state>, the state one of ${oneOf(RUN_STATES)}, or on a finished run's outcome, status.outcome=<outcome>, status.outcome==<outcome> or status.outcome!=<outcome>, the outcome one of ${oneOf(RUN_OUTCOMES)}, or on a duty of its factory's programs it owes, status.owes=<duty>, status.owes==<duty> or status.owes!=<duty>; or leave fieldSelector out to list every run`,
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
  readonly ended: number;
  readonly teardown: string | null;
  readonly duties: string | null;
  readonly owes: string;
  readonly asks: string | null;
  readonly work_left: string;
};

/**
 * The condition and parameters that keep the runs of `query.namespace` its label selectors take and that have a status, among
 * `query.names` where they are given, or `Invalid` for a selector that is not one.
 */
const keptOf = (query: RunQuery) => {
  const selectors = query.labelSelector ?? [];
  const refused = selectorsRefused(selectors, 'run');
  if (refused !== undefined) return refused;
  const labels = labelsWhere('runs', 'runs', parseSelectors(selectors));
  const params: Cell[] = [];
  const parts = ['runs.status IS NOT NULL'];
  if (query.namespace !== undefined) {
    parts.push('runs.run_namespace = ?');
    params.push(query.namespace);
  }
  if (query.names !== undefined) {
    parts.push("runs.namespace = '' AND runs.name IN (SELECT value FROM json_each(?))");
    params.push(JSON.stringify(query.names));
  }
  parts.push(labels.text);
  params.push(...labels.params);
  return { text: parts.join(' AND '), params };
};

/** A run of a page: its object, decoded off its status at the row's revision, or why it is none. */
type Answered = { readonly item: RunObject } | { readonly unjudged: RunUnjudged };

/** The names the `owes` column holds. */
const namesIn = Schema.decodeUnknownSync(Schema.fromJsonString(Schema.Array(Schema.String)));

/** What the `work_left` column holds. */
const workLeftIn = Schema.decodeUnknownSync(
  Schema.fromJsonString(Schema.Array(Schema.Struct({ task: Schema.String, ...WorkLeft.fields }))),
);

/**
 * `steps` with what the current try of each left in its work folder laid on it, off the row's `work_left`, and when `teardown` says it
 * goes.
 */
const leftLaid = (steps: RunObject['status']['steps'], column: string, teardown: RunObject['status']['teardown']) => {
  const byTask = new Map(workLeftIn(column).map(({ task, ...left }) => [task, left]));
  if (byTask.size === 0) return steps;
  return steps.map((step) => {
    const left = byTask.get(step.taskId ?? '');
    return left === undefined ? step : leftGoing({ ...step, workLeft: left }, teardown);
  });
};

/** What a run's `teardown` says is off the disk: its worktrees, or its work folder, once Nemia's own duty of them is done. */
const goneOf = (teardown: RunObject['status']['teardown']) => {
  const done = (name: string) =>
    teardown?.duties.some((duty) => duty.name === name && duty.holder === 'nemia' && duty.state === 'done') ?? false;
  return { ...(done('worktree') ? { worktrees: false } : {}), ...(done('work') ? { work: false } : {}) };
};

/**
 * One run of a page answered off its row: a status decoded and served as the list says it (`servedStatus`, the frame laid where `asOf`
 * is given) with where its teardown stands, what it owes and what a person asked of its steps laid over it, or a run left unjudged named
 * with why. Its worktrees and work folder are off the disk once the teardown's duty of them is done (`goneOf`), whatever the status
 * recorded: a teardown moves no stamp, so a run at rest is not judged again after it.
 * @param row The run's row.
 * @param asOf The instant a list asked by state is read at, in epoch ms, or undefined for a plain list.
 * @param told What the duties of its factory's programs are told against.
 */
const answeredOf = (row: PageRow, asOf: number | undefined, told: DutyTold) => {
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
  const status = servedStatus(record, asOf);
  const teardown = teardownOf(
    {
      ended: row.ended === 1,
      left: record.spec.place === 'folder' ? 'work' : record.spec.isolate === true ? 'worktree' : null,
      found: teardownIn(row.teardown),
      duties: dutiesFrom(row.duties),
    },
    told,
  );
  return {
    item: {
      apiVersion: 'nemia/v1',
      kind: 'Run',
      metadata: { ...record.metadata, resourceVersion: String(row.revision) },
      spec: record.spec,
      status: {
        ...status,
        steps: leftLaid(row.asks === null ? record.status.steps : [...stepsAsked(record.status.steps, row.asks)], row.work_left, teardown),
        onDisk: { ...status.onDisk, ...goneOf(teardown) },
        teardown,
        owes: [...namesIn(row.owes)],
      },
    },
  } satisfies Answered;
};

/** The objects and the unjudged runs of the page `rows`, each decoded in the order of `names`. */
const pageAnswered = Effect.fnUntraced(function* (names: readonly string[], rows: readonly PageRow[], asOf: number | undefined) {
  const telling = yield* dutyTelling(rows.map((row) => ({ duties: dutiesFrom(row.duties) })));
  const byName = new Map(rows.map((row) => [row.name, row]));
  const items: RunObject[] = [];
  const unjudged: RunUnjudged[] = [];
  for (const name of names) {
    const row = byName.get(name);
    if (row === undefined) continue;
    const answer = answeredOf(row, asOf, telling({ id: row.name, ended: row.ended === 1, factory: row.run_namespace }));
    if (answer.item !== undefined) items.push(answer.item);
    else if (answer.unjudged !== undefined) unjudged.push(answer.unjudged);
  }
  return { items, unjudged };
});

/** The finished state of a row as a query says it: its outcome where it is finished, none for a run not finished. */
const OUTCOME = "(CASE WHEN runs.state = 'finished' THEN runs.outcome END)";

/** The condition and parameters of the runs a field selector takes. */
const takenBy = (field: RunSelector) => {
  if ('owes' in field) return { text: field.equal ? OWES : `NOT ${OWES}`, params: [field.owes] as Cell[] };
  if ('state' in field) return { text: field.equal ? 'runs.state = ?' : 'runs.state != ?', params: [field.state] as Cell[] };
  return {
    text: field.equal ? "runs.state = 'finished' AND runs.outcome = ?" : `(${OUTCOME} IS NULL OR ${OUTCOME} != ?)`,
    params: [field.outcome] as Cell[],
  };
};

/** The condition and parameters of the runs past the place a page starts after: none where it starts at the first. */
const pastOf = (after: string | { readonly name: string; readonly finishedAt: string } | undefined) => {
  if (after === undefined) return { text: [] as string[], params: [] as Cell[] };
  if (typeof after === 'string') return { text: ['runs.name > ?'], params: [after] as Cell[] };
  const at = Date.parse(after.finishedAt);
  return { text: ['(runs.finished_ms < ? OR (runs.finished_ms = ? AND runs.name > ?))'], params: [at, at, after.name] as Cell[] };
};

/** The place a page continues after, as its token says it, or why the token is refused. */
const continuedPast = (token: string, finishedOrder: boolean) => (finishedOrder ? finishedAfter(token) : continuedAfter(token));

/**
 * What a count by state and a page of finished runs say after the table they read, which holds them to the index that is already in the
 * order they ask (state, then newest first), of one factory where the list names one: SQLite, left to choose, takes another once it has
 * statistics, which looks up every row or sorts them. A list that names its runs reads those rows alone, by their names.
 * @param query What the list is asked.
 */
const byState = (query: RunQuery) => {
  if (query.names !== undefined) return '';
  return ` INDEXED BY ${query.namespace === undefined ? 'runs_finished_index' : 'runs_namespace_finished_index'}`;
};

/** The namespace every row of `runs` is in, said so that a page in the order of names is searched by the primary key, in its order. */
const KEYED = "runs.namespace = ''";

/**
 * One page of the runs kept and taken, read as queries: the names of the page, its rows, what is after it and the token of the next.
 * @param keyspace The keyspace read.
 * @param where The condition the runs are kept and taken by.
 * @param asked The page's limit, and the token it continues from.
 * @param finished What a page of finished runs, newest first, says after the table (`byState`), or undefined for one in the order of names.
 */
const pagedOf = Effect.fnUntraced(function* (
  keyspace: { readonly rows: { readonly all: <A extends object>(text: string, params?: readonly Cell[]) => Effect.Effect<readonly A[]> } },
  where: { readonly text: string; readonly params: readonly Cell[] },
  asked: { readonly limit: number | null; readonly continue: string | undefined },
  finished: string | undefined,
) {
  const finishedOrder = finished !== undefined;
  const by = finished ?? '';
  const kept = finishedOrder ? where.text : `${KEYED} AND ${where.text}`;
  const size = pageSizeOf(asked.limit, LIST_PAGE);
  if (size === undefined) return badLimit(asked.limit);
  const after = asked.continue === undefined ? undefined : continuedPast(asked.continue, finishedOrder);
  if (after instanceof Invalid) return after;
  const past = pastOf(after);
  const cond: string[] = [kept, ...past.text];
  const params: Cell[] = [...where.params, ...past.params];
  const order = finishedOrder ? 'runs.finished_ms DESC, runs.name' : 'runs.name';
  const listed = yield* keyspace.rows.all<{ readonly name: string; readonly finished_ms: number | null }>(
    `SELECT runs.name, runs.finished_ms FROM runs${by} WHERE ${cond.join(' AND ')} ORDER BY ${order} LIMIT ?`,
    [...params, size + 1],
  );
  const more = listed.length > size;
  const page = listed.slice(0, size);
  const last = page.at(-1);
  let remaining = 0;
  if (more && last !== undefined) {
    const tail = pastOf(finishedOrder ? { name: last.name, finishedAt: new Date(last.finished_ms ?? 0).toISOString() } : last.name);
    const [count] = yield* keyspace.rows.all<{ readonly n: number }>(
      `SELECT COUNT(*) AS n FROM runs${by} WHERE ${[kept, ...tail.text].join(' AND ')}`,
      [...where.params, ...tail.params],
    );
    remaining = count?.n ?? 0;
  }
  const rows: PageRow[] = [];
  const names = page.map((one) => one.name);
  if (names.length > 0)
    rows.push(
      ...(yield* keyspace.rows.all<PageRow>(
        `SELECT runs.name, runs.revision, runs.run_namespace, runs.state, runs.status, runs.finished_ms, ${ENDED} AS ended, runs.teardown, ${DUTIES_OF}, ${OWES_OF}, ${ASKS_OF}, ${WORK_LEFT_OF} FROM runs WHERE runs.namespace = '' AND runs.name IN (${names.map(() => '?').join(', ')})`,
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
 * @param query What the list is asked: its namespace, limit, continue token, label selectors, field selector and names.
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
    const page = yield* pagedOf(keyspace, kept, asked, undefined);
    if (page instanceof Invalid) return yield* Effect.fail(page);
    const { items, unjudged } = yield* pageAnswered(page.names, page.rows, undefined);
    const answered: RunList = { ...listOf('Run', page, items, String(head)), ...(unjudged.length ? { unjudged } : {}) };
    return answered;
  }
  const now = Date.now();
  const counts = { waiting: 0, inFlight: 0, onParts: 0, finished: 0 };
  for (const row of yield* keyspace.rows.all<{ readonly state: RunState; readonly n: number }>(
    `SELECT runs.state, COUNT(*) AS n FROM runs${byState(query)} WHERE ${kept.text} GROUP BY runs.state`,
    kept.params,
  ))
    counts[row.state] = row.n;
  const taken = takenBy(field);
  const finishedOrder = !('owes' in field) && field.equal && ('outcome' in field || field.state === 'finished');
  const page = yield* pagedOf(
    keyspace,
    { text: `${kept.text} AND ${taken.text}`, params: [...kept.params, ...taken.params] },
    asked,
    finishedOrder ? byState(query) : undefined,
  );
  if (page instanceof Invalid) return yield* Effect.fail(page);
  const { items, unjudged } = yield* pageAnswered(page.names, page.rows, now);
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
