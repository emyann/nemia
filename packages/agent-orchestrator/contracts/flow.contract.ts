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
 * condition whose route starts it (null for none), and the producers of the things it consumes that nothing else it waits on reaches,
 * directly or through another node (the caller reads that off the whole workflow's graph), in the order it names them, each once, and none
 * of them what the file wrote or the condition.
 */
export type Waits = {
  readonly written: readonly string[];
  readonly condition: string | null;
  readonly producers: readonly string[];
};

const derivedAfterSpec = spec<(waits: Waits) => readonly string[]>({
  requires: ({ input: [w] }) => w.producers.every((p) => !w.written.includes(p) && p !== w.condition),
  ensures: {
    writtenFirst: {
      description: 'What the file wrote is kept first, as written, in its order',
      condition: ({ input: [w], output }) => output.length >= w.written.length && w.written.every((name, i) => output.at(i) === name),
    },
    startedWaitsOnItsCondition: {
      description: 'A node a route starts waits on the condition whose route starts it',
      condition: ({ input: [w], output }) =>
        w.condition === null || w.written.includes(w.condition) || output.at(w.written.length) === w.condition,
    },
    everyProducerWaited: {
      description: 'A node waits on each producer it is given, last, in the order it names them',
      condition: ({ input: [w], output }) => w.producers.every((p, i) => output.at(output.length - w.producers.length + i) === p),
    },
    nothingInvented: {
      description: 'A node waits only on what its file wrote, its condition and its producers',
      condition: ({ input: [w], output }) => output.every((e) => w.written.includes(e) || e === w.condition || w.producers.includes(e)),
    },
    derivedNeverBesideWritten: {
      description: 'What is worked out is never added beside the same name written',
      condition: ({ input: [w], output }) => output.slice(w.written.length).every((e) => !w.written.includes(e)),
    },
  },
});

/** `derivedAfter`'s type, which `src/workflow/flow.ts` takes. */
export type DerivedAfter = Implementation<typeof derivedAfterSpec>;

/**
 * What a node's producers are reduced against: the producers of what it consumes, and, for each node it waits on (what its file wrote,
 * its condition, its producers), every node that one waits on, directly or through another, on the whole workflow's graph. A node is never
 * among its own, since the workflow is acyclic (the cycle rule refuses one first).
 */
export type Reach = {
  readonly producers: readonly string[];
  readonly beyond: readonly (readonly string[])[];
};

/** Whether some node the node waits on waits on `name`, directly or through another. */
const reachedIn = (r: Reach, name: string) => r.beyond.some((list) => list.includes(name));

const unreachedProducersSpec = spec<(reach: Reach) => readonly string[]>({
  ensures: {
    onlyProducers: {
      description: 'Only the producers it is given are kept',
      condition: ({ input: [r], output }) => output.every((e) => r.producers.includes(e)),
    },
    keptAreUnreached: {
      description:
        'A producer is kept only where nothing else the node waits on reaches it, so a node never waits twice on one line of work',
      condition: ({ input: [r], output }) => output.every((e) => !reachedIn(r, e)),
    },
    unreachedAreKept: {
      description: 'A producer nothing else the node waits on reaches is kept: the node waits on it',
      condition: ({ input: [r], output }) => r.producers.every((p) => reachedIn(r, p) || output.includes(p)),
    },
  },
});

/** `unreachedProducers`'s type, which `src/workflow/flow.ts` takes. */
export type UnreachedProducers = Implementation<typeof unreachedProducersSpec>;
