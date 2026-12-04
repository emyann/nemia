/**
 * A check's verdict, read off how its task settled and its last attempt's exit (agent-orchestrator, src/check/check.ts,
 * `checkVerdictOf`), and the same verdict in the words `nemia stats` and the meter's `check` facts count it by (`checkEnding`): the one
 * table every reader of a check's end reads, so `nemia get runs`, `nemia get checks`, `nemia stats` and the meter say one thing of one
 * check.
 *
 * The runtime records how a task settled and the exit code of its last attempt, and judges nothing of either (`docs/architecture.md`,
 * *Who owns what*). A check refused the work when it ran to its end and exited with a code: its task settled `failed`, and its last
 * attempt gave a code that no deadline or operator cut (`attemptVerdict`). A task settled `stopped` was stopped by a person: whatever code
 * its process gave before the stop took hold, it is no verdict on the work, as the tick already reads it (`refusedCheck`,
 * src/record/record.ts), where `retries:` spends no try on it and `nemia decide` offers `nemia retry --recheck`.
 */
import { type Implementation, spec } from '@emyann/tsverify';
import type { CheckResult } from 'objects';
import type { TaskPhase } from '../src/record/record.ts';

/** A check's verdict off its last attempt: the exit code it gave, or `unfinished` where it gave none the run reads (`attemptVerdict`). */
export type Verdict = number | 'unfinished';

/**
 * A check's verdict as codes: its `result` (objects' `CHECK_RESULTS`), and the exit code beside it — `0` once it passed, the code it
 * refused the work with, and null where it has none (unfinished, running, unknown).
 */
export type CheckVerdict = { result: CheckResult; exit: number | null };

/** How a check's task ended, in `nemia stats`' and the meter's words: it passed, it refused the work, or it gave no verdict on it. */
export type CheckEnding = 'passed' | 'refused' | 'unfinished';

/** What a caller hands either table: an exit code the runtime recorded, a whole number from 0, or no verdict. */
const readable = (verdict: Verdict) => verdict === 'unfinished' || (Number.isInteger(verdict) && verdict >= 0);

/** Whether the check refused the work: it ran to its end, its task settled `failed`, and its last attempt gave a code the run reads. */
const refused = (phase: TaskPhase, verdict: Verdict) => phase === 'failed' && verdict !== 'unfinished';

/** Whether the task has not settled yet: filed and waiting for a slot, or at work. */
const unsettled = (phase: TaskPhase) => phase === 'pending' || phase === 'running';

const checkVerdictSpec = spec<(phase: TaskPhase, verdict: Verdict) => CheckVerdict>({
  requires: ({ input: [, verdict] }) => readable(verdict),
  ensures: {
    unknownExactlyWithNoRecord: {
      description: 'A check reads unknown exactly when the engine holds no record of its task',
      condition: ({ input: [phase], output }) => (output.result === 'unknown') === (phase === 'unknown'),
    },
    runningExactlyUntilSettled: {
      description: 'A check reads running exactly while its task has not settled',
      condition: ({ input: [phase], output }) => (output.result === 'running') === unsettled(phase),
    },
    passedExactlyWhenSucceeded: {
      description: 'A check passed exactly when its task settled succeeded, and its exit then reads 0',
      condition: ({ input: [phase], output }) =>
        (output.result === 'passed') === (phase === 'succeeded') && (output.result !== 'passed' || output.exit === 0),
    },
    failedExactlyWhenItRefused: {
      description: 'A check reads failed exactly when it refused the work: its task settled failed, with an exit code the run reads',
      condition: ({ input: [phase, verdict], output }) => (output.result === 'failed') === refused(phase, verdict),
    },
    refusedWithItsCode: {
      description: 'A check that refused the work carries the exit code it refused it with',
      condition: ({ input: [, verdict], output }) => output.result !== 'failed' || output.exit === verdict,
    },
    stoppedIsNoVerdict: {
      description: 'A check whose task a person stopped gave no verdict on the work, whatever code its process exited with',
      condition: ({ input: [phase], output }) => phase !== 'stopped' || (output.result === 'unfinished' && output.exit === null),
    },
    noExitWithoutAVerdict: {
      description: 'A check that neither passed nor refused the work carries no exit code',
      condition: ({ output }) => output.result === 'passed' || output.result === 'failed' || output.exit === null,
    },
  },
});
/** The function's type, which the code takes: it then imports nothing of tsverify. */
export type CheckVerdictOf = Implementation<typeof checkVerdictSpec>;

const checkEndingSpec = spec<(phase: TaskPhase, verdict: Verdict) => CheckEnding>({
  requires: ({ input: [, verdict] }) => readable(verdict),
  ensures: {
    passedExactlyWhenSucceeded: {
      description: 'The stats and the meter count a check passed exactly when its task settled succeeded, as the listing reads it',
      condition: ({ input: [phase], output }) => (output === 'passed') === (phase === 'succeeded'),
    },
    refusedExactlyWhenItRefused: {
      description:
        'The stats and the meter count a check refused exactly when it refused the work, as the listing reads it failed: its task settled failed, with an exit code the run reads',
      condition: ({ input: [phase, verdict], output }) => (output === 'refused') === refused(phase, verdict),
    },
  },
});
/** The function's type, which the code takes: it then imports nothing of tsverify. */
export type CheckEndingOf = Implementation<typeof checkEndingSpec>;
