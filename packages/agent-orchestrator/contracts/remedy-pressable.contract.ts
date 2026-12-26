/**
 * Whether the remedies of a blocker can be acted on now (agent-orchestrator, src/check/check-remedies.ts, `remedyPressable`), or are the
 * record of what was offered. The acts of a remedy name the step and not its try, so one pressed from an earlier try would act on the try
 * the step is on, which it was never offered for.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/**
 * Where a blocker stands: whether its try is the one the step is on, and whether the step waits on a person now, by the run's one reading
 * (`waitingOnYou`). A step the run tries again by itself, one already asked another try and one of a run called off wait on nobody.
 */
export type BlockerStanding = { readonly current: boolean; readonly waitsOnPerson: boolean };

const remedyPressableSpec = spec<(at: BlockerStanding) => boolean>({
  ensures: {
    anEarlierTryIsARecord: {
      description: 'What an earlier try offered is never acted on',
      condition: ({ input: [at], output }) => (at.current ? true : !output),
    },
    aStepThatWaitsOnNobodyIsLeft: {
      description: 'What a step offered is not acted on once it waits on nobody',
      condition: ({ input: [at], output }) => (at.waitsOnPerson ? true : !output),
    },
    theTryThatWaitsIsActedOn: {
      description: 'What the current try offers can be acted on while the step waits on a person',
      condition: ({ input: [at], output }) => (at.current && at.waitsOnPerson ? output : true),
    },
  },
});

/** `remedyPressable`'s type, which src/check/check-remedies.ts takes. */
export type RemedyPressableOf = Implementation<typeof remedyPressableSpec>;
