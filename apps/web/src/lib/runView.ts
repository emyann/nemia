/**
 * A run's detail (`RunDetail`), as its page, its bar and its previews draw it: the board's one view of the run (`RunView`, api/judged.ts)
 * with what its page reads beside the object — every step's tries and what it was told (`stepTriesQuery`, `stepToldQuery`), the
 * run's lines (`runLinesQuery`) and its timeline (`runTimelineQuery`). Not a mirror of the api: every type here is made from the
 * objects' own types (`objects`) and the lines'
 * (`RunLines`), under the names the board's components read.
 */
import { useMemo } from 'react';
import { useSearch } from '@tanstack/react-router';
import {
  useQueries,
  useQuery,
  useQueryClient,
  useSuspenseQuery,
  type QueryClient,
  type QueryKey,
  type UseQueryResult,
} from '@tanstack/react-query';
import type { Run, RunStepStatus, RunTimeline, StepTimeline, StepTold, StepTry } from 'objects';
import { runViewOf, type RunStep, type RunView } from './api/judged.ts';
import type { StepCloseout, StepTry as StepTryRead, StepUnreadable } from './api/tries.ts';
import type { WorkflowPageAddress } from './api/address.ts';
import {
  readGone,
  runLinesQuery,
  runObjectQuery,
  runTimelineQuery,
  stepToldQuery,
  stepTriesQuery,
  type RunLines,
  type StepCommands,
} from './api/run.ts';
import { ensured } from './ensured.ts';
import { stepsStamp, stepStamp } from './lifecyclePath.ts';
import type { Frozen } from './frozen.ts';
import { triesOf, tryShown, type TryChoices } from './tryAddress.ts';

/**
 * One step of a run's detail: the step (`RunStep`), its lines, what it was told, and its tries whole, with the try it shows (`shown`, the
 * address's choice where it has that try, else its current: `tryShown`) and that try's closeout, or why it could not be read. Its closeout
 * and its tries are typed as the tries' reads have them (`api/tries.ts`), read only.
 */
export type StepView = RunStep & {
  readonly commands: StepCommands;
  readonly body: string | null;
  readonly told: string | null;
  readonly layers: StepTold['layers'];
  readonly taskParts: StepTold['taskParts'];
  readonly closeout: Frozen<StepCloseout> | null;
  readonly unreadable: Frozen<StepUnreadable> | null;
  readonly tries: readonly Frozen<StepTryRead>[];
  /** Each try of the step on the clock, as the run's timeline reads it; none for a step the timeline names none of. */
  readonly timeline: StepTimeline['tries'];
  /** The number of the try every surface draws of the step; null for a step with no try. */
  readonly shown: number | null;
};

/**
 * A step with no task that runs no session, so "not filed yet" is not what it is: one whose checks are laid with no session before
 * them, or a wait node (`waitsFor:`), filed or not.
 *
 * @param step - the step's task, null where none is filed, its check, null where none is laid, and its frozen spec, null where none.
 */
export const runsNoSession = (step: {
  readonly taskId: string | null;
  readonly check?: unknown;
  readonly spec?: { readonly waitsFor?: readonly string[] } | null;
}) => !step.taskId && (step.check != null || (step.spec?.waitsFor?.length ?? 0) > 0);

/**
 * A run's detail, as its page, its bar and its previews draw it (`runDetailOf`): the run's view (`RunView`) with its lines, and each step
 * with what was read of it (`StepView`).
 */
export type RunDetail = Omit<RunView, 'steps'> & {
  /** The line that prints what there is to decide on the run. */
  readonly decide: string;
  /** The line that takes the new revisions. */
  readonly refresh: string;
  readonly workflowPage: WorkflowPageAddress | null;
  /** The words that say which inbox card the run was started from: absent for a run started from none. */
  readonly fromNote?: string;
  readonly steps: readonly StepView[];
  /** Where the run's time went as a whole: each round of its loops and the run in total. */
  readonly timeline: Pick<RunTimeline, 'rounds' | 'run'>;
};

/** No lines for a step the lines name none of: a step not frozen, which the api builds none for. */
const NO_LINES: StepCommands = { approve: '', retry: '', say: '' };

/** One step of the detail, from the step, the lines, its tries whole, what it was told, and the try the address asks it to show. */
const stepViewOf = (
  step: RunStep,
  lines: RunLines,
  tries: readonly StepTry[],
  told: StepTold | null,
  clock: StepTimeline['tries'],
  asked: number | null,
) => {
  const shown = tryShown(
    tries.map((t) => t.try),
    tries.find((t) => t.current)?.try ?? null,
    asked,
  );
  const drawn = tries.find((t) => t.try === shown);
  return {
    ...step,
    commands: lines.steps[step.name] ?? NO_LINES,
    body: told?.body ?? null,
    told: told?.told ?? null,
    layers: told?.layers ?? null,
    taskParts: told?.taskParts ?? null,
    closeout: drawn?.closeout ?? null,
    unreadable: drawn?.unreadable ?? null,
    tries,
    timeline: clock,
    shown,
  };
};

/**
 * The detail of a run (`RunDetail`): its view (`runViewOf`), its lines, and each step with its tries and what it was told — none and
 * nothing for a step whose sub-resources were not read — showing the try `chosen` names for it (the address's `?try=`), else its current.
 * @param object The run's object, as the api serves it.
 * @param lines The run's lines, as the api words them.
 * @param tries Each step's tries, by its name; undefined for a step whose tries were not read.
 * @param told What each step was told, by its name; null or undefined for a step with none read.
 * @param timeline The run's timeline, as the api answers it: its rounds, the run in total, and each step's tries by its name.
 * @param chosen The try the address names for each step, by its name; none by default, each step showing its current.
 */
export const runDetailOf = (
  object: Run,
  lines: RunLines,
  tries: Readonly<Record<string, readonly StepTry[] | undefined>>,
  told: Readonly<Record<string, StepTold | null | undefined>>,
  timeline: RunTimeline,
  chosen: TryChoices = {},
) => {
  const view = runViewOf(object);
  return {
    ...view,
    ...(view.from ? { fromNote: lines.fromNote ?? '' } : {}),
    decide: lines.decide,
    refresh: lines.refresh,
    workflowPage: lines.workflowPage,
    timeline: { rounds: timeline.rounds, run: timeline.run },
    steps: view.steps.map((step) =>
      stepViewOf(
        step,
        lines,
        tries[step.name] ?? [],
        told[step.name] ?? null,
        timeline.steps.find((s) => s.name === step.name)?.tries ?? [],
        Object.hasOwn(chosen, step.name) ? (chosen[step.name] ?? null) : null,
      ),
    ),
  };
};

/**
 * What was last read under `key`, at whichever stamp: what a step's tries or told show while those of its new state are read, so a step
 * that moved keeps what it showed rather than draw nothing for a moment.
 */
const lastRead = <T>(client: QueryClient, key: QueryKey) =>
  client
    .getQueryCache()
    .findAll({ queryKey: key })
    .filter((q) => q.state.data !== undefined)
    .sort((a, b) => b.state.dataUpdatedAt - a.state.dataUpdatedAt)[0]?.state.data as T | undefined satisfies T | undefined;

/** The data of each of a list of reads, in order: a `combine` declared once, so the list keeps its identity while no read changes. */
const dataOf = <T>(results: UseQueryResult<T>[]) => results.map((r) => r.data);

/** What the reads of every step answered, and the first failure among those that answered nothing, so a reader says it. */
const readsOf = <T>(results: UseQueryResult<T>[]) =>
  ({
    data: dataOf(results),
    error: results.find((r) => r.data === undefined && r.error)?.error ?? null,
  }) satisfies { data: Array<T | undefined>; error: unknown } as { data: Array<T | undefined>; error: unknown };

/**
 * The try each step shows, as the address names it (`?try=`, validated at the root): the same on every surface of the page. None where no
 * route matches, as in a part rendered on its own, which then shows each step's current try.
 */
function useChosenTries() {
  return useSearch({ strict: false, shouldThrow: false, select: (search: { try?: string }) => search.try });
}

/** No steps, for a run whose object is not read yet: one array for the module's life. */
const NO_STEPS: readonly RunStepStatus[] = [];

/**
 * Each step's tries and told, read under its stamp (`stepStamp`), so they are read again only when the step moves; while they are, what
 * was read before stays (`lastRead`). Undefined for a read not answered yet.
 */
function useStepReads(id: string, steps: readonly RunStepStatus[]) {
  const client = useQueryClient();
  const tries = useQueries({
    queries: steps.map((step) => ({
      ...stepTriesQuery(id, step.name, stepStamp(step)),
      placeholderData: () => lastRead<readonly StepTry[]>(client, ['runs', id, 'steps', step.name, 'tries']),
    })),
    combine: readsOf<readonly StepTry[]>,
  });
  const told = useQueries({
    queries: steps.map((step) => ({
      ...stepToldQuery(id, step.name, stepStamp(step)),
      placeholderData: () => lastRead<StepTold | null>(client, ['runs', id, 'steps', step.name, 'told']),
    })),
    combine: readsOf<StepTold | null>,
  });
  return { tries: tries.data, told: told.data, error: tries.error ?? told.error };
}

/** No time on the clock, for the instant before a timeline is read: one value for the module's life. */
const NO_TIMELINE: RunTimeline = {
  rounds: [],
  run: {
    loop: null,
    round: null,
    tasks: 0,
    inFlight: 0,
    queuedMs: 0,
    ranMs: 0,
    wallMs: null,
    queued: '0s',
    ran: '0s',
    wall: '0s',
    cost: null,
  },
  slot: null,
  steps: [],
};

/**
 * The run's timeline, read under its steps' stamps (`runTimelineQuery`); while it is read again, the last read stays
 * (`lastRead`). Undefined for a
 * read not answered yet.
 */
function useTimeline(id: string, steps: readonly RunStepStatus[]) {
  const client = useQueryClient();
  return useQuery({
    ...runTimelineQuery(id, stepsStamp(steps)),
    placeholderData: () => lastRead<RunTimeline>(client, ['runs', id, 'timeline']),
  });
}

/** The detail of `object` with its lines and its steps' reads, each step's by its name, each showing the try `chosen` names for it. */
const detailOf = (
  object: Run,
  lines: RunLines,
  tries: ReadonlyArray<readonly StepTry[] | undefined>,
  told: ReadonlyArray<StepTold | null | undefined>,
  timeline: RunTimeline,
  chosen: TryChoices,
) => {
  const steps = object.status.steps;
  return runDetailOf(
    object,
    lines,
    Object.fromEntries(steps.map((step, i) => [step.name, tries[i]])),
    Object.fromEntries(steps.map((step, i) => [step.name, told[i]])),
    timeline,
    chosen,
  );
};

/**
 * The detail of the run `id`, and the error of its object's last read — a run gone (`readGone`) is said by the page, which keeps what it
 * last read. Its object and lines are suspense reads, which the route's loader has read (`loadRun`); each step's tries and told, and the
 * timeline, are read under their stamps (`useStepReads`, `useTimeline`), so a step that moves never suspends the page.
 * @param id The run's id.
 */
export function useRunView(id: string) {
  const { data: object, error } = useSuspenseQuery(runObjectQuery(id));
  const { data: lines } = useSuspenseQuery(runLinesQuery(id));
  const { tries, told } = useStepReads(id, object.status.steps);
  const timeline = useTimeline(id, object.status.steps).data ?? NO_TIMELINE;
  const chosen = useChosenTries();
  const view = useMemo(
    () => detailOf(object, lines, tries, told, timeline, triesOf(chosen)),
    [object, lines, tries, told, timeline, chosen],
  );
  return { view, error };
}

/**
 * The detail of the run `id` where no loader has read it — a bar, a preview, a try — and the error of its object's or its lines' last
 * read. Undefined until the object, the lines and every step's tries and told are read, so it is drawn whole or not at all; once drawn it
 * stays, through a failed read (a run gone keeps what it last read) and while a step that moved is read again.
 * @param id The run's id.
 */
export function useRunRead(id: string) {
  const object = useQuery(runObjectQuery(id));
  const lines = useQuery(runLinesQuery(id));
  const { tries, told, error: stepError } = useStepReads(id, object.data?.status.steps ?? NO_STEPS);
  const clock = useTimeline(id, object.data?.status.steps ?? NO_STEPS);
  const run = object.data;
  const said = lines.data;
  const timeline = clock.data;
  const chosen = useChosenTries();
  const view = useMemo(
    () =>
      run && said && timeline && tries.every((t) => t !== undefined) && told.every((t) => t !== undefined)
        ? detailOf(run, said, tries, told, timeline, triesOf(chosen))
        : undefined,
    [run, said, timeline, tries, told, chosen],
  );
  return { view, error: object.error ?? lines.error ?? clock.error ?? stepError };
}

/**
 * What a run's page loads before it draws: the run object into `client`'s cache (`runObjectQuery`), then its lines, its timeline
 * and every step's tries
 * and told at once, so the page draws whole on its first paint; and `gone` when the store has no such run (`readGone`), so the page says so
 * in place of a failure, else the run's namespace, which says the factory whose path its page belongs at. Any other failure is thrown, for
 * the route's error to say.
 * @param client The board's query client, loaded.
 * @param id The run's id.
 */
export const loadRun = (client: QueryClient, id: string) =>
  ensured(() => client.ensureQueryData(runObjectQuery(id))).then(
    (run) =>
      Promise.all([
        client.ensureQueryData(runLinesQuery(id)),
        client.ensureQueryData(runTimelineQuery(id, stepsStamp(run.status.steps))),
        ...run.status.steps.flatMap((step) => {
          const stamp = stepStamp(step);
          return [
            client.ensureQueryData(stepTriesQuery(id, step.name, stamp)),
            client.ensureQueryData(stepToldQuery(id, step.name, stamp)),
          ];
        }),
      ]).then(() => ({ gone: false, namespace: run.metadata.namespace })),
    (error: unknown) => {
      if (readGone(error)) return { gone: true };
      throw error;
    },
  ) satisfies Promise<{ gone: boolean; namespace?: string }> as Promise<{ gone: boolean; namespace?: string }>;
