/**
 * A remote MCP server's sign-in as a machine (agent-runtime, src/service/sign-in-machine.ts): what an event does to a server's sign-in
 * in each word it holds (`signInMove`). The engine holds the word in memory, by server and harness folder (`service/mcp-sign-in.ts`),
 * and each write there asks this function first: a start, a settle of the sign-in's session or poll, and a person's sign-out. The laws
 * below say every answer it gives, so the result is open nowhere, and the store's own test walks each word against each event.
 *
 * Which hold speaks is a fact beside the word, not a word: a settle of a hold already let go is dropped by the store before it asks.
 *
 * The machine's words are declared here and taken by the code, so this file reads nothing of `src` and stands before the code does.
 * They are the words `objects` serves as `SIGN_IN_STATES`, which the runtime may not import: the orchestrator, which reads both, holds
 * them the same (`Same`, `factory/servers/sign-in.verb.ts`).
 *
 * The laws are a person's: a sign-in that waits is not started again, only its own session's word ends a wait, a server reads
 * `connected` only by that word, and a sign-out forgets whatever was held.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/**
 * Where a server's sign-in stands as this engine holds it: `none` asked (or forgotten: by a sign-out, or by a restart), one `waiting` on
 * the person, or how the last one ended: `connected`, `expired` (its time passed with no approval) or `failed`.
 */
export type SignInWord = 'none' | 'waiting' | 'connected' | 'expired' | 'failed';

/**
 * What moves a sign-in: a sign-in started, its code or address given (`start`); its session or its poll saying the server is signed in
 * (`connected`) or that it failed (`failed`); its time passing with neither (`expired`); and a person's sign-out (`sign-out`), which
 * cancels a waiting one and forgets a finished one.
 */
export type SignInEvent = 'start' | 'connected' | 'failed' | 'expired' | 'sign-out';

/** What an event does to a sign-in: moves it to another word, leaves it as it stands, or is refused, a sign-in already waiting. */
export type SignInMove =
  | { readonly kind: 'edge'; readonly to: SignInWord }
  | { readonly kind: 'stays' }
  | { readonly kind: 'refused' };

/** The events a sign-in's own session or poll says when it ends a wait. */
const settles = (event: SignInEvent) => event === 'connected' || event === 'failed' || event === 'expired';

/** Whether `move` is the move to `word`. */
const goesTo = (move: SignInMove, word: SignInWord) => move.kind === 'edge' && move.to === word;

const signInMoveSpec = spec<(from: SignInWord, event: SignInEvent) => SignInMove>({
  ensures: {
    aWaitingSignInIsNotStartedAgain: {
      description: 'A start is refused exactly on a sign-in that already waits: it is finished or cancelled first',
      condition: ({ input: [from, event], output }) => event !== 'start' || (output.kind === 'refused') === (from === 'waiting'),
    },
    aStartWaits: {
      description: 'A sign-in that does not wait is started, whatever the last one ended in, and waits on the person',
      condition: ({ input: [from, event], output }) => event !== 'start' || from === 'waiting' || goesTo(output, 'waiting'),
    },
    onlyAStartIsRefused: {
      description: 'A settle and a sign-out are never refused: what a session said, or what a person asked, is always taken',
      condition: ({ input: [, event], output }) => event === 'start' || output.kind !== 'refused',
    },
    aSettleEndsAWaitInItsWord: {
      description: 'A waiting sign-in ends in the word its session or poll says: connected, failed or expired',
      condition: ({ input: [from, event], output }) =>
        !settles(event) ||
        from !== 'waiting' ||
        goesTo(output, event === 'connected' ? 'connected' : event === 'failed' ? 'failed' : 'expired'),
    },
    aSettleMovesNothingButAWait: {
      description: 'A settle that finds no sign-in waiting changes nothing: a word already said is not said over',
      condition: ({ input: [from, event], output }) => !settles(event) || from === 'waiting' || output.kind === 'stays',
    },
    aSignOutForgetsWhateverIsHeld: {
      description: 'A sign-out takes any sign-in, waiting or ended, to none, and leaves none as it stands',
      condition: ({ input: [from, event], output }) =>
        event !== 'sign-out' || (from === 'none' ? output.kind === 'stays' : goesTo(output, 'none')),
    },
    connectedOnlyByItsOwnWord: {
      description: 'Nothing makes a server connected but a waiting sign-in’s own session or poll saying so',
      condition: ({ input: [from, event], output }) => !goesTo(output, 'connected') || (from === 'waiting' && event === 'connected'),
    },
  },
});

/** The function's type, which the code takes: it then imports nothing of tsverify. */
export type SignInMoved = Implementation<typeof signInMoveSpec>;
