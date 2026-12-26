/**
 * Which button a waiting card holds beside `Open the run` (apps/web, src/lib/waitAction.ts): `waitActionOf`, from the run's wait on a
 * person (`waitOf`, src/lib/runWords.ts). A run that waits at an approval's gate holds Approve, and one whose step signed off blocked on a
 * person's answer holds Answer; one whose step stops for anything else (a check failed or not finished, a refused call, its budget, its
 * rounds, no sign-off, a failed session) holds Fix it where the api offers a fix of it that can be acted on now (`Blocker`). Each names its
 * step to a screen reader and on hover, and opens that step's part in a modal that holds the gate, the answer or the fixes, where they are
 * pressed: the card presses none itself. A wait of the run's own (a hold, an `after`), a stop with no fix, and a run that waits on nobody
 * keep `Open the run` alone, and their words.
 */
import { type Implementation, spec } from '@emyann/tsverify';
import type { WaitKind } from '../src/lib/runWords.ts';

/**
 * A run's wait on a person as the card reads it: its kind, the step that waits (null for a wait of the run's own), and whether
 * the api offers a fix of what stops that step that can be acted on now (false for an approval, an answer and a wait of no step).
 */
export type CardWait = { kind: WaitKind; step: string | null; fixes: boolean };

/** What a waiting card's button does: approve a step at its gate, answer it, or open the fixes of what stops it. */
export type WaitVerb = 'approve' | 'answer' | 'fix';

/** A waiting card's button: what it does, and the step it does it to. */
export type WaitAction = { verb: WaitVerb; step: string };

/** Whether a wait is a stop: neither an approval nor an answer, which have presses of their own. */
const aStop = (wait: CardWait) => wait.kind !== 'approve' && wait.kind !== 'answer';

const waitActionSpec = spec<(wait: CardWait | null) => WaitAction | null>({
  ensures: {
    approvesTheGatedStep: {
      description: "A run that waits at an approval's gate holds Approve, naming the gated step",
      condition: ({ input: [wait], output }) =>
        !(wait !== null && wait.kind === 'approve' && wait.step !== null) ||
        (output !== null && output.verb === 'approve' && output.step === wait.step),
    },
    answersTheBlockedStep: {
      description: "A run whose step waits on a person's answer holds Answer, naming that step",
      condition: ({ input: [wait], output }) =>
        !(wait !== null && wait.kind === 'answer' && wait.step !== null) ||
        (output !== null && output.verb === 'answer' && output.step === wait.step),
    },
    aStopWithAFixHoldsFixIt: {
      description: 'A run whose step stops on a person holds Fix it wherever the api offers a fix of it, naming that step',
      condition: ({ input: [wait], output }) =>
        !(wait !== null && aStop(wait) && wait.step !== null && wait.fixes) ||
        (output !== null && output.verb === 'fix' && output.step === wait.step),
    },
    noButtonForAStopWithNoFix: {
      description: 'A stop with no fix to act on holds no button: its card keeps Open the run alone',
      condition: ({ input: [wait], output }) => !(wait !== null && aStop(wait) && !wait.fixes) || output === null,
    },
    noButtonWhereItWaitsOnNobody: {
      description: 'A run that waits on nobody holds no button: its card keeps Open the run alone',
      condition: ({ input: [wait], output }) => wait !== null || output === null,
    },
    noButtonForAWaitOfNoStep: {
      description: 'A wait that names no step holds no button: there is no step to act on',
      condition: ({ input: [wait], output }) => !(wait !== null && wait.step === null) || output === null,
    },
  },
});
export type WaitActionOf = Implementation<typeof waitActionSpec>;
