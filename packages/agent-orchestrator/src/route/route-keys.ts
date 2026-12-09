/**
 * The routing keys of a step file, read and written: `routes:`, `when:` and `ends:` as lists of route words, `workflow:` as a workflow's
 * name, `card:` and `relabel:` as what a card node does to cards, and `route:` as a condition's eval (`RouteEval`) from its map —
 * `{ from, table
 * }`, `{ script }` — or `judge`, each refused in the file's words where it cannot be read (`routingOf`), and written back as the parser
 * reads it (`routeWritten`).
 */
import {
  NODE_BRIEFS,
  NODE_CARDS,
  refuse,
  type NodeBrief,
  type NodeCard,
  type RouteEval,
  type StepKey,
  type StepSpec,
} from '../step/step.ts';
import type { FrontmatterValue } from '../frontmatter/frontmatter.ts';
import { parseLabelEdits } from '../label-spelling/label-spelling.ts';

/** A route's name, a step's `when:` and a condition's `routes:` and `ends:` alike: a lowercase word. */
const ROUTE_WORD = /^[a-z][a-z0-9-]*$/;

/**
 * The seven keys of routing, each read or refused: absent keys stay absent, so a step without them is the step it was.
 * @param step The step's name, which a refusal names.
 * @param meta The step's frontmatter keys, each as the text its line holds.
 */
export function routingOf(step: string, meta: Partial<Record<StepKey, string>>) {
  const { routes, route, ends } = conditionKeysOf(step, meta);
  const workflow = workflowOf(step, meta.workflow, routes !== undefined);
  const card = cardOf(step, meta.card, workflow);
  const brief = briefOf(step, meta.brief, workflow);
  const forEach = forEachOf(step, meta.forEach, workflow, brief, card);
  const relabel = relabelOf(step, meta.relabel, card, forEach);
  if (forEach === undefined && (card === 'create' || card === 'delete'))
    refuse(
      `${step}: \`card: ${card}\` acts on the cards of a list, and this node has none. Add \`forEach: <step>.<field>\`, a field declared with the cards shape.`,
    );
  return {
    ...(routes !== undefined && { routes }),
    ...(route !== undefined && { route }),
    ...(meta.when !== undefined && { when: wordsOf(step, 'when', meta.when) }),
    ...(ends !== undefined && { ends }),
    ...(workflow !== undefined && { workflow }),
    ...(brief !== undefined && { brief }),
    ...(forEach !== undefined && { forEach }),
    ...(card !== undefined && { card }),
    ...(relabel !== undefined && { relabel }),
  };
}

/** Whether `word` is one of `NODE_CARDS`. */
const isNodeCard = (word: string): word is NodeCard => (NODE_CARDS as readonly string[]).includes(word);

/** Whether `word` is one of `NODE_BRIEFS`. */
const isNodeBrief = (word: string): word is NodeBrief => (NODE_BRIEFS as readonly string[]).includes(word);

/**
 * `card:`, what a card node does: `create`, `patch` or `delete`, on a node with no `workflow:`. A `workflow:` node starts a run and files
 * no card, so the retired `card: given` and `card: routed` are refused with what to write now, and `card: backlog` with `card: patch`.
 * @param step The step's name, which a refusal names.
 * @param written The text of its `card:` line, or undefined where it has none.
 * @param workflow The node's `workflow:`, read.
 */
function cardOf(step: string, written: string | undefined, workflow: string | undefined) {
  const card = written?.trim();
  if (card === undefined) return undefined;
  if (card === 'given')
    refuse(
      `${step}: \`card: given\` is retired: a \`workflow:\` node starts its run and files no card. Write \`brief: card\` to brief the run with the run's own card.`,
    );
  if (card === 'routed')
    refuse(`${step}: \`card: routed\` is retired: a \`workflow:\` node starts its run and files no card. Delete the line.`);
  if (card === 'backlog')
    refuse(
      `${step}: \`card: backlog\` is retired: write \`card: patch\` with the same \`relabel:\` to send the run's own card back, or \`card: patch\` with \`forEach: <step>.<field>\` to edit a list of cards.`,
    );
  if (!isNodeCard(card)) refuse(`${step}: \`card: ${card}\` is no card node. Write one of ${NODE_CARDS.join(', ')}: \`card: patch\`.`);
  if (workflow !== undefined)
    refuse(
      `${step}: \`card: ${card}\` acts on cards and starts no run, and this node names \`workflow: ${workflow}\`. Delete one of the two lines.`,
    );
  return card;
}

/**
 * `brief:`, what a `workflow:` node briefs the run it starts with: `title` or `card`, on a node with a `workflow:` alone.
 * @param step The step's name, which a refusal names.
 * @param written The text of its `brief:` line, or undefined where it has none.
 * @param workflow The node's `workflow:`, read.
 */
function briefOf(step: string, written: string | undefined, workflow: string | undefined) {
  const brief = written?.trim();
  if (brief === undefined) return undefined;
  if (workflow === undefined)
    refuse(
      `${step}: \`brief: ${brief}\` briefs the run a node starts, and this node names no workflow. Add \`workflow: <name>\`, or delete the line.`,
    );
  if (!isNodeBrief(brief))
    refuse(`${step}: \`brief: ${brief}\` is no brief a node gives. Write one of ${NODE_BRIEFS.join(', ')}: \`brief: card\`.`);
  return brief;
}

/**
 * `relabel:`, the label edits a patch node makes, kubectl's (`key=value` sets a key, `key-` removes it), on a
 * `card: patch` node alone, each checked as `nemia label` checks it (`parseLabelEdits`); a line that lists none, as a template
 * parameter left empty renders it, edits none.
 * @param step The step's name, which a refusal names.
 * @param written The text of its `relabel:` line, or undefined where it has none.
 * @param card The node's `card:`, read.
 * @param forEach The node's `forEach:`, read: a patch over a list takes each card's own `labels`, so no `relabel:` beside it.
 */
function relabelOf(step: string, written: string | undefined, card: NodeCard | undefined, forEach: string | undefined) {
  if (written === undefined) return undefined;
  if (card !== 'patch')
    refuse(
      `${step}: \`relabel:\` lists the label edits a patch node makes, and this step is no \`card: patch\` node. Add \`card: patch\`, or delete the line.`,
    );
  if (forEach !== undefined)
    refuse(
      `${step}: \`relabel:\` edits the labels of the run's own card, and this node patches a list. Delete the line and give each card of the list its \`labels\`.`,
    );
  const edits = written
    .split(',')
    .map((k) => k.trim())
    .filter(Boolean);
  const parsed = parseLabelEdits(edits);
  if ('refused' in parsed)
    refuse(`${step}: \`relabel:\` ${parsed.refused}. Write key=value to set a key or key- to remove it: \`relabel: [ready-]\`.`);
  return edits.length ? edits : undefined;
}

/** A condition's own keys: `routes:` (two or more), `route:` beside it and never without it, and `ends:` on a condition alone. */
function conditionKeysOf(step: string, meta: Partial<Record<StepKey, string>>) {
  const routes = wordsOf(step, 'routes', meta.routes);
  const route = meta.route === undefined ? undefined : routeOf(step, meta.route);
  const ends = wordsOf(step, 'ends', meta.ends);
  if (routes === undefined) {
    if (route !== undefined)
      refuse(
        `${step}: \`route:\` says how a condition answers, and this step declares no \`routes:\`. Add \`routes: [<a>, <b>]\`, the routes it may answer, or delete the line.`,
      );
    if (ends !== undefined)
      refuse(
        `${step}: \`ends: ${meta.ends}\` names routes on which the run ends, and this step is no condition. Move the line to the condition, beside its \`routes:\`, or delete it.`,
      );
    return {} satisfies Pick<StepSpec, 'routes' | 'route' | 'ends'> as Pick<StepSpec, 'routes' | 'route' | 'ends'>;
  }
  if (routes.length < 2) {
    refuse(
      `${step}: \`routes: ${meta.routes}\` names ${routes.length} route, and a condition chooses between two or more. Add the other route — \`routes: [${routes[0] ?? 'a'}, <another>]\` — or delete the line to make the step a plain step.`,
    );
  }
  if (route === undefined) {
    refuse(
      `${step}: \`routes:\` makes this step a condition, and it says no \`route:\` — how its route is answered. Add \`route: { from: <step>.<field>, table: { <value>: <route> } }\`, \`route: { script: <path> }\` or \`route: judge\`.`,
    );
  }
  return { routes, route, ...(ends !== undefined && { ends }) } satisfies Pick<StepSpec, 'routes' | 'route' | 'ends'> as Pick<
    StepSpec,
    'routes' | 'route' | 'ends'
  >;
}

/**
 * `forEach:`, the list a node acts on one item at a time, as `<step>.<field>`: on a node with a `workflow:` (which starts a run for each
 * part, and takes no `brief:`, since each part briefs its run) or a `card:` alone.
 * @param step The step's name, which a refusal names.
 * @param written The text of its `forEach:` line, or undefined where it has none.
 * @param workflow The node's `workflow:`, read.
 * @param brief The node's `brief:`, read.
 * @param card The node's `card:`, read.
 */
function forEachOf(
  step: string,
  written: string | undefined,
  workflow: string | undefined,
  brief: string | undefined,
  card: NodeCard | undefined,
) {
  const list = written?.trim();
  if (list === undefined) return undefined;
  if (workflow === undefined && card === undefined)
    refuse(
      `${step}: \`forEach: ${list}\` acts on each item of a list, and this node names no workflow and is no card node. Add \`workflow: <name>\` or \`card: <create|patch|delete>\`, or delete the line.`,
    );
  if (brief !== undefined)
    refuse(
      `${step}: \`forEach:\` and \`brief: ${brief}\` are both set, and each part briefs the run it starts. Delete the \`brief:\` line.`,
    );
  if (!/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(list))
    refuse(`${step}: \`forEach: ${list}\` names no list: write the step and its field, \`forEach: design.parts\`.`);
  return list;
}

/** `workflow:`, a workflow's name, on a node that is no condition. */
function workflowOf(step: string, written: string | undefined, condition: boolean) {
  const workflow = written?.trim();
  if (workflow === undefined) return undefined;
  if (!/^[a-z0-9][a-z0-9-]*$/.test(workflow)) {
    refuse(
      `${step}: \`workflow: ${workflow}\` names no workflow: a workflow's name is a lowercase word, its folder's — \`workflow: build\`.`,
    );
  }
  if (condition) {
    refuse(
      `${step}: \`workflow:\` and \`routes:\` are both set, and a node is a condition or a route to a workflow. Keep one, and put the other on a node of its own.`,
    );
  }
  return workflow;
}

/** A list of route words, or refused naming the item that is none: duplicates are refused, a list saying one route twice says less. */
function wordsOf(step: string, key: 'routes' | 'when' | 'ends', value: string | undefined) {
  if (value === undefined) return undefined;
  const words = value
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const bad = words.find((w) => !ROUTE_WORD.test(w));
  if (bad !== undefined) {
    refuse(`${step}: \`${key}:\` lists \`${bad}\`, and a route is a lowercase word — \`web\`, \`build-backend\`. Rename it.`);
  }
  const twice = words.find((w, i) => words.indexOf(w) !== i);
  if (twice !== undefined) refuse(`${step}: \`${key}:\` lists \`${twice}\` twice. Delete one.`);
  if (!words.length) refuse(`${step}: \`${key}:\` lists no route. Name one, or delete the line.`);
  return words;
}

const isMap = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

const ROUTE_SHAPES = '`route: { from: <step>.<field>, table: { <value>: <route> } }`, `route: { script: <path> }` or `route: judge`';

/**
 * A condition's eval (`route:`), from its line: `judge`, or the JSON text `readKeys` kept of its map. Any other shape is refused.
 * @param step The condition's name, which a refusal names.
 * @param text The text of the `route:` line.
 */
export function routeOf(step: string, text: string) {
  if (text.trim() === 'judge') return { kind: 'judge' } satisfies RouteEval;
  let map: unknown;
  try {
    map = text.trim().startsWith('{') ? JSON.parse(text) : undefined;
  } catch {
    map = undefined;
  }
  if (!isMap(map)) refuse(`${step}: \`route: ${text}\` is no eval a condition takes. Write ${ROUTE_SHAPES}.`);
  const keys = Object.keys(map).sort().join(',');
  if (keys === 'script') {
    const script = map.script;
    if (typeof script !== 'string' || !script.trim())
      refuse(
        `${step}: \`route: { script: … }\` names no file. Name the script, from the workflow's folder: \`route: { script: routes/pick.ts }\`.`,
      );
    return { kind: 'script', script: script.trim() } satisfies RouteEval;
  }
  if (keys === 'from,table') return tableOf(step, map.from, map.table) satisfies RouteEval;
  return refuse(`${step}: \`route:\` holds \`${keys || 'nothing'}\`, and a condition's eval is ${ROUTE_SHAPES}.`) satisfies RouteEval;
}

/** A table eval, `{ from: <step>.<field>, table: { <value>: <route> } }`, its rows each a word. */
function tableOf(step: string, from: unknown, table: unknown) {
  if (typeof from !== 'string' || !/^[^.\s]+\.[^.\s]+$/.test(from.trim())) {
    refuse(
      `${step}: \`route: { from: ${JSON.stringify(from)} }\` names no field: write the producer's step and its output field, \`from: plan.surface\`.`,
    );
  }
  if (!isMap(table) || !Object.keys(table).length) {
    refuse(`${step}: \`route: { table: … }\` is a map from the field's values to routes: \`table: { web: web, docs: docs }\`.`);
  }
  const rows: Record<string, string> = {};
  for (const [value, routed] of Object.entries(table)) {
    if (typeof routed !== 'string')
      refuse(`${step}: \`route: { table: { ${value}: … } }\` routes to no word. Name one of the condition's \`routes:\`.`);
    rows[value] = routed.trim();
  }
  return { kind: 'table', from: from.trim(), table: rows } satisfies RouteEval;
}

/**
 * A condition's eval as its line writes it, the map `routeOf` reads back.
 * @param route The condition's eval.
 */
export const routeWritten = (route: RouteEval) =>
  (route.kind === 'judge'
    ? 'judge'
    : route.kind === 'script'
      ? { script: route.script }
      : { from: route.from, table: { ...route.table } }) satisfies FrontmatterValue as FrontmatterValue;
