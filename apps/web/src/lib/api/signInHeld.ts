/**
 * What the board does with each word the engine holds for a server's sign-in (`SignInStateWord`, one machine of the engine: only its
 * move function changes the word). One table, read by the sign-in's panel and by the page's polling, so no place compares the word.
 */
import type { SignInStateWord } from 'objects';

/**
 * What a held word means on the board: what the panel `shows` — the wait, the ending, or the harness's own word on the server —
 * whether the page `polls` the engine's word until it changes, and whether the word, reached after a wait, makes the page read the
 * servers again (`rereadsServers`).
 */
type Held = { readonly shows: 'waiting' | 'ended' | 'harness'; readonly polls: boolean; readonly rereadsServers: boolean };

/**
 * Each word the engine holds, as the board treats it. A held `connected` shows the harness's word, not its own: it is the memory of how
 * the last sign-in ended, which a restart forgets and which says nothing of whether a session finds the token; it only makes the page
 * read the servers again, so the harness's word follows.
 */
export const SIGN_IN_HELD: Readonly<Record<SignInStateWord, Held>> = {
  none: { shows: 'harness', polls: false, rereadsServers: false },
  waiting: { shows: 'waiting', polls: true, rereadsServers: false },
  connected: { shows: 'harness', polls: false, rereadsServers: true },
  expired: { shows: 'ended', polls: false, rereadsServers: false },
  failed: { shows: 'ended', polls: false, rereadsServers: false },
};
