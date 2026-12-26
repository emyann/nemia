/**
 * What a step says of its run's routing as a run serves it (`RunStepStatus.route`): the route a condition took, the one it proposes at its
 * gate, or, on a node passed by, the condition that took another route and which.
 */
import { Schema } from 'effect';

/** Who answered a condition's route: its table, its script, its judge, or a person by hand (`nemia route`). */
export const ROUTE_BY = ['table', 'script', 'judge', 'person'] as const;

const by = Schema.Literals(ROUTE_BY).annotate({
  description: "Who answered the route: the condition's table, its script, its judge, or a person by hand.",
});

/** What a step says of its run's routing (`RunStepStatus.route`), one shape for each `kind`. */
export const StepRoute = Schema.Union([
  Schema.Struct({
    kind: Schema.Literal('took').annotate({ description: 'The step is a condition, and its route is taken.' }),
    route: Schema.String.annotate({ description: 'The route the condition took, one of those its workflow declares.' }),
    by,
  }),
  Schema.Struct({
    kind: Schema.Literal('proposes').annotate({
      description: 'The step is a condition that waits at its gate: its route is taken once a person approves it.',
    }),
    route: Schema.String.annotate({ description: 'The route the condition takes once approved.' }),
    by,
  }),
  Schema.Struct({
    kind: Schema.Literal('skipped').annotate({ description: 'The step was passed by, as a condition before it took another route.' }),
    condition: Schema.String.annotate({ description: 'The name of the condition that passed it by.' }),
    route: Schema.String.annotate({ description: 'The route that condition took.' }),
  }),
]).annotate({
  identifier: 'StepRoute',
  description:
    'What the step says of the routing of its run: the route it took, the one it proposes at its gate, or the condition that passed it by. Absent on a step no route concerns, and on a condition that has answered none. An item of a list recorded before runs said it lacks it, and the run read alone has it.',
});
export type StepRoute = typeof StepRoute.Type;
