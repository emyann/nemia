/**
 * A harness's account signed in to (`account.verb.ts`), over the runtime's stand-in, which records the sign-ins started and the codes
 * taken, and never a code's text.
 *
 * The rules: a code that connects takes away the token the daemon loaded from the store's file — the file and the variable both — and
 * sweeps the needs once, so the readiness read says the new state; a variable the daemon's own environment set is never changed, and a
 * sign-in is refused `Invalid` before the engine is asked while one is set; with no token kept nothing is removed; a code with none
 * waiting is a `Conflict`, a harness with no account sign-in `NotFound`, and a pasted token `Invalid` and never handed on.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { Effect } from 'effect';
import { testEngine } from 'agent-runtime/testing';
import { scratch } from 'test-kit/scratch';
import { testPlace } from '../../testing.ts';
import { engineOf, runWith as runOver, type EngineService } from '../runtime-client.ts';
import type { PlaceService } from '../place/place.store.ts';
import { checkKey, needsMemo, NeedsMemory } from '../needs/needs.verb.ts';
import { harnessSignIn, harnessSignInCancel, harnessSignInCode, harnessSignInState } from './account.verb.ts';
import { claudeTokenFile, loadClaudeToken, TOKEN_VARIABLE, writeClaudeToken } from './sign-in.store.ts';

/** A program run over an engine and the test place, which a sweep of the needs asks. */
const runWith = <A, E>(engine: Parameters<typeof runOver>[0], program: Effect.Effect<A, E, EngineService | PlaceService>) =>
  runOver(engine, program.pipe(Effect.provide(testPlace().layer)));

/** What a refused program failed with: its tag. */
const refusal = (p: Promise<unknown>) =>
  p.then(
    (v) => assert.fail(`resolved with ${JSON.stringify(v)}`),
    (e: { _tag?: string; message: string }) => e,
  );

/** A store holding a kept token, and the environment the daemon loaded it into. */
const kept = () => {
  const home = scratch('wf-account-sign-in-');
  writeClaudeToken(home, 'kept-token-value');
  const env: Record<string, string | undefined> = { WF_ROOT: home };
  assert.equal(loadClaudeToken(env, home), 'loaded');
  return { home, env };
};

test('a code that connects takes the kept token away, file and variable, and sweeps the needs once', async () => {
  const { home, env } = kept();
  const engine = testEngine();
  const memo = needsMemo(home);
  memo.asked.set(checkKey({ check: 'true' }), { check: 'true' });
  const run = <A, E>(program: Effect.Effect<A, E, EngineService | PlaceService>) =>
    runWith(engineOf(engine.layer), program.pipe(Effect.provideService(NeedsMemory, memo)));
  const started = (await run(harnessSignIn('claude', env, home))) as { state: string; harness: string };
  assert.deepEqual([started.harness, started.state], ['claude', 'waiting']);
  assert.ok(fs.existsSync(claudeTokenFile(home)), 'nothing is taken away before the sign-in connects');
  const version = memo.version;
  const done = (await run(harnessSignInCode('claude', 'CODE#STATE', env, home))) as { state: string };
  assert.equal(done.state, 'connected');
  assert.equal(env[TOKEN_VARIABLE], undefined);
  assert.equal(fs.existsSync(claudeTokenFile(home)), false);
  assert.ok(memo.version > version, 'the needs were swept once');
});

test('a variable the daemon was given is never changed, and a sign-in is refused before the engine is asked', async () => {
  const home = scratch('wf-account-sign-in-given-');
  const env: Record<string, string | undefined> = { [TOKEN_VARIABLE]: 'given-by-the-service-unit' };
  const engine = testEngine();
  const refused = await refusal(runWith(engineOf(engine.layer), harnessSignIn('claude', env, home)));
  assert.equal(refused._tag, 'Invalid');
  assert.deepEqual(engine.accountSignIns, []);
  assert.equal(env[TOKEN_VARIABLE], 'given-by-the-service-unit');
});

test('with no token kept a sign-in removes nothing', async () => {
  const home = scratch('wf-account-sign-in-none-');
  const env: Record<string, string | undefined> = {};
  const engine = testEngine();
  await runWith(engineOf(engine.layer), harnessSignIn('claude', env, home));
  const done = await runWith(engineOf(engine.layer), harnessSignInCode('claude', 'CODE', env, home));
  assert.equal(done.state, 'connected');
  assert.deepEqual(env, {});
});

test('a token file written after the daemon started is removed too, so the next start does not load it over the sign-in', async () => {
  const home = scratch('wf-account-sign-in-late-');
  const env: Record<string, string | undefined> = { WF_ROOT: home };
  writeClaudeToken(home, 'kept-after-the-start');
  const engine = testEngine();
  await runWith(engineOf(engine.layer), harnessSignIn('claude', env, home));
  const done = await runWith(engineOf(engine.layer), harnessSignInCode('claude', 'CODE', env, home));
  assert.equal(done.state, 'connected');
  assert.equal(fs.existsSync(claudeTokenFile(home)), false);
  assert.equal(env[TOKEN_VARIABLE], undefined);
});

test('REFUSED: no sign-in waiting is a Conflict, no account sign-in NotFound, a pasted token Invalid and never handed on', async () => {
  const home = scratch('wf-account-sign-in-refused-');
  const engine = testEngine();
  const run = <A, E>(p: Effect.Effect<A, E, EngineService | PlaceService>) => runWith(engineOf(engine.layer), p);
  assert.equal((await refusal(run(harnessSignInCode('claude', 'CODE', {}, home))))._tag, 'Conflict');
  assert.equal((await refusal(run(harnessSignIn('nosuch', {}, home))))._tag, 'NotFound');
  await run(harnessSignIn('claude', {}, home));
  assert.equal((await refusal(run(harnessSignIn('claude', {}, home))))._tag, 'Conflict');
  assert.equal((await refusal(run(harnessSignInCode('claude', 'sk-ant-oat01-PLANTED', {}, home))))._tag, 'Invalid');
  assert.equal(engine.accountCodes.count, 0);
  assert.equal(((await run(harnessSignInState('claude'))) as { state: string }).state, 'waiting');
  assert.equal(((await run(harnessSignInCancel('claude'))) as { state: string }).state, 'none');
});
