/**
 * The runs group's handlers (`objects`' `Api`): the runs as a `RunList` (`runList`), across namespaces and in one, or as the `Table` its
 * page prints (`runTable`) where the request asks for one; a run in its namespace (`get`) and across them (`show`), the run object off the
 * app's informer (`runObject`), its revision and its wall time and clock off its row (`runRowOf`);
 * what is read beside it — its lines (`runLines`), what it concludes (`concludedOf`), where its
 * time went (`runTimelineOf`), what it changed (`runChangedOf`), its record (`recordOf`,
 * raw), a file of its repository at its base (`baseFileOf`), a picture it changed (`changedFileOf`); its four sub-resources, the entries
 * `tries`, `try`, `closeout` and `told`; a run started (`create`, `runStart`); and the run's named actions, each its body decoded by its
 * endpoint (`objects`' `RunRetry`, `RunApprove`, …) and handed with the path's names to the orchestrator's typed entry `nemia` runs
 * (`RETRY`, `APPROVE`, `ROUTE`, `SAY`, `REFRESH`, `HOLD`, `ASSIGN`, `CANCEL`, `RM`, `PRUNE`, `LABEL_RUN`).
 *
 * A run's namespace is its factory, `default` for one that names none (`runNamespace`): a run read or acted on under another is
 * `NotFound`, a 404, as one the store does not list is, and so is a step the run does not have; one a task of which does not read is
 * `Unjudged`, a 502, in the list's words. An action's refusal is the entry's, answered by its kind (`refusedAs`); a failure that is no
 * refusal is a `WriteFailed`, a 502 in its own words, and asking again may work. Every action takes its run out of the app's informer
 * once it has run (`dropInformed`), whatever it did, so the next read judges it again at once. The removal removes a try alone (`RM`'s
 * `onlyTry`), and the removal and the prune fail with what did nothing (`refuses`), which the command line says as a line.
 */
import { Effect, Stream } from 'effect';
import {
  actorOf,
  APPROVE,
  ASSIGN,
  CANCEL,
  concludedOf,
  CONDITION,
  dutyAnswered,
  execIn,
  type ExecFollowed,
  dropInformed,
  factoryOrNone,
  HOLD,
  RELEASE,
  RESEND,
  Informer,
  LABEL_RUN,
  PRUNE,
  pruningBytes,
  REFRESH,
  RETRY,
  RM,
  ROUTE,
  runIn,
  runInUse,
  runLines,
  runList,
  runRowOf,
  runObject,
  runTable,
  runTimelineOf,
  runChangedOf,
  SAY,
  recordOf,
  START_CALL,
} from 'agent-orchestrator';
import {
  Api,
  Invalid as Refused,
  NotFound,
  type PendingAsk,
  RECORD_PARTS,
  Run,
  type RunList,
  type ProductsFate,
  type RunApprove,
  type RunConditionWrite,
  type ExecStreamEvent,
  type RunDutyWrite,
  type RunExec,
  type RunPrune,
  type RunRefresh,
  type RunRetry,
  type RunSay,
  Unjudged,
  type RunUnjudged,
  WriteFailed,
} from 'objects';
import type { Served } from '../layer.ts';
import { cardIn } from './cards.ts';
import { namedFor } from '../factory/named.ts';
import { workflowPageOf } from '../step/step.ts';
import { findRun, noSuchRun, taskOfStep } from '../store.ts';
import { forgottenOf } from './forgotten.ts';
import { baseFileOf, changedFileOf, runStart } from '../runs/index.ts';
import { answered, type ApiError, locatedAt, refusedAs, ServedNow } from './refused.ts';
import { wantsTable } from './table.ts';
import { decisionHandler } from '../decide/decide.ts';
import { readsBounded } from './answer-bound.ts';
import { partsOf } from './included.ts';
import { keysIn, partialOf } from './keys.ts';
import { fittedTo } from './fitted.ts';
import { ListedNames } from '../watch/index.ts';

/**
 * `program` over the app's informer of each run's judgement (`Informer`, the package's), which the store's daemon's pass fills: what the
 * run object and its sub-resources read a run's judgement through, and keep on a miss.
 * @param program The read, given the informer.
 */
const informed = <A, E, R>({ informer }: Served, program: Effect.Effect<A, E, R>) => Effect.provideService(program, Informer, informer);

/** One selector, several, or none, as a list. */
const listOf = (given: string | readonly string[] | undefined) =>
  given === undefined ? [] : typeof given === 'string' ? [given] : [...given];

type ListQuery = {
  readonly limit?: string;
  readonly continue?: string;
  readonly labelSelector?: string | readonly string[];
  readonly selector?: string | readonly string[];
  readonly fieldSelector?: string;
};

/**
 * Each run of `list` as the `Api` serves a `Run` (`fittedTo`): a run whose recorded status was written before a key the `Run` gained since
 * is served with it null, or empty where it is a list, and one that does not fit even so is left out of `items` and named in `unjudged`
 * with where it does not fit, so one run's record never fails the page.
 * @param list The page as the orchestrator read it off the runs' records.
 */
const fittedList = (list: RunList) => {
  const items: RunList['items'][number][] = [];
  const unfitted: RunUnjudged[] = [];
  for (const item of list.items) {
    const fitted = fittedTo(Run, item);
    if ('fitted' in fitted) {
      items.push(fitted.fitted);
      continue;
    }
    const where = fitted.refused.map((place) => `${place.path.map(String).join('.')} (${place.expected})`).join(', ');
    unfitted.push({
      name: item.metadata.name,
      ...(item.metadata.namespace === undefined ? {} : { namespace: item.metadata.namespace }),
      error: `its recorded status does not read as this version serves a run, at ${where}: read the run alone, GET /api/namespaces/${item.metadata.namespace ?? 'default'}/runs/${item.metadata.name}, which judges it now`,
      ...(list.metadata.counts === undefined || item.status.state === undefined ? {} : { state: item.status.state }),
    });
  }
  const unjudged = [...(list.unjudged ?? []), ...unfitted];
  return { ...list, items, ...(unjudged.length > 0 ? { unjudged } : {}) } satisfies RunList;
};

/**
 * The tree folder of the factory `name`, whose workflows/ are its own (`workflowPageOf`): none for no factory, the default, one made
 * from no template, and one the store no longer reads, whose run's workflow the board then pages nowhere.
 * @param s The request's services, through which the factory is read.
 * @param name The run's factory, or none.
 */
const treeOf = (s: Served, name: string | null | undefined) =>
  s.inRequest(
    factoryOrNone(name ?? undefined).pipe(
      Effect.map((factory) => factory?.tree),
      Effect.catchTag(['NotFound', 'Invalid'], () => Effect.succeed(undefined)),
    ),
  );

/**
 * Each finished run of `items`, as a list asked by a field says it (`status.state`), with the address of its workflow's page
 * (`workflowPageOf`), its factory's tree read once however many of them are in it; any other run as it is.
 * @param s The request's services, whose repository and store the addresses are read on.
 * @param items The runs of the page.
 */
const workflowsPaged = async (s: Served, items: RunList['items']) => {
  const finished = items.filter((run) => run.status.state === 'finished');
  const factories = [...new Set(finished.map((run) => run.metadata.namespace))];
  const trees = new Map(await Promise.all(factories.map(async (factory) => [factory, await treeOf(s, factory)] as const)));
  return items.map((run) => {
    if (run.status.state !== 'finished') return run;
    const { workflowDir, repo } = run.spec;
    const factory = run.metadata.namespace;
    const workflowPage = workflowPageOf({ workflowDir, repo, factory }, s.repo, s.home, trees.get(factory));
    return { ...run, status: { ...run.status, workflowPage } };
  });
};

/**
 * A page of the runs of `namespace` (every run for none) the query asks for, `?selector=` read as `?labelSelector=`: a limit, a token or a
 * selector the package refuses is its `Invalid`, a 422. `?fieldSelector=status.state…` or `status.outcome…` asks the board's list by a
 * field (`runList`). A watch reading what changed keeps the page to the runs it names (`ListedNames`). Each run is served fitted to the
 * `Run` (`fittedList`). Asked for a `Table` (`wantsTable`), the page's table (`runTable`), the orchestrator's columns and cells, which
 * a watch asked as one reads its rows off. Else each run says what its sessions at work hold of the machine now (`runInUse`), and
 * a finished run of a list asked by a field where its workflow's page is (`workflowsPaged`), which a table does not carry.
 */
const page = (namespace: string | undefined, query: ListQuery) =>
  Effect.gen(function* () {
    const names = yield* ListedNames;
    const read = yield* answered((s) =>
      s.inRequest(
        runList({
          namespace,
          names,
          limit: query.limit === undefined ? null : Number(query.limit),
          continue: query.continue,
          labelSelector: [...listOf(query.labelSelector), ...listOf(query.selector)],
          fieldSelector: query.fieldSelector,
        }),
      ),
    );
    const listed = fittedList(read);
    if (yield* wantsTable) return runTable(listed);
    const items = yield* answered((s) => s.inRequest(Effect.forEach(listed.items, (run) => runInUse(run))));
    return { ...listed, items: yield* answered((s) => workflowsPaged(s, items)) } satisfies RunList;
  });

/** `step` with the ask of a person's it has not picked up, where one waits. */
const askedOn = (step: Run['status']['steps'][number], pendingAsk: PendingAsk | undefined) =>
  pendingAsk === undefined ? step : { ...step, pendingAsk };

/**
 * The run `name`, judged into its object, where it is in `namespace` (none for every namespace): `NotFound`, else, or `Unjudged`. One
 * removed as it was read, whose steps or tasks went before it was judged, is `NotFound` too.
 */
const one = (name: string, namespace?: string) =>
  Effect.gen(function* () {
    const object = yield* answered(async (s) => {
      const run = await findRun(s.home, name);
      if (!run) return null;
      if (namespace !== undefined) await Effect.runPromise(runIn(run, namespace));
      const object = await s.inRequest(informed(s, runObject(run, s)));
      if ('unjudged' in object) return (await findRun(s.home, name)) ? object : null;
      const live = await s.inRequest(runInUse(object));
      const row = await s.inRequest(runRowOf(run.id, Date.now()));
      return row === undefined
        ? live
        : {
            ...live,
            metadata: { ...live.metadata, resourceVersion: String(row.revision) },
            status: { ...live.status, ...row.timed, steps: live.status.steps.map((step) => askedOn(step, row.pending.get(step.name))) },
          };
    });
    if (object === null) return yield* Effect.fail(new NotFound({ message: noSuchRun(name), details: { kind: 'Run', name } }));
    if ('unjudged' in object) return yield* Effect.fail(new Unjudged({ message: object.unjudged }));
    return object;
  });

/** The keys of a run that say which step a row is of, answered beside the keys asked under them. */
const RUN_ROWS = ['spec.steps.name', 'status.steps.name'];

/** The run `name` as `one` reads it, or the keys of it `keys` names alone, refused before the run is read where one is none of a run's. */
const oneRead = (name: string, keys: string | undefined, namespace?: string) =>
  Effect.gen(function* () {
    const asked = yield* answered(async () => keysIn(keys, Run));
    const run = yield* one(name, namespace);
    return asked === undefined ? run : partialOf(Run, run, asked, RUN_ROWS);
  });

/** The run `name` the store at `home` has, or `NotFound` in the store's words. */
const found = async (home: string, name: string) => {
  const run = await findRun(home, name);
  if (!run) throw new NotFound({ message: noSuchRun(name), details: { kind: 'Run', name } });
  return run;
};

/** A run's action's path names: its namespace, the run by the `Api`'s `name`, and its step where it names one. */
type At = { readonly namespace: string; readonly name: string; readonly step?: string };

/**
 * The named action `work` on the run `at` names, in its namespace: the run found (`NotFound` where none is, or it is in another namespace,
 * and where it has no step `at.step`), then `work`, the run taken out of the app's informer once it has run (`dropInformed`). A refusal
 * it throws is answered by its kind (`refusedAs`); a failure that is none is a `WriteFailed` in its words. With `unrecorded`, a run the
 * store has no record of is no refusal here: `work` runs all the same, and says what it found (a whole removal, which forgets what was
 * left under the run's id).
 */
const acted = <A, E extends ApiError = never>(at: At, work: (s: Served) => Promise<A>, unrecorded = false) =>
  Effect.gen(function* () {
    const s = yield* ServedNow;
    return yield* Effect.tryPromise({
      try: async () => {
        const run = await (unrecorded ? findRun(s.home, at.name) : found(s.home, at.name));
        if (run) await Effect.runPromise(runIn(run, at.namespace));
        if (at.step !== undefined) {
          const step = await taskOfStep(at.name, at.step, s.home);
          if ('error' in step) throw new NotFound({ message: step.error, details: step.details });
        }
        try {
          return await work(s);
        } finally {
          if (s.informer) dropInformed(s.informer, at.name);
        }
      },
      catch: (err) => err,
    }).pipe(
      Effect.catch((err) => {
        const refused = refusedAs(err);
        if (refused) return Effect.fail(refused as E);
        return err instanceof Error ? Effect.fail(new WriteFailed({ message: err.message }) as E) : Effect.die(err);
      }),
    );
  });

/** `value` under `key`, or nothing where it is undefined: a key an answer may leave out is never sent present and undefined. */
const given = <K extends string, V>(key: K, value: V | undefined) => (value === undefined ? {} : ({ [key]: value } as Record<K, V>));

/**
 * `value` as JSON says it, a key the orchestrator left undefined dropped: the record is the orchestrator's own object, said by
 * `Schema.Unknown`, which the Api's JSON encoding refuses where a key holds `undefined` (a 500), as `JSON.stringify` never did.
 */
const asJson = <A>(value: A) => JSON.parse(JSON.stringify(value)) as A;

/** The query of a removal: `whole`, `deleteBranches` and `forceUnmerged`, each asked where it is `true`. */
type RemoveQuery = {
  readonly whole?: string;
  readonly deleteBranches?: string;
  readonly forceUnmerged?: string;
  readonly products?: ProductsFate;
};

/**
 * A try removed (`nemia delete runs`, a try alone, its refusals thrown), or with `whole` any run as `nemia delete runs`
 * removes it, its branches deleted as
 * `deleteBranches` and `forceUnmerged` ask: what the engine forgot of it, and what was done with its worktrees, branches and files
 * (`forgottenOf`), what `nemia delete runs` prints. A whole removal of a run with no record still forgets what was left under
 * its id, and answers
 * `NotFound` in words that say what it removed (`RM`'s `forgetRefusal`).
 */
const removed = (at: At, query: RemoveQuery) =>
  acted(
    at,
    async (s) => {
      const branches = {
        ...(query.deleteBranches === 'true' ? { deleteBranches: true } : {}),
        ...(query.forceUnmerged === 'true' ? { forceUnmerged: true } : {}),
      };
      const products = query.products === undefined ? {} : { products: query.products };
      const asked = { runId: at.name, ...branches, ...products, ...(query.whole === 'true' ? {} : { onlyTry: true }), refuses: true };
      const { id, removed, engine, forgot } = await s.inRequest(RM.handler(asked));
      return { id, removed, engine, ...forgottenOf(forgot) };
    },
    query.whole === 'true',
  );

/**
 * The run brought onto its workflow's newest revision or merged with its base (`nemia refresh`): what it asked, its keys given; or, with
 * `base` and `off`, the merge taken back, with who took it back (the caller's actor).
 */
const refreshed = (at: At, payload: RunRefresh) =>
  acted(at, async (s) => {
    const done = await s.inRequest(REFRESH.handler({ runId: at.name, ...payload, caller: s.caller }));
    const { drift, step, target, onto, sha, round, file, said, takenBack, stray } = done;
    return {
      ...given('drift', drift),
      ...given('step', step),
      ...given('target', target),
      ...given('onto', onto),
      ...given('sha', sha),
      ...given('round', round),
      ...given('file', file),
      ...given('said', said),
      ...given('takenBack', takenBack),
      ...given('stray', stray),
    };
  });

/**
 * The run pruned (`nemia prune`, asked once, its refusals thrown): what it let go and what it left; with `preview`, judged and listed with
 * the bytes it would free, nothing removed.
 */
const pruned = (at: At, { preview, ...payload }: RunPrune) =>
  acted(at, async (s) => {
    const done = await s.inRequest(PRUNE.handler({ runId: at.name, ...payload, yes: preview !== true, refuses: true }));
    const { id, lines, worktrees, artifacts, left } = done;
    return { id, pruned: done.pruned, lines, worktrees, artifacts, left, bytes: pruningBytes(done.pruning) };
  });

/**
 * Another try or round of the step `at.step` asked for (`nemia retry`): the file the ask is written to, and what it asked; or, with `off`,
 * the ask taken back, with who took it back (the caller's actor).
 */
const retried = (at: At & { readonly step: string }, payload: RunRetry) =>
  acted(at, async (s) => {
    const asked = await s.inRequest(RETRY.handler({ runId: at.name, step: at.step, ...payload, caller: s.caller }));
    return {
      ...given('try', asked.try),
      file: asked.file,
      ...given('stopFirst', asked.stopFirst),
      ...given('step', asked.step),
      ...given('round', asked.round),
      ...given('budget', asked.budget),
      ...given('decided', asked.decided),
      ...given('unanswered', asked.unanswered),
      ...given('hint', asked.hint),
      ...given('takenBack', asked.takenBack),
      ...given('stray', asked.stray),
    };
  });

/**
 * The step `at.step` approved at its gate (`nemia approve`): the approval written, with who gave it (the caller's actor); or, with `off`,
 * its approval, or its loop's acceptance, taken back, with who took it back.
 */
const approved = (at: At & { readonly step: string }, payload: RunApprove) =>
  acted(at, async (s) => {
    const done = await s.inRequest(APPROVE.handler({ runId: at.name, step: at.step, ...payload, caller: s.caller }));
    const {
      step,
      try: tried,
      at: when,
      message,
      file,
      actor,
      decided,
      loop,
      next,
      caps,
      takenBack,
      stray,
      hold,
      sentBack,
      unanswered,
      notAccepted,
    } = done;
    return {
      step,
      try: tried,
      at: when,
      message,
      file,
      ...(actor ? { actor } : {}),
      ...given('decided', decided),
      loop,
      ...given('next', next),
      caps,
      ...given('hold', hold ?? undefined),
      ...given('sentBack', sentBack),
      ...given('unanswered', unanswered),
      ...given('notAccepted', notAccepted),
      ...given('takenBack', takenBack),
      ...given('stray', stray),
    };
  });

/**
 * Words said to the step `at.step`'s session (`nemia say`), from the caller the request is (`Served.caller`, by its session token) and
 * who the body says they are from, which the package's program judges: when, to which attempt, what follows them, whether they were
 * kept for a session that has not begun rather than delivered (`kept`), and, where an agent wrote them, which and its words without the
 * frame they were said in.
 */
const said = (at: At & { readonly step: string }, payload: RunSay) =>
  acted(at, async (s) => {
    const done = await s.inRequest(SAY.handler({ runId: at.name, step: at.step, caller: s.caller, ...payload }));
    const { at: when, attempt, text, after } = done;
    const said = { at: when, attempt, text, after, try: done.try, taskId: done.taskId, ...(done.kept ? { kept: done.kept } : {}) };
    return done.from === undefined ? said : { ...said, from: done.from, words: done.words };
  });

/**
 * The condition `at.condition` of the step `at.step` written (`nemia condition`), by the caller the request is (`Served.caller`, by its
 * session token), for the try the body names: refused to the step's own session, for a condition the step waits on no check of and for a
 * try the step is not on. Answers the condition as it is kept, read back as the run object serves it.
 */
const written = (at: At & { readonly step: string; readonly condition: string }, payload: RunConditionWrite) =>
  acted(at, async (s) => {
    const done = await s.inRequest(
      CONDITION.handler({ runId: at.name, step: at.step, condition: at.condition, ...payload, caller: s.caller }),
    );
    return {
      condition: {
        name: done.name,
        try: done.try,
        status: done.status,
        message: done.message,
        writtenAt: done.at,
        lastTransitionTime: done.transitionedAt,
        reason: done.reason ?? null,
        subject: done.subject ?? null,
        link: done.link ?? null,
        unblock: done.unblock ?? null,
        ...given('remedies', done.remedies),
        ...given('by', done.actor),
      },
    };
  });

/**
 * The duty `at.condition` of the run answered (`nemia condition <run> <duty>`), by the caller the request is (`Served.caller`, by its
 * session token), for the asking the body names: refused to anyone but a person or the program that declares it now, for a duty the run
 * has not, for one nobody asked yet and for another asking. Answers where the duty stands once it is written.
 */
const dutyWritten = (at: At & { readonly condition: string }, payload: RunDutyWrite) =>
  acted(at, async (s) => ({ duty: await s.inRequest(dutyAnswered({ runId: at.name, duty: at.condition, ...payload, caller: s.caller })) }));

/** A moment of a command followed as its stream's event. */
const execEvent = (followed: ExecFollowed) =>
  (followed.kind === 'output'
    ? { event: 'output', data: JSON.stringify({ stream: followed.stream, text: followed.text }) }
    : { event: 'ended', data: JSON.stringify(followed.end) }) satisfies ExecStreamEvent;

/**
 * One line run in a folder of the run (`nemia exec`), by the caller the request is: refused before the stream begins, then what it prints
 * and how it ended. The stream's end stops the line where it had not ended, so a caller that closes its connection leaves nothing running.
 */
const executed = (at: At, payload: RunExec) =>
  acted(at, async (s) => {
    const context = await s.inRequest(Effect.context());
    const followed = await s.inRequest(execIn({ runId: at.name, ...payload, caller: s.caller }));
    return followed.pipe(
      Stream.map(execEvent),
      Stream.catch(() => Stream.empty),
      Stream.provideContext(context),
    );
  });

/** The parts of a run's record the query asks (`RECORD_PARTS`), its record alone where it names none. */
const recordRead = (name: string, include: Parameters<typeof partsOf>[0]) =>
  answered(async (s) => {
    const parts = partsOf(include, RECORD_PARTS, ['record']);
    const concluded = parts.includes('concluded') ? await s.inRequest(concludedOf(name)) : undefined;
    const run = await found(s.home, name);
    const clock = parts.includes('timeline') ? await s.inRequest(informed(s, runTimelineOf(run))) : undefined;
    if (clock !== undefined && 'unjudged' in clock) throw new Unjudged({ message: clock.unjudged });
    const changed = parts.includes('changed') ? await s.inRequest(runChangedOf(run)) : undefined;
    if (changed !== undefined && 'unjudged' in changed) throw new Unjudged({ message: changed.unjudged });
    return {
      ...(parts.includes('record') ? { record: asJson(await s.inRequest(recordOf(name))) } : {}),
      ...(parts.includes('lines')
        ? { lines: { ...runLines(run), workflowPage: workflowPageOf(run, s.repo, s.home, await treeOf(s, run.factory)) } }
        : {}),
      ...(concluded === undefined ? {} : { concluded }),
      ...(clock === undefined ? {} : { timeline: clock }),
      ...(changed === undefined ? {} : { changed }),
    };
  });

export const runsHandlers = readsBounded(Api, 'runs', (handlers) =>
  handlers
    .handle('listAll', ({ query }) => page(undefined, query))
    .handle('list', ({ params: { namespace }, query }) => page(namespace, query))
    .handle('get', ({ params: { namespace, name }, query: { keys } }) => oneRead(name, keys, namespace))
    .handle('create', ({ params: { namespace }, payload }) =>
      answered(async (s) => {
        const at = await namedFor(s, START_CALL, 'Nothing was started.', () => s.placedIn(namespace));
        return runStart({ ...s, ...at }, payload, namespace);
      }).pipe(Effect.tap(({ id }) => locatedAt(id))),
    )
    .handle('delete', ({ params: { namespace, name }, query }) => removed({ namespace, name }, query))
    .handle('refresh', ({ params: { namespace, name }, payload }) => refreshed({ namespace, name }, payload))
    .handle('prune', ({ params: { namespace, name }, payload }) => pruned({ namespace, name }, payload))
    .handle('labels', ({ params: { namespace, name }, payload }) =>
      acted({ namespace, name }, (s) => s.inRequest(LABEL_RUN.handler({ runId: name, ...payload }))),
    )
    .handle('hold', ({ params: { namespace, name }, payload }) =>
      acted({ namespace, name }, (s) => s.inRequest(HOLD.handler({ runId: name, ...payload, off: false, actor: actorOf(s.caller) }))),
    )
    .handle('unhold', ({ params: { namespace, name } }) =>
      acted({ namespace, name }, (s) => s.inRequest(HOLD.handler({ runId: name, off: true, actor: actorOf(s.caller) }))),
    )
    .handle('release', ({ params: { namespace, name } }) =>
      acted({ namespace, name }, (s) => s.inRequest(RELEASE.handler({ runId: name, actor: actorOf(s.caller) }))),
    )
    .handle('assign', ({ params: { namespace, name }, payload }) =>
      acted({ namespace, name }, (s) => s.inRequest(ASSIGN.handler({ runId: name, ...payload, off: false, actor: actorOf(s.caller) }))),
    )
    .handle('unassign', ({ params: { namespace, name } }) =>
      acted({ namespace, name }, (s) => s.inRequest(ASSIGN.handler({ runId: name, off: true, actor: actorOf(s.caller) }))),
    )
    .handle('cancel', ({ params: { namespace, name } }) =>
      acted({ namespace, name }, (s) => s.inRequest(CANCEL.handler({ runId: name, actor: actorOf(s.caller) }))),
    )
    .handle('resend', ({ params: { namespace, name }, payload }) =>
      acted({ namespace, name }, async (s) => {
        if (payload.workflow !== undefined && (payload.workflow === '' || /[\\/]/.test(payload.workflow)))
          throw new Refused({
            message: `\`workflow\` is a workflow's name, with no \`/\`: send the run on to one by name — nemia resend ${name} --workflow <name> — or leave it out for its factory's card triggers. Nothing was filed.`,
            details: { kind: 'Run', name, causes: [{ reason: 'FieldValueInvalid', field: 'payload.workflow' }] },
          });
        const done = await s.inRequest(
          RESEND.handler(
            { runId: name, ...(payload.workflow === undefined ? {} : { workflow: payload.workflow }), actor: actorOf(s.caller) },
            s.informer ? { runs: s.informer } : undefined,
          ),
        );
        return {
          card: await cardIn(s, namespace, done.card.name),
          from: { run: done.from.run },
          ...(done.cancelled === undefined ? {} : { cancelled: done.cancelled }),
          ...(done.cancelLeft === undefined ? {} : { cancelLeft: done.cancelLeft }),
        };
      }),
    )
    .handle('retry', ({ params, payload }) => retried(params, payload))
    .handle('approve', ({ params, payload }) => approved(params, payload))
    .handle('route', ({ params, payload: { route } }) =>
      acted(params, (s) => s.inRequest(ROUTE.handler({ runId: params.name, step: params.step, route }))),
    )
    .handle('condition', ({ params, payload }) => written(params, payload))
    .handle('duty', ({ params, payload }) => dutyWritten(params, payload))
    .handle('exec', ({ params, payload }) => executed(params, payload))
    .handle('say', ({ params, payload }) => said(params, payload))
    .handle('show', ({ params: { name }, query: { keys } }) => oneRead(name, keys))
    .handle('record', ({ params: { name }, query: { include } }) => recordRead(name, include))
    .handle('baseFile', ({ params: { name, file }, query }) => baseFileOf(name, file, query))
    .handle('changedFile', ({ params: { name, file }, query: { at, ...asked } }) => changedFileOf(name, file, at, asked))
    .handle('decision', ({ params: { runId }, query }) => decisionHandler(runId, query.sensitive, query.diffs)),
);
