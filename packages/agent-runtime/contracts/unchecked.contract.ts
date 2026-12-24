/**
 * Why a call the harness refused was refused without being judged (agent-runtime, src/harness/claude/unchecked.ts, `uncheckedAfter`):
 * the reason held of one call once one more line of the session's stream names it as refused. Claude Code's `permission_denied` event
 * names a refused call and never says whether auto mode's safety check judged it; its `result` lists every refused call and says, on
 * those the check gave no verdict on, `auto_mode_unchecked` (`SDKPermissionDenial`, `sdk.d.ts` of `@anthropic-ai/claude-agent-sdk`
 * 0.3.354), absent once a retry has run or been judged. So the last result that names the call is the word on it, and an event is none.
 * A word the SDK adds later is still a call nobody judged: `Unknown`, never a call read as judged.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/**
 * Why nobody judged a refused call: the check does not run for the session, it gave no verdict on the call (an outage), the call needed
 * a person's approval in its place and nobody could be asked, or a word this version does not know.
 */
export type UncheckedReason = 'NoCheckInSession' | 'NoVerdict' | 'NobodyToAsk' | 'Unknown';

/** One line of the stream that names the call as refused: an event, or a result with the SDK's own word where it gives one. */
export type RefusalNamed = { readonly by: 'event' } | { readonly by: 'result'; readonly word: string | undefined };

const uncheckedAfterSpec = spec<(held: UncheckedReason | undefined, named: RefusalNamed) => UncheckedReason | undefined>({
  ensures: {
    anEventSaysNothing: {
      description: 'An event names a refused call and not whether it was judged: what was held of the call stands',
      condition: ({ input: [held, named], output }) => named.by !== 'event' || output === held,
    },
    aResultWithNoWordIsJudged: {
      description: 'A result that names the call with no word says it was judged, whatever an earlier result said',
      condition: ({ input: [, named], output }) => named.by !== 'result' || named.word !== undefined || output === undefined,
    },
    aResultWithAWordIsUnchecked: {
      description: 'A result that names the call with any word, one this version does not know included, says nobody judged it',
      condition: ({ input: [, named], output }) => named.by !== 'result' || named.word === undefined || output !== undefined,
    },
    noCheckInSession: {
      description: 'A session the safety check does not run for says so, and no other word reads as that',
      condition: ({ input: [, named], output }) =>
        named.by !== 'result' || (output === 'NoCheckInSession') === (named.word === 'no_check_in_session'),
    },
    noVerdict: {
      description: 'A call the check gave no verdict on says so, and no other word reads as that',
      condition: ({ input: [, named], output }) => named.by !== 'result' || (output === 'NoVerdict') === (named.word === 'no_verdict'),
    },
    nobodyToAsk: {
      description: 'A call that needed a person where nobody could be asked says so, and no other word reads as that',
      condition: ({ input: [, named], output }) => named.by !== 'result' || (output === 'NobodyToAsk') === (named.word === 'nobody_to_ask'),
    },
  },
});

/** The function's type, which the code takes: it then imports nothing of tsverify. */
export type UncheckedAfter = Implementation<typeof uncheckedAfterSpec>;
