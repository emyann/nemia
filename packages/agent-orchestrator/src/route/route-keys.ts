/**
 * The routing keys of a step file, read and written: `routes:` as the map of each route to the nodes it starts (`routesOf`),
 * `workflow:` as a workflow's name, `card:` and `relabel:` as what a card node does to cards, and `route:` as a condition's eval
 * (`RouteEval`) from its map — `{ from, table }`, `{ script }` — or `judge`, each refused in the file's words where it cannot be
 * read (`routingOf`), and written back as the parser reads it (`routeWritten`).
 */
import {
  NODE_BRIEFS,
  NODE_CARDS,
  refuse,
  type NodeBrief,
  type NodeCard,
  type RouteEval,
  type NodeKey,
  type StepSpec,
} from '../step/step.ts';
import type { FrontmatterValue } from '../frontmatter/frontmatter.ts';
import { parseLabelEdits } from '../label-spelling/label-spelling.ts';

/** A route's name, a condition's `routes:` key: a lowercase word. */
const ROUTE_WORD = /^[a-z][a-z0-9-]*$/;

/**
 * The keys of routing, each read or refused: absent keys stay absent, so a step without them is the step it was.
 * @param step The step's name, which a refusal names.
 * @param meta The step's frontmatter keys, each as the text its line holds.
 */
export function routingOf(step: string, meta: Partial<Record<NodeKey, string>>) {
  const { routes, route } = conditionKeysOf(step, meta);
  const workflow = workflowOf(step, meta.workflow);
  const card = cardOf(step, meta.card);
  const brief = briefOf(step, meta.brief);
  const forEach = forEachOf(step, meta.forEach, brief);
  const relabel = relabelOf(step, meta.relabel, card, forEach);
  if (forEach === undefined && (card === 'create' || card === 'delete'))
    refuse({
      reason: 'FieldValueInvalid',
      field: 'card',
      message: `${step}: \`card: ${card}\` acts on the cards of a list, and this node has none. Add \`forEach: <step>.<field>\`, a field declared with the cards shape.`,
    });
  return {
    ...(routes !== undefined && { routes }),
    ...(route !== undefined && { route }),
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
 */
function cardOf(step: string, written: string | undefined) {
  const card = written?.trim();
  if (card === undefined) return undefined;
  if (card === 'given')
    refuse({
      reason: 'FieldValueNotSupported',
      field: 'card',
      message: `${step}: \`card: given\` is retired: a \`workflow:\` node starts its run and files no card. Write \`brief: card\` to brief the run with the run's own card.`,
    });
  if (card === 'routed')
    refuse({
      reason: 'FieldValueNotSupported',
      field: 'card',
      message: `${step}: \`card: routed\` is retired: a \`workflow:\` node starts its run and files no card. Delete the line.`,
    });
  if (card === 'backlog')
    refuse({
      reason: 'FieldValueNotSupported',
      field: 'card',
      message: `${step}: \`card: backlog\` is retired: write \`card: patch\` with the same \`relabel:\` to send the run's own card back, or \`card: patch\` with \`forEach: <step>.<field>\` to edit a list of cards.`,
    });
  if (!isNodeCard(card))
    refuse({
      reason: 'FieldValueNotSupported',
      field: 'card',
      message: `${step}: \`card: ${card}\` is no card node. Write one of ${NODE_CARDS.join(', ')}: \`card: patch\`.`,
    });
  return card;
}

/**
 * `brief:`, what a `workflow:` node briefs the run it starts with: `title` or `card`.
 * @param step The step's name, which a refusal names.
 * @param written The text of its `brief:` line, or undefined where it has none.
 */
function briefOf(step: string, written: string | undefined) {
  const brief = written?.trim();
  if (brief === undefined) return undefined;
  if (!isNodeBrief(brief))
    refuse({
      reason: 'FieldValueNotSupported',
      field: 'brief',
      message: `${step}: \`brief: ${brief}\` is no brief a node gives. Write one of ${NODE_BRIEFS.join(', ')}: \`brief: card\`.`,
    });
  return brief;
}

/**
 * `relabel:`, the label edits a patch node makes, kubectl's (`key=value` sets a key, `key-` removes it), on a
 * `card: patch` node alone, each checked as `nemia label` checks it (`parseLabelEdits`); a line that lists none, as a template
 * setting left empty renders it, edits none.
 * @param step The step's name, which a refusal names.
 * @param written The text of its `relabel:` line, or undefined where it has none.
 * @param card The node's `card:`, read.
 * @param forEach The node's `forEach:`, read: a patch over a list takes each card's own `labels`, so no `relabel:` beside it.
 */
function relabelOf(step: string, written: string | undefined, card: NodeCard | undefined, forEach: string | undefined) {
  if (written === undefined) return undefined;
  if (card !== 'patch')
    refuse({
      reason: 'FieldValueInvalid',
      field: 'relabel',
      message: `${step}: \`relabel:\` lists the label edits a patch node makes, and this step is no \`card: patch\` node. Add \`card: patch\`, or delete the line.`,
    });
  if (forEach !== undefined)
    refuse({
      reason: 'FieldValueInvalid',
      field: 'relabel',
      message: `${step}: \`relabel:\` edits the labels of the run's own card, and this node patches a list. Delete the line and give each card of the list its \`labels\`.`,
    });
  const edits = written
    .split(',')
    .map((k) => k.trim())
    .filter(Boolean);
  const parsed = parseLabelEdits(edits);
  if ('refused' in parsed)
    refuse({
      reason: 'FieldValueInvalid',
      field: 'relabel',
      message: `${step}: \`relabel:\` ${parsed.refused}. Write key=value to set a key or key- to remove it: \`relabel: [ready-]\`.`,
    });
  return edits.length ? edits : undefined;
}

/** A condition's own keys: `routes:`, the map of where each answer goes, and `route:`, how it answers. */
function conditionKeysOf(step: string, meta: Partial<Record<NodeKey, string>>) {
  const routes = routesOf(step, meta.routes);
  const route = meta.route === undefined ? undefined : routeOf(step, meta.route);
  return { ...(routes !== undefined && { routes }), ...(route !== undefined && { route }) } satisfies Pick<StepSpec, 'routes' | 'route'>;
}

/**
 * `forEach:`, the list a node acts on one item at a time, as `<step>.<field>`: on a node with a `workflow:` (which starts a run for each
 * part, and takes no `brief:`, since each part briefs its run) or a `card:` alone.
 * @param step The step's name, which a refusal names.
 * @param written The text of its `forEach:` line, or undefined where it has none.
 * @param brief The node's `brief:`, read.
 */
function forEachOf(step: string, written: string | undefined, brief: string | undefined) {
  const list = written?.trim();
  if (list === undefined) return undefined;
  if (brief !== undefined)
    refuse({
      reason: 'FieldValueDuplicate',
      field: 'forEach',
      message: `${step}: \`forEach:\` and \`brief: ${brief}\` are both set, and each part briefs the run it starts. Delete the \`brief:\` line.`,
    });
  if (!/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(list))
    refuse({
      reason: 'FieldValueRequired',
      field: 'forEach',
      message: `${step}: \`forEach: ${list}\` names no list: write the handoff and its field, \`forEach: spec.parts\`.`,
    });
  return list;
}

/** `workflow:`, a workflow's name. */
function workflowOf(step: string, written: string | undefined) {
  const workflow = written?.trim();
  if (workflow === undefined) return undefined;
  if (!/^[a-z0-9][a-z0-9-]*$/.test(workflow)) {
    refuse({
      reason: 'FieldValueInvalid',
      field: 'workflow',
      message: `${step}: \`workflow: ${workflow}\` names no workflow: a workflow's name is a lowercase word, its folder's — \`workflow: build\`.`,
    });
  }
  return workflow;
}

/** The word of the map that ends the run: a route that starts no node says `end`. */
export const END = 'end';

/** A node's name as a route names it as its target: a file's name, one word. */
const NODE_NAME = /^[A-Za-z0-9][A-Za-z0-9_-]*$/;

/**
 * `routes:`, where each answer of a condition goes, from the JSON text `readKeys` kept of its map: each route, a lowercase word, to the
 * node it starts, a list of nodes, or `end`, which ends the run. A route that starts no node reads as `[]`. A list of routes in flow form,
 * the former spelling, is refused with the map to write.
 * @param step The condition's name, which a refusal names.
 * @param written The text of its `routes:` line, or undefined where it has none.
 */
export function routesOf(step: string, written: string | undefined) {
  if (written === undefined) return undefined;
  let map: unknown;
  try {
    map = written.trim().startsWith('{') ? JSON.parse(written) : undefined;
  } catch {
    map = undefined;
  }
  if (!isMap(map)) {
    refuse({
      reason: 'FieldValueNotSupported',
      field: 'routes',
      message: `${step}: \`routes: ${written}\` is no map: a condition says where each answer goes. Write \`routes: { build: to-build, quick: to-quick, end: end }\`, each route to the node it starts, a list of nodes, or \`end\`.`,
    });
  }
  return routesFrom(step, map);
}

/**
 * The routes of an object read as a map: each route to a node's name, a list of names, or `end` (or an empty list), which starts none. Used
 * for the parsed line and for a draft that holds the map as an object.
 * @param step The condition's name, which a refusal names.
 * @param map The map, each value a name, a list of names or `end`.
 */
export function routesFrom(step: string, map: Record<string, unknown>) {
  const routes: Record<string, string[]> = {};
  for (const [route, target] of Object.entries(map)) {
    if (!ROUTE_WORD.test(route)) {
      refuse({
        reason: 'FieldValueInvalid',
        field: 'routes',
        message: `${step}: \`routes:\` names \`${route}\`, and a route is a lowercase word — \`web\`, \`build-backend\`. Rename it.`,
      });
    }
    const names = (Array.isArray(target) ? target : [target]).map((t) => (typeof t === 'string' ? t.trim() : t));
    const bad = names.find((n) => typeof n !== 'string' || !(n === END || NODE_NAME.test(n)));
    if (bad !== undefined) {
      refuse({
        reason: 'FieldValueInvalid',
        field: 'routes',
        message: `${step}: \`routes: { ${route}: … }\` starts ${JSON.stringify(bad)}, and a route starts a node by its name, or \`end\`. Name the node, or write \`end\`.`,
      });
    }
    const started = names.filter((n): n is string => typeof n === 'string' && n !== END);
    if (started.length < names.length && started.length > 0) {
      refuse({
        reason: 'FieldValueInvalid',
        field: 'routes',
        message: `${step}: \`routes: { ${route}: … }\` starts nodes and ends the run too. Keep \`end\` alone, or take it out of the list.`,
      });
    }
    const twice = started.find((n, i) => started.indexOf(n) !== i);
    if (twice !== undefined)
      refuse({
        reason: 'FieldValueDuplicate',
        field: 'routes',
        message: `${step}: \`routes: { ${route}: … }\` starts \`${twice}\` twice. Delete one.`,
      });
    routes[route] = started;
  }
  if (Object.keys(routes).length < 2) {
    refuse({
      reason: 'FieldValueInvalid',
      field: 'routes',
      message: `${step}: \`routes:\` names ${Object.keys(routes).length} route, and a condition chooses between two or more. Add the other route, \`routes: { ${Object.keys(routes)[0] ?? 'a'}: …, <another>: … }\`.`,
    });
  }
  return routes;
}

/**
 * A condition's routes as their line writes them: each route to its node, its list of nodes, or `end`.
 * @param routes The condition's routes, a route that starts no node holding `[]`.
 */
export const routesWritten = (routes: Readonly<Record<string, readonly string[]>>) =>
  Object.fromEntries(
    Object.entries(routes).map(([route, nodes]) => [route, nodes.length === 0 ? END : nodes.length === 1 ? (nodes[0] ?? END) : [...nodes]]),
  ) satisfies FrontmatterValue as FrontmatterValue;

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
  if (!isMap(map))
    refuse({
      reason: 'FieldValueNotSupported',
      field: 'route',
      message: `${step}: \`route: ${text}\` is no eval a condition takes. Write ${ROUTE_SHAPES}.`,
    });
  const keys = Object.keys(map).sort().join(',');
  if (keys === 'script') {
    const script = map.script;
    if (typeof script !== 'string' || !script.trim())
      refuse({
        reason: 'FieldValueRequired',
        field: 'route',
        message: `${step}: \`route: { script: … }\` names no file. Name the script, from the workflow's folder: \`route: { script: routes/pick.ts }\`.`,
      });
    return { kind: 'script', script: script.trim() } satisfies RouteEval;
  }
  if (keys === 'from,table') return tableOf(step, map.from, map.table) satisfies RouteEval;
  return refuse({
    reason: 'FieldValueInvalid',
    field: 'route',
    message: `${step}: \`route:\` holds \`${keys || 'nothing'}\`, and a condition's eval is ${ROUTE_SHAPES}.`,
  }) satisfies RouteEval;
}

/** A table eval, `{ from: <step>.<field>, table: { <value>: <route> } }`, its rows each a word. */
function tableOf(step: string, from: unknown, table: unknown) {
  if (typeof from !== 'string' || !/^[^.\s]+\.[^.\s]+$/.test(from.trim())) {
    refuse({
      reason: 'FieldValueRequired',
      field: 'route',
      message: `${step}: \`route: { from: ${JSON.stringify(from)} }\` names no field: write the producer's step and its output field, \`from: plan.surface\`.`,
    });
  }
  if (!isMap(table) || !Object.keys(table).length) {
    refuse({
      reason: 'FieldValueInvalid',
      field: 'route',
      message: `${step}: \`route: { table: … }\` is a map from the field's values to routes: \`table: { web: web, docs: docs }\`.`,
    });
  }
  const rows: Record<string, string> = {};
  for (const [value, routed] of Object.entries(table)) {
    if (typeof routed !== 'string')
      refuse({
        reason: 'FieldValueNotFound',
        field: 'route',
        message: `${step}: \`route: { table: { ${value}: … } }\` routes to no word. Name one of the condition's \`routes:\`.`,
      });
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
