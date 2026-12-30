/**
 * What the host copies of Codex's sign-in for the walled sessions to read (agent-runtime, src/harness/codex/handed.ts): `codexCopyOf`,
 * asked of `auth.json` as Codex's own home holds it, each time the copy is made.
 *
 * Codex renews a ChatGPT sign-in itself, by a refresh token that is spent once and written back, so a second holder of it would sign the
 * first out. The copy therefore never carries ChatGPT's tokens whole: it carries the access token alone, in the mode Codex never renews
 * (`chatgptAuthTokens`), and the host's Codex stays the one that renews. Every other sign-in is a key Codex reads and never rotates.
 *
 * A file names its mode, or leaves it out as older ones do: then Codex takes the first key it finds, and ChatGPT's tokens where it finds
 * none. The reading of the file and the writing of the copy are the caller's.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** The modes a stored sign-in names that this runtime knows, in Codex's own spelling. */
export type CodexAuthMode =
  | 'apikey'
  | 'chatgpt'
  | 'chatgptAuthTokens'
  | 'agentIdentity'
  | 'personalAccessToken'
  | 'bedrockApiKey'
  | 'bedrockAccessKeys';

/**
 * Codex's sign-in as its file holds it: the mode it names, null where it names none, `other` for a word this runtime does not know; whether
 * it holds a key Codex signs in with, of any kind but ChatGPT's (`key`); and whether it holds ChatGPT's access token (`tokens`).
 */
export type CodexHeld = { readonly mode: CodexAuthMode | 'other' | null; readonly key: boolean; readonly tokens: boolean };

/**
 * What the copy carries: `tokens`, ChatGPT's access token and no refresh token; `key`, the sign-in as it is but for ChatGPT's tokens;
 * `none`, no copy, so a session is refused as signed out.
 */
export type CodexCopy = 'tokens' | 'key' | 'none';

/** Whether Codex signs in with ChatGPT's tokens from this file. */
const byChatgpt = ({ mode, key }: CodexHeld) => mode === 'chatgpt' || mode === 'chatgptAuthTokens' || (mode === null && !key);

const codexCopySpec = spec<(held: CodexHeld) => CodexCopy>({
  ensures: {
    aChatgptSignInIsHandedAsItsAccessToken: {
      description: 'A ChatGPT sign-in, which Codex renews, is handed as its access token alone',
      condition: ({ input: [held], output }) => !(byChatgpt(held) && held.tokens) || output === 'tokens',
    },
    aChatgptSignInWithNoTokenIsNone: {
      description: 'A ChatGPT sign-in that holds no access token is no sign-in, whatever key the file holds beside it',
      condition: ({ input: [held], output }) => !byChatgpt(held) || held.tokens || output === 'none',
    },
    aModeNotKnownIsNotHanded: {
      description: 'A sign-in of a mode this runtime does not know is never handed, since it may be one Codex renews',
      condition: ({ input: [held], output }) => held.mode !== 'other' || output === 'none',
    },
    aKeyIsHandedWithoutTokens: {
      description: 'A sign-in by a key is handed as it is, without the ChatGPT tokens a former sign-in may have left beside it',
      condition: ({ input: [held], output }) => byChatgpt(held) || held.mode === 'other' || output === 'key',
    },
  },
});

/** The type of `codexCopyOf`, which its code takes. */
export type CodexCopyOf = Implementation<typeof codexCopySpec>;
