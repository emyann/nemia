/**
 * Claude Code's credentials file as the runtime reads it (`claudeStored`), and the key a server's sign-in is filed under in it
 * (`mcpKeyOf`). That the bundled Claude Code writes the file so, and files under that key, is `test/claude-handed.boundary.test.ts`'s.
 */
import { afterEach, describe, test, vi } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { scratch } from 'test-kit/scratch';
import { claudeKeepsFile, claudeStored, mcpKeyOf } from './store.ts';

afterEach(() => void vi.unstubAllEnvs());

/** A credentials folder the engine's own is set to, its file holding `text` where given. */
const store = (text?: string) => {
  const folder = scratch('ae-claude-store-');
  vi.stubEnv('CLAUDE_SECURESTORAGE_CONFIG_DIR', folder);
  if (text !== undefined) fs.writeFileSync(path.join(folder, '.credentials.json'), text);
};

describe('mcpKeyOf: the name and the hash Claude Code files a server under', () => {
  test('a server with no headers is hashed with an empty map of them', () => {
    assert.equal(
      mcpKeyOf('a', { type: 'http', url: 'https://a.example/mcp' }),
      mcpKeyOf('a', { type: 'http', url: 'https://a.example/mcp', headers: {} }),
    );
  });
  test('its headers count, in the order they are handed', () => {
    const at = { type: 'http', url: 'https://a.example/mcp' };
    const [one, other] = [mcpKeyOf('a', { ...at, headers: { x: '1', y: '2' } }), mcpKeyOf('a', { ...at, headers: { y: '2', x: '1' } })];
    assert.match(one, /^a\|[0-9a-f]{16}$/);
    assert.notEqual(one, other);
    assert.notEqual(one, mcpKeyOf('a', at));
  });
});

describe('claudeStored: the sign-ins the file holds, and of a refresh token only whether there is one', () => {
  test('a login and a server are read, their refresh tokens never', () => {
    const [accessToken, refreshToken, expiresAt] = ['at', 'planted-refresh', 5];
    store(
      JSON.stringify({
        claudeAiOauth: { accessToken, refreshToken, expiresAt, odd: 1 },
        mcpOAuth: { 'a|1': { accessToken, refreshToken, expiresAt } },
      }),
    );
    const { login, server } = claudeStored();
    assert.deepEqual(login, { accessToken, expiresAt, refreshable: true, plan: {} });
    assert.deepEqual(server('a|1'), { accessToken, expiresAt, refreshable: true });
    assert.equal(server('b|1'), undefined);
    assert.equal(server('toString'), undefined);
  });
  test('an entry with an empty access token, or that does not decode, is none, and the others stand', () => {
    store(JSON.stringify({ mcpOAuth: { empty: { accessToken: '' }, odd: { accessToken: 3 }, good: { accessToken: 'at' } } }));
    const { login, server } = claudeStored();
    assert.deepEqual([login, server('empty'), server('odd')], [undefined, undefined, undefined]);
    assert.deepEqual(server('good'), { accessToken: 'at', expiresAt: null, refreshable: false });
  });
  for (const [what, text] of [
    ['a file that is no JSON', '{'],
    ['a file of another shape', '[]'],
    ['no file', undefined],
  ] as const)
    test(`${what} gives nothing`, () => {
      store(text);
      const { login, server } = claudeStored();
      assert.deepEqual([login, server('a|1')], [undefined, undefined]);
    });
  test('macOS keeps a file only where one is there', () => {
    store();
    assert.deepEqual([claudeKeepsFile('darwin'), claudeKeepsFile('linux')], [false, true]);
    store('{}');
    assert.equal(claudeKeepsFile('darwin'), true);
  });
});
