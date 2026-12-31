/**
 * The doctor's `environment` piece as it is wired: a token left in the server's environment is named with both ways out and its value is
 * nowhere in the answer, nor is one written into `NEMIA_PASS_ENV` by mistake; a server that holds nothing of the kind reads met. Which
 * variables are said is the laws of `contracts/pass-env.contract.ts`.
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import { passEnv, type Env } from '../config/config.store.ts';
import { environmentPiece } from './environment-piece.ts';

/** What a server's process holds that nobody has to move: the basics, a harness's sign-in, Nemia's settings and what systemd sets. */
const SERVER = {
  PATH: '/usr/bin',
  HOME: '/home/someone',
  CLAUDE_CODE_OAUTH_TOKEN: 'planted-sign-in',
  WF_ROOT: '/store',
  WF_MAX_CONCURRENT: '4',
  INVOCATION_ID: 'planted-invocation',
  SSH_AUTH_SOCK: '/run/agent',
};

/** The piece as the readiness read asks it, of the server's environment `env`. */
const pieceOf = (env: Env) => environmentPiece(env, passEnv(env));

describe('environmentPiece', () => {
  test('is met, and names nothing, where the server holds only what runs need or what is its own', () => {
    const got = pieceOf(SERVER);
    assert.deepEqual([got.state, got.fixes], ['met', []]);
    for (const name of Object.keys(SERVER)) assert.equal(got.message.includes(name), false, name);
  });

  test('is missing where a token stays behind: named, with both ways out, and no value anywhere', () => {
    const got = pieceOf({ ...SERVER, DEPLOY_TOKEN: 'planted-deploy', JAVA_HOME: '/planted/java', NEMIA_PASS_ENV: 'DOCKER_HOST' });
    assert.deepEqual([got.state, got.area, got.cost], ['missing', 'service', 'server'], 'advised at an upgrade, and no run waits on it');
    assert.match(got.message, /DEPLOY_TOKEN/);
    assert.match(got.message, /JAVA_HOME/);
    assert.deepEqual(
      got.fixes.map((f) => f.command),
      ['nemia factory secret set <factory> <secret> <key>', 'nemia service install --env NEMIA_PASS_ENV=DOCKER_HOST,<names>'],
    );
    assert.doesNotMatch(JSON.stringify(got), /planted/);
  });

  test('is met where only a variable that is no token stays behind, said with the setting that lets it through', () => {
    const got = pieceOf({ ...SERVER, JAVA_HOME: '/planted/java' });
    assert.equal(got.state, 'met');
    assert.match(got.message, /JAVA_HOME/);
    assert.equal(got.fixes.length, 1);
    assert.deepEqual(pieceOf({ ...SERVER, JAVA_HOME: '/planted/java', NEMIA_PASS_ENV: 'JAVA_HOME' }).fixes, [], 'let through');
  });

  test('is missing where a listed name may not pass; one written with its value is told by its place, the value unsaid', () => {
    const got = pieceOf({ ...SERVER, NEMIA_PASS_ENV: 'WF_ROOT, DEPLOY_TOKEN=planted-deploy' });
    assert.equal(got.state, 'missing');
    assert.match(got.message, /WF_ROOT/);
    assert.match(got.message, /entry 2/);
    assert.doesNotMatch(JSON.stringify(got), /planted/);
  });
});
