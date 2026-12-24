/**
 * Why a call Claude Code refused was refused without being judged, as its stream says it: the SDK's own words
 * (`SDKPermissionDenial.auto_mode_unchecked`) turned into the runtime's (`UncheckedReason`). Pure.
 */
import type { SDKPermissionDenial } from '@anthropic-ai/claude-agent-sdk';
import type { UncheckedAfter, UncheckedReason } from '../../../contracts/unchecked.contract.ts';

/**
 * Each word the SDK gives, in the runtime's: typed over the SDK's own union, so a word a bump adds fails the typecheck here. It is read
 * as `Unknown` until `uncheckedAfter` names it too.
 */
const WORDS = {
  no_check_in_session: 'NoCheckInSession',
  no_verdict: 'NoVerdict',
  nobody_to_ask: 'NobodyToAsk',
} as const satisfies Record<NonNullable<SDKPermissionDenial['auto_mode_unchecked']>, UncheckedReason>;

/**
 * The reason held of a refused call once one more line of the stream names it. Proved by its contract
 * (`contracts/unchecked.contract.ts`).
 * @param held What the lines before said of the call: the reason nobody judged it, or undefined where none said so.
 * @param named The line that names the call: an event, which never says, or a result with the SDK's word where it gives one.
 */
export const uncheckedAfter: UncheckedAfter = (held, named) => {
  if (named.by === 'event') return held;
  const { word } = named;
  if (word === undefined) return undefined;
  return word === 'no_check_in_session' || word === 'no_verdict' || word === 'nobody_to_ask' ? WORDS[word] : 'Unknown';
};
