/**
 * Whether the run goes on without a step that stopped (agent-orchestrator, src/left-out/left-out.ts, `leftOut`): what makes the step read
 * `left out` in place of its own ending. A step after it says so on itself (`triggerRule: all_done_min_one_success`), so the choice is the
 * follower's and never the stopped step's. Worked out on every pass, after the tries and rounds due are laid over the words (such a step
 * reads `running`, and is not left out), and settled once a follower was filed without it, which that follower's record says (`without`).
 *
 * - A step is left out only on a stop nothing but a person would take up: it failed, was stopped or lost, was refused, ended unsigned or
 *   blocked, or is at its budget or out of rounds. Never one that waits at its gate, nor a join that asks about a part.
 * - Every step after it goes on without it: one that does not makes the run stop on it, as a run without the key does.
 * - A follower not filed yet goes on only while it has, or may still have, work to run on: with every parent over and none done, nothing is
 *   left out, and the run stops as it would without the key.
 */
import { type Implementation, spec } from '@emyann/tsverify';
import type { StepStatus } from '../src/record/record.ts';

/**
 * Where a follower stands to the step: not filed (`no`), filed with its record naming the step among those it runs without (`without`), or
 * filed on the step's work (`on`).
 */
export type FollowerFiled = 'no' | 'without' | 'on';

/** A step that waits on the one asked about. */
export type Follower = {
  /** Whether it says it runs on what finished (`triggerRule: all_done_min_one_success`). */
  readonly runsOnFinished: boolean;
  readonly filed: FollowerFiled;
  /** The words of every step it waits on, the one asked about among them, as this pass reads them before any reads `left out`. */
  readonly parents: readonly StepStatus[];
};

/** Whether `s` is one of `words`: over plain strings, so a law may name a word the status does not carry yet. */
const is = (s: string, words: readonly string[]) => words.includes(s);

/** The stops the run may go on without: each is over, and only a person would take it up again. */
const PASSABLE: readonly string[] = [
  'blocked',
  'unsigned',
  'exhausted',
  'over budget',
  'budget exhausted',
  'denied',
  'failed (check)',
  'failed',
  'stopped',
  'lost',
];

/** A parent that gives a follower nothing to run on, and never will by itself. */
const givesNothing = (s: StepStatus) => is(s, PASSABLE) || is(s, ['skipped', 'left out']);

/** Whether a follower goes on without the step: filed so, or not filed and with a parent that is done or not over. */
const goesOn = (f: Follower) => f.runsOnFinished && (f.filed === 'without' || (f.filed === 'no' && !f.parents.every(givesNothing)));

const leftOutSpec = spec<(status: StepStatus, followers: readonly Follower[]) => boolean>({
  ensures: {
    onlyAStopNobodyIsAtWorkOn: {
      description: 'Only a step that stopped, and that nothing but a person would take up, is left out',
      condition: ({ input: [status], output }) => !output || is(status, PASSABLE),
    },
    neverAGate: {
      description: 'A step that waits at its gate, or a join that asks about a part, is never left out',
      condition: ({ input: [status], output }) => !is(status, ['awaiting approval', 'part stopped']) || !output,
    },
    neverWithoutTheKey: {
      description: 'A step with a follower that does not say it runs on what finished is never left out: the run stops on it',
      condition: ({ input: [, followers], output }) => followers.every((f) => f.runsOnFinished) || !output,
    },
    exactlyWhenEveryFollowerGoesOn: {
      description: 'A stopped step is left out exactly when something waits on it and every step that does goes on without it',
      condition: ({ input: [status, followers], output }) =>
        !is(status, PASSABLE) || output === (followers.length > 0 && followers.every(goesOn)),
    },
  },
});

/** The function's type, which the code takes: it then imports nothing of tsverify. */
export type LeftOut = Implementation<typeof leftOutSpec>;
