/**
 * What a workflow's nodes hand on, and the order it makes (agent-orchestrator, src/workflow/flow.ts): a node says the one thing it
 * `produces:`, typed by its `output:` schema, and the things it `consumes:` by name, never by the node that made them; a `forEach:` and a
 * table's `route: { from: }` consume the thing they name. Nemia works out the order from what is consumed and from a condition's routes;
 * `after:` stays written only where nothing is handed on (Tekton's run-after list, beside its result references).
 *
 * `flowRefusal`, read at load before the order is worked out, refuses, in this order, each naming the first node of the workflow's order
 * at fault:
 * - `unschemed`: a node produces a thing and declares no `output:`, so nothing types it;
 * - `twoProducers`: a thing two nodes produce, naming the earlier and the later;
 * - `unproduced`: a thing a node consumes and no node produces;
 * - `coveredAfter`: an `after:` entry the order already makes: the condition whose route starts the node, or a node that produces a thing
 *   it consumes.
 * A cycle through what is consumed is not this function's: the cycle rule reads the order `derivedAfter` builds (`cycleRefusal`).
 *
 * `derivedAfter`, one node's waits as the run reads them: what its file wrote, in its order, then the condition whose route starts it,
 * then each producer of a thing it consumes that nothing it already waits on reaches, so a node that consumes through a chain does not
 * wait twice (build's `review` consumes `spec` and waits on `implement` alone, as today).
 */
import { type Implementation, spec } from '@emyann/tsverify';

/**
 * A node as `flowRefusal` reads it: its name, the `after:` its file wrote, the thing it produces (null for none), whether it declares an
 * `output:` (its agent's or its own), every thing it consumes (its `consumes:`, then the thing its `forEach:` and its table's `from:`
 * name), and the condition whose route starts it (null for none).
 */
export type FlowNode = {
  readonly name: string;
  readonly after: readonly string[];
  readonly produces: string | null;
  readonly declares: boolean;
  readonly consumes: readonly string[];
  readonly startedBy: string | null;
};

/** What a workflow's handing-on comes to: it flows, or the first fault, by the node at fault. */
export type FlowRefused =
  | { readonly kind: 'flows' }
  | { readonly kind: 'unschemed'; readonly node: string; readonly thing: string }
  | { readonly kind: 'twoProducers'; readonly thing: string; readonly earlier: string; readonly later: string }
  | { readonly kind: 'unproduced'; readonly node: string; readonly thing: string }
  | { readonly kind: 'coveredAfter'; readonly node: string; readonly after: string };

/** Whether a node produces a thing with no schema to type it. */
const unschemedNode = (n: FlowNode) => n.produces !== null && !n.declares;

/** Whether `thing` is produced by some node. */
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

/** Whether some node is unschemed. */
const anyUnschemed = (nodes: readonly FlowNode[]) => nodes.some(unschemedNode);

/** Whether some thing has two producers. */
const anyTwo = (nodes: readonly FlowNode[]) => nodes.some((_, i) => laterProducer(nodes, i));

/** Whether some node consumes a thing no node produces. */
const anyUnproduced = (nodes: readonly FlowNode[]) => nodes.some((n) => n.consumes.some((t) => !produced(nodes, t)));

/** Whether some node's `after:` names what the order makes already. */
const anyCovered = (nodes: readonly FlowNode[]) => nodes.some((n) => n.after.some((a) => covered(nodes, n, a)));

const flowRefusalSpec = spec<(nodes: readonly FlowNode[]) => FlowRefused>({
  ensures: {
    flowsExactlyWhenSound: {
      description:
        'A workflow flows exactly when no node produces unschemed, no thing has two producers, every consumed thing is produced and no after: is covered',
      condition: ({ input: [nodes], output }) =>
        (output.kind === 'flows') === !(anyUnschemed(nodes) || anyTwo(nodes) || anyUnproduced(nodes) || anyCovered(nodes)),
    },
    unschemedFirst: {
      description: 'A product with no schema is the first fault refused',
      condition: ({ input: [nodes], output }) => (output.kind === 'unschemed') === anyUnschemed(nodes),
    },
    twoProducersSecond: {
      description: 'A thing two nodes produce is refused where every product has a schema',
      condition: ({ input: [nodes], output }) => (output.kind === 'twoProducers') === (!anyUnschemed(nodes) && anyTwo(nodes)),
    },
    unproducedThird: {
      description: 'A consumed thing no node produces is refused where each product has a schema and one producer',
      condition: ({ input: [nodes], output }) =>
        (output.kind === 'unproduced') === (!anyUnschemed(nodes) && !anyTwo(nodes) && anyUnproduced(nodes)),
    },
    unschemedNamesTheFirstSuchNode: {
      description: 'The node refused for an unschemed product is the first in order that has one, with the thing it names',
      condition: ({ input: [nodes], output }) => {
        if (output.kind !== 'unschemed') return true;
        const first = nodes.find(unschemedNode);
        return first !== undefined && first.name === output.node && first.produces === output.thing;
      },
    },
    twoProducersNamesBoth: {
      description:
        'Two producers are named as the first node in order whose thing an earlier node produces, and the first such earlier node',
      condition: ({ input: [nodes], output }) => {
        if (output.kind !== 'twoProducers') return true;
        const later = nodes.find((_, j) => laterProducer(nodes, j));
        const earlier = nodes.find((n) => n.produces === later?.produces);
        return (
          later !== undefined &&
          earlier !== undefined &&
          output.later === later.name &&
          output.earlier === earlier.name &&
          output.thing === later.produces
        );
      },
    },
    unproducedNamesTheFirstConsumer: {
      description: 'An unproduced thing is named with the first node in order that consumes one, and the first such thing it consumes',
      condition: ({ input: [nodes], output }) => {
        if (output.kind !== 'unproduced') return true;
        const first = nodes.find((n) => n.consumes.some((t) => !produced(nodes, t)));
        return first !== undefined && output.node === first.name && output.thing === first.consumes.find((t) => !produced(nodes, t));
      },
    },
    coveredNamesTheFirstEntry: {
      description: 'A covered after: is named with the first node in order that writes one, and the first such entry of its line',
      condition: ({ input: [nodes], output }) => {
        if (output.kind !== 'coveredAfter') return true;
        const first = nodes.find((n) => n.after.some((a) => covered(nodes, n, a)));
        return first !== undefined && output.node === first.name && output.after === first.after.find((a) => covered(nodes, first, a));
      },
    },
  },
});

/** `flowRefusal`'s type, which `src/workflow/flow.ts` takes. */
export type FlowRefusal = Implementation<typeof flowRefusalSpec>;

/**
 * One node's waits before they are worked out: the `after:` its file wrote (with the step `resume:` names, as the parser adds it), the
 * condition whose route starts it (null for none), the producer of each thing it consumes, in the order it names them, and, for each of
 * those names, every node it waits on directly or through another, on the whole workflow's graph.
 */
export type Waits = {
  readonly written: readonly string[];
  readonly condition: string | null;
  readonly producers: readonly string[];
  readonly upstream: Readonly<Record<string, readonly string[]>>;
};

/** Every node `name` waits on, directly or through another, as handed in; none for a name not handed. */
const upstreamOf = (w: Waits, name: string) => (Object.hasOwn(w.upstream, name) ? (w.upstream[name] ?? []) : []);

/** Whether `name` is reached through some entry of `list`. */
const reachedThrough = (w: Waits, list: readonly string[], name: string) => list.some((e) => upstreamOf(w, e).includes(name));

/**
 * Whether no two producers wait on one another, as a workflow the cycle rule has passed: it refuses a cycle before any wait is
 * worked out.
 */
const acyclic = (w: Waits) =>
  w.producers.every((p) => w.producers.every((q) => !(upstreamOf(w, p).includes(q) && upstreamOf(w, q).includes(p))));

/** Whether what a producer waits on through another is listed among what it waits on, as the whole graph hands it in. */
const closed = (w: Waits) =>
  [...w.written, ...w.producers].every((p) =>
    [...w.written, ...w.producers].every(
      (q) => !upstreamOf(w, p).includes(q) || upstreamOf(w, q).every((r) => upstreamOf(w, p).includes(r)),
    ),
  );

const derivedAfterSpec = spec<(waits: Waits) => readonly string[]>({
  requires: ({ input: [w] }) => acyclic(w) && closed(w),
  ensures: {
    writtenFirst: {
      description: 'What the file wrote is kept first, as written, in its order',
      condition: ({ input: [w], output }) => output.length >= w.written.length && w.written.every((name, i) => output.at(i) === name),
    },
    startedWaitsOnItsCondition: {
      description: 'A node a route starts waits on the condition whose route starts it',
      condition: ({ input: [w], output }) => w.condition === null || output.includes(w.condition),
    },
    everyProducerReached: {
      description: 'A node waits on the producer of each thing it consumes, directly or through another it waits on',
      condition: ({ input: [w], output }) => w.producers.every((p) => output.includes(p) || reachedThrough(w, output, p)),
    },
    nothingInvented: {
      description: 'A node waits only on what its file wrote, its condition and its producers',
      condition: ({ input: [w], output }) => output.every((e) => w.written.includes(e) || e === w.condition || w.producers.includes(e)),
    },
    derivedOnceEach: {
      description: 'What is worked out is never added beside the same name written',
      condition: ({ input: [w], output }) => output.slice(w.written.length).every((e) => !w.written.includes(e)),
    },
    producerOnlyWhereUnreached: {
      description:
        'A producer is added only where nothing else the node waits on reaches it, so a node never waits twice on one line of work',
      condition: ({ input: [w], output }) =>
        output.slice(w.written.length).every((e) => e === w.condition || !output.some((f) => f !== e && upstreamOf(w, f).includes(e))),
    },
  },
});

/** `derivedAfter`'s type, which `src/workflow/flow.ts` takes. */
export type DerivedAfter = Implementation<typeof derivedAfterSpec>;
