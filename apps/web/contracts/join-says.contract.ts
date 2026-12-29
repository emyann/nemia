/**
 * What the board says of one part at a join (apps/web, src/lib/joinSays.ts, `partSays`), from what the api serves of it
 * (`RunStepJoin.parts`): why it needs the person, whether its run can be opened, and how its bar is drawn on the lane into the join.
 *
 * The api says whether a part needs the person (`needsYou`); the board only words it. A part whose check was refused reads `failed` for its
 * join while its own run still waits on the person, so it is said to wait on them, and not to have failed: its run is where they answer.
 */
import { type Implementation, spec } from '@emyann/tsverify';
import type { PartOn, PartStandingWord, RunState } from 'objects';

/** A part as the api serves it: where it stands for the join, its own run's state, what that run is on, and whether it needs the person. */
export type JoinSaysPart = {
  readonly standing: PartStandingWord;
  readonly state: RunState | null;
  readonly on: PartOn | null;
  readonly needsYou: boolean;
};

/** Why a part needs the person: its own run `waits` on them, or it `failed`, was `cancelled`, or is `missing`. */
export type PartWhy = 'waits' | 'failed' | 'cancelled' | 'missing';

/** How a part's bar is drawn: the graph's marks for a step, `rest` for a part a person released. */
export type PartBar = 'done' | 'alive' | 'half' | 'yours' | 'rest' | 'todo';

/** What is said of a part: why it needs the person, null where it does not; whether its run opens; and its bar. */
export type PartSaid = { readonly why: PartWhy | null; readonly opens: boolean; readonly bar: PartBar };

/** The part's own run waits on the person, whatever its status says besides. */
const waitsItself = (p: JoinSaysPart) => p.state === 'waiting';

/** The join still waits for the part, and nobody is asked about it. */
const awaited = (p: JoinSaysPart) => !p.needsYou && p.standing !== 'succeeded' && p.standing !== 'released';

const partSaysSpec = spec<(part: JoinSaysPart) => PartSaid>({
  ensures: {
    saysWhyExactlyWhenItNeedsYou: {
      description: 'A part says why it needs the person exactly when the api says it does',
      condition: ({ input: [part], output }) => (output.why !== null) === part.needsYou,
    },
    missingIsSaidMissing: {
      description: 'A part that needs the person is said to be missing exactly when the store has no run of it',
      condition: ({ input: [part], output }) => !part.needsYou || (output.why === 'missing') === (part.standing === 'missing'),
    },
    failedOnlyWhereItsRunAsksNothing: {
      description: 'A part that needs the person is said to have failed exactly when it failed and its own run waits on nobody',
      condition: ({ input: [part], output }) =>
        !part.needsYou || (output.why === 'failed') === (part.standing === 'failed' && !waitsItself(part)),
    },
    calledOffOnlyWhereItsRunAsksNothing: {
      description: 'A part that needs the person is said to be called off exactly when it was and its own run waits on nobody',
      condition: ({ input: [part], output }) =>
        !part.needsYou || (output.why === 'cancelled') === (part.standing === 'cancelled' && !waitsItself(part)),
    },
    opensUnlessMissing: {
      description: "A part's run opens exactly where the store has it",
      condition: ({ input: [part], output }) => output.opens === (part.standing !== 'missing'),
    },
    yoursExactlyWhenItNeedsYou: {
      description: "A part's bar is drawn yours exactly when the part needs the person",
      condition: ({ input: [part], output }) => (output.bar === 'yours') === part.needsYou,
    },
    doneExactlyWhenItSucceeded: {
      description: "A part's bar is drawn done exactly when its run succeeded",
      condition: ({ input: [part], output }) => (output.bar === 'done') === (!part.needsYou && part.standing === 'succeeded'),
    },
    restExactlyWhenReleased: {
      description: "A part's bar is drawn at rest exactly when a person released it, even while its run goes on",
      condition: ({ input: [part], output }) => (output.bar === 'rest') === (!part.needsYou && part.standing === 'released'),
    },
    aliveExactlyWhileItRuns: {
      description: "A part's bar is drawn at work exactly while the join still waits for it and something of its run runs on this machine",
      condition: ({ input: [part], output }) => (output.bar === 'alive') === (awaited(part) && part.on === 'work'),
    },
    halfExactlyWhileItWaitsOnACondition: {
      description: "A part's bar is drawn half filled exactly while the join still waits for it and its run only waits on a condition",
      condition: ({ input: [part], output }) => (output.bar === 'half') === (awaited(part) && part.on === 'condition'),
    },
  },
});

/** `partSays`' type, which src/lib/joinSays.ts takes: what the board says of one part at a join. */
export type PartSaysOf = Implementation<typeof partSaysSpec>;
