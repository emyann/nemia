/**
 * A run's detail (`RunDetail`), as its page, its bar and its previews draw it: the board's one view of the run (`RunView`, api/judged.ts)
 * with what its page reads beside the object — the run's lines (`runLinesQuery`) and its timeline (`runTimelineQuery`) — and, for the
 * steps a surface opens and no others, their tries and what they were told (`stepTriesQuery`, `stepToldQuery`: `useStepsRead`). Not a
 * mirror of the api: every type here is made from the objects' own types (`objects`) and the lines' (`RunLines`), under the names the
 * board's components read.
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
import type { Frozen } from 'ui/facts/frozen';
import { giversOf } from './canvas.ts';
import { triesOf, tryShown } from './tryAddress.ts';

/**
 * One step of a run's detail: the step (`RunStep`), its lines and its timeline, which the run says alone; and, once the step is opened
 * (`read`, by `useStepsRead`), what it was told and its tries whole, with the try it shows (`shown`, the address's choice where it has
 * that try, else its current: `tryShown`) and that try's closeout, or why it could not be read. Before, no tries, no closeout and no
 * brief, and `shown` is the current try. Its closeout and its tries are typed as the tries' reads have them (`api/tries.ts`), read only.
 */
export type StepView = RunStep & {
  readonly commands: StepCommands;
  /** Whether the step was opened: its tries and what it was told read. False in the run's own view, where they are empty. */
  readonly read: boolean;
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

/** One step of the run's own view: its lines and its timeline, and nothing read of it. */
const rowOf = (step: RunStep, lines: RunLines, clock: StepTimeline['tries']) =>
  ({
    ...step,
    commands: lines.steps[step.name] ?? NO_LINES,
    read: false,
    body: null,
    told: null,
    layers: null,
    taskParts: null,
    closeout: null,
    unreadable: null,
    tries: [],
    timeline: clock,
    shown: step.current?.try ?? null,
  }) satisfies StepView;

/**
 * A step opened: its row with its tries whole and what it was told, showing the try the address asks it to (`asked`), else its current.
 * @param row The step as the run's own view has it.
 * @param tries The step's tries, whole.
 * @param told What the step was told; null where nothing was read.
 * @param asked The try the address asks the step to show; null for its current.
 */
export const stepViewOf = (row: StepView, tries: readonly StepTry[], told: StepTold | null, asked: number | null) => {
  const shown = tryShown(
    tries.map((t) => t.try),
    tries.find((t) => t.current)?.try ?? null,
    asked,
  );
  const drawn = tries.find((t) => t.try === shown);
  return {
    ...row,
    read: true,
    body: told?.body ?? null,
    told: told?.told ?? null,
    layers: told?.layers ?? null,
    taskParts: told?.taskParts ?? null,
    closeout: drawn?.closeout ?? null,
    unreadable: drawn?.unreadable ?? null,
    tries,
    shown,
  } satisfies StepView;
};

/**
 * A step showing its current try, whichever the address asks it to show: what is asked of a person now is asked by that try alone. As it
 * is where it shows it already, or where its tries are not read.
 * @param step The step, as the run's view has it.
 */
export const atCurrentTry = (step: StepView) => {
  const stands = step.tries.find((t) => t.current);
  if (stands === undefined || stands.try === step.shown) return step;
  return { ...step, closeout: stands.closeout ?? null, unreadable: stands.unreadable ?? null, shown: stands.try } satisfies StepView;
};

/**
 * The try a step shows; undefined where it has none.
 * @param step The step, as the run's view has it.
 */
export const shownTryOf = (step: StepView) => step.tries.find((t) => t.try === step.shown);

/**
 * The message the try a step shows is served with: its own, or the step's where it has no try.
 * @param step The step, as the run's view has it.
 */
export const shownMessageOf = (step: StepView) => shownTryOf(step)?.message ?? step.message;

/**
 * The detail of a run (`RunDetail`): its view (`runViewOf`), its lines and its timeline, each step as the run says it alone (nothing
 * of its tries or what it was told is read: `useStepsRead` fills a step in).
 * @param object The run's object, as the api serves it.
 * @param lines The run's lines, as the api words them.
 * @param timeline The run's timeline, as the api answers it: its rounds, the run in total, and each step's tries by its name.
 */
export const runDetailOf = (object: Run, lines: RunLines, timeline: RunTimeline) => {
  const view = runViewOf(object);
  return {
    ...view,
    ...(view.from ? { fromNote: lines.fromNote ?? '' } : {}),
    decide: lines.decide,
    refresh: lines.refresh,
    workflowPage: lines.workflowPage,
    timeline: { rounds: timeline.rounds, run: timeline.run },
    steps: view.steps.map((step) => rowOf(step, lines, timeline.steps.find((s) => s.name === step.name)?.tries ?? [])),
  } satisfies RunDetail;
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

/**
 * The try each step shows, as the address names it (`?try=`, validated at the root): the same on every surface of the page. None where no
 * route matches, as in a part rendered on its own, which then shows each step's current try.
 */
export function useChosenTries() {
  return useSearch({ strict: false, shouldThrow: false, select: (search: { try?: string }) => search.try });
}

/** No steps, for a run whose object is not read yet: one array for the module's life. */
const NO_STEPS: readonly RunStepStatus[] = [];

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

/**
 * The detail of the run `id`, and the error of its object's last read — a run gone (`readGone`) is said by the page, which keeps what it
 * last read. Its object and lines are suspense reads, which the route's loader has read (`loadRun`); the timeline is read under its
 * stamp (`useTimeline`), so a step that moves never suspends the page. No step's tries or told are read here (`useStepsRead`).
 * @param id The run's id.
 */
export function useRunView(id: string) {
  const { data: object, error } = useSuspenseQuery(runObjectQuery(id));
  const { data: lines } = useSuspenseQuery(runLinesQuery(id));
  const timeline = useTimeline(id, object.status.steps).data ?? NO_TIMELINE;
  const view = useMemo(() => runDetailOf(object, lines, timeline), [object, lines, timeline]);
  return { view, error };
}

/**
 * The detail of the run `id` where no loader has read it — a bar, a preview, a try — and the error of its object's, its lines' or its
 * timeline's last read. Undefined until the object, the lines and the timeline are read, so it is drawn whole or not at all; once drawn
 * it stays, through a failed read (a run gone keeps what it last read). No step's tries or told are read here (`useStepsRead`).
 * @param id The run's id.
 */
export function useRunRead(id: string) {
  const object = useQuery(runObjectQuery(id));
  const lines = useQuery(runLinesQuery(id));
  const clock = useTimeline(id, object.data?.status.steps ?? NO_STEPS);
  const run = object.data;
  const said = lines.data;
  const timeline = clock.data;
  const view = useMemo(() => (run && said && timeline ? runDetailOf(run, said, timeline) : undefined), [run, said, timeline]);
  return { view, error: object.error ?? lines.error ?? clock.error };
}

/** The data of each of a list of reads, in order, and the first failure among those that answered nothing, so a reader says it. */
const readsOf = <T>(results: UseQueryResult<T>[]) =>
  ({
    data: results.map((r) => r.data),
    error: results.find((r) => r.data === undefined && r.error)?.error ?? null,
  }) satisfies { data: Array<T | undefined>; error: unknown } as { data: Array<T | undefined>; error: unknown };

/**
 * The run `run` with the steps `names` opened: each one's tries and what it was told, read under its stamp (`stepStamp`), so they are
 * read again only when the step moves, and what was read before stays while they are (`lastRead`); each showing the try the address
 * names (`?try=`), else its current. Undefined until every named step is read, and the run itself where none is named, so a surface
 * that needs steps draws `Reading` meanwhile and a step that moves never suspends the page; the first failure of a read beside it.
 * @param id The run's id.
 * @param run The run's own view; undefined before it is read.
 * @param names The steps to read; those the run has not are left out.
 */
export function useStepsRead(id: string, run: RunDetail | undefined, names: readonly string[]) {
  const client = useQueryClient();
  const chosen = useChosenTries();
  const named = names.join('\0');
  const steps = (run?.steps ?? []).filter((step) => names.includes(step.name));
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
  const view = useMemo(() => {
    if (!run) return undefined;
    if (!tries.data.every((t) => t !== undefined) || !told.data.every((t) => t !== undefined)) return undefined;
    const asked = triesOf(chosen);
    const opened = new Map(run.steps.filter((step) => named.split('\0').includes(step.name)).map((step, i) => [step.name, i]));
    return {
      ...run,
      steps: run.steps.map((step) => {
        const at = opened.get(step.name);
        return at === undefined
          ? step
          : stepViewOf(
              step,
              tries.data[at] ?? [],
              told.data[at] ?? null,
              Object.hasOwn(asked, step.name) ? (asked[step.name] ?? null) : null,
            );
      }),
    } satisfies RunDetail;
  }, [run, named, tries.data, told.data, chosen]);
  return { view, error: tries.error ?? told.error };
}

/**
 * The detail of the run `id` with the step `step` opened, and the steps that hand it what it got (`giversOf`): what a bar, a page, a
 * modal or a sheet of one step draws. Undefined until the run and those steps are read; not asked, no step is read and it is the run's own.
 * @param id The run's id.
 * @param step The step's name.
 * @param asked Whether the step is to be read yet: false until a press asks for it.
 */
export function useStepView(id: string, step: string, asked = true) {
  const { view: run, error } = useRunRead(id);
  const read = useStepsRead(id, run, run && asked ? [step, ...giversOf(run, step)] : []);
  return { run, view: read.view, error: error ?? read.error };
}

/**
 * What a run's page loads before it draws: the run object into `client`'s cache (`runObjectQuery`), then its lines and its timeline, so
 * the page draws on its first paint; and `gone` when the store has no such run (`readGone`), so the page says so
 * in place of a failure, else the run's namespace, which says the factory whose path its page belongs at. Any other failure is thrown, for
 * the route's error to say. No step is read: each is, once a surface opens it.
 * @param client The board's query client, loaded.
 * @param id The run's id.
 */
export const loadRun = (client: QueryClient, id: string) =>
  ensured(() => client.ensureQueryData(runObjectQuery(id))).then(
    (run) =>
      Promise.all([
        client.ensureQueryData(runLinesQuery(id)),
        client.ensureQueryData(runTimelineQuery(id, stepsStamp(run.status.steps))),
      ]).then(() => ({ gone: false, namespace: run.metadata.namespace })),
    (error: unknown) => {
      if (readGone(error)) return { gone: true };
      throw error;
    },
  ) satisfies Promise<{ gone: boolean; namespace?: string }> as Promise<{ gone: boolean; namespace?: string }>;
