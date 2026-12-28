/**
 * How the board says one thing a step asks around its gate (src/facts/askStands.ts, `askStandsOf`), at the gate, on the step's page after
 * its approval and in a closeout's view, so the three cannot say it differently. Read from the ask as the api serves it (`StepAsk`): its
 * kind, its state, and where what a wait is on stands. Nothing here says whether the approval may be given: an ask never blocks it.
 */
import { type Implementation, spec } from '@emyann/tsverify';
import type { StepAskKind, StepAskState } from 'objects';

/** An ask as its line reads it: `on` is where a wait's work stands, null for a thing to do. */
export type AskShown = {
  readonly kind: StepAskKind;
  readonly state: StepAskState;
  readonly on: { readonly never: boolean; readonly needsYou: boolean } | null;
};

/**
 * What the ask's line says: a thing only a person can do, open or `done`; a wait that is `met`, `never` met without the person, on
 * work that itself asks the person (`yours`), or that ends by itself (`waits`).
 */
export type AskStands = 'toDo' | 'done' | 'met' | 'never' | 'yours' | 'waits';

const askStandsOfSpec = spec<(ask: AskShown) => AskStands>({
  ensures: {
    aThingToDoIsTickedOrNot: {
      description: 'A thing to do is said done exactly once it is met, and to do until then',
      condition: ({ input: [ask], output }) => ask.kind !== 'do' || output === (ask.state === 'met' ? 'done' : 'toDo'),
    },
    aMetWaitIsMet: {
      description: 'A wait that is met is said met, whatever became of its work since, and no other wait is',
      condition: ({ input: [ask], output }) => ask.kind !== 'wait' || (output === 'met') === (ask.state === 'met'),
    },
    neverIsSaidFirst: {
      description: 'An open wait is said never met exactly where its work cannot succeed without the person',
      condition: ({ input: [ask], output }) =>
        ask.kind !== 'wait' || ask.state === 'met' || (output === 'never') === (ask.on !== null && ask.on.never),
    },
    workThatAsksIsYours: {
      description: 'An open wait on work that may still succeed is said to be the person’s exactly where that work asks one',
      condition: ({ input: [ask], output }) =>
        ask.kind !== 'wait' ||
        ask.state === 'met' ||
        (ask.on !== null && ask.on.never) ||
        output === (ask.on !== null && ask.on.needsYou ? 'yours' : 'waits'),
    },
  },
});

/** `askStandsOf`'s type, which src/facts/askStands.ts takes. */
export type AskStandsOf = Implementation<typeof askStandsOfSpec>;
