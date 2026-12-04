/**
 * What a step's word means to what reads it: one table over a step's status (`STEP_MEANS`), which every reader asking what a step
 * stands for takes in place of a list of words of its own (contracts/step-meaning.contract.ts). A step's word is worked out afresh on
 * every pass (`ownStatus`, `standing`, status/status.ts) and never written, so this draws no move: it says what each word means. Typed
 * over objects' `StepStatusWord`, so a word added there with no line here fails the typecheck. Pure.
 */
import type { StepMeaning, StepMeaningOf } from '../../contracts/step-meaning.contract.ts';
import type { StepStatus } from '../record/record.ts';

/** What each word of a step means: its columns are the questions a reader asks, and each is stated by a law of the contract. */
const STEP_MEANS: Readonly<Record<StepStatus, StepMeaning>> = {
  pending: { follows: 'waits', breaksRun: false, tried: null, atWork: 'unfiled', atGate: false, outOfRounds: false, budget: null, asks: false, closeoutRefused: false, deniedACall: false, checkFailed: false, checkPassed: false, onItsWord: false, cardFiled: false, sessionFailed: false, taskLost: false },
  running: { follows: 'waits', breaksRun: false, tried: null, atWork: 'session', atGate: false, outOfRounds: false, budget: null, asks: false, closeoutRefused: false, deniedACall: false, checkFailed: false, checkPassed: false, onItsWord: false, cardFiled: false, sessionFailed: false, taskLost: false },
  checking: { follows: 'waits', breaksRun: false, tried: null, atWork: 'check', atGate: false, outOfRounds: false, budget: null, asks: false, closeoutRefused: false, deniedACall: false, checkFailed: false, checkPassed: false, onItsWord: false, cardFiled: false, sessionFailed: false, taskLost: false },
  blocked: { follows: 'stops', breaksRun: false, tried: 'question', atWork: null, atGate: false, outOfRounds: false, budget: null, asks: true, closeoutRefused: false, deniedACall: false, checkFailed: false, checkPassed: false, onItsWord: false, cardFiled: false, sessionFailed: false, taskLost: false },
  unsigned: { follows: 'stops', breaksRun: false, tried: 'session', atWork: null, atGate: false, outOfRounds: false, budget: null, asks: false, closeoutRefused: true, deniedACall: false, checkFailed: false, checkPassed: false, onItsWord: false, cardFiled: false, sessionFailed: false, taskLost: false },
  verified: { follows: 'satisfies', breaksRun: false, tried: null, atWork: null, atGate: false, outOfRounds: false, budget: null, asks: false, closeoutRefused: false, deniedACall: false, checkFailed: false, checkPassed: true, onItsWord: false, cardFiled: false, sessionFailed: false, taskLost: false },
  unverified: { follows: 'satisfies', breaksRun: false, tried: null, atWork: null, atGate: false, outOfRounds: false, budget: null, asks: false, closeoutRefused: false, deniedACall: false, checkFailed: false, checkPassed: false, onItsWord: true, cardFiled: false, sessionFailed: false, taskLost: false },
  'awaiting approval': { follows: 'stops', breaksRun: false, tried: null, atWork: null, atGate: true, outOfRounds: false, budget: null, asks: false, closeoutRefused: false, deniedACall: false, checkFailed: false, checkPassed: false, onItsWord: false, cardFiled: false, sessionFailed: false, taskLost: false },
  exhausted: { follows: 'stops', breaksRun: false, tried: null, atWork: null, atGate: false, outOfRounds: true, budget: null, asks: false, closeoutRefused: false, deniedACall: false, checkFailed: false, checkPassed: false, onItsWord: false, cardFiled: false, sessionFailed: false, taskLost: false },
  'over budget': { follows: 'stops', breaksRun: false, tried: null, atWork: null, atGate: false, outOfRounds: false, budget: 'over', asks: false, closeoutRefused: false, deniedACall: false, checkFailed: false, checkPassed: false, onItsWord: false, cardFiled: false, sessionFailed: false, taskLost: false },
  'budget exhausted': { follows: 'stops', breaksRun: false, tried: null, atWork: null, atGate: false, outOfRounds: false, budget: 'cut', asks: false, closeoutRefused: false, deniedACall: false, checkFailed: false, checkPassed: false, onItsWord: false, cardFiled: false, sessionFailed: false, taskLost: false },
  denied: { follows: 'stops', breaksRun: false, tried: 'session', atWork: null, atGate: false, outOfRounds: false, budget: null, asks: false, closeoutRefused: false, deniedACall: true, checkFailed: false, checkPassed: false, onItsWord: false, cardFiled: false, sessionFailed: false, taskLost: false },
  'failed (check)': { follows: 'stops', breaksRun: true, tried: 'check', atWork: null, atGate: false, outOfRounds: false, budget: null, asks: false, closeoutRefused: false, deniedACall: false, checkFailed: true, checkPassed: false, onItsWord: false, cardFiled: false, sessionFailed: false, taskLost: false },
  failed: { follows: 'stops', breaksRun: true, tried: 'session', atWork: null, atGate: false, outOfRounds: false, budget: null, asks: false, closeoutRefused: false, deniedACall: false, checkFailed: false, checkPassed: false, onItsWord: false, cardFiled: false, sessionFailed: true, taskLost: false },
  stopped: { follows: 'stops', breaksRun: true, tried: 'session', atWork: null, atGate: false, outOfRounds: false, budget: null, asks: false, closeoutRefused: false, deniedACall: false, checkFailed: false, checkPassed: false, onItsWord: false, cardFiled: false, sessionFailed: false, taskLost: false },
  lost: { follows: 'stops', breaksRun: true, tried: 'fresh', atWork: null, atGate: false, outOfRounds: false, budget: null, asks: false, closeoutRefused: false, deniedACall: false, checkFailed: false, checkPassed: false, onItsWord: false, cardFiled: false, sessionFailed: false, taskLost: true },
  skipped: { follows: 'passes', breaksRun: false, tried: null, atWork: null, atGate: false, outOfRounds: false, budget: null, asks: false, closeoutRefused: false, deniedACall: false, checkFailed: false, checkPassed: false, onItsWord: false, cardFiled: false, sessionFailed: false, taskLost: false },
  sent: { follows: 'satisfies', breaksRun: false, tried: null, atWork: null, atGate: false, outOfRounds: false, budget: null, asks: false, closeoutRefused: false, deniedACall: false, checkFailed: false, checkPassed: false, onItsWord: false, cardFiled: true, sessionFailed: false, taskLost: false },
};

/**
 * What a step's word means (`STEP_MEANS`).
 * @param status The step's word, as a pass worked it out.
 * @public
 */
export const stepMeaningOf: StepMeaningOf = (status) => STEP_MEANS[status];

/**
 * What a follower may be filed on: work a step did, or a card a workflow node filed (`sent`). `skipped` neither satisfies nor stops.
 * @param s The status of the step waited on.
 */
export const satisfiesAfter = (s: StepStatus) => stepMeaningOf(s).follows === 'satisfies';

/**
 * A step in one of these stops what waits on it: for good where it broke, or until a person answers — a gate approved, a question met.
 * @param s The status of the step waited on.
 */
export const stopsFollowers = (s: StepStatus) => stepMeaningOf(s).follows === 'stops';

/**
 * Whether a try is the way on from this word (`retryable`): a step over its budget waits for a person to raise the cap.
 * @param s The step's status.
 */
export const takesATry = (s: StepStatus) => stepMeaningOf(s).tried !== null;

/**
 * Whether the run is failed while a step stands so: it broke, and only a person's try sends the run on.
 * @param s The step's status.
 */
export const breaksRun = (s: StepStatus) => stepMeaningOf(s).breaksRun;
