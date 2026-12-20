/**
 * Where a step an add-on brings goes in a workflow's order (`insertedInto`): after a step, where whatever waited on that step waits on
 * the new one, or before a step, where that step alone waits on the new one. A workflow's order is what its nodes wait on: the steps
 * `after:` names, those that produce what it `consumes:`, and the condition whose route starts it. Pure, on the nodes alone.
 */

/** A step as its place in the order reads it. */
export type Node = {
  readonly name: string;
  readonly after: readonly string[];
  readonly consumes: readonly string[];
  readonly produces?: string;
  /** The steps a condition's routes start; none for any other step. */
  readonly starts: readonly string[];
};

/** Where the step goes: after one step, or before one. */
export type Where = { after: string } | { before: string };

/** The steps that produce what `node` consumes. */
const producersFor = (node: Node, nodes: readonly Node[]) =>
  nodes.filter((other) => other.produces !== undefined && node.consumes.includes(other.produces)).map((other) => other.name);

/** Every step `node` waits on by its file: written, producing what it consumes, or starting it by a route. */
const waitsOf = (node: Node, nodes: readonly Node[]) => [
  ...new Set([
    ...node.after,
    ...producersFor(node, nodes),
    ...nodes.filter((other) => other.starts.includes(node.name)).map((other) => other.name),
  ]),
];

/** Every step the step `name` waits on, directly or through another. */
function upstreamOf(name: string, nodes: readonly Node[]) {
  const found = new Set<string>();
  const queue = [name];
  for (let at = queue.pop(); at !== undefined; at = queue.pop()) {
    const node = nodes.find((one) => one.name === at);
    for (const wait of node === undefined ? [] : waitsOf(node, nodes)) {
      if (found.has(wait)) continue;
      found.add(wait);
      queue.push(wait);
    }
  }
  return found;
}

/** The steps `node` waits on that nothing else it waits on already reaches. */
function directWaits(node: Node, nodes: readonly Node[]) {
  const waits = waitsOf(node, nodes);
  return waits.filter((wait) => !waits.some((other) => other !== wait && upstreamOf(other, nodes).has(wait)));
}

/**
 * `node` with its `after:` left to what its order does not already say: a step that produces what it consumes is waited on by that.
 * @param node The step.
 * @param nodes The steps of its workflow.
 */
export const settled = (node: Node, nodes: readonly Node[]) => {
  const said = producersFor(node, nodes);
  return { ...node, after: node.after.filter((name) => !said.includes(name)) } satisfies Node;
};

/** The steps of `nodes` with `added` after `place`: each step that waited on `place` itself waits on `added`. */
const insertedAfter = (nodes: readonly Node[], added: Node, place: string) => [
  ...nodes.map((node) =>
    directWaits(node, nodes).includes(place) ? { ...node, after: [...node.after.filter((name) => name !== place), added.name] } : node,
  ),
  { ...added, after: [place] },
];

/** The steps of `nodes` with `added` before `place`: `added` waits on what `place` waited on, and `place` on `added` alone. */
const insertedBefore = (nodes: readonly Node[], added: Node, place: Node) => [
  ...nodes.map((node) => (node.name === place.name ? { ...node, after: [added.name] } : node)),
  { ...added, after: directWaits(place, nodes) },
];

/**
 * Why a step cannot go `where` in the workflow of `nodes`, or undefined where it can: the step named is not there, or the place is the
 * line between a condition and a step its routes start, which the condition's own answers name.
 * @param nodes The workflow's steps.
 * @param where Where the step would go.
 */
export function insertRefusal(nodes: readonly Node[], where: Where) {
  const named = 'after' in where ? where.after : where.before;
  const place = nodes.find((node) => node.name === named);
  if (place === undefined) return `it has no step ${named}: its steps are ${nodes.map((node) => node.name).join(', ')}`;
  if ('after' in where)
    return place.starts.length
      ? `${named} is a condition, whose answers name the steps they start: insert it after one of those`
      : undefined;
  const condition = nodes.find((node) => node.starts.includes(named));
  return condition === undefined ? undefined : `${named} is started by an answer of ${condition.name}: insert it after ${named}`;
}

/**
 * The workflow of `nodes` with the step `added` in its place, every other step's order kept.
 * @param nodes The workflow's steps.
 * @param added The step inserted; what its `after:` says is replaced by its place.
 * @param where Where it goes, which `insertRefusal` takes.
 */
export function insertedInto(nodes: readonly Node[], added: Node, where: Where) {
  if ('after' in where) return insertedAfter(nodes, added, where.after) satisfies readonly Node[];
  const place = nodes.find((node) => node.name === where.before);
  return (place === undefined ? nodes : insertedBefore(nodes, added, place)) satisfies readonly Node[];
}
