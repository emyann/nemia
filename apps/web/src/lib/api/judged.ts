/**
 * The board's one view of a run (`RunView`, `runViewOf`), made of its object alone, as every list and page reads it, and a run a list
 * could not judge (`UnjudgedRun`), which a reader of a list tells apart (`judged`); and the parts of a run's status the board names, as
 * `objects` says them (`RunStatus`, `RunStepStatus`), by the names the board's pages read them by. Pure.
 */
import type { Run, RunSpec, RunSpecStep, RunStatus as RunStatusAnswer, RunStatusWord, RunStepStatus } from 'objects';
import type { ConsumesEdge } from './graph.ts';
import { factoryIn } from './namespace.ts';

export type { PlaceKind, RunHolding, RunWaiting, Spent } from 'objects';

/** A run's status word, as the package judges it. */
export type RunStatus = RunStatusWord;

/** What a run waits on a person to decide: a step's approval at its gate, or its result. */
export type RunToDecide = NonNullable<RunStatusAnswer['toDecide']>;

/** How long a run's sessions were at work, since when, and when the last ended. */
export type AtWork = NonNullable<RunStatusAnswer['atWork']>;

/** What a run's sessions read and wrote, in tokens, and the sentence that says it. */
export type RunTokens = NonNullable<RunStatusAnswer['tokens']>;

/** An edge of the run's graph as its pages draw it as a line: what a step waits on, and a loop; what it is handed is kept apart. */
type RunViewEdge = Exclude<RunStatusAnswer['graph']['edges'][number], { kind: 'consumes' }>;

/**
 * A step as the run froze it. Null where the run froze none of it. `consumes`, the handoffs it is handed, and `produces`, the one
 * it makes, are what put a
 * packet on an edge into it (`packetsOf`, canvas.ts); optional for a step built with none, as the board's test fixtures build one.
 */
export type StepSpecView = Omit<RunSpecStep, 'name' | 'consumes' | 'produces'> & {
  readonly consumes?: RunSpecStep['consumes'];
  readonly produces?: RunSpecStep['produces'];
};

/** What the engine filed a step's current try with. */
export type StepFiledView = NonNullable<RunStepStatus['filed']>;

/**
 * One step of a run as the board reads it: its status in the object but its word, and the step as the run froze it (`spec`). `current`
 * is optional for a step built with no try read, as the board's test fixtures build one.
 */
export type RunStep = Omit<RunStepStatus, 'status' | 'filed' | 'current'> & {
  readonly current?: RunStepStatus['current'];
  /** An earlier read of what its session holds, which its CPU rate is taken from (`followed`, followed.ts): the board's, never served. */
  readonly inUseBefore?: RunStepStatus['inUse'];
  readonly spec: StepSpecView | null;
  readonly filed: StepFiledView | null;
};

/**
 * The one view of a run (`runViewOf`), every page's and every list's: its object's spec and status under the names the board reads,
 * its factory (its namespace, null for the default factory's), and the graph with what a step is handed kept apart from its edges.
 */
export type RunView = Pick<
  RunSpec,
  'brief' | 'repo' | 'place' | 'work' | 'workflowDir' | 'try' | 'baseRef' | 'branch' | 'isolate' | 'after' | 'context'
> &
  Omit<RunStatusAnswer, 'graph' | 'steps'> & {
    /** The run's whole label map, as its record's `metadata.labels` says it: its own, `workflow`, and `factory` when it names one. */
    readonly labels: Readonly<Record<string, string>>;
    readonly id: string;
    /** The factory the run was started in, its namespace; null for a run of the default factory (`default`). */
    readonly factory: string | null;
    readonly createdAt: string;
    /** The inbox card the run was started from: absent for a run started from none. */
    readonly from?: { readonly inbox: string };
    /** The run and the workflow node that started it directly: absent for a run started any other way. */
    readonly startedBy?: { readonly run: string; readonly node: string; readonly part?: string };
    readonly graph: {
      readonly roots: readonly string[];
      readonly edges: readonly RunViewEdge[];
      /** What each step is handed, the served `consumes` edges: optional only so hand-built fixtures need not name it. */
      readonly handoffs?: readonly ConsumesEdge[];
      /** Every node with its kind, steps included. */
      readonly nodes: RunStatusAnswer['graph']['nodes'];
    };
    readonly steps: readonly RunStep[];
  };

/** The view's spec of a step, from the object's frozen step; null for a step the run froze none of. */
const specOf = (s: RunSpecStep | undefined) => {
  if (!s) return null;
  const { name: _name, ...rest } = s;
  return rest;
};

/**
 * The view of a run (`RunView`): its object's spec and status under the names the board reads, its factory, the graph without what a
 * step is handed kept apart as `handoffs`, and each step with the step the run froze of its name.
 * @param object The Run object as the api serves it.
 */
export const runViewOf = (object: Run) => {
  const { metadata, spec, status } = object;
  const { graph, steps, ...judged } = status;
  return {
    ...judged,
    id: metadata.name,
    factory: factoryIn(metadata.namespace),
    createdAt: metadata.creationTimestamp,
    labels: metadata.labels,
    brief: spec.brief,
    repo: spec.repo,
    place: spec.place,
    work: spec.work,
    workflowDir: spec.workflowDir,
    try: spec.try,
    baseRef: spec.baseRef,
    branch: spec.branch,
    isolate: spec.isolate,
    after: spec.after,
    context: spec.context,
    ...(spec.from ? { from: spec.from } : {}),
    ...(spec.startedBy ? { startedBy: spec.startedBy } : {}),
    graph: {
      roots: graph.roots,
      edges: graph.edges.filter((e): e is RunViewEdge => e.kind !== 'consumes'),
      handoffs: graph.edges.filter((e): e is ConsumesEdge => e.kind === 'consumes'),
      nodes: graph.nodes,
    },
    steps: steps.map(({ status: _word, ...step }) => ({ ...step, spec: specOf(spec.steps.find((s) => s.name === step.name)) })),
  };
};

/**
 * When the step's task still at work started: the earliest start of its current session (`attempts.latest`) or of a check of its current
 * try that has started and not ended; null while none runs.
 * @param step The step, by its attempts and checks.
 */
export function sinceOf(step: Pick<RunStep, 'attempts' | 'check' | 'checks'>) {
  const latest = step.attempts.latest;
  const open = [
    ...(latest && latest.endedAt === null ? [latest.startedAt] : []),
    ...[step.check, ...(step.checks ?? [])].flatMap((c) => (c && c.started !== null && c.ended === null ? [c.started] : [])),
  ];
  return open.length === 0 ? null : open.reduce((a, b) => (Date.parse(b) < Date.parse(a) ? b : a));
}

/**
 * The agent a step is given, as the run froze it; null for none.
 * @param step The step, by the spec the run froze of it.
 */
export const agentOf = (step: Pick<RunStep, 'spec'>) => step.spec?.agent ?? null;

/**
 * A run a list could not judge (`RunUnjudged`), a task it reads having a journal that does not read: its name, its factory (its
 * namespace, null for the default factory's) and why, in the list's words (`unjudged`), and nothing judged of it.
 */
export type UnjudgedRun = { readonly id: string; readonly factory: string | null; readonly unjudged: string };

/** A run of a list: judged into its view (`RunView`), or one the list could not judge (`UnjudgedRun`). */
export type RunRow = RunView | UnjudgedRun;

/**
 * Whether a run of a list was judged: an `UnjudgedRun` has nothing else to read.
 * @param row A run of a list.
 */
export const judged = <R extends object>(row: R | UnjudgedRun): row is R => !('unjudged' in row);
