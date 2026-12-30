/**
 * What a step's word means to what reads it (agent-orchestrator, src/step-meaning/step-meaning.ts, `stepMeaningOf`): the one table
 * over a step's status (`StepStatus`) that every reader asks in place of a list of words of its own — what a step after it does, whether
 * it breaks its run, how a try takes it on, whether it waits at a gate, out of rounds or at a budget. A step's word is worked out afresh
 * on every pass (`ownStatus`, `standing`, status/status.ts) and never written, so this says no move of it: it says what each word means.
 *
 * The readers once each kept their own chains of words (`satisfiesAfter`, `stopsFollowers`, `TRIED_FROM`, and about a hundred
 * comparisons), and a word added to the status had to be found in each. `lost` is a step whose task the engine has no record of: it
 * broke, it stops what follows, and only a fresh session takes it on, since the session to continue was the engine's.
 *
 * A join has three words of its own: `joining` while it waits for the runs its split started, one that asks a person on its own account
 * among them; `part stopped` while one of them failed, was called off or is missing, and is over; and `joined` once every one succeeded or
 * was released. The join asks a person at `part stopped` alone, and it breaks nothing: the part's own run is what a try takes on, so no
 * try of the join is the way on.
 *
 * The laws name the words through `is`, over plain strings, so they hold a word before objects' `STEP_STATUSES` carries it.
 */
import { type Implementation, spec } from '@emyann/tsverify';
import type { StepStatus } from '../src/record/record.ts';

/**
 * What a step after this one does on it: it is filed on it (`satisfies`), passes it by as a route not taken (`passes`), is stopped by it
 * until a person answers or for good (`stops`), waits while it is unfiled or at work (`waits`), or is filed on what else finished, told
 * this one gave nothing (`without`).
 */
export type StepFollows = 'satisfies' | 'passes' | 'stops' | 'waits' | 'without';

/**
 * How a try takes a step on: a new session or the one it ended in (`session`), a new session alone, since none is left to continue
 * (`fresh`), its check again beside a session (`check`), or, once its session settled, a session that answers the question it asked
 * (`question`).
 */
export type StepTried = 'session' | 'fresh' | 'check' | 'question';

/**
 * What a step not yet done is busy with: nothing filed yet (`unfiled`), its session (`session`), its check (`check`), or, for a join, the
 * runs its split started (`parts`), which are at work while nothing of its own run is.
 */
export type StepWork = 'unfiled' | 'session' | 'check' | 'parts';

/** Where a step stands to its budget: its tries cost its cap or more (`over`), or its harness cut its session at the cap (`cut`). */
export type StepBudget = 'over' | 'cut';

/** What one step word means to its readers. */
export type StepMeaning = {
  readonly follows: StepFollows;
  /** Whether a step after it that runs on what finished may go on without it: it is over, and only a person would take it up again. */
  readonly passable: boolean;
  /** Whether its run is failed while the step stands so: the step broke, and only a person's try sends the run on. */
  readonly breaksRun: boolean;
  /** How a try takes it on, or null where no try is the way on. */
  readonly tried: StepTried | null;
  /** What it is busy with, or null where it is not at work. */
  readonly atWork: StepWork | null;
  /** Whether it waits at its gate for a person's approval. */
  readonly atGate: boolean;
  /** Whether its loop asked for a round past the rounds it allows, which only a person's word gives. */
  readonly outOfRounds: boolean;
  /** Where it stands to its budget, or null where its budget holds nothing. */
  readonly budget: StepBudget | null;
  /** Whether it signed off asking a person a question. */
  readonly asks: boolean;
  /** Whether it ended without a closeout the run accepts. */
  readonly closeoutRefused: boolean;
  /** Whether its harness denied it a call under `denials: fail`. */
  readonly deniedACall: boolean;
  /** Whether its check refused it or did not finish. */
  readonly checkFailed: boolean;
  /** Whether its check passed. */
  readonly checkPassed: boolean;
  /** Whether it is done on its own word, with no check to judge it. */
  readonly onItsWord: boolean;
  /** Whether it is a workflow node that filed its card or started its run. */
  readonly cardFiled: boolean;
  /** Whether its session failed, as the engine says it. */
  readonly sessionFailed: boolean;
  /** Whether the engine has no record of its task. */
  readonly taskLost: boolean;
};

/**
 * Whether `s` is one of `words`: over plain strings, so a law may name a word the status does not carry yet; a list and not a spread,
 * which the verifier does not read.
 */
const is = (s: string, words: readonly string[]) => words.includes(s);

/** The words that stop what follows: each a person's to answer, or a break. */
const STOPPING: readonly string[] = [
  'blocked',
  'unsigned',
  'awaiting approval',
  'exhausted',
  'over budget',
  'budget exhausted',
  'denied',
  'failed (check)',
  'failed',
  'stopped',
  'lost',
  'part stopped',
];

const stepMeaningSpec = spec<(status: StepStatus) => StepMeaning>({
  ensures: {
    satisfiesExactlyWhenDone: {
      description: 'A step after it is filed on it exactly when it was verified, done on its own word, sent its card, or joined its parts',
      condition: ({ input: [s], output }) => (output.follows === 'satisfies') === is(s, ['verified', 'unverified', 'sent', 'joined']),
    },
    passesExactlyWhenSkipped: {
      description: 'A step after it passes it by exactly when its route was not taken: it neither satisfies nor stops',
      condition: ({ input: [s], output }) => (output.follows === 'passes') === is(s, ['skipped']),
    },
    stopsExactlyWhenItBrokeOrAwaitsAPerson: {
      description:
        'A step after it is stopped exactly when it broke, was lost, or waits on a person: a question, a refused closeout, a gate, its rounds, its budget, a denied call, a failed check, a stopped part of its split',
      condition: ({ input: [s], output }) => (output.follows === 'stops') === is(s, STOPPING),
    },
    withoutExactlyWhenLeftOut: {
      description: 'A step after it is filed without it exactly when it was left out: it neither satisfies, stops, nor is a route not taken',
      condition: ({ input: [s], output }) => (output.follows === 'without') === is(s, ['left out']),
    },
    passableExactlyWhenOverWithNoGate: {
      description: 'It may be left out exactly when it stops what follows and waits at no gate and on no part of a split',
      condition: ({ input: [s], output }) => output.passable === (is(s, STOPPING) && !is(s, ['awaiting approval', 'part stopped'])),
    },
    breaksExactlyWhenNoPersonIsAsked: {
      description: 'Its run is failed exactly while its session failed or stopped, its check failed, or its task was lost',
      condition: ({ input: [s], output }) => output.breaksRun === is(s, ['failed', 'stopped', 'failed (check)', 'lost']),
    },
    aBreakStops: {
      description: 'A step that breaks its run stops what follows it',
      condition: ({ output }) => !output.breaksRun || output.follows === 'stops',
    },
    triedBySessionAfterAnEnd: {
      description: 'A session, new or continued, takes on a step that ended unsigned, failed, stopped or denied',
      condition: ({ input: [s], output }) => (output.tried === 'session') === is(s, ['unsigned', 'failed', 'stopped', 'denied']),
    },
    aLostTaskOnlyFresh: {
      description: 'Only a fresh session takes on a step whose task was lost: the session to continue was the engine’s',
      condition: ({ input: [s], output }) => (output.tried === 'fresh') === is(s, ['lost']),
    },
    triedByCheckAfterAFailedCheck: {
      description: 'A step whose check failed is taken on by its check again or a session',
      condition: ({ input: [s], output }) => (output.tried === 'check') === is(s, ['failed (check)']),
    },
    triedByAnswerAfterAQuestion: {
      description: 'A step that signed off with a question is taken on by a session that answers it',
      condition: ({ input: [s], output }) => (output.tried === 'question') === is(s, ['blocked']),
    },
    aTryIsOnlyOfAStop: {
      description: 'A try is the way on only of a step that stops what follows',
      condition: ({ output }) => output.tried === null || output.follows === 'stops',
    },
    atWorkExactlyWhileItWaits: {
      description: 'A step is at work — unfiled, in its session, at its check, or on its parts — exactly while what follows waits on it',
      condition: ({ output }) => (output.atWork !== null) === (output.follows === 'waits'),
    },
    unfiledIsPending: {
      description: 'Nothing of it filed exactly when it is pending',
      condition: ({ input: [s], output }) => (output.atWork === 'unfiled') === is(s, ['pending']),
    },
    inItsSessionIsRunning: {
      description: 'In its session exactly when it is running',
      condition: ({ input: [s], output }) => (output.atWork === 'session') === is(s, ['running']),
    },
    atItsCheckIsChecking: {
      description: 'At its check exactly when it is checking',
      condition: ({ input: [s], output }) => (output.atWork === 'check') === is(s, ['checking']),
    },
    onItsPartsIsJoining: {
      description: 'On its parts exactly when it is joining: the runs of its split are at work, and nothing of its own run is',
      condition: ({ input: [s], output }) => (output.atWork === 'parts') === is(s, ['joining']),
    },
    aGateIsAwaitingApproval: {
      description: 'At its gate exactly when it awaits approval, which stops what follows and breaks nothing',
      condition: ({ input: [s], output }) =>
        output.atGate === is(s, ['awaiting approval']) && (!output.atGate || (output.follows === 'stops' && !output.breaksRun)),
    },
    outOfRoundsIsExhausted: {
      description: 'Out of rounds exactly when it is exhausted',
      condition: ({ input: [s], output }) => output.outOfRounds === is(s, ['exhausted']),
    },
    overItsCapIsOverBudget: {
      description: 'Over its cap exactly when it reads over budget',
      condition: ({ input: [s], output }) => (output.budget === 'over') === is(s, ['over budget']),
    },
    cutAtItsCapIsBudgetExhausted: {
      description: 'Cut at its cap exactly when its budget is exhausted',
      condition: ({ input: [s], output }) => (output.budget === 'cut') === is(s, ['budget exhausted']),
    },
    asksIsBlocked: {
      description: 'Asks a person a question exactly when it signed off blocked',
      condition: ({ input: [s], output }) => output.asks === is(s, ['blocked']),
    },
    closeoutRefusedIsUnsigned: {
      description: 'Its closeout refused exactly when it is unsigned',
      condition: ({ input: [s], output }) => output.closeoutRefused === is(s, ['unsigned']),
    },
    deniedACallIsDenied: {
      description: 'Denied a call exactly when it is denied',
      condition: ({ input: [s], output }) => output.deniedACall === is(s, ['denied']),
    },
    checkFailedIsFailedCheck: {
      description: 'Its check failed exactly when it reads failed (check)',
      condition: ({ input: [s], output }) => output.checkFailed === is(s, ['failed (check)']),
    },
    checkPassedIsVerified: {
      description: 'Its check passed exactly when it is verified',
      condition: ({ input: [s], output }) => output.checkPassed === is(s, ['verified']),
    },
    onItsWordIsUnverified: {
      description: 'Done on its own word exactly when it is unverified',
      condition: ({ input: [s], output }) => output.onItsWord === is(s, ['unverified']),
    },
    cardFiledIsSent: {
      description: 'Its card filed exactly when it is sent',
      condition: ({ input: [s], output }) => output.cardFiled === is(s, ['sent']),
    },
    sessionFailedIsFailed: {
      description: 'Its session failed exactly when it reads failed',
      condition: ({ input: [s], output }) => output.sessionFailed === is(s, ['failed']),
    },
    taskLostIsLost: {
      description: 'Its task lost exactly when it reads lost',
      condition: ({ input: [s], output }) => output.taskLost === is(s, ['lost']),
    },
  },
});

/** The function's type, which the code takes: it then imports nothing of tsverify. */
export type StepMeaningOf = Implementation<typeof stepMeaningSpec>;
