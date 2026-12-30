/**
 * The store as every run route reads it: the engine an app reads through, as a service (`Engine`), and the store's root, which is the
 * package's own service, re-exported here so a route has one import site for both (`StoreRoot`, given at `app.ts` from `WF_ROOT`); every
 * task's view, a run found by its id, and the task a step's routes read. What the board's reading of a run stands on — the views of its
 * tasks, each saying when it was filed, its workflow and steps, the run judged as its object — is the package's (`viewsFor`,
 * `workflowsOf`, `runObject`).
 */
import { Context, Effect, Layer, Tracer } from 'effect';
import {
  asked,
  engine,
  engineOf,
  FileReads,
  type ReadsHeld,
  runFound,
  runWith,
  PlaceService,
  type EngineService,
  stepNamesOf,
} from 'agent-orchestrator';

/**
 * One pass of the run controller over the store, for a harness that serves the api with no daemon ticking (`--no-tick`): the board's
 * e2e takes it before a list of runs is answered. The api's own request path never takes it.
 * @public
 */
export { runStatusesPassed } from 'agent-orchestrator';
import type { Run } from 'agent-orchestrator/run';
import type { StatusDetails } from 'objects';

/**
 * The engine the api reads through — `list`, `view` and `logs` — one for an app, built with its runtime (`live`: the package's
 * `engine(env)`). The api's process, started without `--no-tick`, is the store's daemon, and ticks on this engine (main.ts), so a board
 * served by it keeps the store ticking; its routes still file and advance nothing but through `nemia`'s own verbs, and an api under
 * `--no-tick` ticks nothing. The one write through it from a route is a try's removal (`DELETE /api/namespaces/:namespace/runs/:runId`),
 * `nemia delete runs`'s own code, which closes a task that waits for a word nobody will give once the record is gone.
 */
export class Engine extends Context.Service<Engine, ReturnType<typeof engine>>()('api/Engine') {
  /** The package's engine over the store and the settings `env` names (`engine(env)`). */
  static readonly live = (env: Parameters<typeof engine>[0]) => Layer.sync(Engine)(() => engine(env));

  /**
   * The api's engine over the runtime's layer `runtime`, wrapped as `live` wraps its own (`engineOf`, which files every task queued):
   * how a test gives the app the runtime's stand-in, `Engine.over(engine().layer)` of `testEngine`.
   */
  static over(runtime: Parameters<typeof engineOf>[0]) {
    return Layer.sync(Engine)(() => engineOf(runtime));
  }
}

/**
 * The store's root, as the api's own reads and writes take it — your workflows, agents and skills, and a try's folder, looked for and
 * written under it — and as the package takes it too: one service (`orchestrator/StoreRoot`), given by the app's layer from `WF_ROOT`
 * (`storeConfigLayer`, `app.ts`, which gives the store's settings too, `StoreConfig`), with no default, so an app given none does not
 * compile. A test that gives another root moves where the api looks for yours.
 *
 * The package reads off no root of its own as it loads: the runs (`RunDoor`, `findRun`), the inbox and the daemon's file are
 * each read at the root a caller hands it, which the api reads off `StoreRoot` (`Served.home`).
 */
export { StoreConfig, StoreRoot } from 'agent-orchestrator';
import { StoreConfig, StoreRoot } from 'agent-orchestrator';

/**
 * One verb of the engine, `read`, run to a Promise: what it succeeds with; its refusal as an `Error` whose `exitCode` is 2 and whose
 * message is led by `verb` (`output: …`), as a caller of the command line reads it (`asked`); and any other failure — a `JournalError`, a
 * `RunnerError` — as it failed, so `unreadableJournal` still recognises one task's journal. Takes no service: it is the Effect a verb of
 * the request's engine already is.
 * @param verb The verb's name, which leads a refusal's message.
 * @param read The verb's Effect, as the request's engine gives it.
 */
export const engineRead = <A, F>(verb: string, read: Effect.Effect<A, F>) => Effect.runPromise(asked(verb, read));

/**
 * Found among the ids the store at `home` lists (`runs.find`), not read by path, so no id can name a file outside it.
 * @param home The store's root folder.
 * @param id The run's id, as the request gives it.
 */
export const findRun = (home: string, id: string) => Effect.runPromise(Effect.provideService(runFound(id), StoreRoot, home));

/**
 * The words of a refusal of a run this store has no record of, naming where its runs are listed.
 * @param id The run's id, as the request gave it.
 */
export const noSuchRun = (id: string) =>
  `No run '${id}' in this store. GET /api/runs (or \`nemia get runs\`) lists the runs it has; check WF_ROOT if you expected it here.`;

/** Why a step has none to read: the words and what the refusal is about, its cause the missing step where it is the one lacking. */
type NoStep = { error: string; details: StatusDetails };

/**
 * The run and the task a step's routes read — null for a step not filed yet — or why there is no such step to read: no run by
 * that id, or no step by that name on the run's page, which shows those on the record and any the folder has gained (`stepNames`).
 * @param id The run's id, as the request gives it.
 * @param step The step's name, as the request gives it.
 * @param home The store's root folder.
 */
export async function taskOfStep(id: string, step: string, home: string) {
  const run = await findRun(home, id);
  if (!run)
    return { error: noSuchRun(id), details: { kind: 'Run', name: id } } satisfies { run: Run; taskId: string | null } | NoStep as
      | { run: Run; taskId: string | null }
      | NoStep;
  if (!(await Effect.runPromise(stepNamesOf(run, home))).includes(step)) {
    return {
      error: `Run '${id}' has no step '${step}'. GET /api/runs/${id} lists the steps it has.`,
      details: { kind: 'Run', name: id, causes: [{ reason: 'FieldValueNotFound', field: 'params.step' }] },
    } satisfies { run: Run; taskId: string | null } | NoStep as { run: Run; taskId: string | null } | NoStep;
  }
  return { run, taskId: run.steps[step]?.taskId ?? null } satisfies { run: Run; taskId: string | null } | NoStep as
    | { run: Run; taskId: string | null }
    | NoStep;
}

/**
 * A package program run for a request: over the engine `e` (`runWith`), the place the app's layer gave, the store's root and its
 * settings (`at`), what the request reads files through (`at.reads`), its
 * spans children of the request's own on the app's tracer where `at.trace` names them (`RequestTrace`). Rejects with what the program
 * failed with or died of, as `runWith` does.
 * @param at The place, the store's root, its settings, what files are read through and the trace the program runs with.
 * @param e The engine the program runs over.
 * @param program The package's program.
 */
export const runPlaced = <A, E>(
  at: Placed,
  e: Engine['Service'],
  program: Effect.Effect<A, E, EngineService | PlaceService | StoreRoot | StoreConfig>,
) =>
  runWith(
    e,
    tracedIn(
      at.trace,
      program.pipe(
        Effect.provideService(PlaceService, at.placeService),
        Effect.provideService(StoreRoot, at.home),
        Effect.provideService(StoreConfig, at.config),
        Effect.provideService(FileReads, at.reads),
      ),
    ),
  );

/**
 * The trace a request's programs join: the tracer of the app's runtime, and the request's server span (`saidRequest`,
 * request/request.ts). A program `runWith` runs starts a fiber of its own, outside the app's runtime, so without it its spans would go to
 * Effect's default tracer, each a root of its own, and never reach the collector.
 */
export type RequestTrace = { readonly tracer: Tracer.Tracer; readonly span: Tracer.AnySpan };

/** `program` traced on the request's tracer under its span, or as it was where there is none. */
const tracedIn = <A, E, R>(trace: RequestTrace | undefined, program: Effect.Effect<A, E, R>) =>
  trace === undefined ? program : program.pipe(Effect.withParentSpan(trace.span), Effect.withTracer(trace.tracer));

/**
 * Where a request's package program runs: the place the app's layer gave, the store's root, the trace its spans join and what it reads
 * the store's files through (`Served.placeService`, `Served.home`, `Served.trace`, `Served.reads`). `trace` and `reads` are required, so
 * that a site that has a request's names them, and one that has none says so with `undefined`.
 */
export type Placed = {
  readonly placeService: PlaceService['Service'];
  readonly home: string;
  readonly config: StoreConfig['Service'];
  readonly trace: RequestTrace | undefined;
  readonly reads: ReadsHeld | undefined;
};

/** The place a helper's package programs run on and the trace they join, without the root it takes apart: a request's `Served` is one. */
export type RunsOn = Pick<Placed, 'placeService' | 'config' | 'trace' | 'reads'>;
