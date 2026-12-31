/**
 * What becomes of words sent from a step's session page (`sayStandOf`, src/lib/say.ts): kept for a session that has not begun, handed to
 * one in flight, or not taken, and why. The page draws its composer by it, says of words kept that they are, and says a refusal's reason
 * in the composer's place. It foresees what the api answers (`sayRefusal`, agent-orchestrator), which stays the judge: words are kept
 * for a step nothing of which is filed, unless its run was called off or pruned, or a try of it is behind.
 *
 * Asked only of a step that runs a session (`sessionStandOf`, session-stand.contract.ts).
 */
import { type Implementation, spec } from '@emyann/tsverify';

/**
 * What a step's state says of a say to its session (`STEP_FACTS`, src/lib/status.ts): `open` where the session is in flight or has yet to
 * begin, `paused` where the store's pause parked it, `unknown` where the engine has no record of its task, `ended` for the rest.
 */
export type StepSay = 'open' | 'paused' | 'unknown' | 'ended';

/** A step as a say to it is judged. */
export type SayRead = {
  /** Whether its run was called off. */
  readonly calledOff: boolean;
  /** Whether its run was pruned, so nothing more of it is filed until a person tries a step again. */
  readonly pruned: boolean;
  /** Whether a task of its current try is filed. */
  readonly filed: boolean;
  /** Whether a session of that task started. */
  readonly begun: boolean;
  /** Whether a try of it is behind the current one. */
  readonly triesBehind: boolean;
  /** What its state says of a say. */
  readonly say: StepSay;
};

/**
 * `kept` for the session to read as it starts, `live` to one in flight; or why nothing is taken: the run `calledOff` or `pruned`, the
 * step `between` two tries, `passed` where it is not filed and its state is not one to come, its session `paused` or `ended`, or its task
 * `unknown`.
 */
export type SayStand = 'kept' | 'live' | 'calledOff' | 'pruned' | 'between' | 'passed' | 'paused' | 'unknown' | 'ended';

/** Whether nothing of the step was ever filed, on a run that still files: its first try is to come, or its route passed it by. */
const firstToCome = (read: SayRead) => !read.calledOff && !read.filed && !read.pruned && !read.triesBehind;

/** Whether a task of the step stands, on a run not called off. */
const standing = (read: SayRead) => !read.calledOff && read.filed;

const sayStandOfSpec = spec<(read: SayRead) => SayStand>({
  requires: ({ input: [read] }) => read.filed || !read.begun,
  ensures: {
    keptUntilTheFirstSession: {
      description: 'Words are kept exactly where the step may be spoken to and no session has begun: its first try to come, or a try filed',
      condition: ({ input: [read], output }) =>
        (output === 'kept') === (read.say === 'open' && !read.begun && (firstToCome(read) || standing(read))),
    },
    liveToASessionInFlight: {
      description: 'Words go to the session exactly where one has begun and may be spoken to, on a run not called off',
      condition: ({ input: [read], output }) => (output === 'live') === (standing(read) && read.begun && read.say === 'open'),
    },
    aRunCalledOffHearsNothing: {
      description: 'A run called off is the reason exactly where it was, whatever else stands',
      condition: ({ input: [read], output }) => (output === 'calledOff') === read.calledOff,
    },
    aPrunedRunFilesNothing: {
      description: 'The prune is the reason exactly for a step not filed of a pruned run, not called off',
      condition: ({ input: [read], output }) => (output === 'pruned') === (!read.calledOff && !read.filed && read.pruned),
    },
    noWordsBetweenTries: {
      description: 'A step not filed with a try behind it takes no words: its next try is not handed them',
      condition: ({ input: [read], output }) =>
        (output === 'between') === (!read.calledOff && !read.filed && !read.pruned && read.triesBehind),
    },
    aStepPassedByTakesNone: {
      description: 'A step never filed whose state is not one to come is passed by, and no words are kept that nobody would read',
      condition: ({ input: [read], output }) =>
        (output === 'passed') === (firstToCome(read) && (read.say === 'ended' || read.say === 'paused')),
    },
    aPausedSessionSaysSo: {
      description: 'A session the pause parked is said paused, never ended',
      condition: ({ input: [read], output }) => (output === 'paused') === (standing(read) && read.say === 'paused'),
    },
    anUnknownTaskSaysSo: {
      description: 'A step the engine or the record cannot speak for is said unknown',
      condition: ({ input: [read], output }) =>
        (output === 'unknown') === (read.say === 'unknown' && (standing(read) || firstToCome(read))),
    },
  },
});

/** `sayStandOf`'s type, which src/lib/say.ts takes. */
export type SayStandOf = Implementation<typeof sayStandOfSpec>;
