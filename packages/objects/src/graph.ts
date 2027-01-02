/**
 * The graph of a workflow's steps, as a Run serves it (`status.graph`) and a Workflow serves it (`status.graph`), every node always there:
 * the one shape both kinds carry, so no client keeps two (decision 12 of resource-objects). Plain Schemas of JSON, the encoding of the
 * Run's graph unchanged by the move out of `run.ts`.
 */
import { Schema } from 'effect';
import { describedOne } from './meta.ts';
import { NODE_KINDS } from './words.ts';

const List = <S extends Schema.Top>(item: S) => Schema.mutable(Schema.Array(item));
const Strings = List(Schema.String);

/** What a lane hands on, on the edges the run goes along, `after` and `route`: the field its node reads, and how many items it holds. */
const HANDS_ON = {
  field: Schema.optionalKey(
    Schema.String.annotate({
      description:
        "The field of a closeout the edge hands on: the list to acts on one item at a time, or the field to's table routes by; absent where to reads none this way.",
    }),
  ),
  count: Schema.optionalKey(
    describedOne(
      Schema.Finite,
      'How many items the list in field holds, on a run; absent on a workflow, where to does not act on a list, and until the step that makes the list signs off.',
    ),
  ),
};

/** One edge of the graph (`GraphEdge`, the orchestrator's graph.ts), its kind one of `EDGE_KINDS`. */
export const GraphEdge = Schema.Union([
  Schema.Struct({
    from: Schema.String.annotate({ description: 'The step the edge leaves; the one the other waits on.' }),
    to: Schema.String.annotate({ description: 'The step that waits on from.' }),
    kind: Schema.Literal('after').annotate({ description: 'after: to waits on from.' }),
    ...HANDS_ON,
  }),
  Schema.Struct({
    from: Schema.String.annotate({ description: 'The step that produces the handoff.' }),
    to: Schema.String.annotate({ description: 'The step handed that handoff in its brief.' }),
    kind: Schema.Literal('consumes').annotate({
      description: 'consumes: to is handed the declared output of from, by the name of the handoff.',
    }),
    thing: Schema.String.annotate({ description: 'The name of the handoff to consumes.' }),
  }),
  Schema.Struct({
    from: Schema.String.annotate({ description: 'The looping step.' }),
    to: Schema.String.annotate({ description: 'The step a round runs again; the one edge that points backwards.' }),
    kind: Schema.Literal('loop').annotate({ description: 'loop: from loops back to run to again.' }),
    rounds: describedOne(Schema.Finite, 'How many rounds the loop may run, the first included.'),
    thing: Schema.optionalKey(
      Schema.String.annotate({
        description: "The handoff a round gives the step it runs again: the looping step's produces; absent where it makes none.",
      }),
    ),
  }),
  Schema.Struct({
    from: Schema.String.annotate({ description: 'The condition that routes.' }),
    to: Schema.String.annotate({ description: 'The node that runs on the route.' }),
    kind: Schema.Literal('route').annotate({
      description: 'route: to is started by the route of from that the edge names, in place of the after edge between them.',
    }),
    route: Schema.String.annotate({ description: 'The route of the condition on which to runs.' }),
    ...HANDS_ON,
  }),
]);
export type GraphEdge = typeof GraphEdge.Type;

/** One node of the graph: a step, a condition with its routes, a node that starts a run or files a card, a command, a wait or a join. */
export const GraphNode = Schema.Struct({
  name: Schema.String.annotate({ description: "The node's name, its step's." }),
  kind: Schema.Literals(NODE_KINDS).annotate({
    description:
      'What the node is: a step, a condition that routes, a workflow node that starts a run of another workflow, a card node that adds, edits or removes cards, a command run with no session, a wait node, or a join that waits for the runs a workflow node with forEach started.',
  }),
  ends: Schema.optionalKey(Strings.annotate({ description: 'The routes of a condition that start no node, so the run ends there.' })),
  workflow: Schema.optionalKey(
    Schema.String.annotate({
      description: 'The workflow a workflow node starts a run of, or a card node files the cards for that name none.',
    }),
  ),
  forEach: Schema.optionalKey(
    Schema.String.annotate({
      description: 'The list a node acts on one item at a time, as <step>.<field>; absent on a node that acts once.',
    }),
  ),
});
export type GraphNode = typeof GraphNode.Type;

/** A graph of a workflow's steps, a Run's and a Workflow's alike: where its card leads, every edge, and every node with its kind. */
export const ObjectGraph = Schema.Struct({
  roots: Strings.annotate({ description: "Where the run's card leads: the steps with no after, in the workflow's order." }),
  edges: List(GraphEdge).annotate({ description: 'Every edge between the steps.' }),
  nodes: List(GraphNode).annotate({ description: "Every node with its kind, in the workflow's order, on every graph." }),
});
export type ObjectGraph = typeof ObjectGraph.Type;
