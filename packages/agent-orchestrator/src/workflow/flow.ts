/**
 * What a workflow's nodes hand on, and the order that makes: a node `produces:` one thing, typed by its `output:`, and `consumes:` things
 * by name, never by the node that made them; a `forEach:` and a table's `route: { from: }` consume the thing they name. The order is
 * worked out from what is consumed, from a condition's routes and from `after:`, which is written only where nothing is handed on.
 * Pure: `flowRefusal` and `derivedAfter` are proved by `contracts/flow.contract.ts`.
 */
import type { DerivedAfter, FlowNode, FlowRefusal, UnreachedProducers } from '../../contracts/flow.contract.ts';
import { conditionOf, producerOf, thingOf, type StepSpec } from '../step/step.ts';

/**
 * Every thing a node consumes: its `consumes:`, then the thing its `forEach:` names, then the thing its route table reads, each once.
 * @param node The node, with what its file wrote.
 */
export const consumedOf = (node: Pick<StepSpec, 'consumes' | 'forEach' | 'route'>) => {
  const named = [...(node.consumes ?? [])];
  if (node.forEach !== undefined) named.push(thingOf(node.forEach));
  if (node.route?.kind === 'table') named.push(thingOf(node.route.from));
  return named.filter((thing, i) => named.indexOf(thing) === i);
};

/**
 * The key of a node's file it reads a thing by: its `forEach:` where that names the thing, else its table's `route:` where that does, else
 * its `consumes:`. The line a refusal of the read is about.
 * @param node The node, with what its file wrote.
 * @param thing The thing it reads, one of `consumedOf`'s.
 */
export const readKey = (node: Pick<StepSpec, 'forEach' | 'route'>, thing: string) => {
  if (node.forEach !== undefined && thingOf(node.forEach) === thing) return 'forEach';
  if (node.route?.kind === 'table' && thingOf(node.route.from) === thing) return 'route';
  return 'consumes';
};

/** The name of the node that stands for the page, which produces each thing a run takes. */
export const TAKEN = 'WORKFLOW.md';

/** Whether a node produces a thing no `output:` types. */
const unschemedNode = (n: FlowNode) => n.produces !== null && !n.declares;

/** Whether some node produces `thing`. */
const produced = (nodes: readonly FlowNode[], thing: string) => nodes.some((n) => n.produces === thing);

/** Whether the node at `i` produces a thing a node before it produces too. */
const laterProducer = (nodes: readonly FlowNode[], i: number) => {
  const thing = nodes.at(i)?.produces ?? null;
  return thing !== null && nodes.slice(0, i).some((n) => n.produces === thing);
};

/** Whether `name` names a node that produces a thing `n` consumes. */
const producesFor = (nodes: readonly FlowNode[], n: FlowNode, name: string) =>
  nodes.some((p) => p.name === name && p.produces !== null && n.consumes.includes(p.produces));

/** Whether `after`, an entry of `n`'s `after:`, is one the order makes already. */
const covered = (nodes: readonly FlowNode[], n: FlowNode, after: string) => after === n.startedBy || producesFor(nodes, n, after);

/**
 * The first fault of a workflow's handing on, or that it flows: a product no `output:` types, a thing two nodes produce, a thing consumed
 * and produced by none, an `after:` entry the order makes already.
 * @param nodes The workflow's nodes in its order, each as `flowNodes` reads it.
 */
export const flowRefusal: FlowRefusal = (nodes) => {
  const unschemed = nodes.find(unschemedNode);
  if (unschemed !== undefined) return { kind: 'unschemed', node: unschemed.name, thing: unschemed.produces ?? '' };
  const later = nodes.find((_, i) => laterProducer(nodes, i));
  const earlier = nodes.find((n) => n.produces === later?.produces);
  if (later !== undefined && earlier !== undefined) {
    return { kind: 'twoProducers', thing: later.produces ?? '', earlier: earlier.name, later: later.name };
  }
  const consumer = nodes.find((n) => n.consumes.some((t) => !produced(nodes, t)));
  if (consumer !== undefined) {
    return { kind: 'unproduced', node: consumer.name, thing: consumer.consumes.find((t) => !produced(nodes, t)) ?? '' };
  }
  const writer = nodes.find((n) => n.after.some((a) => covered(nodes, n, a)));
  if (writer !== undefined) {
    return { kind: 'coveredAfter', node: writer.name, after: writer.after.find((a) => covered(nodes, writer, a)) ?? '' };
  }
  return { kind: 'flows' };
};

/**
 * One node's waits as the run reads them: what its file wrote, then the condition whose route starts it, then each producer of what it
 * consumes that nothing it already waits on reaches, so a node never waits twice on one line of work.
 * @param w The node's written waits, its condition, and the producers nothing else it waits on reaches.
 */
export const derivedAfter: DerivedAfter = (w) => {
  const condition = w.condition === null || w.written.includes(w.condition) ? [] : [w.condition];
  return [...w.written, ...condition, ...w.producers];
};

/**
 * What `flowRefusal` reads of a workflow's steps.
 * @param steps The workflow's steps, each as its file wrote it.
 * @param takes What the workflow's page takes: each is produced by a node named `WORKFLOW.md`, which no step file can be named.
 */
export const flowNodes = (steps: readonly StepSpec[], takes: readonly string[] = []) => [
  ...takes.map((thing) => ({ name: TAKEN, after: [], produces: thing, declares: true, consumes: [], startedBy: null }) satisfies FlowNode),
  ...steps.map(
    (s) =>
      ({
        name: s.name,
        after: s.after.filter((a) => a !== s.resume),
        produces: s.produces ?? null,
        declares: s.output !== undefined,
        consumes: consumedOf(s),
        startedBy: conditionOf(s, steps)?.name ?? null,
      }) satisfies FlowNode,
  ),
];

/** The producers of what a step consumes, in the order it names them, each once; a thing no one produces names none. */
const producersOf = (s: StepSpec, steps: readonly StepSpec[]) =>
  consumedOf(s)
    .flatMap((thing) => producerOf(steps, thing)?.name ?? [])
    .filter((name, i, all) => all.indexOf(name) === i);

/**
 * Every step's waits before they are reduced: what its file wrote, its condition and the producers of what it consumes. What the cycle rule
 * reads, and the upstream `derivedAfter` reads.
 * @param steps The workflow's steps, each as its file wrote it.
 */
export const flowGraph = (steps: readonly StepSpec[]) =>
  steps.map((s) => {
    const condition = conditionOf(s, steps)?.name;
    const waits = [...s.after, ...(condition === undefined ? [] : [condition]), ...producersOf(s, steps)];
    return { name: s.name, after: waits.filter((name, i) => waits.indexOf(name) === i) };
  });

/** Every node each of `graph` waits on, directly or through another. */
const closure = (graph: readonly { name: string; after: readonly string[] }[]) => {
  const direct = new Map(graph.map((g) => [g.name, g.after]));
  const upstream: Record<string, readonly string[]> = {};
  for (const { name } of graph) {
    const found = new Set<string>();
    const queue = [...(direct.get(name) ?? [])];
    for (let at = queue.pop(); at !== undefined; at = queue.pop()) {
      if (found.has(at)) continue;
      found.add(at);
      queue.push(...(direct.get(at) ?? []));
    }
    upstream[name] = [...found];
  }
  return upstream;
};

/**
 * The producers a node need not wait on by name: those that something else it waits on reaches, directly or through another, are left out.
 * @param r The node's producers, and for each node it waits on, every node that one waits on.
 */
export const unreachedProducers: UnreachedProducers = (r) => r.producers.filter((p) => !r.beyond.some((list) => list.includes(p)));

/**
 * The steps with each one's waits worked out (`derivedAfter`): what its file wrote, its condition and what it consumes. The workflow is
 * acyclic (`validate` refuses a cycle on `flowGraph` first).
 * @param steps The workflow's steps, each as its file wrote it.
 */
export const flowOrdered = <S extends StepSpec>(steps: readonly S[]) => {
  const upstream = closure(flowGraph(steps));
  return steps.map((s) => {
    const condition = conditionOf(s, steps)?.name ?? null;
    const producers = producersOf(s, steps);
    const held = condition === null || s.after.includes(condition) ? s.after : [...s.after, condition];
    const waits = [...held, ...producers.filter((p) => !held.includes(p))];
    return {
      ...s,
      after: [
        ...derivedAfter({
          written: s.after,
          condition,
          producers: unreachedProducers({
            producers,
            beyond: waits.map((f) => (Object.hasOwn(upstream, f) ? (upstream[f] ?? []) : [])),
          }).filter((name) => !held.includes(name)),
        }),
      ],
    };
  });
};

/**
 * The `after:` a node's file writes: its worked-out waits less its condition and the producers of what it consumes, which its file does
 * not say. The step `resume:` names stays, as the parser adds it. Exact, because a file that writes a covered entry is refused.
 * @param step The node, with its waits worked out.
 * @param steps The workflow's steps, with their waits worked out.
 */
export const writtenAfter = (step: StepSpec, steps: readonly StepSpec[]) => {
  const derived = [conditionOf(step, steps)?.name, ...producersOf(step, steps)];
  return step.after.filter((a) => a === step.resume || !derived.includes(a));
};
