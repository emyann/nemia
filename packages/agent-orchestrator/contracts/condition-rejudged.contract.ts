/**
 * Whether a check that waits on a condition is judged again because its condition was rewritten after its verdict was recorded
 * (agent-orchestrator, src/condition/condition.ts, `conditionRejudged`). A check on a condition records its verdict once, as a task
 * that ends; the condition may be written again after that, by its program or by a person: a `False` that spoke of work which has
 * moved since is set back to `Unknown`, a `True` is taken back. The verdict on the record is then no longer what the condition says,
 * and the pass moves the step to a new try, where the check waits on its condition afresh. It is asked on every pass of what is
 * written and what is recorded, never of a change seen, so a restarted daemon answers it alike, and the new try answers it no.
 *
 * What the new try is called, and which checks it keeps, are the code's.
 */
import { type Implementation, spec } from '@emyann/tsverify';
import type { CheckStanding } from './checks-due.contract.ts';
import type { WrittenStatus } from './condition-standing.contract.ts';

/** One check of a step that waits on a condition, as the pass reads it on the step's current try. */
export type RejudgedRead = {
  /** Every check of the step passed on this try: the step is over, and what waits on it may have started. */
  readonly over: boolean;
  /** Where the check stands off the verdict recorded for it: its task. */
  readonly recorded: CheckStanding;
  /** The verdict was recorded on this try, and not kept from an earlier one by a recheck of another check. */
  readonly own: boolean;
  /** What the condition is written now for this try; null where nothing is. */
  readonly written: WrittenStatus | null;
};

/** The recorded verdict still says what the condition says. */
const agrees = (r: RejudgedRead) =>
  (r.recorded === 'passed' && r.written === 'True') || (r.recorded === 'refused' && r.written === 'False');

/** A verdict was recorded: the check passed or refused. */
const recorded = (r: RejudgedRead) => r.recorded === 'passed' || r.recorded === 'refused';

/** The condition says otherwise than the verdict: any other word against one of this try, only a `False` against one kept. */
const rewritten = (r: RejudgedRead) => r.written !== null && !agrees(r) && (r.own || r.written === 'False');

const conditionRejudgedSpec = spec<(read: RejudgedRead) => boolean>({
  ensures: {
    neverOnceTheStepIsOver: {
      description: 'A step whose every check passed is never judged again: what waits on it may have started',
      condition: ({ input: [r], output }) => !r.over || !output,
    },
    neverWhereNothingIsWrittenForThisTry: {
      description: 'A verdict whose condition nobody wrote for this try stands: one kept from an earlier try is not taken back by silence',
      condition: ({ input: [r], output }) => r.written !== null || !output,
    },
    aKeptPassIsTakenBackByARefusalAlone: {
      description:
        'A verdict kept from an earlier try is judged again only by a False: its program writes the condition Unknown, then True, for the new try as it reads it afresh, and that takes nothing back',
      condition: ({ input: [r], output }) => r.own || r.written === 'False' || !output,
    },
    judgedAgainExactlyWhenTheConditionWasRewritten: {
      description:
        'A check is judged again exactly when, on a step not over, it recorded a verdict and its condition, written for this try, says otherwise: any other word against a verdict of this try, a False against one kept',
      condition: ({ input: [r], output }) => output === (!r.over && recorded(r) && rewritten(r)),
    },
  },
});
export type ConditionRejudged = Implementation<typeof conditionRejudgedSpec>;
