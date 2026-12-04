/** What a person is told when the lifecycle does not take their verb: one row for each state, read by `stop-refusal.ts` and `filing.ts`. */
import type { State } from '../domain.ts';
import type { LifecycleState, VerbName } from '../lifecycle.ts';

/** The person's word for each verb, as the refusal says it. */
const WORD: Record<VerbName, string> = { requestStop: 'stop', answer: 'answer', close: 'close' };

const CONTINUE = 'File a task that continues its session (`resumeFrom`) to go on.';
const ASK_AGAIN = 'Ask again once `ae ls` says `input-required`';

/** The words of a refusal for a task in a settled state: nothing is left to ask of it. */
const settledWords = (taskId: string, state: State, verb: VerbName) =>
  verb === 'requestStop'
    ? `\`${taskId}\` has settled (${state.settled}): there is nothing left to stop. ${CONTINUE}`
    : `\`${taskId}\` has settled (${state.settled}): it waits for nothing. ${CONTINUE}`;

/** The words of a refusal for a task whose attempt has not ended: it runs. */
const runningWords = (taskId: string, state: State, verb: VerbName) => {
  const n = state.attempts.at(-1)?.n;
  const advice = verb === 'answer' ? ' `say` tells a running session something;' : ' `stop` ends it now;';
  return `\`${taskId}\`'s attempt ${n} is running.${advice} ask again once \`ae ls\` says \`input-required\`.`;
};

/**
 * Why a verb is refused in each state the lifecycle reads: what the task is doing, and what to do instead. A state whose row no
 * shipped verb reaches (`input-required`, where all three are taken) still has its words, so a verb added to `VERBS` gets some.
 */
export const REFUSED_IN: Record<LifecycleState, (taskId: string, state: State, verb: VerbName) => string> = {
  submitted: (taskId, state) =>
    state.attempts.length === 0
      ? `\`${taskId}\` has not started an attempt yet. ${ASK_AGAIN}.`
      : `\`${taskId}\` has been answered already, and its next turn starts on the next pass. ${ASK_AGAIN}.`,
  starting: runningWords,
  working: runningWords,
  'input-required': (taskId, _state, verb) =>
    `\`${taskId}\` waits on a person's answer, so ${WORD[verb]} is not what it needs: \`answer\` it to go on, or \`close\` it.`,
  stopping: (taskId) =>
    `\`${taskId}\` has been asked to stop already: the next pass stops what runs and settles it. \`ae ls\` says when it has.`,
  ending: (taskId, state) => {
    if (state.closed) return `\`${taskId}\` has been closed: the next pass settles it. ${CONTINUE}`;
    const last = state.attempts.at(-1);
    return `\`${taskId}\`'s attempt ${last?.n} ended \`${last?.ended}\`, and the task is between attempts, not waiting for an answer. ${ASK_AGAIN}, or \`stop\` it.`;
  },
  completed: settledWords,
  failed: settledWords,
  canceled: settledWords,
};
