/**
 * Codex's sign-in as the runtime reads it (`codexSignIn`, src/harness/codex/codex.ts), on a stub `codex` first on PATH: exit 0 is
 * signed in, any other exit signed out with the last line Codex printed, an answer past the bound and a `codex` that is not there
 * unknown. The bound is shortened here (the shipped one is `CODEX_SIGN_IN_MS`). Beside it, what a walled session is refused with where the
 * host is signed in to the system's keychain alone, which no file in its home says.
 */
import { test, vi } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { scratch } from 'test-kit/scratch';
import { codexSignIn } from '../src/index.ts';
import { codexHarness } from '../src/harness/codex/codex.ts';

/** A folder holding a `codex` whose body is `script`, and the environment that finds it first. */
const stubbed = (script: string) => {
  const bin = scratch('ae-codex-sign-in-');
  fs.writeFileSync(path.join(bin, 'codex'), `#!/bin/sh\n${script}\n`, { mode: 0o755 });
  return { PATH: `${bin}:/usr/bin:/bin` };
};

test('codexSignIn: signed in, signed out with its last line, unknown past the bound or with no codex', () => {
  assert.deepEqual(codexSignIn(stubbed('echo "Logged in using ChatGPT"; exit 0'), 5_000), { state: 'signed-in' });
  assert.deepEqual(codexSignIn(stubbed('echo "Not logged in" >&2; exit 1'), 5_000), {
    state: 'signed-out',
    said: 'Not logged in',
    code: 1,
  });
  assert.deepEqual(codexSignIn(stubbed('exec sleep 5'), 300), { state: 'unknown' });
  assert.deepEqual(codexSignIn({ PATH: scratch('ae-codex-none-') }, 5_000), { state: 'unknown' });
});

test('REFUSED: a walled session of a machine signed in to the keychain, until it is signed in to the file', (t) => {
  const { PATH } = stubbed('[ -s "$CODEX_HOME/auth.json" ] || [ "$2" != -c ]');
  const [host, own] = [scratch('ae-codex-keychain-'), scratch('ae-codex-keychain-own-')];
  vi.stubEnv('CODEX_HOME', host);
  t.onTestFinished(() => void vi.unstubAllEnvs());
  const { prepare } = codexHarness({ harnessBin: PATH.split(':')[0] });
  const request = { name: 'ae/t/1', brief: 'x', cwd: host };
  assert.doesNotThrow(() => prepare!(request, () => '', process.env), 'an unwalled one runs on the keychain');
  const [sessionFolder, credentialsFolder] = [path.join(own, 'codex'), path.join(own, 'login')];
  const walled = { ...request, sessionFolder, credentialsFolder };
  assert.throws(() => prepare!(walled, () => '', process.env));
  fs.rmSync(sessionFolder, { recursive: true });
  fs.mkdirSync(credentialsFolder);
  fs.writeFileSync(path.join(credentialsFolder, 'auth.json'), '{}');
  assert.doesNotThrow(() => prepare!(walled, () => '', process.env));
});
