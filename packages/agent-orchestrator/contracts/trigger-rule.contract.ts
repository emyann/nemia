/**
 * Why a step may not say `triggerRule:` (agent-orchestrator, src/workflow/trigger-rule.ts, `triggerRuleRefused`), read where the folder's
 * steps are checked together: the key says a step runs once every step it waits on is over and one of them is done, so it means nothing
 * where the step waits on fewer than two, and cannot be kept where the step needs one of them in particular or is filed again by a round.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** What the refusal reads of a step that says `triggerRule:`. */
export type TriggerRuled = {
  /** Whether it waits on two steps or more, those worked out of what it consumes among them. */
  readonly waitsOnSeveral: boolean;
  /** Whether it continues the session of a step before it (`resume:`). */
  readonly resumes: boolean;
  /** Whether a condition's route starts it. */
  readonly routed: boolean;
  /** Whether it loops or stands in a loop's span. */
  readonly inLoop: boolean;
};

/** Why the key is refused: too few steps to choose among, a session it needs, a route it needs, or a round that would file it again. */
export type TriggerRuleRefused = 'fewParents' | 'resumes' | 'routed' | 'inLoop';

const triggerRuleRefusedSpec = spec<(step: TriggerRuled) => TriggerRuleRefused | null>({
  ensures: {
    takenExactlyWhenItCanBeKept: {
      description: 'The key is taken exactly on a step that waits on two or more, resumes none, is started by no route and is in no loop',
      condition: ({ input: [s], output }) => (output === null) === (s.waitsOnSeveral && !s.resumes && !s.routed && !s.inLoop),
    },
    aSessionItNeeds: {
      description: 'A step that resumes another is refused for that first: the session is of one step, which may be the one that failed',
      condition: ({ input: [s], output }) => s.resumes === (output === 'resumes'),
    },
    aRouteItNeeds: {
      description: 'A step a route starts, and that resumes none, is refused for the route: without its answer nobody knows if it runs',
      condition: ({ input: [s], output }) => (s.routed && !s.resumes) === (output === 'routed'),
    },
    aRoundWouldFileItAgain: {
      description: 'A step in a loop, neither resuming nor routed, is refused for the loop: a round files again what it ran without',
      condition: ({ input: [s], output }) => (s.inLoop && !s.resumes && !s.routed) === (output === 'inLoop'),
    },
  },
});

/** The function's type, which the code takes: it then imports nothing of tsverify. */
export type TriggerRuleRefusal = Implementation<typeof triggerRuleRefusedSpec>;
