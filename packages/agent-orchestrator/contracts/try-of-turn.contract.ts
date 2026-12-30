/**
 * Which try of a step an attempt of its session falls to (agent-orchestrator, src/timeline/turns.ts, `tryOfTurn`), so that what the
 * attempt consumed is said on that try alone. A person's answer resumes the session of the try before it: the runtime opens a new turn of
 * the same task, numbered from 0, and stamps each attempt with the turn it ran. Every attempt falls to one try, so what the tries of a
 * session consumed adds up to what the session did, whatever the runtime numbered: a turn no try is of (two answers heard as one, words
 * said to the session past the run) falls to the latest try before it. A try a recheck reached ran no turn, and nothing falls to it. Pure.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/**
 * The turn each try of a step ran of one session, in the order the tries were filed: 0 for the try that filed the session, its turn for
 * one that answered it, and null for one that ran none of it: a try of another session, or one a recheck reached.
 */
export type TriesTurns = ReadonlyArray<number | null>;

/** Whether `turns` are one session's: a try filed it, on turn 0, and each later try that ran a turn of it ran a later one. */
const ofOneSession = (turns: TriesTurns) =>
  turns.some((t) => t === 0) &&
  turns.every(
    (t, i) => t === null || (Number.isInteger(t) && t >= 0 && turns.slice(0, i).every((before) => before === null || before < t)),
  );

/** The turn try `at` ran, null for a try that ran none and for an index that is no try's. */
const turnAt = (turns: TriesTurns, at: number) => (Number.isInteger(at) && at >= 0 ? (turns.at(at) ?? null) : null);

const tryOfTurnSpec = spec<(turns: TriesTurns, turn: number) => number>({
  requires: ({ input: [turns, turn] }) => ofOneSession(turns) && Number.isInteger(turn) && turn >= 0,
  ensures: {
    aTryThatRanTheSession: {
      description: 'An attempt falls to a try that ran a turn of its session: never to a recheck, nor to a try of another session',
      condition: ({ input: [turns], output }) => turnAt(turns, output) !== null,
    },
    neverALaterTurn: {
      description: 'An attempt never falls to a try whose turn came after the one it ran',
      condition: ({ input: [turns, turn], output }) => (turnAt(turns, output) ?? 0) <= turn,
    },
    theLatestSoFar: {
      description: 'An attempt falls to the latest try its turn had reached, so what an answer started is never said on the try before it',
      condition: ({ input: [turns, turn], output }) => turns.every((t, i) => i <= output || t === null || t > turn),
    },
  },
});

/** `tryOfTurn`'s type, which `src/timeline/turns.ts` takes: asked of each attempt of a session by the run's timeline. */
export type TryOfTurn = Implementation<typeof tryOfTurnSpec>;
