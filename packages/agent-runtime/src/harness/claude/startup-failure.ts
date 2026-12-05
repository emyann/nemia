/**
 * Why Claude Code refused to start a session, as its result says (`startup_failure_reason`, `sdk.d.ts:6557`): the zeroed
 * `error_during_execution` result a stream-json run writes before it exits on a known startup failure, `errors` carrying its words.
 * Claude Code writes that result for most reasons only where the host sets `CLAUDE_CODE_STARTUP_FAILURE_RESULTS`, which
 * `CLAUDE_JOB_ENV` does; without it they end with stderr alone, which the SDK does not hand on.
 *
 * The updated Consumer Terms (`consumer_terms_review_in_terminal`, `consumer_terms_accept_on_web`, `sdk.d.ts:6864-6866`) are said in plain
 * words with what to do: no session of the account starts until a person answers them, so a retry alone fails the same way. Every other
 * reason is said in Claude Code's word and its own text.
 */
import type { SDKMessage, SDKStartupFailureReason } from '@anthropic-ai/claude-agent-sdk';
import { quote, WORDS_QUOTE } from '../../core/quote.ts';

/** The reasons that say the account has not answered the updated Consumer Terms. */
type ConsumerTerms = Extract<SDKStartupFailureReason, 'consumer_terms_review_in_terminal' | 'consumer_terms_accept_on_web'>;

/** What each Consumer Terms reason asks of a person, given what Claude Code said (`errors`, which names the address on the web). */
const CONSUMER_TERMS: Readonly<Record<ConsumerTerms, (said: string) => string>> = {
  consumer_terms_review_in_terminal: (said) =>
    `Claude Code will not start a session until its account answers the updated Consumer Terms (consumer_terms_review_in_terminal), and a session with no terminal cannot ask. On the machine that runs the sessions, run \`claude\` in a terminal, signed in as the account the sessions use, and review the terms there; then try again. Claude Code said: ${said}`,
  consumer_terms_accept_on_web: (said) =>
    `Claude Code will not start a session until its account accepts the updated Consumer Terms (consumer_terms_accept_on_web), and this sign-in cannot accept them from Claude Code. Accept them on claude.ai, signed in as the account the sessions use, at the address Claude Code gives; then try again. Claude Code said: ${said}`,
};

/** Whether `reason` is one of the Consumer Terms reasons. */
const isConsumerTerms = (reason: SDKStartupFailureReason): reason is ConsumerTerms => Object.hasOwn(CONSUMER_TERMS, reason);

/**
 * Why the session was refused its start, in words that say what to do — or `undefined` for a message that is no result, or a result
 * that names no startup failure.
 * @param m A message of the session, as the SDK hands it.
 */
export const startupRefusalOf = (m: SDKMessage) => {
  if (m.type !== 'result' || m.subtype === 'success') return undefined;
  const reason = m.startup_failure_reason;
  if (reason === undefined) return undefined;
  const said = quote(m.errors.join(' ').trim() || '(nothing)', WORDS_QUOTE);
  if (isConsumerTerms(reason)) return CONSUMER_TERMS[reason](said);
  return `Claude Code refused to start the session (${reason}): ${said}`;
};
