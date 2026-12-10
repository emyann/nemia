/**
 * What unblocks a step's check that did not pass (agent-orchestrator, src/check/check-unblock.ts, `checkUnblock`): `recheck`, the
 * machine failed it, so the check is run again and nothing else; `retry`, the change failed it, so the step is tried again, told what
 * the check said; `person`, no step can mend it, so a person does what the check says first, then rechecks. Null for a check that has
 * nothing to unblock: not filed, still running, passed, or one the engine has no record of.
 *
 * It is the one judgement of who unblocks a failed check: the object serves it on each `StepCheck` (`unblock`, resource/checks.verb.ts),
 * and `retries:` honours it (`ownRetry`, retry/retry.ts): a `person` files no try and the step waits on a person, as a `FailStep` exit
 * does; a `recheck` of a check that finished runs the check again while `retries:` has tries left, as a machine's memory kill does.
 *
 * Read against Kubernetes' Job podFailurePolicy: `person` is its `FailJob` (`FailStep` here), `retry` its `Count`, and `recheck` the
 * handling of a disruption the node caused, which is no verdict on the work. A condition's writer says the same word with a False
 * (`nemia condition --unblock`), since only it knows whose its False is.
 *
 * `CheckUnblock` is objects' `CHECK_UNBLOCKS` word.
 */
import { type Implementation, spec } from '@emyann/tsverify';
import type { CheckUnblock } from 'objects';

/** How a check went, as objects' `CHECK_RESULTS` says it; null for a check not filed. */
export type CheckOutcome = 'passed' | 'failed' | 'unfinished' | 'running' | 'unknown' | null;

/**
 * What a check's unblocking is read from: how it went; whose memory ran out where the kernel's OOM killer ended a process of it (the
 * machine's, or its own limit's), null where it killed none; what the step's `checkFailurePolicy:` says of its exit (`FailStep` or
 * `Count`, `Count` where it names none); and the word its condition's writer gave with a False, null for a check that runs a command, or a
 * writer that gave none.
 */
export type CheckFailure = {
  readonly result: CheckOutcome;
  readonly killedBy: 'machine' | 'limit' | null;
  readonly action: 'FailStep' | 'Count';
  readonly written: CheckUnblock | null;
};

/** Whether the check has a verdict a person or the run acts on: it failed, or it did not finish. */
const notPassed = (c: CheckFailure) => c.result === 'failed' || c.result === 'unfinished';

const checkUnblockSpec = spec<(check: CheckFailure) => CheckUnblock | null>({
  ensures: {
    nothingToUnblockSaysNothing: {
      description: 'A check not filed, still running, passed, or unknown to the engine has nothing to unblock',
      condition: ({ input: [c], output }) => (notPassed(c) ? true : output === null),
    },
    aFailedCheckIsUnblocked: {
      description: 'A check that failed or did not finish always says what unblocks it',
      condition: ({ input: [c], output }) => (notPassed(c) ? output !== null : true),
    },
    theMachinesKillIsRechecked: {
      description: "A check the machine's OOM killer ended a process of is run again: the kill is no verdict on the work",
      condition: ({ input: [c], output }) => (notPassed(c) && c.killedBy === 'machine' ? output === 'recheck' : true),
    },
    anUnfinishedCheckIsRechecked: {
      description: 'A check that did not finish judged nothing, so it is run again',
      condition: ({ input: [c], output }) => (c.result === 'unfinished' ? output === 'recheck' : true),
    },
    theWriterSaysWhoseItsFalseIs: {
      description: "A failed condition's writer who said who unblocks it is taken at its word, the machine's kill aside",
      condition: ({ input: [c], output }) =>
        c.result === 'failed' && c.killedBy !== 'machine' && c.written !== null ? output === c.written : true,
    },
    thePolicysPersonsExitIsAPersons: {
      description: "A refusal the step's checkFailurePolicy: hands a person is a person's to mend, where no writer said otherwise",
      condition: ({ input: [c], output }) =>
        c.result === 'failed' && c.killedBy !== 'machine' && c.written === null && c.action === 'FailStep' ? output === 'person' : true,
    },
    anyOtherRefusalIsTheChanges: {
      description: "Any other refusal is the change's: the step is tried again, told what its check said",
      condition: ({ input: [c], output }) =>
        c.result === 'failed' && c.killedBy !== 'machine' && c.written === null && c.action === 'Count' ? output === 'retry' : true,
    },
  },
});
/** The function's type, which the code takes: it then imports nothing of tsverify. */
export type CheckUnblockOf = Implementation<typeof checkUnblockSpec>;
