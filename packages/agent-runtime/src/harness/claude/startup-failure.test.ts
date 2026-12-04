/**
 * Why Claude Code refused a session its start, as a job says it: each Consumer Terms reason in words naming what a person does, and any
 * other reason in Claude Code's word and text. A result with no startup failure, and a message that is no result, say nothing.
 */
import assert from 'node:assert/strict';
import { describe, test } from 'vitest';
import type { SDKMessage } from '@anthropic-ai/claude-agent-sdk';
import { startupRefusalOf } from './startup-failure.ts';

const URL = 'https://claude.ai/legal/consumer-terms';

/** The zeroed result Claude Code writes before it exits on a known startup failure, with `reason` and `errors`. */
const failed = (reason: string | undefined, errors: string[]) =>
  ({
    type: 'result',
    subtype: 'error_during_execution',
    is_error: true,
    num_turns: 0,
    errors,
    ...(reason === undefined ? {} : { startup_failure_reason: reason }),
  }) as unknown as SDKMessage;

/** What a refused start says for `m`, asserted said. */
const saidOf = (m: SDKMessage) => {
  const why = startupRefusalOf(m);
  assert.equal(typeof why, 'string');
  return why ?? '';
};

describe('startupRefusalOf: what a refused start says, by its reason', () => {
  test('consumer_terms_review_in_terminal: names the reason and says to run claude in a terminal as the account', () => {
    const why = saidOf(failed('consumer_terms_review_in_terminal', ['You must run `claude` to review the updated terms.']));
    assert.ok(why.includes('consumer_terms_review_in_terminal'));
    assert.ok(why.includes('Consumer Terms'));
    assert.ok(why.includes('run `claude` in a terminal'));
    assert.ok(why.includes('signed in as the account'));
    assert.ok(why.includes('try again'));
  });
  test('consumer_terms_accept_on_web: names the reason, says to accept on claude.ai and quotes the address Claude Code gave', () => {
    const why = saidOf(failed('consumer_terms_accept_on_web', [`You'll need to accept them at ${URL} to continue.`]));
    assert.ok(why.includes('consumer_terms_accept_on_web'));
    assert.ok(why.includes('Consumer Terms'));
    assert.ok(why.includes('claude.ai'));
    assert.ok(why.includes(URL));
    assert.ok(why.includes('try again'));
  });
  test("another reason: said in its word and Claude Code's text", () => {
    const why = saidOf(failed('cwd_unavailable', ['The working directory was deleted.']));
    assert.ok(why.includes('cwd_unavailable'));
    assert.ok(why.includes('The working directory was deleted.'));
  });
  test('an error result with no startup failure: nothing', () => {
    assert.equal(startupRefusalOf(failed(undefined, ['Reached maximum budget ($0.01)'])), undefined);
  });
  test('a message that is no result: nothing', () => {
    assert.equal(startupRefusalOf({ type: 'system', subtype: 'init' } as unknown as SDKMessage), undefined);
  });
});
