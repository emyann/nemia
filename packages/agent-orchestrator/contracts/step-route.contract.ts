/**
 * What a step says of its run's routing, as data (agent-orchestrator, src/route/routed/step-route.ts, `stepRoute`): the route a condition
 * took, the one it proposes while its gate waits, and, on a node passed by, the condition that took another route and which. Worked out
 * afresh on every read off the step's word and the condition's answer, and never written, so this says no move of it.
 *
 * The step's sentence says part of the same in words a person reads; nothing reads the sentence back.
 */
import { type Implementation, spec } from '@emyann/tsverify';
import type { StepStatusWord } from 'objects';
import type { RouteBy } from '../src/record/record.ts';

/** A route a condition answered on the try it is on, and who answered it: its table, its script, its judge, or a person by hand. */
export type RouteAnswer = { readonly route: string; readonly by: RouteBy };

/** The condition a node stands behind, by its name, and the route that condition answered. */
export type RouteBefore = { readonly condition: string; readonly route: string };

/** What `stepRoute` reads of a step on one pass. */
export type StepRouteFacts = {
  /** The step's word on this pass. */
  readonly word: StepStatusWord;
  /** The route the step itself answered; null for a step that is no condition, and for a condition that has answered none. */
  readonly answer: RouteAnswer | null;
  /** The condition the step stands behind and its route; null where it stands behind none, or that one has answered none. */
  readonly before: RouteBefore | null;
};

/** What a step says of the routing: a route taken, a route proposed at its gate, or the route it was passed by for. */
export type StepRouteSaid =
  | { readonly kind: 'took'; readonly route: string; readonly by: RouteBy }
  | { readonly kind: 'proposes'; readonly route: string; readonly by: RouteBy }
  | { readonly kind: 'skipped'; readonly condition: string; readonly route: string };

/** Whether the word is one a condition's answer stands under: signed off on, or, for one nobody files, not filed. */
const answers = (word: StepStatusWord) => word === 'verified' || word === 'unverified' || word === 'pending';

const stepRouteSpec = spec<(facts: StepRouteFacts) => StepRouteSaid | null>({
  ensures: {
    passedByNamesTheCondition: {
      description: 'A node passed by names the condition before it and the route that condition took',
      condition: ({ input: [f], output }) =>
        f.word === 'skipped' && f.before !== null
          ? output !== null && output.kind === 'skipped' && output.condition === f.before.condition && output.route === f.before.route
          : true,
    },
    passedByUnknownSaysNone: {
      description: 'A node passed by for no known route, as one whose every parent was skipped, says none',
      condition: ({ input: [f], output }) => (f.word === 'skipped' && f.before === null ? output === null : true),
    },
    onlyAPassedNodeIsSkipped: {
      description: 'A node that was not passed by never says it was',
      condition: ({ input: [f], output }) => (output !== null && output.kind === 'skipped' ? f.word === 'skipped' : true),
    },
    atItsGateItProposes: {
      description: 'A condition that answered and waits at its gate proposes that route, with who answered it, and has not taken it',
      condition: ({ input: [f], output }) =>
        f.word === 'awaiting approval' && f.answer !== null
          ? output !== null && output.kind === 'proposes' && output.route === f.answer.route && output.by === f.answer.by
          : true,
    },
    answeredItTook: {
      description: 'A condition that answered and is held by nothing of its own took that route, with who answered it',
      condition: ({ input: [f], output }) =>
        answers(f.word) && f.answer !== null
          ? output !== null && output.kind === 'took' && output.route === f.answer.route && output.by === f.answer.by
          : true,
    },
    unansweredSaysNone: {
      description: 'A step that answered no route and was not passed by says none',
      condition: ({ input: [f], output }) => (f.word !== 'skipped' && f.answer === null ? output === null : true),
    },
    atWorkOrStoppedSaysNone: {
      description: 'A condition at work, or stopped before its answer stands, says no route',
      condition: ({ input: [f], output }) =>
        !answers(f.word) && f.word !== 'awaiting approval' && f.word !== 'skipped' ? output === null : true,
    },
  },
});

/** `stepRoute`'s type, which the code takes. */
export type StepRouteOf = Implementation<typeof stepRouteSpec>;
