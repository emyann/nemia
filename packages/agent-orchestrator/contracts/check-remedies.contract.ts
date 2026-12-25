/**
 * The ways out Nemia gives a check that did not pass, where its writer gave none (agent-orchestrator, src/check/check-remedies.ts,
 * `checkRemedies`), the recommended one first. A check that runs a command has no writer, so these are all it has.
 *
 * It reads the facts `checkUnblock` reads (`CheckFailure`), never the word that one answers, and whether the step has a session to try
 * again: a wait node has none, and only its check can run again. `retry` tries the step again, told what the check said; `recheck` runs the
 * check again; `recheck-mended` is the same command, named for a person who mends something first.
 */
import { type Implementation, spec } from '@emyann/tsverify';
import type { CheckFailure } from './check-unblock.contract.ts';

/** One way out of a failed check, which src/check/check-remedies.ts writes as a remedy. */
export type CheckWayOut = 'recheck' | 'recheck-mended' | 'retry';

/** Whether the check has something to get out of: it failed, or it did not finish. */
const notPassed = (c: CheckFailure) => c.result === 'failed' || c.result === 'unfinished';
/** Whether the check judged nothing, or its writer says it is only to be run again. */
const runAgain = (c: CheckFailure) =>
  c.result === 'unfinished' || c.killedBy === 'machine' || c.written === 'recheck';
/** Whether a person mends it: its writer says so, or the step's `checkFailurePolicy:` does where no writer spoke. */
const persons = (c: CheckFailure) => !runAgain(c) && (c.written === 'person' || (c.written === null && c.action === 'FailStep'));

const checkRemediesSpec = spec<(check: CheckFailure, session: boolean) => readonly CheckWayOut[]>({
  ensures: {
    nothingToGetOutOf: {
      description: 'A check not filed, still running, passed, or unknown to the engine is given no way out',
      condition: ({ input: [c], output }) => (notPassed(c) ? true : output.length === 0),
    },
    aLostCheckIsRunAgain: {
      description: "A check that judged nothing, by the machine's kill or its writer's word, is first run again",
      condition: ({ input: [c], output }) => (notPassed(c) && runAgain(c) ? output.at(0) === 'recheck' : true),
    },
    aPersonMendsFirst: {
      description: "A refusal that is a person's to mend is first rechecked once they mended it",
      condition: ({ input: [c], output }) => (notPassed(c) && persons(c) ? output.at(0) === 'recheck-mended' : true),
    },
    theWorkIsTriedAgain: {
      description: "Any other refusal is the work's: the step is first tried again, its check run again beside it",
      condition: ({ input: [c, session], output }) =>
        notPassed(c) && !runAgain(c) && !persons(c) && session ? output.at(0) === 'retry' && output.at(1) === 'recheck' : true,
    },
    aWaitIsOnlyRechecked: {
      description: 'A step with no session is never tried again: its check runs again once what it refused is mended',
      condition: ({ input: [c, session], output }) =>
        notPassed(c) && !session ? output.length === 1 && (runAgain(c) || output.at(0) === 'recheck-mended') : true,
    },
    aSessionHasBothWays: {
      description: 'A step with a session is offered two ways, the second another try where the first is its check',
      condition: ({ input: [c, session], output }) =>
        notPassed(c) && session ? output.length === 2 && (output.at(0) === 'retry' || output.at(1) === 'retry') : true,
    },
  },
});

/** `checkRemedies`' type, which src/check/check-remedies.ts takes. */
export type CheckRemediesOf = Implementation<typeof checkRemediesSpec>;
