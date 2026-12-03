/**
 * What a harness folder rests on (`src/harness/claude/folder.ts`, `docs/harness.md`, *A config folder per factory*): the bundled Claude
 * Code
 * finds the engine's login in the store `CLAUDE_SECURESTORAGE_CONFIG_DIR` names while `CLAUDE_CONFIG_DIR` names a folder of its own, and
 * finds
 * none where it is not given. The variable is undocumented, so a bump that drops it fails here and not as a factory signed out.
 *
 * A boundary test: the real bundled `claude` child, its `auth status`, no network, in a home and folders of scratch.
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { scratch } from 'test-kit/scratch';
import { authStatusOf } from '../src/harness/claude/sign-in.ts';
import { claudeExecutableOf } from '../src/harness/mcp-sign-in.ts';

/** A login that does not expire for years, of no account: what `auth status` reads without asking anyone. */
const LOGIN = {
  claudeAiOauth: { accessToken: 'a', refreshToken: 'r', expiresAt: 4_102_444_800_000, scopes: ['user:inference'], subscriptionType: 'max' },
};

/** What `claude auth status` says of `loggedIn`, run under `env` alone in a home of scratch. */
const loggedInUnder = (env: Record<string, string>) => {
  const claude = claudeExecutableOf(undefined);
  assert.ok(claude !== undefined, 'the SDK bundles a Claude Code for this platform');
  const ran = spawnSync(claude, ['auth', 'status'], {
    encoding: 'utf8',
    timeout: 60_000,
    env: { PATH: process.env.PATH ?? '', HOME: scratch('ae-folder-home-'), ...env },
  });
  return authStatusOf(ran.stdout ?? '')?.loggedIn;
};

describe('the harness folder on the real Claude Code', () => {
  test('a login planted in the store is found from another config folder only where CLAUDE_SECURESTORAGE_CONFIG_DIR names the store', () => {
    const store = scratch('ae-folder-store-');
    fs.writeFileSync(path.join(store, '.credentials.json'), JSON.stringify(LOGIN), { mode: 0o600 });
    const folder = scratch('ae-folder-config-');
    assert.equal(loggedInUnder({ CLAUDE_CONFIG_DIR: folder, CLAUDE_SECURESTORAGE_CONFIG_DIR: store }), true);
    assert.equal(loggedInUnder({ CLAUDE_CONFIG_DIR: folder }), false);
  });
});
