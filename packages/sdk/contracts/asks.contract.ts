/**
 * When a program written with `@nemia/sdk` is asked for an answer, and when what it answers is sent (packages/sdk, `src/asks.ts`). A
 * question is a condition one try of a step waits on, or one asking of a duty. Level-triggered: a frame of the watch, a pause's end and
 * the backstop only wake the program; what is asked is decided here from the run as it stands, so a missed or repeated frame changes
 * nothing. A new try, and a new asking, is a new question, with no pause of the one before. A decided answer ends its question, but for a
 * condition whose program asked to look at its own answer again (`revisit`) while the step's checks stand.
 *
 * Every time is in whole milliseconds.
 */
import { type Implementation, spec } from '@emyann/tsverify';
import type { RunConditionWrite, StepReason } from 'objects';

/** How long a question that was answered Unknown, or a duty answered False, waits before it is asked again. */
const BACKSTOP_MS = 30_000;

/** The least pause before a question is asked again, whatever the answer says, so no program asks in a loop. */
const LEAST_MS = 1_000;

/** The pause after a hook's first throw, and the longest one, however often it throws. */
const FIRST_THROW_MS = 5_000;
const LONGEST_THROW_MS = 300_000;

/** A status a program writes. */
type WrittenStatus = RunConditionWrite['status'];

/** What the program knows of one question. */
export type Question = {
  /** A `False` ends a condition for its try; a duty answered `False` is owed still. */
  readonly kind: 'condition' | 'duty';
  /** The run waits on it now: the condition's checks ahead passed (`Reached`), or the duty was asked and is not done. */
  readonly asked: boolean;
  /**
   * The program asked to look at this condition's answer again once it is decided, and the step's checks stand: it is on them still, or
   * one of them refused its try. False for a duty.
   */
  readonly revisit: boolean;
  /** What is written for this try or this asking; null while nothing is. */
  readonly status: WrittenStatus | null;
  /** A hook of this program is answering a question of the same run. */
  readonly calling: boolean;
  readonly now: number;
  /** Before this the question is left alone: the end of its pause (`AskAgainAfter`), 0 where it was never asked. */
  readonly notBefore: number;
};

/** Nothing is left to answer. */
const decided = (q: Question) => q.status === 'True' || (q.status === 'False' && q.kind === 'condition');

/** The program is to look at a decided answer again. */
const revisited = (q: Question) => decided(q) && q.revisit;

/** Something is left to ask: an answer the run waits on, or a decided one the program looks at again. */
const open = (q: Question) => (q.asked && !decided(q)) || revisited(q);

/** How a step stands to its try's checks: it waits on them, one of them refused the try, or neither. */
export type OnChecks = 'waits' | 'refused' | 'neither';

const onChecksSpec = spec<(reason: StepReason) => OnChecks>({
  ensures: {
    aWaitIsOneHoweverLongItLasts: {
      description:
        'A step waits on its checks while it is Checking, and still once a condition was left Unknown so long that it is said to await a person (AwaitingCondition)',
      condition: ({ input: [reason], output }) => (output === 'waits') === (reason === 'Checking' || reason === 'AwaitingCondition'),
    },
    aRefusedTryIsToldFromAWait: {
      description: 'A step whose checks refused its try is said refused, and no other step is',
      condition: ({ input: [reason], output }) => (output === 'refused') === (reason === 'CheckFailed'),
    },
  },
});
export type OnChecksOf = Implementation<typeof onChecksSpec>;

const reachedSpec = spec<(checking: boolean, ahead: readonly boolean[]) => boolean>({
  ensures: {
    reachedOnceTheChecksAheadPassed: {
      description:
        'A step has reached a condition exactly where it waits on the checks of its try and every check listed before it passed on that try',
      condition: ({ input: [checking, ahead], output }) => output === (checking && ahead.every((passed) => passed)),
    },
  },
});
export type Reached = Implementation<typeof reachedSpec>;

const askDueSpec = spec<(question: Question) => boolean>({
  ensures: {
    onlyWhatTheRunWaitsOnIsAsked: {
      description: 'A question the run does not wait on now is not asked, but for a decided one its program looks at again',
      condition: ({ input: [q], output }) => q.asked || revisited(q) || !output,
    },
    aDecidedQuestionIsAskedAgainOnlyWhereItsProgramAsksTo: {
      description:
        'Once True is written, or False for a condition, the question is not asked again for that try, unless its program looks at it again',
      condition: ({ input: [q], output }) => !decided(q) || q.revisit || !output,
    },
    oneAnswerAtATimeForARun: {
      description: 'No question of a run is asked while a hook answers another of the same run',
      condition: ({ input: [q], output }) => !q.calling || !output,
    },
    neverBeforeItsPauseEnds: {
      description: 'A question is not asked before its pause ends, whatever woke the program, its own write among them',
      condition: ({ input: [q], output }) => q.now >= q.notBefore || !output,
    },
    askedWhereNothingHoldsIt: {
      description:
        'A question the run waits on, not decided, or decided and looked at again, is asked once its pause ended and no hook answers another of its run',
      condition: ({ input: [q], output }) => !(open(q) && !q.calling && q.now >= q.notBefore) || output,
    },
  },
});
export type AskDue = Implementation<typeof askDueSpec>;

/** How a call for an answer ended: answered, with the pause the answer asks for (`again`), or the hook threw, for the nth time in a row. */
export type AnswerEnded =
  | { readonly kind: 'answered'; readonly again: number | null }
  | { readonly kind: 'threw'; readonly throws: number };

const askAgainAfterSpec = spec<(ended: AnswerEnded) => number>({
  requires: ({ input: [ended] }) => ended.kind === 'answered' || (Number.isInteger(ended.throws) && ended.throws >= 1),
  ensures: {
    theBackstopWhereTheAnswerSaysNothing: {
      description: 'An answer that names no pause is asked again at the backstop',
      condition: ({ input: [ended], output }) => ended.kind !== 'answered' || ended.again !== null || output === BACKSTOP_MS,
    },
    thePauseTheAnswerAsksFor: {
      description: 'An answer that names a pause of at least the least one is asked again after it',
      condition: ({ input: [ended], output }) =>
        ended.kind !== 'answered' || ended.again === null || !(ended.again >= LEAST_MS) || output === ended.again,
    },
    neverSoonerThanTheLeast: {
      description: 'No question is asked again sooner than the least pause',
      condition: ({ output }) => output >= LEAST_MS,
    },
    theFirstThrowIsTriedSoon: {
      description: 'A hook that threw once is called again after the first pause',
      condition: ({ input: [ended], output }) => ended.kind !== 'threw' || ended.throws !== 1 || output === FIRST_THROW_MS,
    },
    aHookThatKeepsThrowingIsTriedStill: {
      description: 'However often a hook throws, it is called again within the longest pause, and from the fifth throw exactly at it',
      condition: ({ input: [ended], output }) =>
        ended.kind !== 'threw' || (output <= LONGEST_THROW_MS && (ended.throws < 5 || output === LONGEST_THROW_MS)),
    },
  },
});
export type AskAgainAfter = Implementation<typeof askAgainAfterSpec>;

/** One question's words as they are compared: what the api serves of it, or what the hook answered. */
export type Said = {
  readonly status: WrittenStatus | null;
  readonly reason?: string | null;
  readonly message?: string | null;
  readonly subject?: string | null;
  readonly link?: string | null;
};

/** The two say the same word, an absent word, a null one and an empty one being one. */
const sameWord = (a: string | null | undefined, b: string | null | undefined) => (a ?? '') === (b ?? '');

/** The two say the same, their fixes left out. */
const sameSaid = (was: Said, said: Said) =>
  was.status === said.status &&
  sameWord(was.reason, said.reason) &&
  sameWord(was.message, said.message) &&
  sameWord(was.subject, said.subject) &&
  sameWord(was.link, said.link);

const writeDueSpec = spec<(was: Said, said: Said, sameRemedies: boolean) => boolean>({
  ensures: {
    whatChangedIsWritten: {
      description: 'An answer whose status, code, message, subject, page or fixes is not what is served is written',
      condition: ({ input: [was, said, sameRemedies], output }) => (sameSaid(was, said) && sameRemedies) || output,
    },
    whatIsServedAlreadyIsLeftAlone: {
      description: 'An answer that says what is served already is not written again',
      condition: ({ input: [was, said, sameRemedies], output }) => !(sameSaid(was, said) && sameRemedies) || !output,
    },
  },
});
export type WriteDue = Implementation<typeof writeDueSpec>;
