/**
 * A node of a workflow's graph (agent-orchestrator, src/summary/input-graph/input-graph.ts, `nodeOf`): what each step of a workflow is
 * served as, on a Run's graph and on a Workflow's alike, its kind worked out once from the keys of its step so a client never infers it
 * from a field that is missing (decision 12 of resource-objects). That every step is one node, in the workflow's order, on every graph,
 * is the served shape's (`ObjectGraph`'s `nodes`, a required key of `objects`' graph.ts) and `inputGraphOf`'s `steps.map(nodeOf)`.
 */
import { type Implementation, spec } from '@emyann/tsverify';
import type { GraphNode } from 'objects';
import type { StepSpec } from '../src/step/step.ts';

/** A step as the graph reads it: the keys its edges and its node are worked out from. */
export type GraphStep = Pick<
  StepSpec,
  'name' | 'after' | 'input' | 'loop' | 'rounds' | 'routes' | 'when' | 'ends' | 'workflow' | 'card' | 'run' | 'waitsFor' | 'forEach'
>;

/** Whether two lists hold the same words in the same order. */
const sameList = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((x, i) => b.at(i) === x);

/** Whether a step routes: it names the routes it answers. */
const routes = (step: GraphStep) => step.routes !== undefined;

/** Whether a step that does not route starts a run of another workflow. */
const startsARun = (step: GraphStep) => !routes(step) && step.workflow !== undefined;

/** Whether a step that neither routes nor starts a run is a card node: it acts on cards, or sends the run's own card back. */
const filesTheCard = (step: GraphStep) => !routes(step) && step.workflow === undefined && step.card !== undefined;

/** Whether a step that neither routes, starts a run nor files the card runs a command with no session. */
const runsACommand = (step: GraphStep) => !routes(step) && step.workflow === undefined && step.card === undefined && step.run !== undefined;

/** Whether a step that is none of the above waits on conditions and runs nothing. */
const waitsOnConditions = (step: GraphStep) =>
  !routes(step) && step.workflow === undefined && step.card === undefined && step.run === undefined && step.waitsFor !== undefined;

const nodeOfSpec = spec<(step: GraphStep) => GraphNode>({
  ensures: {
    namedByItsStep: {
      description: "A node is named by its step's name",
      condition: ({ input: [step], output }) => output.name === step.name,
    },
    conditionByItsRoutes: {
      description: 'A node is a condition exactly when its step names routes',
      condition: ({ input: [step], output }) => (output.kind === 'condition') === routes(step),
    },
    workflowNodeByItsWorkflow: {
      description: 'A node that is no condition is a workflow node exactly when its step names a workflow to start a run of',
      condition: ({ input: [step], output }) => routes(step) || (output.kind === 'workflow') === startsARun(step),
    },
    cardNodeByItsCard: {
      description: 'A node that neither routes nor starts a run is a card node exactly when its step files a card',
      condition: ({ input: [step], output }) => routes(step) || startsARun(step) || (output.kind === 'card') === filesTheCard(step),
    },
    commandByItsRun: {
      description: 'A node that neither routes, starts a run nor files a card is a command exactly when its step names a line to run',
      condition: ({ input: [step], output }) =>
        routes(step) || startsARun(step) || filesTheCard(step) || (output.kind === 'command') === runsACommand(step),
    },
    waitByItsConditions: {
      description:
        'A node that is no condition, workflow node, card node or command is a wait node exactly when its step waits for conditions',
      condition: ({ input: [step], output }) =>
        routes(step) ||
        startsARun(step) ||
        filesTheCard(step) ||
        runsACommand(step) ||
        (output.kind === 'wait') === waitsOnConditions(step),
    },
    namesItsCard: {
      description: 'A node names what its card node does (create, patch or delete), and names none where its step is no card node',
      condition: ({ input: [step], output }) => output.card === step.card,
    },
    namesItsWorkflow: {
      description: 'A node names the workflow its step starts a run of, and names none where its step names none',
      condition: ({ input: [step], output }) => output.workflow === step.workflow,
    },
    onceForEachPart: {
      description: 'A node runs once per part exactly when its step names the list to run for each item of, and names that list',
      condition: ({ input: [step], output }) => output.forEach === step.forEach,
    },
    endsOfItsStep: {
      description: 'A node ends the run on the routes its step ends on, and says none where its step ends on none',
      condition: ({ input: [step], output }) =>
        sameList(output.ends ?? [], step.ends ?? []) && (output.ends === undefined || output.ends.length > 0),
    },
  },
});

/** `nodeOf`'s type, which `src/summary/input-graph/input-graph.ts` takes. */
export type NodeOf = Implementation<typeof nodeOfSpec>;
