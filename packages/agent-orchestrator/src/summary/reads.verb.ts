/**
 * The store as the board's reading of a run stands on it: the engine's views of a run's tasks, read once for a request, the workflow a run
 * is judged by and the steps it shows, and whether a run is an agent's try. A verb: it reads the engine through the client
 * (`runtime-client.ts`), the runs through the Run door, and a workflow folder off disk, and writes nothing.
 */
import fs from 'node:fs';
import { keptAmong, type Parents } from '../views/views.verb.ts';
import { holdOf } from '../wait-point/wait-point.ts';
import { hasStarted } from '../wait/wait.ts';
import path from 'node:path';
import { Cause, Effect, Exit } from 'effect';
import { stepsOf } from '../steps/steps.verb.ts';
import { asked, type Engine, type TaskView, unreadableJournal } from '../runtime-client.ts';
import { doorAt } from '../factory/door/factories.store.ts';
import { FactoryName, isDefaultFactory } from '../factory/factory.model.ts';
import { runNamespace } from '../run-list/index.ts';
import { WorkflowDir } from '../folder/folder.model.ts';
import { WorkflowDoor } from '../workflows/workflows.store.ts';
import { StoreRoot } from '../config/root.store.ts';
import { NotFound } from '../refusal/refusal.ts';
import { fromThrow } from '../door/door.store.ts';
import type { Fills } from '../folder/folder.ts';
import { factoryFills } from '../factory/rules/rules.store.ts';
import { runsKept } from '../runs/runs.store.ts';
import { type Run, runTasks, unjudgedWords, unloadedWords } from '../record/record.ts';
import { unloadedOf } from '../steps/steps.verb.ts';
import { UnloadedFolder } from '../steps/steps.ts';
import { triesDir } from '../try/try.store.ts';
import { judgedTasks } from '../workspace/index.ts';
import type { StepSpec } from '../step/step.ts';

export type { TaskView };
export type Views = ReadonlyMap<string, TaskView>;
/** Each task a read left out because its journal does not read, by id, with why in the runtime's words (`list`'s `unreadable`). */
export type Unreadable = ReadonlyMap<string, string>;

/**
 * The engine's view of every task a run's current tries have filed — each step's, and each check's — and each earlier try's session, for
 * its decision: what a step's tries have cost together is every try's session (`stepSpend`), as the tick reads them (`taskPhasesRead` in
 * views.verb.ts). A `view` of a settled task reads its journal and asks no harness; one of a task in flight observes its harness
 * — a scan of its runs' files. Read through `reader`, a request's own
 * (`viewsFor`), a task two runs read is viewed once.
 */
export const viewsOf = Effect.fn('viewsOf')(function* (run: Run, reader: Engine) {
  const views = new Map<string, TaskView>();
  for (const { taskId, check, tries } of Object.values(run.steps)) {
    if (taskId) views.set(taskId, yield* asked('view', reader.view(taskId)));
    if (check) views.set(check.taskId, yield* asked('view', reader.view(check.taskId)));
    for (const t of tries ?? []) if (t.taskId && !views.has(t.taskId)) views.set(t.taskId, yield* asked('view', reader.view(t.taskId)));
  }
  return views satisfies Views;
});

/**
 * The first task of a run's whose journal a read left out (`viewsFor`), and why; undefined for a run whose every task read.
 * @param run The run whose tasks were read.
 * @param unreadable Why each task whose journal did not read did not, by task id.
 */
function unreadableOf(run: Run, unreadable: Unreadable) {
  for (const taskId of runTasks(run)) {
    const why = unreadable.get(taskId);
    if (why !== undefined) return { taskId, why };
  }
  return undefined;
}

/**
 * `judge` of `run`, or why it is not judged, in the words the list and a run's page say it with (`RunSummary.unreadable`): its unfrozen
 * workflow folder that does not load (`unloadedOf`), in the folder's words (`unloadedWords`); a task of its own the read left out
 * (`unreadableOf`); or one of a run it waits on, whose view fails in the runtime's words (`unreadableJournal`). As the tick leaves such a
 * run unjudged and counts it in flight. Any other failure fails the same.
 * Untraced: a list runs it once per run, and a span each would bury the list's trace under hundreds.
 */
export const judgedUnlessUnreadable = Effect.fnUntraced(function* <T, E, R>(
  run: Run,
  unreadable: Unreadable,
  judge: () => Effect.Effect<T, E, R>,
) {
  const said = (saidBy: (by: string) => string) => ({ unreadable: saidBy('the board'), saidBy });
  const folder = yield* Effect.orDie(unloadedOf(run));
  if (folder !== undefined) return said((by) => unloadedWords(run.id, folder, by));
  const own = unreadableOf(run, unreadable);
  if (own) return said((by) => unjudgedWords(run.id, own.taskId, own.why, by));
  const exit = yield* Effect.exit(judge());
  if (Exit.isSuccess(exit)) return { judged: exit.value };
  const why = unreadableJournal(Cause.squash(exit.cause));
  if (why === undefined) return yield* Effect.failCause(exit.cause);
  return said((by) => unjudgedWords(run.id, undefined, why, by));
});

/**
 * The views a request judges `runs` by, the tasks of each run it read (`tasksOf`, by run id), and the engine it hands `parentRead` for
 * the runs they wait on: the tasks of those runs and of the
 * runs they wait on or are held until, found among `store`, over one look at the harnesses (`list(taskIds)`), which reads their journals
 * and no other and observes the harness of each in flight among them — once, however many. A task of a
 * run waited on that the views do not hold, filed since, is viewed (`seenBy`).
 *
 * A task whose journal does not read is in `unreadable` and in no view, as the runtime leaves it out: one entry no runtime wrote costs the
 * runs that read that task (`unreadableOf`), never the others. A run's tasks are every try's and every check's (`runTasks`), and
 * the installs that keep a step of it from being filed are read with them (`judgedTasks`).
 *
 * A request reads the journals of the runs it judges and of their parents, once, and no other: never every journal in the store
 * (`everyView`), and never a run waited on a `view` a task, its journal once more. A run waited on that `parented` keeps at rest
 * with its stamp unmoved is not listed: it is read from the daemon's memory (`keptParent`), and its tasks are in no view.
 */
export const viewsFor = Effect.fn('viewsFor')(function* (e: Engine, runs: readonly Run[], held?: () => readonly Run[], parented?: Parents) {
  const parents = new Set(runs.flatMap((run) => [...(run.after ?? []), ...(run.cancelledAt ? [] : (holdOf(run)?.until ?? []))]));
  const store = parents.size ? (held ? held() : yield* runsKept({ among: [...parents] }, (run) => [run])) : [];
  const read = parents.size ? [...runs, ...store.filter((run) => parents.has(run.id))] : runs;
  const judged = new Set(runs.map((run) => run.id));
  const kept = yield* keptAmong(parented, parents);
  const listed = yield* asked('list', e.list(read.filter((run) => !kept.has(run.id) || judged.has(run.id)).flatMap(judgedTasks)));
  const views: Views = new Map(listed.views.map((view) => [view.id, view]));
  const tasksOf = new Map(read.map((run) => [run.id, judgedTasks(run)] as const)) satisfies ReadonlyMap<string, readonly string[]>;
  return {
    views,
    tasksOf,
    unreadable: new Map(listed.unreadable.map(({ taskId, why }) => [taskId, why])) satisfies Unreadable,
  };
});

/**
 * The engine as a request that has read `views` sees it: `view` answers from them, and everything else is the engine's own. What the
 * `parentRead` is handed on the list and on a run's detail, so reading the runs a run waits on observes no harness again — the
 * list is what the Factory polls. A task the read did not see, filed since, is viewed.
 * @param e The engine.
 * @param views The engine's views of the tasks the request read.
 */
export const seenBy = (e: Engine, views: Views) =>
  ({
    ...e,
    view: (taskId) => {
      const seen = views.get(taskId);
      return seen ? Effect.succeed(seen) : e.view(taskId);
    },
  }) satisfies Engine;

/**
 * What a read of `run`'s workflow folder is handed of the factory it started in, read now: its hires and rules (`factoryFills`), none for
 * a run in no factory or the default one, as the Factory door answers it at the store `home`; or, for a factory that is not there (`gone`)
 * or whose file does not read, its name alone. Throws what is no refusal.
 */
const factoryRead = Effect.fnUntraced(function* (run: Run, home: string) {
  const name = runNamespace(run.factory);
  const read = doorAt(home, (door) => door.factories.read(FactoryName.read(name))).pipe(
    Effect.flatMap((record) =>
      fromThrow(() =>
        isDefaultFactory(record)
          ? {}
          : {
              fills: factoryFills(
                home,
                run.settings === undefined ? record : { ...record, settings: run.settings },
                path.basename(path.resolve(run.workflowDir)),
              ).fills,
            },
      ),
    ),
  );
  const found: { fills?: Fills; unread?: { name: string; gone: boolean } } = yield* read.pipe(
    Effect.catch((err) => Effect.succeed({ unread: { name, gone: err instanceof NotFound } })),
  );
  return found;
});

/** `why` ended with a full stop, where it ends with no stop of its own. */
const stopped = (why: string) => (/[.!?]$/.test(why) ? why : `${why}.`);

/**
 * The run's workflow folder, read now as its start read it: its steps, or none and a warning — the folder gone, or no longer read as a
 * workflow, in the folder's words ended with one full stop. Read through the Workflow door, run here at once with the store `home` as
 * its root (`StoreRoot`), since its callers are synchronous: every layer under the door is.
 *
 * Its agents and skills are looked for where the start looked, the run's repository's own folder of them, then yours; and a run started
 * in a factory is read with that factory's hires and rules as they are now (`factoryRead`), so a step the factory hires an agent into
 * reads as it did. None of a start's own refusals is asked: a workflow detached since still reads. A factory that is gone or does not
 * read hands no hires: the folder is read without them, and where it then does not read, the warning names the factory and never quotes a
 * loader that was given no hires.
 *
 * The run record is the truth about what ran; the folder is only where the prose came from, and it can be edited or deleted after
 * `nemia start`. So a folder that does not read is a warning, not a failure of the request. On a run that froze its workflow, the warning
 * says nothing the page draws comes from the folder. On a run that froze none, it is the folder's words alone: such a run is not judged
 * (`judgedUnlessUnreadable` answers `unloadedWords`), and its page says that instead.
 * @param run The run whose workflow folder is read.
 * @param home The store's root folder.
 */
export const workflowsOf = Effect.fnUntraced(function* (run: Run, home: string) {
  const { fills, unread } = yield* factoryRead(run, home);
  try {
    const read = Effect.gen(function* () {
      return yield* (yield* WorkflowDoor).workflows.read(WorkflowDir.read(run.workflowDir), { repo: run.repo, home }, fills);
    });
    return { steps: Effect.runSync(Effect.provideService(read, StoreRoot, home)), warning: null };
  } catch (err) {
    const folder = `The workflow folder ${run.workflowDir}`;
    const why = !fs.existsSync(run.workflowDir)
      ? `${folder} is gone.`
      : unread
        ? `${folder} is not read as this run's start read it: the factory ${unread.name} it started in ${unread.gone ? 'is gone' : 'no longer reads'}.`
        : `${folder} no longer reads as a workflow: ${stopped((err as Error).message)}`;
    return {
      steps: null,
      warning:
        run.stepsFiles !== undefined
          ? `${why} Nothing here is read from it: the steps, their spec, prose and graph are the workflow the run froze at \`nemia start\`, which is what it is judged by.`
          : why,
    };
  }
});

/** A run's workflow folder as it reads now: its steps, or none and why. */
export type FolderRead = { steps: StepSpec[]; warning: null } | { steps: null; warning: string };

/**
 * `workflowsOf` for each run it is asked about, each folder loaded once for the life of the reader: one for a request, so a list of many
 * runs of a handful of folders loads a handful, and none is kept past it, since no stamp watches a folder.
 * @param home The store's root folder.
 */
export function folderReader(home: string) {
  const loaded = new Map<string, FolderRead>();
  return Effect.fnUntraced(function* (run: Run) {
    const key = JSON.stringify([run.workflowDir, run.repo ?? null, run.factory ?? null, run.stepsFiles === undefined]);
    const known = loaded.get(key);
    if (known !== undefined) return known;
    const read = yield* workflowsOf(run, home);
    loaded.set(key, read);
    return read;
  });
}

/**
 * Which steps a run has, in the order to show them.
 *
 * Every step on the record, in the record's order — the workflow's order when the run started —
 * because the record is the truth about what ran, whatever the folder says now; `nemia decide` reads
 * the record too. Then any step the workflow the tick reads (`stepsOf` in record.store.ts) has and the record
 * does not. On a run that froze its steps that is the frozen ones, so a step the folder gained since is
 * not shown: the tick never files it, and drawn, it would wait for ever and make a root of the graph the
 * run froze — `driftOf` names it instead. On a record that froze none, the folder, whose added steps the
 * tick does file.
 * @param run The run, whose record's steps come first.
 * @param workflows The steps of the workflow the tick reads (`stepsJudged`), or null where it does not read.
 */
export function stepNames(run: Run, workflows: readonly StepSpec[] | null) {
  const added = (workflows ?? []).map((s) => s.name).filter((name) => !Object.hasOwn(run.steps, name));
  return [...Object.keys(run.steps), ...added];
}

/**
 * The steps a run is read by: the steps it froze at `nemia start`, in the order they run, as the tick reads them (`stepsOf`), and for a
 * record that froze none, the folder as it reads now (`folder`); null where either does not read (`UnloadedFolder`), which
 * `judgedUnlessUnreadable` then says of the run.
 * @param run The run, whose frozen steps are read first.
 * @param folder The steps of the run's folder, or null where it does not read.
 */
export const stepsJudged = (run: Run, folder: readonly StepSpec[] | null) =>
  run.stepsFiles !== undefined
    ? stepsOf(run).pipe(
        Effect.catchIf(
          (err) => err instanceof UnloadedFolder,
          () => Effect.succeed(null),
        ),
      )
    : Effect.succeed(hasStarted(run) ? null : folder);

/**
 * The names of the steps a run has now, in the order to show them (`stepNames`), over the steps it is read by (`stepsJudged`): the ones it
 * froze, never the folder's as it reads now, where it froze them.
 * @param run The run whose steps are named.
 * @param home The store's root folder.
 */
export const stepNamesOf = Effect.fnUntraced(function* (run: Run, home: string) {
  const frozen =
    run.stepsFiles === undefined
      ? (yield* workflowsOf(run, home)).steps
      : yield* Effect.provideService(stepsOf(run), StoreRoot, home).pipe(Effect.catch(() => Effect.succeed(null)));
  return stepNames(run, frozen);
});

/**
 * The steps a run is judged by: those it is read by (`stepsJudged`), and where none read, the record alone, a `bare` step each.
 * @param run The run, whose steps' names are read where none are given.
 * @param steps The steps the run is read by (`stepsJudged`), or null where none read.
 */
export const judgedSteps = (run: Run, steps: readonly StepSpec[] | null) => steps ?? Object.keys(run.steps).map(bare);

/**
 * A step nothing defines: all the record says of it is its name, with no `after`, `check:` or `output:`.
 * @param name The step's name on the record.
 */
export const bare = (name: string) => ({ name, kind: 'step', after: [], body: '' }) satisfies StepSpec as StepSpec;

/**
 * The agent a run tried, when it is a try: started from a folder directly under `tries/`. Null for every other run.
 * @param run The run, whose workflow folder is asked of.
 * @param home The store's root folder, whose `tries/` folder is looked in.
 */
export function tryOf(run: Pick<Run, 'workflowDir'>, home: string) {
  const dir = path.resolve(run.workflowDir);
  return path.dirname(dir) === path.resolve(triesDir(home)) ? { agent: path.basename(dir) } : null;
}
