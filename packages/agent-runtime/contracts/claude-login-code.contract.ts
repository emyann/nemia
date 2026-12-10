/**
 * What a person pasted back into a Claude account sign-in, as the held sign-in hands it on (agent-runtime,
 * src/harness/claude/login.ts, `claudeLoginCodeOf`): the one-time code claude.ai shows after the person approves, which the SDK's
 * `claudeOAuthCallback(authorizationCode, state)` takes in two parts.
 *
 * Read off the Claude Code the SDK 0.3.337 bundles (2.1.337): its manual code input is cut at the first `#`, the code before it and the
 * state after it, an empty state where there is no `#`. A long-lived credential (a token of `claude setup-token` or an API key, each
 * starting `sk-ant-`) is never a one-time code: it is refused, and never handed on, so a person who pastes one is told to revoke it.
 * The caller takes the space around the paste off before it asks (the verifier reads no `trim`); a space or line break left
 * inside is refused.
 * A refusal carries no text of what was pasted; its words are the caller's.
 *
 * The types (`ClaudeLoginCode`, `ClaudeLoginCodeRefusal`) are this contract's, which the code takes and hands on.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** Why a paste is not handed on: it holds no code, it is a long-lived credential, or it holds a space or a line break inside it. */
export type ClaudeLoginCodeRefusal = 'empty' | 'credential' | 'spaced';

/** A paste read: the code and the state to hand on, or why it is refused. */
export type ClaudeLoginCode =
  | { readonly kind: 'code'; readonly code: string; readonly state: string }
  | { readonly kind: 'refused'; readonly reason: ClaudeLoginCodeRefusal };

/** The code part of a paste: what comes before its first `#`, or all of it. */
const codePartOf = (pasted: string) => {
  const cut = pasted.indexOf('#');
  return cut < 0 ? pasted : pasted.slice(0, cut);
};

/** The state part of a paste: what comes after its first `#`, or nothing. */
const statePartOf = (pasted: string) => {
  const cut = pasted.indexOf('#');
  return cut < 0 ? '' : pasted.slice(cut).slice(1);
};

/** Whether a paste is a long-lived credential of Anthropic's: a token or a key, each starting `sk-ant-`. */
const isCredential = (pasted: string) => pasted.startsWith('sk-ant-');

/** Whether a paste holds a space, a tab or a line break. */
const isSpaced = (pasted: string) => pasted.includes(' ') || pasted.includes('\n') || pasted.includes('\r') || pasted.includes('\t');

const claudeLoginCodeSpec = spec<(pasted: string) => ClaudeLoginCode>({
  ensures: {
    noCodeIsEmpty: {
      description: 'A paste with nothing before its first # (or nothing at all) is refused as empty',
      condition: ({ input: [pasted], output }) => codePartOf(pasted) !== '' || (output.kind === 'refused' && output.reason === 'empty'),
    },
    aCredentialIsNeverHandedOn: {
      description: 'A paste that is a long-lived token or key is refused as a credential, never handed on as a code',
      condition: ({ input: [pasted], output }) =>
        codePartOf(pasted) === '' || !isCredential(pasted) || (output.kind === 'refused' && output.reason === 'credential'),
    },
    aSpacedPasteIsRefused: {
      description: 'A paste with a space or a line break inside it, and no credential, is refused as spaced',
      condition: ({ input: [pasted], output }) =>
        codePartOf(pasted) === '' || isCredential(pasted) || !isSpaced(pasted) || (output.kind === 'refused' && output.reason === 'spaced'),
    },
    aCleanPasteIsSplitAtTheFirstHash: {
      description: 'Any other paste is handed on: the code before its first #, the state after it, an empty state where it has none',
      condition: ({ input: [pasted], output }) =>
        codePartOf(pasted) === '' ||
        isCredential(pasted) ||
        isSpaced(pasted) ||
        (output.kind === 'code' && output.code === codePartOf(pasted) && output.state === statePartOf(pasted)),
    },
  },
});
export type ClaudeLoginCodeOf = Implementation<typeof claudeLoginCodeSpec>;
