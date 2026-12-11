/**
 * What load refuses of a workflow's routing (the design's §1): `routeRefusal`, which `validate` calls beside its loops' rules. Pure.
 */
import type { StepSpec } from '../step/step.ts';
import { partFields } from '../parts/parts.ts';
import { cardFields } from '../card-node/index.ts';
import { downstreamOf } from '../workspace/workspace.ts';
import { judgeRefusal, type JudgeFence } from './judge.ts';
import { END } from './route-keys.ts';
import { conditionOf } from './route.ts';

/**
 * Why a workflow's routing cannot run, or `undefined` where it closes: a condition does not close, a table is not closed over
 * its producer's enum and the condition's routes, and a condition cuts no workspace, has no check, files no try of its own and
 * spends no budget but a judge's (`conditionRefusal`). What a route starts is `startsRefusal`'s, called first by `validate`. The
 * loops' own rule, that no span crosses a condition, is `validate`'s, beside the loops'. A judge's fence writes nothing
 * (`judgeRefusal`, by the fence's own judgement, which `validate` hands in), unless it is left to a hire.
 * @param steps The workflow's steps.
 * @param fence How the fence's own judgement tells a judge's fence, handed in by `validate`.
 */
export function routeRefusal(steps: readonly StepSpec[], fence: JudgeFence) {
  const byName = new Map(steps.map((s) => [s.name, s]));
  for (const s of steps) {
    const refused =
      judgeRefusal(s, fence, true) ?? (s.routes === undefined ? undefined : conditionRefusal(s, byName)) ?? forEachRefusal(s, steps);
    if (refused !== undefined) return refused;
  }
  return undefined;
}

/**
 * Why one node a route starts cannot be started by it, or `undefined` where it can, noting the condition in `startedBy`.
 * @param condition The condition whose route starts the node.
 * @param route The route.
 * @param node The node's name.
 * @param byName The workflow's steps by name.
 * @param startedBy The condition that starts each node so far.
 */
function startedRefusal(
  condition: string,
  route: string,
  node: string,
  byName: ReadonlyMap<string, StepSpec>,
  startedBy: Map<string, string>,
) {
  if (!byName.has(node)) {
    return `${condition}: \`routes: { ${route}: ${node} }\` starts ${node}, which is no node of this workflow. Correct the name, write the node's file, or write \`end\` to end the run on ${route}.`;
  }
  const other = startedBy.get(node);
  if (other !== undefined && other !== condition) {
    return `${node}: started by routes of two conditions, ${other} and ${condition}: a node takes the route of one. Start it from one of them, and wait on the other with a node of its own.`;
  }
  startedBy.set(node, condition);
  return undefined;
}

/**
 * Why what the routes start cannot run, or `undefined` where it can: a route that starts a node that is not in the workflow, a node two
 * conditions start, a node named `end` (the word a route ends the run by), and a node that waits on a condition by `after:` that no route
 * of it starts. A branch is written in the condition's file alone.
 * @param steps The workflow's steps, each as its file wrote it.
 */
export function startsRefusal(steps: readonly StepSpec[]) {
  const byName = new Map(steps.map((s) => [s.name, s]));
  const named = steps.find((s) => s.name === END);
  if (named !== undefined) {
    return `${named.name}: a node named \`${END}\` cannot be started by a route, since \`${END}\` is the word a route ends the run by. Rename the file.`;
  }
  const startedBy = new Map<string, string>();
  for (const c of steps) {
    for (const [route, nodes] of Object.entries(c.routes ?? {})) {
      const refused = nodes.map((node) => startedRefusal(c.name, route, node, byName, startedBy)).find((r) => r !== undefined);
      if (refused !== undefined) return refused;
    }
  }
  for (const s of steps) {
    const waited = s.after.find((a) => byName.get(a)?.routes !== undefined && startedBy.get(s.name) !== a);
    if (waited !== undefined) {
      return `${s.name}: \`after: ${waited}\` waits on a condition, and no route of ${waited} starts ${s.name}. List ${s.name} under each route of ${waited} it runs on, in ${waited}'s \`routes:\`, and delete it from \`after:\`.`;
    }
  }
  return undefined;
}

/**
 * The steps with each node's condition added to its `after:`: a route that starts a node implies it waits on the condition, as `resume:`
 * implies it waits on the step it continues. A step already waiting on it keeps its list.
 * @param steps The workflow's steps, each as its file wrote it.
 */
export const routedAfter = <S extends Pick<StepSpec, 'name' | 'after' | 'routes'>>(steps: readonly S[]) =>
  steps.map((s) => {
    const condition = conditionOf(s, steps);
    return condition === undefined || s.after.includes(condition.name) ? s : { ...s, after: [...s.after, condition.name] };
  });

/** Why a condition does not close: a key it cannot use, or a table not closed. */
function conditionRefusal(c: StepSpec, byName: ReadonlyMap<string, StepSpec>) {
  return conditionKeyRefusal(c) ?? (c.route?.kind === 'table' ? tableRefusal(c, c.route, byName) : undefined);
}

/**
 * Why a node's `forEach:` names no list it can act on: a step not before it, or a field not declared with the shape its node reads: the
 * parts shape for a workflow node, the cards shape for a card node.
 */
function forEachRefusal(s: StepSpec, steps: readonly StepSpec[]) {
  if (s.forEach === undefined) return undefined;
  const [producer = '', field = ''] = s.forEach.split('.');
  const made = steps.find((p) => p.name === producer);
  if (made === undefined || !downstreamOf(steps, producer).has(s.name)) {
    return `${s.name}: \`forEach: ${s.forEach}\` reads ${producer}, which is no step ${s.name} waits on, directly or through another. Add ${producer} to ${s.name}'s \`after:\` chain, or name a step it waits on.`;
  }
  const shape = s.card === undefined ? 'parts' : 'cards';
  if (!(shape === 'parts' ? partFields(made) : cardFields(made)).includes(field)) {
    return `${s.name}: \`forEach: ${s.forEach}\` reads \`${field}\`, which ${producer}'s \`output:\` does not declare as ${shape}. Declare it there as \`${field}: { "x-shape": "${shape}" }\`, or name a field it declares so.`;
  }
  return undefined;
}

/** The keys a condition cannot use, each with why: a budget only a judge may carry, so it is judged apart. */
const CONDITION_REFUSES: ReadonlyArray<readonly [keyof StepSpec & ('check' | 'retries' | 'resume' | 'budget'), string]> = [
  ['check', 'it does no work a check could judge: its answer is a route'],
  ['retries', 'it files no try of its own; only a person asks it again, with nemia retry, before any follower is filed'],
  ['resume', 'it continues no session'],
  ['budget', 'only a judge (`route: judge`) has a session to spend on'],
];

/** Why a condition carries a key it cannot use: a workspace, a check, retries, a resume, or a budget on any but a judge. */
function conditionKeyRefusal(c: StepSpec) {
  const used = CONDITION_REFUSES.find(([key]) => c[key] !== undefined && !(key === 'budget' && c.route?.kind === 'judge'));
  return used && `${c.name}: \`${used[0]}:\` on a condition, and ${used[1]}. Delete the line.`;
}

/**
 * Why a table is not closed: its producer is not one the condition waits on or reads, or its rows and the field's enum and the routes
 * differ.
 */
function tableRefusal(
  c: StepSpec,
  table: { from: string; table: Readonly<Record<string, string>> },
  byName: ReadonlyMap<string, StepSpec>,
) {
  const [producer = '', ...rest] = table.from.split('.');
  const field = rest.join('.');
  const named = `${c.name}: \`route: { from: ${table.from} }\``;
  if (!c.after.includes(producer) && !c.input?.includes(producer)) {
    return `${named} reads ${producer}, which ${c.name} does not wait on. Add ${producer} to \`after:\` and \`input:\`, or read a field of a step it waits on.`;
  }
  const schema = byName.get(producer)?.output?.schema;
  const property = schema?.properties[field];
  if (property === undefined) {
    return `${named} reads \`${field}\`, which ${producer} declares no \`output:\` field of. Declare it in ${producer}'s output schema, with its values as an \`enum\`, or name a field it declares.`;
  }
  const values = Array.isArray(property.enum) ? property.enum.filter((v): v is string => typeof v === 'string') : undefined;
  if (values === undefined || !values.length) {
    return `${named} reads \`${field}\`, whose schema in ${producer}'s output names no \`enum\`, so the table cannot be closed over its values. Give the field \`enum: [...]\`, the values ${producer} may say.`;
  }
  const outside = Object.keys(table.table).find((k) => !values.includes(k));
  if (outside !== undefined) {
    return `${c.name}: \`table: { ${outside}: … }\` is no value of ${table.from}, whose values are ${values.join(', ')}. Delete the row, or add \`${outside}\` to the field's \`enum\`.`;
  }
  const rowless = values.find((v) => !Object.hasOwn(table.table, v));
  if (rowless !== undefined) {
    return `${c.name}: ${table.from} may say \`${rowless}\`, and the table has no row for it. Add \`${rowless}: <route>\` to \`table:\`.`;
  }
  const offList = Object.entries(table.table).find(([, r]) => !Object.hasOwn(c.routes ?? {}, r));
  if (offList !== undefined) {
    return `${c.name}: \`table: { ${offList[0]}: ${offList[1]} }\` routes to \`${offList[1]}\`, which is not in \`routes:\` (${Object.keys(c.routes ?? {}).join(', ')}). Name one of them, or add it to \`routes:\`.`;
  }
  return undefined;
}
