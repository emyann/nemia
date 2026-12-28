/**
 * What the board shows of a server's sign-in (`signInShownOf`, `SIGN_IN_HELD`): the engine's held word read beside the harness's, one
 * word at a time, so the table that replaced the comparisons draws what the comparisons drew.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import './tsx.ts';
import { SIGN_IN_STATES, type SignInState, type SignInStarted } from 'objects';

const { signInShownOf } = await import('../src/components/factory/ServerSignIn.tsx');
const { SIGN_IN_HELD } = await import('../src/lib/api/signInHeld.ts');

const STARTED: SignInStarted = { route: 'browser', authUrl: 'https://github.com/login/oauth/authorize', until: '2026-10-22T12:05:00.000Z' };
const held = (state: SignInState['state'], rest: Partial<SignInState> = {}) => ({ state, ...rest }) satisfies SignInState;

test('a waiting sign-in that answered its start is shown as the wait, whatever the harness reads', () => {
  for (const harness of ['connected', 'needs-auth', null]) {
    assert.deepEqual(signInShownOf(harness, true, held('waiting', { started: STARTED })), { at: 'waiting', started: STARTED });
  }
});

test('a waiting sign-in with no start to draw follows the harness', () => {
  assert.deepEqual(signInShownOf('needs-auth', true, held('waiting')), { at: 'offer' });
  assert.deepEqual(signInShownOf('connected', true, held('waiting')), { at: 'connected' });
});

test('an expired or failed sign-in is shown as its ending, in its own words or the default', () => {
  for (const word of ['expired', 'failed'] as const) {
    for (const harness of ['connected', 'needs-auth']) {
      assert.deepEqual(signInShownOf(harness, true, held(word, { why: 'no code was typed' })), { at: 'ended', why: 'no code was typed' });
      assert.deepEqual(signInShownOf(harness, true, held(word)), { at: 'ended', why: `The sign-in ${word}.` });
    }
  }
});

test('none and a held connected follow the harness: connected is shown for a harness that reads it, an offer otherwise', () => {
  for (const word of ['none', 'connected'] as const) {
    assert.deepEqual(signInShownOf('connected', true, held(word)), { at: 'connected' }, word);
    assert.deepEqual(signInShownOf('needs-auth', true, held(word)), { at: 'offer' }, word);
    assert.equal(signInShownOf('disabled', true, held(word)), null, word);
  }
  for (const harness of ['needs-auth', 'pending', 'failed'])
    assert.deepEqual(signInShownOf(harness, true, undefined), { at: 'offer' }, `${harness}, nothing held`);
});

test('a server with no OAuth client draws nothing, whatever is held', () => {
  for (const word of SIGN_IN_STATES) assert.equal(signInShownOf('needs-auth', false, held(word, { started: STARTED })), null, word);
});

test('only a waiting word is polled, and only a connected one reads the servers again', () => {
  assert.deepEqual(
    SIGN_IN_STATES.filter((w) => SIGN_IN_HELD[w].polls),
    ['waiting'],
  );
  assert.deepEqual(
    SIGN_IN_STATES.filter((w) => SIGN_IN_HELD[w].rereadsServers),
    ['connected'],
  );
});
