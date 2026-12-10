/**
 * The engine's account sign-in verbs (`harnessSignInVerbsOf`) over a session of a test's own, since the real one spawns Claude Code and
 * waits on a person's browser. What matters: a start answers the address and a bound; a second start while one waits is refused `held`;
 * a pasted credential is refused and never handed on, and no refusal quotes what was pasted; a clean paste is split at its first `#`
 * and settles the sign-in `connected` with its account; a code with none waiting is refused; a sign-in no one finishes reads
 * `expired`; a cancel reads `none`; and a harness with no account sign-in is refused, nothing spawned.
 */
import { describe, test, vi } from 'vitest';
import assert from 'node:assert/strict';
import { Effect } from 'effect';
import { scratch } from 'test-kit/scratch';
import { codex } from '../harness/codex/codex.ts';
import { harnessSignInVerbsOf, type HarnessSignInRefused } from './harness-sign-in.ts';
import type { ClaudeLoginAsk } from '../harness/claude/login.ts';
import type { HarnessConfig } from './options.ts';

const HARNESSES: Record<string, HarnessConfig> = { claude: 'claude', codex };

/** An ask that records its sessions: the code and state each was handed, and whether it ended. */
const seam = (outcome: 'accepts' | 'rejects' = 'accepts') => {
  const sessions: Array<{ submitted: Array<[string, string]>; ended: boolean }> = [];
  const ask: ClaudeLoginAsk = async () => {
    const s = { submitted: [] as Array<[string, string]>, ended: false };
    sessions.push(s);
    return {
      url: 'https://claude.ai/oauth/authorize?state=held',
      submit: async (code, state) => {
        s.submitted.push([code, state]);
        if (outcome === 'rejects') throw new Error(`invalid code ${code}`);
        return { email: 'person@example.com', plan: 'max' };
      },
      end: () => void (s.ended = true),
    };
  };
  return { ask, sessions };
};

const refusalOf = async <A>(effect: Effect.Effect<A, HarnessSignInRefused>) => Effect.runPromise(Effect.flip(effect));

const verbsWith = (ask: ClaudeLoginAsk, withinMs?: number) =>
  harnessSignInVerbsOf(HARNESSES, scratch('account-sign-in'), undefined, { ask, ...(withinMs === undefined ? {} : { withinMs }) });

describe('an account sign-in', () => {
  test('a start answers waiting with the address and a bound, and a second is held', async () => {
    const { ask } = seam();
    const verbs = verbsWith(ask);
    const started = await Effect.runPromise(verbs.harnessSignIn('claude'));
    assert.equal(started.state, 'waiting');
    assert.equal(started.url, 'https://claude.ai/oauth/authorize?state=held');
    assert.ok(started.until);
    assert.equal((await refusalOf(verbs.harnessSignIn('claude'))).reason, 'held');
    assert.deepEqual(await Effect.runPromise(verbs.harnessSignInState('claude')), started);
  });

  test('a clean code settles it connected, split at its first #, and the session is ended', async () => {
    const { ask, sessions } = seam();
    const verbs = verbsWith(ask);
    await Effect.runPromise(verbs.harnessSignIn('claude'));
    const settled = await Effect.runPromise(verbs.harnessSignInCode('claude', ' CODE#STATE#MORE '));
    assert.deepEqual(settled, { state: 'connected', account: { email: 'person@example.com', plan: 'max' } });
    assert.deepEqual(sessions[0]?.submitted, [['CODE', 'STATE#MORE']]);
    assert.equal(sessions[0]?.ended, true);
  });

  test('a pasted credential is refused, never handed on, and no refusal holds its text', async () => {
    const { ask, sessions } = seam();
    const verbs = verbsWith(ask);
    await Effect.runPromise(verbs.harnessSignIn('claude'));
    const refused = await refusalOf(verbs.harnessSignInCode('claude', 'sk-ant-oat01-PLANTED'));
    assert.equal(refused.reason, 'credential');
    assert.ok(!JSON.stringify(refused).includes('PLANTED'));
    assert.deepEqual(sessions[0]?.submitted, []);
    assert.equal((await Effect.runPromise(verbs.harnessSignInState('claude'))).state, 'waiting');
  });

  test('a paste with a space or nothing is refused', async () => {
    const { ask } = seam();
    const verbs = verbsWith(ask);
    await Effect.runPromise(verbs.harnessSignIn('claude'));
    assert.equal((await refusalOf(verbs.harnessSignInCode('claude', 'two words'))).reason, 'spaced');
    assert.equal((await refusalOf(verbs.harnessSignInCode('claude', '  '))).reason, 'empty');
  });

  test('a code where none waits is refused', async () => {
    const verbs = verbsWith(seam().ask);
    assert.equal((await refusalOf(verbs.harnessSignInCode('claude', 'CODE'))).reason, 'none-waiting');
  });

  test('a code Claude rejects fails the sign-in, and its state quotes no code', async () => {
    const { ask } = seam('rejects');
    const verbs = verbsWith(ask);
    await Effect.runPromise(verbs.harnessSignIn('claude'));
    const failed = await Effect.runPromise(verbs.harnessSignInCode('claude', 'PLANTED-CODE#PLANTED-STATE'));
    assert.equal(failed.state, 'failed');
    assert.ok(!JSON.stringify(failed).includes('PLANTED'));
  });

  test('a sign-in no one finishes reads expired, and its session is ended', async () => {
    const { ask, sessions } = seam();
    const verbs = verbsWith(ask, 10);
    await Effect.runPromise(verbs.harnessSignIn('claude'));
    await vi.waitFor(async () => assert.equal((await Effect.runPromise(verbs.harnessSignInState('claude'))).state, 'expired'));
    assert.equal(sessions[0]?.ended, true);
  });

  test('a cancel reads none and ends the session', async () => {
    const { ask, sessions } = seam();
    const verbs = verbsWith(ask);
    await Effect.runPromise(verbs.harnessSignIn('claude'));
    assert.deepEqual(await Effect.runPromise(verbs.harnessSignInCancel('claude')), { state: 'none' });
    assert.equal(sessions[0]?.ended, true);
  });

  test('a harness with no account sign-in is refused, and nothing is asked', async () => {
    const { ask, sessions } = seam();
    const verbs = verbsWith(ask);
    assert.equal((await refusalOf(verbs.harnessSignIn('codex'))).reason, 'no-account-sign-in');
    assert.equal((await refusalOf(verbs.harnessSignIn('nope'))).reason, 'no-account-sign-in');
    assert.equal(sessions.length, 0);
  });
});
