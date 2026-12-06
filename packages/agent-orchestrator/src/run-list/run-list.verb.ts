/**
 * The runs as a list of objects (`RunList`, from `objects`), and one run read in its namespace. A run's namespace is its factory,
 * `default` for one that names none (`runNamespace`, run-list.ts). A list keeps the runs of its namespace (every run where none is
 * given), then those its label selectors take off the record's whole map (`selectedRuns`), sorts them by name and cuts its page
 * (`pageOf`) — all before any run is judged — and only then judges the runs of the page into their objects (`runList`), so a page
 * of `limit` costs at most `limit` judgements. A run a task of which does not read is no `Run`: it is left out of `items` and named in
 * `unjudged` with why, never dropped with no word. A run the daemon's pass has recorded (`/registry/runstatus/<id>`, `run-status/`) is
 * served from its record and not judged at all (only the records of the page are decoded; what a list asked by state counts and orders by
 * is each record's row, `runStatusRows`); one with no record yet is judged on demand and nothing is written.
 *
 * A list asked by a field (`?fieldSelector=status.state…`, `runStateSelector`, or `status.outcome…`, `runOutcomeSelector`) is the board's:
 * it judges every run its namespace and labels keep, to count them by state (`metadata.counts`) before it selects (`selectorTakes`) and
 * pages, orders by name — or, for a selector that takes finished runs alone (`status.state=finished`, `status.outcome=<outcome>`), newest
 * first by when their work stopped (`finishedBefore`, its own token) — and lays the frame's parts on each run's status, measured to
 * `metadata.asOf` (`framePartsOf`). A plain list carries none of it.
 */
import { isDeepStrictEqual } from 'node:util';
import type { BranchReader } from '../branches/branches.store.ts';
import { Effect } from 'effect';
import { RUN_OUTCOMES, RUN_STATES, type Run as RunObject, type RunList, type RunOutcome, type RunState, type RunUnjudged } from 'objects';
import type { Run } from '../run.ts';
import type { Engine } from '../runtime-client.ts';
import { finishedAtOf, kindOf, outcomeOf } from '../run-state/run-state.ts';
import { selectedRuns } from '../labels/labels.ts';
import { framed, framePartsOf, unjudgedStateOf } from '../runlist/runlist.verb.ts';
import { storeRunsListed, summaryOf, type SummaryHow } from '../summary/summary.verb.ts';
import { Invalid, Missing } from '../refusal/refusal.ts';
import { parseSelectors } from '../watch/selector.ts';
import { listOf, selectorsRefused } from '../object/listed.verb.ts';
import { pageOf } from '../object/page.ts';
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
import { diskPartsOf, type RunObjectAnswer, runMetadataOf, runObjectCore, type RunReads, withDiskParts } from '../object/run.verb.ts';
import { runStatusesHeld, runStatusRows, type StatusHeld, type StatusRow } from '../run-status/run-status.store.ts';
import { servedStatus, stateOfRecord } from '../run-status/index.ts';
import { readFailed, runReadingOf, stepsReadingOf } from '../object/read.verb.ts';
import { informedJudgements, keepObject, keptObject } from '../rest/informer.verb.ts';
import { folderReader } from '../summary/reads.verb.ts';
import type { Judgement, Judgements, JudgedOrWhy } from '../summary/judgement.verb.ts';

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

/** What a run listed needs for its list: its name, its factory, and what its whole map of labels is made of. */
type Listed = Pick<Run, 'id' | 'factory' | 'workflowDir' | 'labels'>;

/** Runs in the order a list answers them and a token reads them: by name, as `<` compares. */
const byName = (a: Listed, b: Listed) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

/**
 * The runs of `query.namespace` (every run where none is given) that its label selectors keep, sorted by name, or `Invalid` for a label
 * selector that is not one.
 */
const keptOf = <R extends Listed>(runs: readonly R[], query: RunQuery) => {
  const selectors = query.labelSelector ?? [];
  const refused = selectorsRefused(selectors, 'run');
  if (refused !== undefined) return refused;
  const { namespace } = query;
  const inNamespace = namespace === undefined ? runs : runs.filter((run) => runNamespace(run.factory) === namespace);
  return [...selectedRuns(inNamespace, parseSelectors(selectors))].sort(byName);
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

/**
 * A page of `runs` (`RunList`): those of `query.namespace` (every run where none is given) that its label selectors keep, sorted by
 * name, cut by its `limit` after its `continue`, then judged by `judge`, the page at once, an answer for each run in its order; one it
 * cannot judge named in `unjudged`. `Invalid` for a selector, a limit or a token that is not one, before any run is judged; a list asked
 * by state is `runList`'s, and refused here.
 */
export const runListOf = Effect.fn('runListOf')(function* <R extends Listed, E, S>(
  runs: readonly R[],
  query: RunQuery,
  judge: (page: readonly R[]) => Effect.Effect<readonly RunObjectAnswer[], E, S>,
) {
  const field = fieldSelectorOf(query);
  if (field instanceof Invalid) return yield* Effect.fail(field);
  if (field !== undefined) return yield* Effect.die(new Error('A list asked by state is judged whole by runList, never cut by runListOf.'));
  const kept = keptOf(runs, query);
  if (kept instanceof Invalid) return yield* Effect.fail(kept);
  const page = pageOf(kept, (run) => run.id, { limit: query.limit ?? null, continue: query.continue });
  if (page instanceof Invalid) return yield* Effect.fail(page);
  const answers = yield* judge(page.items);
  const items: RunObject[] = [];
  const unjudged: RunUnjudged[] = [];
  for (const [i, run] of page.items.entries()) {
    const answer = answers[i];
    if (answer === undefined) return yield* Effect.die(new Error(`Run ${run.id} was handed to the list's judgement and not judged.`));
    if ('unjudged' in answer)
      unjudged.push({ name: run.id, namespace: runNamespace(run.factory), error: answer.unjudged, steps: [...answer.steps] });
    else items.push(answer);
  }
  const answered: RunList = { ...listOf('Run', page, items), ...(unjudged.length ? { unjudged } : {}) };
  return answered;
});

/**
 * A page of the store's runs (`runListOf`), listed once through the informer `how.memo` (`storeRunsListed`), the page judged through that
 * one read in one batch (`informedJudgements`), then each run of the page answered as a list says it (`listed`: no harness asked, no
 * drift read, no step's artifacts folder read). A run's object built on the judgement the informer holds is kept beside it
 * (`keepObject`) and served while that judgement is (`keptObject`), its disk parts read now (`diskPartsOf`), each workflow folder loaded
 * once a request (`folderReader`). An object built on a read that failed (`readFailed`) is not kept. Under `how.verify`, an object
 * served from memory is built afresh too, and one that differs dies. A program over the engine, the place, the informer and the
 * store's root.
 */
export const runList = Effect.fn('runList')(function* (e: Engine, how: SummaryHow, reads: RunReads, query: RunQuery) {
  const field = fieldSelectorOf(query);
  if (field instanceof Invalid) return yield* Effect.fail(field);
  const { git, read, all } = yield* storeRunsListed(e, how);
  const judging = (some: readonly Run[]) => informedJudgements(e, home, some, read, git, () => all);
  const { home } = how;
  const objectOf = objectsOf(e, how, reads, read.verify, git);
  if (field !== undefined) return yield* byState(all, query, field, { home, judging, objectOf });
  return yield* runListOf(all, query, (page) =>
    Effect.gen(function* () {
      const held = recordsUsable(yield* runStatusesHeld(page.map((run) => run.id)));
      const judged = yield* judging(page.filter((run) => !held.has(run.id)));
      return yield* Effect.forEach(page, (run) =>
        Effect.gen(function* () {
          const record = held.get(run.id);
          if (record !== undefined) return recordObject(run, record, undefined);
          const one = judged.runs.get(run.id) ?? (yield* notJudged(run));
          return 'unjudged' in one ? one : yield* objectOf(run, one.judgement);
        }),
      );
    }),
  );
});

/** The status records a list serves from: those whose status says a state, a record that does not is read as none. */
const recordsUsable = (held: ReadonlyMap<string, StatusHeld>) =>
  new Map([...held].filter(([, { record }]) => stateOfRecord(record) !== undefined));

/**
 * A run's object served from its status record: its metadata built from the run, its spec and status the record's (`servedStatus`), its
 * `resourceVersion` the record's revision until the api stamps the highest of those the run is made of.
 * @param run The run's record.
 * @param held The run's observed status and its revision.
 * @param asOf The instant a list asked by state is read at, in epoch ms, or undefined for a plain list.
 */
const recordObject = (run: Run, held: StatusHeld, asOf: number | undefined) =>
  ({
    apiVersion: 'nemia/v1',
    kind: 'Run',
    metadata: { ...runMetadataOf(run), resourceVersion: String(held.revision) },
    spec: held.record.spec,
    status: servedStatus(held.record, asOf),
  }) satisfies RunObject;

/** The defect of a run handed to its judgement that came back without one. */
const notJudged = (run: Pick<Run, 'id'>) => Effect.die(new Error(`Run ${run.id} was handed to its judgement and not judged.`));

/**
 * How a run's listed object is answered (`listed`: no harness asked, no drift read, no step's artifacts folder read) off its `judgement`:
 * the object kept beside that judgement (`keptObject`), before its disk parts (`runObjectCore`), with them read now and laid over
 * (`withDiskParts`), or one built and its core kept (`keepObject`) where none is and its read did not fail (`readFailed`). Under
 * `verify`, one served from memory is built afresh too, and one that differs dies. Each workflow folder is loaded once a request
 * (`folderReader`).
 * @param e The engine the objects are built through.
 * @param how The store's root and the informer the objects are kept in.
 * @param reads What a run's object reads besides its judgement.
 * @param verify Whether an object served from memory is built afresh too and compared.
 * @param git Where branches stand.
 */
export const objectsOf = (e: Engine, how: SummaryHow, reads: RunReads, verify: boolean, git: BranchReader) => {
  const { home, memo } = how;
  const folders = folderReader(home);
  const built = (run: Run, one: JudgedOrWhy) =>
    Effect.gen(function* () {
      const steps = yield* stepsReadingOf(e, home, run, one, yield* folders(run), git);
      if ('unjudged' in steps) return { core: undefined, answer: steps, failed: false };
      const core = yield* runObjectCore(run, runReadingOf(steps), { said: reads.memo.said, listed: true });
      return { core, answer: withDiskParts(core, diskPartsOf(run, home, yield* folders(run), true)), failed: readFailed(steps) };
    });
  return (run: Run, judgement: Judgement) =>
    Effect.gen(function* () {
      const kept = keptObject(memo, run.id, judgement);
      if (kept !== undefined) {
        memo.objectHits++;
        const parts = diskPartsOf(run, home, yield* folders(run), true);
        if (verify) {
          const fresh = yield* built(run, { judgement });
          if (!isDeepStrictEqual(withDiskParts(kept, parts), fresh.answer))
            return yield* Effect.die(
              new Error(
                `The informer served ${run.id}'s listed object differently from one built afresh (WF_VERIFY_REST): something it was built on is not watched — name it in RUN_INPUTS (src/rest/rest.ts) with what watches it, and give it to that watch.`,
              ),
            );
        }
        return withDiskParts(kept, parts);
      }
      const { core, answer, failed } = yield* built(run, { judgement });
      if (!failed && run.workflow !== undefined && core !== undefined) keepObject(memo, run.id, judgement, core);
      return answer;
    });
};

/** What a list asked by state reads through: the store's root, its judgement of many runs at once, the objects. */
type ByStateReads<E, R, O = R> = {
  readonly home: string;
  readonly judging: (some: readonly Run[]) => Effect.Effect<Judgements, E, R>;
  readonly objectOf: (run: Run, judgement: Judgement) => Effect.Effect<RunObjectAnswer, E, O>;
};

/**
 * A run a list asked by a field keeps: its record, its judgement or why it has none, its state, its outcome (null but for a finished run
 * the list judged), and when it finished for a finished one.
 */
type Stated = {
  run: Run;
  one: JudgedOrWhy | StatusRow;
  summary: ReturnType<typeof summaryOf> | undefined;
  state: RunState;
  outcome: RunOutcome | null;
  name: string;
  finishedAt: string;
};

/** The RunList of `page`'s `items` and `unjudged`, its metadata the page's and `frame`'s: the counts and the instant they are read at. */
const framedList = (
  page: { readonly remainingItemCount: number; readonly continue?: string },
  items: RunObject[],
  unjudged: RunUnjudged[],
  frame: { counts: { waiting: number; inFlight: number; finished: number }; asOf: string },
) => {
  const list = listOf('Run', page, items);
  return { ...list, metadata: { ...list.metadata, ...frame }, ...(unjudged.length ? { unjudged } : {}) } satisfies RunList;
};

/** A run of a list asked by state left unjudged: its name, namespace and state, and why with its steps where its answer says. */
const unjudgedOf = (one: Stated, answer: RunObjectAnswer) => ({
  name: one.name,
  namespace: runNamespace(one.run.factory),
  error: 'unjudged' in answer ? answer.unjudged : '',
  ...('unjudged' in answer ? { steps: [...answer.steps] } : {}),
  state: one.state,
});

/** How many of `stated` are in each state. */
const countsOf = (stated: readonly Stated[]) => {
  const counts = { waiting: 0, inFlight: 0, finished: 0 };
  for (const { state } of stated) counts[state]++;
  return counts;
};

/** `run` as a list asked by state keeps it off its status record's row: the state, outcome and finish the pass recorded. */
const statedOfRecord = (run: Run, row: StatusRow) => {
  const state = row.state ?? unjudgedStateOf(run);
  const finished = state === 'finished';
  return {
    run,
    one: row,
    summary: undefined,
    state,
    outcome: finished ? row.outcome : null,
    name: run.id,
    finishedAt: finished ? (row.finishedAt ?? run.createdAt) : run.createdAt,
  } satisfies Stated;
};

/** `run` as a list asked by state keeps it: summarized off its judgement (`summaryOf`), or stated as the list counts one left unjudged. */
const statedOf = (run: Run, one: JudgedOrWhy, home: string) => {
  const summary = 'judgement' in one ? summaryOf(one.judgement, home) : undefined;
  const state = summary ? kindOf(summary) : unjudgedStateOf(run);
  const finished = summary !== undefined && state === 'finished';
  return {
    run,
    one,
    summary,
    state,
    outcome: finished ? outcomeOf(summary) : null,
    name: run.id,
    finishedAt: finished ? finishedAtOf(summary) : run.createdAt,
  } satisfies Stated;
};

/** A run of a list asked by state left unjudged as its status record went between the rows and the page: its name, namespace, state. */
const recordGone = (one: Stated) =>
  ({
    name: one.name,
    namespace: runNamespace(one.run.factory),
    error: 'its status record went while the list was read: list again',
    state: one.state,
  }) satisfies RunUnjudged;

/** The objects and the unjudged runs a list asked by state answers for its `page`, each run off its record, read now, or its judgement. */
const pageAnswered = Effect.fnUntraced(function* <E, R, O>(page: readonly Stated[], reads: ByStateReads<E, R, O>, now: number) {
  const items: RunObject[] = [];
  const unjudged: RunUnjudged[] = [];
  const records = recordsUsable(yield* runStatusesHeld(page.filter((one) => 'fingerprint' in one.one).map((one) => one.run.id)));
  for (const one of page) {
    if ('fingerprint' in one.one) {
      const record = records.get(one.run.id);
      if (record === undefined) unjudged.push(recordGone(one));
      else items.push(recordObject(one.run, record, now));
      continue;
    }
    const answer = 'judgement' in one.one ? yield* reads.objectOf(one.run, one.one.judgement) : one.one;
    if ('unjudged' in answer || one.summary === undefined || !('judgement' in one.one)) unjudged.push(unjudgedOf(one, answer));
    else items.push(framed(answer, framePartsOf(one.summary, one.one.judgement, now)));
  }
  return { items, unjudged };
});

/**
 * The list asked by a field (`field`): every run the namespace and labels keep judged at once, counted by state, then those `field`
 * takes (`selectorTakes`), by name, or newest first for a selector that takes finished runs alone (`status.state=finished`,
 * `status.outcome=<outcome>`; `finishedPageOf`), cut by the page; each of the page answered as the plain list
 * answers it, with the frame's parts laid on its status (`framePartsOf`), measured to `metadata.asOf`. A run left unjudged is named in
 * `unjudged` with its state.
 */
const byState = Effect.fnUntraced(function* <E, R, O>(
  all: readonly Run[],
  query: RunQuery,
  field: RunSelector,
  reads: ByStateReads<E, R, O>,
) {
  const kept = keptOf(all, query);
  if (kept instanceof Invalid) return yield* Effect.fail(kept);
  const rows = yield* runStatusRows(kept.map((run) => run.id));
  const judged = yield* reads.judging(kept.filter((run) => !rows.has(run.id)));
  const now = Date.now();
  const stated: Stated[] = [];
  for (const run of kept) {
    const row = rows.get(run.id);
    stated.push(
      row === undefined ? statedOf(run, judged.runs.get(run.id) ?? (yield* notJudged(run)), reads.home) : statedOfRecord(run, row),
    );
  }
  const counts = countsOf(stated);
  const selected = stated.filter((one) => selectorTakes(field, one));
  const asked = { limit: query.limit ?? null, continue: query.continue };
  const finishedOrder = field.equal && ('outcome' in field || field.state === 'finished');
  const page = finishedOrder ? finishedPageOf([...selected].sort(byFinishedPlace), asked) : pageOf(selected, ({ name }) => name, asked);
  if (page instanceof Invalid) return yield* Effect.fail(page);
  const { items, unjudged } = yield* pageAnswered(page.items, reads, now);
  return framedList(page, items, unjudged, { counts, asOf: new Date(now).toISOString() });
});

/**
 * Whether `run` is in `namespace`: `Missing` where it is not, in the words of a run no name matches, since a run is in exactly one
 * namespace and a read or an action addressed under another finds none.
 * @param run The run read: its id, and the factory its record names.
 * @param namespace The namespace a read or an action addressed the run under.
 */
export const runIn = (run: Pick<Run, 'id' | 'factory'>, namespace: string) =>
  runNamespace(run.factory) === namespace
    ? Effect.void
    : Effect.fail(
        new Missing({
          message: `no run ${run.id} in the namespace ${namespace}: it is in ${runNamespace(run.factory)}, its factory's — address it under /api/namespaces/${runNamespace(run.factory)}/runs/${run.id}, or list the runs at /api/runs`,
        }),
      );
