/**
 * What a step's page says of a node that decides or waits, beside its state and its message: each step a condition's routes may start and
 * how it stands against the route it answered (`routeShownOf`), each condition a wait stands on, with when it was written
 * (`conditionsShownOf`), and when either ran or waited (`nodeClockIn`). Read from the run's graph and the served facts, never from a
 * message. How a routed step stands and what the clock says are proved by `contracts/node-facts.contract.ts`. Pure.
 */
import type { StepRoute } from 'objects';
import type { NodeClockOf, RouteResult, RouteResultOf } from '../../contracts/node-facts.contract.ts';
import { routeStartsOf } from './routing.ts';
import { atCurrentTry, shownTryOf, type RunDetail, type StepView } from './runView.ts';
import { awaitedOf, checksOf, type Awaited } from './waitLine.ts';

export type { RouteResult } from '../../contracts/node-facts.contract.ts';

/**
 * How what some of a condition's routes lead to stands.
 * @param routes The routes that lead to it.
 * @param said What the condition says of its routing; null while it has answered none.
 * @public tsverify proves it through this export.
 */
export const routeResult: RouteResultOf = (routes, said) => {
  if (said === null) return 'open';
  if (said.kind === 'skipped') return 'skipped';
  if (said.kind === 'took') return routes.includes(said.route) ? 'taken' : 'skipped';
  return routes.includes(said.route) ? 'proposed' : 'open';
};

/**
 * When a node decided or waited, from what is known of it.
 * @param times What is known.
 * @public tsverify proves it through this export.
 */
export const nodeClock: NodeClockOf = (times) => {
  const { kind, over, ready, began, changed } = times;
  const start = began ? ready : null;
  if (kind === 'route') return over ? { start, end: start } : { start: null, end: null };
  if (!over || changed === null) return { start, end: null };
  return { start, end: start !== null && start > changed ? start : changed };
};

/** What a condition's routes lead to, a step or, null, the run's end: the routes that lead there, and how it stands. */
export type RouteRow = { readonly step: string | null; readonly routes: readonly string[]; readonly result: RouteResult };

/**
 * A condition's route as its page draws it: what the condition says of its routing, null where it says none; whether it was passed by, so
 * will answer none; and its rows.
 */
export type RouteShown = { readonly said: StepRoute | null; readonly passedBy: boolean; readonly rows: readonly RouteRow[] };

/** Whether `step` was passed by: by a route, which its own `route` names, or as everything before it was, which leaves it none. */
const passedByIn = (step: StepView) => step.reason === 'Skipped';

/** The kind of the node `name` in the graph; a step's where the graph does not name it. */
const kindIn = (graph: RunDetail['graph'], name: string) => graph.nodes.find((node) => node.name === name)?.kind ?? 'step';

/**
 * The route of the condition `step`: null for a node that is no condition, and on an earlier try, whose route is not served.
 * @param run The run, for its graph.
 * @param step The step, as the run's view has it.
 */
export function routeShownOf(run: Pick<RunDetail, 'graph'>, step: StepView) {
  const { graph } = run;
  if (kindIn(graph, step.name) !== 'condition' || atCurrentTry(step) !== step) return null;
  const said = step.route ?? null;
  const passedBy = passedByIn(step);
  const rows = routeStartsOf(graph, step.name).map((start) => ({
    ...start,
    result: passedBy ? 'skipped' : routeResult(start.routes, said),
  }));
  return { said, passedBy, rows } satisfies RouteShown as RouteShown;
}

/** A condition of a wait as its page draws it: its line and its offer by hand, when it was last written, and the names of its fixes. */
export type ConditionShown = Awaited & { readonly writtenAt: string | null; readonly fixes: readonly string[] };

/** The try `step` shows, as its codes and its checks are read: the step itself on its current try. */
const readAt = (step: StepView) => (atCurrentTry(step) === step ? step : (shownTryOf(step) ?? step));

/**
 * The conditions the try the wait `step` shows stands on, in the node's order, one nothing is written for among them; null for a node that
 * waits on none. An earlier try offers none to be written by hand: the command would write the current one's.
 * @param step The step, as the run's view has it.
 */
export function conditionsShownOf(step: StepView) {
  const names = step.spec?.waitsFor ?? [];
  if (names.length === 0) return null;
  const read = readAt(step);
  const checks = checksOf(read);
  return awaitedOf(names, read).map(({ line, byHand }) => {
    const check = checks.find((one) => one.condition?.name === line.name);
    return {
      line,
      byHand: read === step ? byHand : null,
      writtenAt: check?.condition?.writtenAt ?? null,
      fixes: check?.blocker?.remedies.map((fix) => fix.name) ?? [],
    } satisfies ConditionShown;
  }) as readonly ConditionShown[];
}

/** What the clock of a node is read from. */
type ClockRun = Pick<RunDetail, 'graph' | 'steps' | 'startedAt'>;

/**
 * What the phase a node is served in says of its time: whether it has begun and was let go on, so has a time to say, whether that is
 * over, and whether what stands after it may go on.
 */
const TIMED: Record<StepView['phase'], { readonly begun: boolean; readonly over: boolean; readonly done: boolean }> = {
  pending: { begun: false, over: false, done: false },
  running: { begun: true, over: false, done: false },
  waiting: { begun: true, over: false, done: false },
  succeeded: { begun: true, over: true, done: true },
  failed: { begun: true, over: true, done: false },
  stopped: { begun: false, over: true, done: false },
};

/** The latest of `instants`, in milliseconds; null where none is known. */
const latestOf = (instants: ReadonlyArray<string | null | undefined>) => {
  const known = instants.flatMap((at) => (at == null || Number.isNaN(Date.parse(at)) ? [] : [Date.parse(at)]));
  return known.length === 0 ? null : Math.max(...known);
};

/** The instants a workflow node or a card node sent at. */
const sentAtOf = ({ sent }: StepView) => (sent === undefined ? [] : 'runs' in sent ? sent.runs.map((one) => one.at) : [sent.at]);

/** When `step` was done, by the latest instant served of it, else, for a node with a clock of its own, by that; null where it is not. */
// oxlint-disable-next-line landmines-types/no-explicit-return-types -- it calls itself through what stands before it
function doneAt(run: ClockRun, step: StepView): number | null {
  if (!TIMED[step.phase].done) return null;
  const checks = checksOf(step);
  const served = latestOf([
    step.attempts.latest?.endedAt,
    ...checks.flatMap((check) => [check.ended, check.condition?.lastTransitionTime]),
    step.gate?.approval?.at,
    ...sentAtOf(step),
    step.join?.passedAt,
  ]);
  return served ?? nodeClockIn(run, step)?.end ?? null;
}

/** When what stands before the node `name` was done, but what was passed by; null where one is not, or no instant of it is known. */
function readyAt(run: ClockRun, name: string) {
  const before = [
    ...new Set(run.graph.edges.flatMap((e) => ((e.kind === 'after' || e.kind === 'route') && e.to === name ? [e.from] : []))),
  ];
  if (before.length === 0) return latestOf([run.startedAt]);
  const done = before
    .flatMap((from) => run.steps.find((step) => step.name === from) ?? [])
    .filter((step) => !passedByIn(step))
    .map((step) => doneAt(run, step));
  return done.length === 0 || done.includes(null) ? null : Math.max(...done.filter((at) => at !== null));
}

/**
 * When the try the route or the wait `step` shows ran or waited (`nodeClock`); null for any other node, and for one that has not begun, was
 * passed by or was stopped. Only a first try that still stands says its start: nothing serves a later try's or that of a route given by
 * hand, and what stands before an earlier try may have run again since.
 * @param run The run, for its graph, its steps and when it started.
 * @param step The step, as the run's view has it.
 */
export function nodeClockIn(run: ClockRun, step: StepView) {
  const kind = kindIn(run.graph, step.name);
  const { phase, ...read } = readAt(step);
  if ((kind !== 'condition' && kind !== 'wait') || !TIMED[phase].begun) return null;
  const said = routeShownOf(run, step)?.said ?? null;
  const taken = said?.kind === 'took' || said?.kind === 'proposes' ? said : null;
  return nodeClock({
    kind: kind === 'wait' ? 'wait' : 'route',
    over: kind === 'wait' ? TIMED[phase].over : taken !== null,
    ready: readyAt(run, step.name),
    began: atCurrentTry(step) === step && (step.shown ?? 1) === 1 && taken?.by !== 'person',
    changed: kind === 'wait' ? latestOf(checksOf(read).map((check) => check.condition?.lastTransitionTime)) : null,
  });
}
