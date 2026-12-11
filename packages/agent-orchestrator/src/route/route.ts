/**
 * A condition's route, decided from facts on disk and evaluated nowhere: the route a closed table picks for a producer's fact
 * (`tableRoute`), what a script's answer file reads as (`scriptRoute`), and what becomes of a node not yet filed (`nodeFate`), each pure
 * and proved by its contract under `contracts/`. Worked out on every pass; nothing is carried between passes.
 */
import type { NodeFate } from '../../contracts/join.contract.ts';
import type { ScriptRoute } from '../../contracts/route-answer.contract.ts';
import type { TableRoute } from '../../contracts/route-table.contract.ts';
import { stepMeaningOf, stopsFollowers } from '../step-meaning/step-meaning.ts';
import type { StepStatus } from '../record/record.ts';
import type { StepSpec } from '../step/step.ts';

export type { ScriptAnswer } from '../../contracts/route-answer.contract.ts';

/**
 * The route the table holds for the producer's value, when the value is a string with a row of the table's own naming a declared route;
 * else none. A value spelled as a prototype key ("constructor") has no row.
 * @param table The condition's table eval: the producer's field and its rows, each a value to a route.
 * @param routes The routes the condition declares.
 * @param value The producer's value of the table's field, of any type.
 */
export const tableRoute: TableRoute = (table, routes, value) => {
  if (typeof value !== 'string' || !Object.hasOwn(table.table, value)) return { kind: 'unsigned' };
  const row = table.table[value];
  return row !== undefined && routes.includes(row) ? { kind: 'route', route: row } : { kind: 'unsigned' };
};

/**
 * A script condition's read: only a clean exit whose answer names a declared route is a route; every other case a word of its own.
 * @param verdict What the script exited with: its exit code, or `unfinished` where it did not end.
 * @param answer The answer the script wrote, or undefined where it wrote none.
 * @param routes The routes the condition declares.
 */
export const scriptRoute: ScriptRoute = (verdict, answer, routes) => {
  if (verdict === 'unfinished') return { kind: 'stopped' };
  if (verdict !== 0) return { kind: 'failed' };
  if (answer === undefined) return { kind: 'unsigned' };
  if (answer.kind === 'unsure') return { kind: 'blocked', unsure: answer.unsure };
  return routes.includes(answer.route) ? { kind: 'route', route: answer.route } : { kind: 'unsigned' };
};

/**
 * What a node not yet filed does on this pass, from the routes of its condition that start it, its condition's answer and its parents'
 * words.
 * @param routes The routes of its condition that start it (`routesTo`), or undefined on a node no condition starts.
 * @param answered The route its condition answered, or undefined where it has not.
 * @param parents The words of the node's parents (`StepStatus`), as this pass reads them.
 */
export const nodeFate: NodeFate = (routes, answered, parents) => {
  if (routes !== undefined && answered !== undefined && !routes.includes(answered)) return 'skipped';
  if (parents.length > 0 && parents.every((p) => stepMeaningOf(p).follows === 'passes')) return 'skipped';
  if (parents.some((p) => stopsFollowers(p))) return 'unreachable';
  if (routes !== undefined && answered === undefined) return 'waits';
  const satisfied = (p: StepStatus) => stepMeaningOf(p).follows === 'satisfies';
  if (!parents.every((p) => satisfied(p) || stepMeaningOf(p).follows === 'passes')) return 'waits';
  return parents.length === 0 || parents.some(satisfied) ? 'ready' : 'waits';
};

/**
 * The condition one of whose routes starts a node (load holds there is one at most); undefined on a node no condition starts.
 * @param step The node read.
 * @param steps The workflow's steps, among which the condition is.
 */
export const conditionOf = <S extends Pick<StepSpec, 'routes'>>(step: Pick<StepSpec, 'name'>, steps: readonly S[]) =>
  steps.find((s) => s.routes !== undefined && Object.values(s.routes).some((nodes) => nodes.includes(step.name)));

/**
 * The routes of a condition that start a node: the answers on which it runs.
 * @param condition The condition, with its routes.
 * @param node The node's name.
 */
export const routesTo = (condition: Pick<StepSpec, 'routes'>, node: string) =>
  Object.entries(condition.routes ?? {})
    .filter(([, nodes]) => nodes.includes(node))
    .map(([route]) => route);
