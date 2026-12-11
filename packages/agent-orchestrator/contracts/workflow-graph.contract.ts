/**
 * A node of a workflow's graph (agent-orchestrator, src/summary/input-graph/input-graph.ts, `nodeOf`): what each node of a workflow is
 * served as, on a Run's graph and on a Workflow's alike. Its kind is the one its file says (`kind:`), so neither a client nor the graph
 * infers it from the keys it holds (decision 12 of resource-objects). That every node is one node of the graph, in the workflow's order,
 * on every graph, is the served shape's (`ObjectGraph`'s `nodes`, a required key of `objects`' graph.ts) and `inputGraphOf`'s
 * `steps.map(nodeOf)`.
 */
import { type Implementation, spec } from '@emyann/tsverify';
import type { GraphNode, NodeCard, NodeKind } from 'objects';

/**
 * A node as the graph reads it: the keys its edges and its node are worked out from. `routes` is a condition's, each route to the nodes
 * it starts, none where the route ends the run.
 */
export type GraphStep = {
  readonly name: string;
  readonly kind: NodeKind;
  readonly after: readonly string[];
  readonly consumes?: readonly string[];
  readonly produces?: string;
  readonly loop?: string;
  readonly rounds?: number;
  readonly routes?: Readonly<Record<string, readonly string[]>>;
  readonly workflow?: string;
  readonly card?: NodeCard;
  readonly run?: string;
  readonly waitsFor?: readonly string[];
  readonly forEach?: string;
  readonly route?: { readonly kind: string; readonly from?: string };
};

const nodeOfSpec = spec<(step: GraphStep) => GraphNode>({
  /** Which routes end the run, where the node has a condition's routes, is the code's, held in full by `src/summary/graph.test.ts`. */
  open: ['output.ends'],
  ensures: {
    namedByItsStep: {
      description: "A node is named by its file's name",
      condition: ({ input: [step], output }) => output.name === step.name,
    },
    kindOfItsFile: {
      description: 'A node is of the kind its file says, whatever keys it holds',
      condition: ({ input: [step], output }) => output.kind === step.kind,
    },
    namesItsCard: {
      description: 'A node names what its card node does (create, patch or delete), and names none where its file names none',
      condition: ({ input: [step], output }) => output.card === step.card,
    },
    namesItsWorkflow: {
      description: 'A node names the workflow it starts a run of, and names none where its file names none',
      condition: ({ input: [step], output }) => output.workflow === step.workflow,
    },
    onceForEachPart: {
      description: 'A node runs once per part exactly when its file names the list to run for each item of, and names that list',
      condition: ({ input: [step], output }) => output.forEach === step.forEach,
    },
    /**
     * The full law, "ends the run on the routes of its condition that start no node, in the order its file writes them", is narrowed
     * here to what tsverify proves today: a map's keys and values are not read by its solver, which leaves it `bounded`;
     * `src/summary/graph.test.ts` (`nodeOf`, a condition's routes) holds the full law until a release proves it.
     */
    endsOnlyOnACondition: {
      description: 'A node whose file names no routes ends the run on none, and a node says none rather than an empty list',
      condition: ({ input: [step], output }) =>
        (step.routes !== undefined || output.ends === undefined) && (output.ends === undefined || output.ends.length > 0),
    },
  },
});

/** `nodeOf`'s type, which `src/summary/input-graph/input-graph.ts` takes. */
export type NodeOf = Implementation<typeof nodeOfSpec>;
