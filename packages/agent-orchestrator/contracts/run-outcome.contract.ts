/**
 * How a finished run ended (agent-orchestrator, src/run-state/run-state.ts, `outcomeOf`): the word the board's Finished table and a
 * RunList's `?fieldSelector=status.outcome…` read. It is asked only of a run the list holds finished (`kindOf`,
 * waits-on-you.contract.ts): nothing of it moves and nothing of it is asked of a person.
 *
 * A run whose status still says it was going — at its gates, waiting on a person, or running — reaches the finished runs when a prune
 * took its worktrees: a pruned run asks nothing of anyone (`honoursAsks`), and no approval, try or round can be filed into it again
 * (`prunedRefusal`). Such a run broke nothing, so it never reads `failed`: it reads `pruned`. A pruned run that succeeded, failed or was
 * called off keeps the word of how it ended, which the prune did not change.
 */
import { type Implementation, spec } from '@emyann/tsverify';
import type { RunOutcome } from 'objects';

/**
 * What the outcome reads of a finished run: when it was called off, what it leaves a person to decide, its status as `assess` says it,
 * and its prune mark, null for a run never pruned.
 */
export type OutcomeFacts = {
  readonly cancelledAt: string | null;
  readonly toDecide: { readonly kind: string } | null;
  readonly status: string;
  readonly pruned: { readonly said: string } | null;
};

/** A person called the run off. */
const calledOff = (run: OutcomeFacts) => Boolean(run.cancelledAt);

/** Its work is done and its result branches wait on a person's decision. */
const resultWaits = (run: OutcomeFacts) => run.toDecide?.kind === 'result';

/** Its status says it was still going: running, at its gates, or waiting on a person (`runEndingOf`'s `going`). */
const going = (run: OutcomeFacts) => run.status === 'running' || run.status === 'awaiting approval' || run.status === 'waiting';

/** A prune took it while it was still going, and nobody called it off: nothing more of it can run. */
const prunedShort = (run: OutcomeFacts) => run.pruned !== null && going(run) && !calledOff(run);

/**
 * Whether `output` is the word `word`: read through a string so a law can name `pruned` while `RUN_OUTCOMES` in objects does not hold it
 * yet. Once it does, implement may compare `output === 'pruned'` directly, which changes no law.
 */
const says = (output: string, word: string) => output === word;

const outcomeSpec = spec<(run: OutcomeFacts) => RunOutcome>({
  ensures: {
    cancelledExactlyWhenCalledOff: {
      description: 'A finished run reads cancelled exactly when a person called it off, whatever else it says',
      condition: ({ input: [run], output }) => (output === 'cancelled') === calledOff(run),
    },
    undecidedExactlyWhenItsResultWaits: {
      description: 'A finished run nobody called off reads undecided exactly when its result waits on a person',
      condition: ({ input: [run], output }) => calledOff(run) || (output === 'undecided') === resultWaits(run),
    },
    prunedExactlyWhenAPruneStoppedItShort: {
      description:
        'A finished run whose result waits on nobody reads pruned exactly when a prune took it while it was still going and nobody called it off',
      condition: ({ input: [run], output }) => resultWaits(run) || says(output, 'pruned') === prunedShort(run),
    },
    aRunPrunedShortNeverReadsFailed: {
      description: 'A run a prune took while it was at its gates, waiting on a person or running never reads failed: no step of it broke',
      condition: ({ input: [run], output }) => !prunedShort(run) || output !== 'failed',
    },
    succeededExactlyWhenItsStatusSaysSo: {
      description: 'A finished run nobody called off, whose result waits on nobody, reads succeeded exactly when its status is succeeded',
      condition: ({ input: [run], output }) =>
        calledOff(run) || resultWaits(run) || (output === 'succeeded') === (run.status === 'succeeded'),
    },
    failedWhenAStepBroke: {
      description: 'A finished run nobody called off, whose result waits on nobody, reads failed when a step of it broke',
      condition: ({ input: [run], output }) => calledOff(run) || resultWaits(run) || run.status !== 'failed' || output === 'failed',
    },
    failedOnlyWhenItNeitherSucceededNorWasStoppedShort: {
      description:
        'A finished run reads failed only when nobody called it off, its result waits on nobody, it did not succeed, and no prune stopped it short',
      condition: ({ input: [run], output }) =>
        output !== 'failed' || (!calledOff(run) && !resultWaits(run) && run.status !== 'succeeded' && !prunedShort(run)),
    },
  },
});

/** The function's type, which the code takes: it then imports nothing of tsverify. */
export type OutcomeOf = Implementation<typeof outcomeSpec>;
