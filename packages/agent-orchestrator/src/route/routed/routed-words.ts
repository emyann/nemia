/**
 * The words of a run's routing, laid over where each step stands: the route a condition answered (`answeredRoute`), and what that makes of
 * the nodes after it (`routedWords`, `runWords`) — `skipped` off the route taken, `sent` for a workflow node that filed its card, and a
 * table condition's own word. Pure, worked out on every pass from facts, carrying nothing between passes.
 */
import type { Verdict } from '../../check/index.ts';
import type { Closeout } from '../../closeout/index.ts';
import { tryOf, type CloseoutAsked, type Run, type StepStatus, type TaskPhase } from '../../record/record.ts';
import { satisfiesAfter, stepMeaningOf } from '../../step-meaning/step-meaning.ts';
import { conditionOf, producerOf, routesTo, routeWords, type RouteEval, type StepSpec } from '../../step/step.ts';
import { isJoin } from '../../joined/index.ts';
import { hasGate, standing, type SpendOf } from '../../status/status.ts';
import { approvalOf } from '../../wait-point/wait-point.ts';
import { noFileOwed } from '../../gate-files/gate-files.ts';
import { downstreamOf } from '../../workspace/index.ts';
import { nodeFate, tableRoute } from '../route.ts';
import type { RouteAnswer } from '../../../contracts/step-route.contract.ts';

/** What a condition answered: a route and who gave it, or `unsigned`, a table with no row for its producer's fact. */
type Answered = ({ kind: 'route' } & RouteAnswer) | { kind: 'unsigned' };

/**
 * Whether a condition's route is settled for the run: a node after it has been filed, or sent its card. Until then a table's copy on the
 * record yields to its producer's closeout, read afresh, so a producer tried again proposes its route anew.
 * @param condition The condition read.
 * @param run The run whose records say which nodes were filed or sent their card.
 * @param steps The workflow's steps: the nodes after the condition.
 */
export const routeSettled = (condition: StepSpec, run: Run, steps: readonly StepSpec[]) =>
  steps.some((s) => s.after.includes(condition.name) && Boolean(run.steps[s.name]?.taskId || run.steps[s.name]?.sent));

/** What a table answers off its producer's signed closeout, read afresh; undefined until the producer has signed off on its work. */
function tableRead(
  by: Extract<RouteEval, { kind: 'table' }>,
  routes: readonly string[],
  closeoutOf: (step: string) => Closeout | undefined,
  wordOf: (step: string) => StepStatus,
  steps: readonly StepSpec[],
) {
  const [thing = '', ...field] = by.from.split('.');
  const producer = producerOf(steps, thing)?.name ?? thing;
  const said = satisfiesAfter(wordOf(producer)) ? closeoutOf(producer) : undefined;
  if (!said) return undefined;
  const pick = tableRoute(by, routes, said.output?.[field.join('.')]);
  return (pick.kind === 'route' ? { kind: 'route', route: pick.route, by: 'table' } : pick) satisfies Answered;
}

/** Whether a judge has signed off and waits at its gate: its route is proposed, and nothing has taken it. */
const judgeAtGate = (condition: StepSpec, wordOf: (step: string) => StepStatus) =>
  condition.route?.kind === 'judge' && stepMeaningOf(wordOf(condition.name)).atGate;

/**
 * The route a condition answered on the try it is on, and who said it — or `unsigned`, a table with no row for its producer's fact, or
 * `undefined` while nothing has answered. A person's word first (`nemia route`, its file composed onto the record as `by: 'person'` by
 * `runRecord`), then what the record holds for the try (`StepRecord.route`, which the tick copies once), then, for a table, the producer's
 * signed closeout looked up in it (`tableRoute`), and for a judge or a script its own signed closeout's `route` (a script's answer file is
 * read as its closeout, `scriptCloseouts` in route.store.ts), a judge's read at its gate too, where it is the route it proposes. Pure.
 *
 * @param condition The condition read: its routes and its eval.
 * @param run The run whose record holds a route kept for the try, a person's included.
 * @param closeoutOf How each step signed off, or undefined where it has not: a table's producer, or the condition itself.
 * @param wordOf The word each step reads on this pass: a producer is read only once it signed off on its work.
 * @param steps The workflow's steps: the nodes after the condition, which settle the route kept on the record.
 */
export function answeredRoute(
  condition: StepSpec,
  run: Run,
  closeoutOf: (step: string) => Closeout | undefined,
  wordOf: (step: string) => StepStatus,
  steps: readonly StepSpec[],
) {
  const routes = routeWords(condition);
  const kept = run.steps[condition.name]?.route;
  const keeps = kept !== undefined && kept.try === tryOf(run, condition.name) && routes.includes(kept.route);
  const by = condition.route;
  if (keeps && (kept.by !== 'table' || by?.kind !== 'table' || routeSettled(condition, run, steps)))
    return { kind: 'route', route: kept.route, by: kept.by } satisfies Answered;
  if (by?.kind === 'table')
    return (tableRead(by, routes, closeoutOf, wordOf, steps) ??
      (keeps ? { kind: 'route', route: kept.route, by: kept.by } : undefined)) satisfies Answered | undefined;
  if (by !== undefined && (satisfiesAfter(wordOf(condition.name)) || judgeAtGate(condition, wordOf))) {
    const route = closeoutOf(condition.name)?.output?.route;
    return (typeof route === 'string' && routes.includes(route) ? { kind: 'route', route, by: by.kind } : undefined) satisfies
      | Answered
      | undefined;
  }
  return undefined;
}

/**
 * The words of a run's routing, laid over where each step stands (`standing`): what no one step's own work says, since it turns on another
 * node's answer. In the steps' order, each read off the words before it. Pure, and carries nothing between passes.
 *
 * - A node never filed is `skipped` when its condition took a route (`routeTaken`) its `when:` does not take, or one in the condition's
 *   `ends:`, or when every node it waits on is skipped (`nodeFate`).
 * - A workflow node that filed its card (`StepRecord.sent`) is `sent`, and a join after one reads as its own record says.
 * - A table condition, never filed, is `unverified` once its table answers a route, `unsigned` when it answers none, and `awaiting
 *   approval` in between where it is gated and the try it is on is not approved, as a gated step is. A judge condition reads as a step,
 *   and so does a script condition, but that a clean exit with no route it declares is `unsigned`; and a filed condition a person
 *   routed is `unverified` (`filedWord`).
 *
 * A workflow with none of the routing keys reads exactly as `standing` read it.
 * @param steps The workflow's steps, in their order.
 * @param run The run read.
 * @param stood Where each step stands on this pass (`standing`), by its name.
 * @param closeoutOf How each step signed off, or undefined where it has not: a table's producer, or a condition.
 */
export function routedWords(
  steps: readonly StepSpec[],
  run: Run,
  stood: ReadonlyMap<string, StepStatus>,
  closeoutOf: (step: string) => Closeout | undefined,
) {
  const words = new Map(stood);
  const wordOf = (name: string) => words.get(name) ?? 'pending';
  for (const step of steps) {
    const routed = routedWord(step, steps, run, closeoutOf, wordOf);
    if (routed !== undefined) words.set(step.name, routed);
  }
  return words;
}

/**
 * Whether the gate of `step` names a role and its current try has no approval: only a holder of the role lets anything past it, so no
 * route a person gives does. One that asks a yes for files holds nothing once none is owed (`noFileOwed`).
 */
const roleGateOpen = (step: StepSpec, run: Run) => step.gateRole !== undefined && !approvalOf(run, step.name) && !noFileOwed(step, run);

/**
 * Whether a step before `step`, however far, stands at a gate that names a role with no approval: a condition nobody files is answered off
 * its table or by a person before its parents are done, and what follows it would start past that gate. A step skipped holds nothing.
 */
const behindRoleGate = (step: StepSpec, steps: readonly StepSpec[], run: Run, wordOf: (step: string) => StepStatus) =>
  steps.some(
    (s) =>
      roleGateOpen(s, run) &&
      stepMeaningOf(wordOf(s.name)).follows !== 'passes' &&
      downstreamOf(steps, s.name).has(step.name) &&
      s !== step,
  );

/**
 * The route a condition's answer (`answeredRoute`) sends the run down on this pass: what starts the nodes on it and skips those off it.
 * Undefined where the condition has answered none, and while a gate that names a role holds it, its own or one before it: until a holder
 * approves, its answer starts nothing and skips nothing, since a join behind a branch skipped would start past the gate. A judge at its
 * gate is held the same way, whether or not the gate names a role.
 * @param condition The condition read: its routes and its eval.
 * @param run The run whose record holds a route kept for the try, and the approvals given.
 * @param closeoutOf How each step signed off, or undefined where it has not.
 * @param wordOf The word each step reads on this pass.
 * @param steps The workflow's steps.
 */
export function routeTaken(
  condition: StepSpec,
  run: Run,
  closeoutOf: (step: string) => Closeout | undefined,
  wordOf: (step: string) => StepStatus,
  steps: readonly StepSpec[],
) {
  const answer = answeredRoute(condition, run, closeoutOf, wordOf, steps);
  if (answer?.kind !== 'route' || judgeAtGate(condition, wordOf)) return undefined;
  const skipped = stepMeaningOf(wordOf(condition.name)).follows === 'passes';
  return !skipped && (roleGateOpen(condition, run) || behindRoleGate(condition, steps, run, wordOf)) ? undefined : answer.route;
}

/** One node's routing word, off the words of the nodes before it, or `undefined` where its own standing says it. */
function routedWord(
  step: StepSpec,
  steps: readonly StepSpec[],
  run: Run,
  closeoutOf: (step: string) => Closeout | undefined,
  wordOf: (step: string) => StepStatus,
) {
  const record = run.steps[step.name];
  if (record?.sent) return step.kind === 'workflow' || step.kind === 'card' ? 'sent' : undefined;
  if (record?.taskId) return filedWord(step, run, closeoutOf, wordOf);
  if (isJoin(step) && step.after.some((split) => run.steps[split]?.sent !== undefined)) return undefined;
  if (offRoute(step, steps, run, closeoutOf, wordOf)) return 'skipped';
  if (step.route?.kind !== 'table' || stepMeaningOf(wordOf(step.name)).atWork !== 'unfiled') return undefined;
  const answer = answeredRoute(step, run, closeoutOf, wordOf, steps);
  if (answer === undefined) return undefined;
  if (answer.kind === 'unsigned') return 'unsigned';
  if (behindRoleGate(step, steps, run, wordOf)) return undefined;
  return hasGate(step, run) && !approvalOf(run, step.name) ? 'awaiting approval' : 'unverified';
}

/**
 * Whether a person routed the condition for the try it is on (`nemia route`, laid on its record by `runRecord`) with a route it has.
 * @param step The condition read: the routes it declares.
 * @param run The run whose record holds the person's route and the try the condition is on.
 */
export const personRouted = (step: StepSpec, run: Run) => {
  const kept = run.steps[step.name]?.route;
  return kept?.by === 'person' && kept.try === tryOf(run, step.name) && routeWords(step).includes(kept.route);
};

/**
 * A filed condition's word: `unverified` where a person routed its try (`nemia route`), whatever it said itself — a script's unsure answer,
 * a judge that signed off blocked; else, for a script or a judge, `unsigned` where it signed off with no route it declares (no answer
 * file, an undeclared route), which its standing reads as signed; else its standing's (a route, `blocked`, `failed`, `stopped`, running).
 * A filed step that is no condition reads its standing's.
 */
function filedWord(step: StepSpec, run: Run, closeoutOf: (step: string) => Closeout | undefined, wordOf: (step: string) => StepStatus) {
  if (step.routes !== undefined && personRouted(step, run) && !roleGateOpen(step, run)) return 'unverified';
  const signed = stepMeaningOf(wordOf(step.name)).onItsWord || judgeAtGate(step, wordOf);
  if ((step.route?.kind !== 'script' && step.route?.kind !== 'judge') || !signed) return undefined;
  return answeredRoute(step, run, closeoutOf, wordOf, [])?.kind === 'route' ? undefined : 'unsigned';
}

/**
 * Every step's word on this pass: where it stands (`standing`), with its routing laid over it (`routedWords`). Pure.
 * @param steps The workflow the run is judged by.
 * @param run The run read.
 * @param phaseOf The phase of each of the run's tasks, by its id, as the caller read them.
 * @param closeoutOf How each step signed off, or undefined where it has not. Left out, none has.
 * @param askedCloseout Whether the engine's record of each task, by its id, asked it for a closeout. Left out, none was.
 * @param spendOf What each task's sessions cost (`taskSpend`): what holds a step over its budget. Left out, nothing has cost.
 * @param verdictOf What each step's current check exited with (`exitVerdicts`), or undefined where none ran. Left out, none has.
 */
export function runWords(
  steps: readonly StepSpec[],
  run: Run,
  phaseOf: (taskId: string) => TaskPhase,
  closeoutOf: (step: string) => Closeout | undefined = () => undefined,
  askedCloseout: (taskId: string) => CloseoutAsked = () => false,
  spendOf: SpendOf = () => undefined,
  verdictOf: (step: string) => Verdict | undefined = () => undefined,
) {
  const stood = steps.map(
    (s) => [s.name, standing(s, run, phaseOf, closeoutOf, askedCloseout, steps, spendOf, verdictOf).status] satisfies [string, StepStatus],
  );
  return routedWords(steps, run, new Map(stood), closeoutOf);
}

/** Whether a node never filed is off the route taken: off the routes of its condition that start it, or after skips. */
function offRoute(
  step: StepSpec,
  steps: readonly StepSpec[],
  run: Run,
  closeoutOf: (step: string) => Closeout | undefined,
  wordOf: (step: string) => StepStatus,
) {
  const parents = step.after.map(wordOf);
  const condition = conditionOf(step, steps);
  const taken = condition ? routeTaken(condition, run, closeoutOf, wordOf, steps) : undefined;
  return nodeFate(condition ? routesTo(condition, step.name) : undefined, taken, parents) === 'skipped';
}
