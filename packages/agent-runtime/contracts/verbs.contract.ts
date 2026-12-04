/**
 * A person's verb on a task, asked of the lifecycle (agent-runtime, src/core/verbs.ts, `verbMove`): from the state the task stands in,
 * the state the next pass reads once the verb is journalled, or the verb's refusal in that state. Written as laws over (verb, state,
 * result) in the domain's words — a stop is taken until the task settles or is asked to stop, an answer and a close only while it
 * waits on a person — rather than as a second copy of `VERBS`. Read in place.
 */
import { type Implementation, spec } from '@emyann/tsverify';
import type { LifecycleState, VerbName } from '../src/core/lifecycle.ts';

/**
 * What a verb asked in a state leads to: the state the next pass reads once it is journalled, or its refusal, which names the verb and
 * the state it was asked in.
 */
export type VerbMoved = { to: LifecycleState } | { refused: { verb: VerbName; state: LifecycleState } };

/** Whether the lifecycle took the verb. */
const taken = (moved: VerbMoved) => 'to' in moved;

/** Whether a state is a settled one: the task has ended, and takes no word. */
const settled = (state: LifecycleState) => state === 'completed' || state === 'failed' || state === 'canceled';

/** Whether a task in this state waits on a person's word: held open, its turn ended, nothing asked of it since. */
const waitsOnAPerson = (state: LifecycleState) => state === 'input-required';

const verbSpec = spec<(verb: VerbName, from: LifecycleState) => VerbMoved>({
  ensures: {
    stopTakenUntilSettledOrAsked: {
      description: 'A stop is taken in every state but a settled one and stopping, where it was asked already',
      condition: ({ input: [verb, from], output }) => verb !== 'requestStop' || taken(output) === !(settled(from) || from === 'stopping'),
    },
    stopLeadsToStopping: {
      description: 'A stop taken makes the next pass read stopping',
      condition: ({ input: [verb], output }) => verb !== 'requestStop' || !('to' in output) || output.to === 'stopping',
    },
    answerTakenOnlyWhileWaiting: {
      description: 'An answer is taken exactly while the task waits on a person',
      condition: ({ input: [verb, from], output }) => verb !== 'answer' || taken(output) === waitsOnAPerson(from),
    },
    answerLeadsToSubmitted: {
      description: "An answer taken makes the next pass read submitted: the next turn's, not started",
      condition: ({ input: [verb], output }) => verb !== 'answer' || !('to' in output) || output.to === 'submitted',
    },
    closeTakenOnlyWhileWaiting: {
      description: 'A close is taken exactly while the task waits on a person',
      condition: ({ input: [verb, from], output }) => verb !== 'close' || taken(output) === waitsOnAPerson(from),
    },
    closeLeadsToEnding: {
      description: 'A close taken makes the next pass read ending, which settles the task',
      condition: ({ input: [verb], output }) => verb !== 'close' || !('to' in output) || output.to === 'ending',
    },
    refusalNamesVerbAndState: {
      description: 'A refusal names the verb asked and the state it was asked in',
      condition: ({ input: [verb, from], output }) =>
        !('refused' in output) || (output.refused.verb === verb && output.refused.state === from),
    },
  },
});
/** The function's type, which the code takes: it then imports nothing of tsverify. */
export type VerbMove = Implementation<typeof verbSpec>;
