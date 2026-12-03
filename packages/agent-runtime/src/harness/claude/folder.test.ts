/**
 * The harness folder as Claude Code reads it (`folder.ts`): the environment a folder gives a session, where the engine's credentials stay,
 * and the needs-auth entries a folder forgets.
 */
import { afterEach, describe, test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { scratch } from 'test-kit/scratch';
import { claudeCredentialsHome, claudeFolderEnv, claudeFolderOf, forgetHeldNeedsAuth } from './folder.ts';

const KEYS = ['CLAUDE_CONFIG_DIR', 'CLAUDE_SECURESTORAGE_CONFIG_DIR'] as const;
const before = Object.fromEntries(KEYS.map((key) => [key, process.env[key]]));

/** The two variables set to `values` for one body, each put back after. */
const withEnv = (values: Partial<Record<(typeof KEYS)[number], string>>, body: () => void) => {
  for (const key of KEYS) {
    const value = values[key];
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  body();
};

afterEach(() => {
  for (const key of KEYS) {
    const value = before[key];
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
});

describe("claudeFolderEnv: a task with a folder runs under it and keeps the engine's credentials", () => {
  test("no folder gives no variable, and the engine's own folder is its config folder", () => {
    withEnv({ CLAUDE_CONFIG_DIR: '/engine/claude' }, () => {
      assert.deepEqual(claudeFolderEnv(undefined), {});
      assert.equal(claudeFolderOf(undefined), '/engine/claude');
      assert.equal(claudeFolderOf('/store/f/harness/claude'), '/store/f/harness/claude');
    });
  });
  test("a folder sets CLAUDE_CONFIG_DIR to it and the credentials' store to the engine's own, in the order the daemon's variables name it", () => {
    withEnv({ CLAUDE_CONFIG_DIR: '/engine/claude', CLAUDE_SECURESTORAGE_CONFIG_DIR: '/engine/store' }, () => {
      assert.deepEqual(claudeFolderEnv('/store/f/harness/claude'), {
        CLAUDE_CONFIG_DIR: '/store/f/harness/claude',
        CLAUDE_SECURESTORAGE_CONFIG_DIR: '/engine/store',
      });
    });
    withEnv({ CLAUDE_CONFIG_DIR: '/engine/claude' }, () => {
      assert.equal(claudeCredentialsHome(), '/engine/claude');
      assert.equal(claudeFolderEnv('/f')['CLAUDE_SECURESTORAGE_CONFIG_DIR'], '/engine/claude');
    });
    withEnv({}, () => {
      assert.equal(claudeCredentialsHome(), path.join(process.env.HOME ?? '', '.claude'));
    });
  });
});

describe('forgetHeldNeedsAuth: the entries of servers whose token is held, and no other', () => {
  const cacheOf = (folder: string) => path.join(folder, 'mcp-needs-auth-cache.json');
  const entry = { timestamp: 1 };

  test('removes only the named entries', () => {
    const folder = scratch('claude-folder-');
    fs.writeFileSync(cacheOf(folder), JSON.stringify({ github: entry, other: entry }));
    forgetHeldNeedsAuth(folder, ['github']);
    assert.deepEqual(JSON.parse(fs.readFileSync(cacheOf(folder), 'utf8')), { other: entry });
  });
  test('a folder with no cache is left with none, and a name with no entry changes nothing', () => {
    const folder = scratch('claude-folder-');
    forgetHeldNeedsAuth(folder, ['github']);
    assert.equal(fs.existsSync(cacheOf(folder)), false);
    const text = JSON.stringify({ other: entry }, null, 4);
    fs.writeFileSync(cacheOf(folder), text);
    const at = fs.statSync(cacheOf(folder)).mtimeMs;
    forgetHeldNeedsAuth(folder, ['github']);
    assert.equal(fs.readFileSync(cacheOf(folder), 'utf8'), text);
    assert.equal(fs.statSync(cacheOf(folder)).mtimeMs, at);
  });
  test('a file that does not decode is left byte for byte', () => {
    const folder = scratch('claude-folder-');
    fs.writeFileSync(cacheOf(folder), '{"github": ');
    forgetHeldNeedsAuth(folder, ['github']);
    assert.equal(fs.readFileSync(cacheOf(folder), 'utf8'), '{"github": ');
  });
  test('no name given reads nothing', () => {
    forgetHeldNeedsAuth('/no/such/folder', []);
  });
});
