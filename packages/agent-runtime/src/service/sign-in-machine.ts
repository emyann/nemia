/**
 * A remote MCP server's sign-in as a state machine: the word the engine holds for it (`SignInWord`), the events that move it
 * (`SignInEvent`), and what each does in each word (`signInMove`), proved law by law (contracts/mcp-sign-in.contract.ts). The store of
 * held sign-ins (`mcp-sign-in.ts`) asks `signInMove` before each write, so a move it does not make is one nothing writes; what a sign-out
 * ends is a table over the words (`SIGN_OUT_ENDS`), so a word added with no line there fails the typecheck. The words and the move's answer
 * are the contract's, which this file takes and hands on: the contract is written first and reads nothing of the code. `signInDiagram`
 * prints the machine for the package's README, between `diagram:sign-in` markers. Pure.
 *
 * Which hold is speaking, and a port claimed while a session starts, are facts beside the word, kept by the store.
 */
import type { SignInEvent, SignInMoved, SignInWord } from '../../contracts/mcp-sign-in.contract.ts';

export type { SignInEvent, SignInMove, SignInWord } from '../../contracts/mcp-sign-in.contract.ts';

/** Every word, in the order the diagram names them, each with what it says. */
export const SIGN_IN_SAYS: Readonly<Record<SignInWord, string>> = {
  none: 'no sign-in asked, or the last one forgotten',
  waiting: 'a sign-in waits on the person',
  connected: 'the last sign-in ended with the server signed in',
  expired: 'the last sign-in ran out of time',
  failed: 'the last sign-in failed',
};

/** Every event, with the fact that makes it, as the diagram says it. */
export const SIGN_IN_EVENTS: Readonly<Record<SignInEvent, string>> = {
  start: 'a sign-in started',
  connected: 'its session or poll says connected',
  failed: 'its session or poll says failed',
  expired: 'its time passed',
  'sign-out': 'a person signed out',
};

/** How a sign-out ends a sign-in in each word: a waiting one is `cancelled`, what was held of a finished one is removed (`signed-out`). */
export const SIGN_OUT_ENDS: Readonly<Record<SignInWord, 'cancelled' | 'signed-out'>> = {
  none: 'signed-out',
  waiting: 'cancelled',
  connected: 'signed-out',
  expired: 'signed-out',
  failed: 'signed-out',
};

/**
 * What an event does to a sign-in in a word (contracts/mcp-sign-in.contract.ts).
 * @param from The word the engine holds for the server's sign-in now.
 * @param event What happened: a start, a settle of the session or poll, or a person's sign-out.
 */
export const signInMove: SignInMoved = (from: SignInWord, event: SignInEvent) => {
  if (event === 'start') return from === 'waiting' ? { kind: 'refused' } : { kind: 'edge', to: 'waiting' };
  if (event === 'sign-out') return from === 'none' ? { kind: 'stays' } : { kind: 'edge', to: 'none' };
  return from === 'waiting' ? { kind: 'edge', to: event } : { kind: 'stays' };
};

/**
 * Whether a sign-in in `word` waits on a person: the one word a code can be taken in.
 * @param word The word the engine holds for the sign-in.
 */
export const signInWaits = (word: SignInWord) => word === 'waiting';

/**
 * Whether `word` holds nothing, so a store forgets the sign-in rather than keeps it.
 * @param word The word a move answers.
 */
export const signInForgets = (word: SignInWord) => word === 'none';

/** Every move `signInMove` makes between two words, read off it: each word asked each event. */
const signInEdges = () =>
  (Object.keys(SIGN_IN_SAYS) as SignInWord[]).flatMap((from) =>
    (Object.keys(SIGN_IN_EVENTS) as SignInEvent[]).flatMap((event) => {
      const move = signInMove(from, event);
      return move.kind === 'edge' ? [{ from, to: move.to, event }] : [];
    }),
  );

/**
 * The sign-in as a Mermaid state diagram: every move `signInMove` makes, by the fact that makes it.
 * @public
 */
export const signInDiagram = () =>
  ['stateDiagram-v2', '  [*] --> none', ...signInEdges().map((e) => `  ${e.from} --> ${e.to}: ${SIGN_IN_EVENTS[e.event]}`)].join('\n');
