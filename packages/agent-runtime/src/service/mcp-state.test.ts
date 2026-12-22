/**
 * The engine's `mcpState` verb (`mcpStateVerbOf`), over an ask of a test's own: where it opens its session, and what it refuses
 * before it opens one.
 *
 * The cwd is the thing to pin. The probe lists the servers of the folder its session runs in, and the engine's `root` is required
 * with no default since the store's root became a given: a verb that handed `process.cwd()`, or anything but the root it was built
 * with, would list another checkout's servers and nothing would say so.
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import { Effect } from 'effect';
import type { McpServerStatus } from '@anthropic-ai/claude-agent-sdk';
import { mcpStateVerbOf } from './mcp-state.ts';
import type { HarnessConfig } from './options.ts';
import type { McpStatusAsk } from '../harness/mcp-state.ts';
import type { RemoteMcpServer } from '../harness/seam.ts';
import { codex } from '../harness/codex/codex.ts';
import fs from 'node:fs';
import path from 'node:path';
import { scratch } from 'test-kit/scratch';
import { handedFileOf } from '../harness/mcp-handed.ts';
import { holdToken, tokenFileOf } from '../harness/mcp-token.ts';

const CLAUDE: Record<string, HarnessConfig> = { claude: 'claude' };
const RECORD: Record<string, RemoteMcpServer> = { github: { type: 'http', url: 'https://api.githubcopilot.com/mcp/' } };

/** An ask that answers one connected server and writes down the cwd each session was opened in. */
const asking = () => {
  const at: string[] = [];
  const ask: McpStatusAsk = async (_servers, cwd) => {
    at.push(cwd);
    return [{ name: 'github', status: 'connected', tools: [] }] as readonly McpServerStatus[];
  };
  return { ask, at };
};

/** The refusal `effect` fails with: a verb that succeeds fails the test. */
const refusalOf = <A, E>(effect: Effect.Effect<A, E>) =>
  Effect.runPromise(Effect.flip(effect)) as Promise<{ _tag?: string; message: string }>;

describe('mcpStateVerbOf: where the verb opens its session, and what it refuses before it opens one', () => {
  test("the verb opens its session in the engine's root, which it was built with, and never in the process's own cwd", async () => {
    const { ask, at } = asking();
    const read = await Effect.runPromise(mcpStateVerbOf(CLAUDE, '/var/empty/engine-root', undefined, ask)(RECORD));
    assert.deepEqual(at, ['/var/empty/engine-root'], 'the root the verb was built with is the folder the servers are read in');
    assert.notEqual(at[0], process.cwd(), "and not the process's, which is what a dropped root would leave");
    assert.equal(read.read, true);
  });
  test('a second engine, a second root: each verb reads under its own, so two engines of one process do not share a checkout', async () => {
    const a = asking();
    const b = asking();
    await Effect.runPromise(mcpStateVerbOf(CLAUDE, '/var/empty/one', undefined, a.ask)(RECORD));
    await Effect.runPromise(mcpStateVerbOf(CLAUDE, '/var/empty/two', undefined, b.ask)(RECORD));
    assert.deepEqual([a.at, b.at], [['/var/empty/one'], ['/var/empty/two']]);
  });
  test('REFUSED: an empty record asks nothing: there is no state to read, and no session is opened', async () => {
    const { ask, at } = asking();
    const err = await refusalOf(mcpStateVerbOf(CLAUDE, '/var/empty/engine-root', undefined, ask)({}));
    assert.deepEqual([err._tag, (err as { reason?: string }).reason], ['McpStateRefused', 'BadArgument']);
    assert.deepEqual(at, [], 'a refusal opens no session at all');
  });
  test('REFUSED: an engine that runs no Claude Code harness has nothing to read a state through, and opens no session', async () => {
    const { ask, at } = asking();
    const err = await refusalOf(mcpStateVerbOf({ codex }, '/var/empty/engine-root', undefined, ask)(RECORD));
    assert.deepEqual([err._tag, (err as { reason?: string }).reason], ['McpStateRefused', 'Unsupported']);
    assert.deepEqual(at, [], 'a refusal opens no session at all');
  });
});

const GRANT = { accessToken: 'at', refreshToken: 'rt', expiresInSeconds: 3600, refreshExpiresInSeconds: 3600 };
const FROM = { tokenEndpoint: 'https://github.example/token', clientId: 'Iv1' };
const serverWith = (header: string) =>
  ({
    type: 'http',
    url: 'https://api.githubcopilot.com/mcp/',
    headers: { 'X-MCP-Toolsets': header },
    oauth: { clientId: 'Iv1' },
  }) satisfies RemoteMcpServer;

/**
 * Claude Code 2.1.333's needs-auth cache, as far as a state read meets it: an ask that finds the server's name in its folder's cache says
 * `needs-auth` and asks nothing of the server; a server with a helper, or signed in by the harness's own store (`signedIn`, by its
 * header), says `connected`; any other says `needs-auth` and writes its name into its folder's cache. The folder is the one the read hands.
 */
const claudeLike = (signedIn: readonly string[] = []) => {
  const folders: (string | undefined)[] = [];
  const ask: McpStatusAsk = async (servers, _cwd, _executable, _stop, folder) => {
    folders.push(folder);
    const cache = path.join(folder ?? '', 'mcp-needs-auth-cache.json');
    const cached: Record<string, unknown> = fs.existsSync(cache) ? JSON.parse(fs.readFileSync(cache, 'utf8')) : {};
    return Object.entries(servers).map(([name, server]) => {
      const connected = !(name in cached) && ('headersHelper' in server || signedIn.includes(String(server.headers?.['X-MCP-Toolsets'])));
      if (!connected && !(name in cached)) fs.writeFileSync(cache, JSON.stringify({ ...cached, [name]: { timestamp: 1 } }));
      return { name, status: connected ? 'connected' : 'needs-auth' };
    });
  };
  return { ask, folders };
};

const statusOf = (read: { read: boolean; servers?: readonly { status: string }[] }) => (read.read ? read.servers?.[0]?.status : 'unread');

describe("mcpStateVerbOf: a server signed in by a code is read with its helper, and a factory's folder is its own", () => {
  test('a server with a token held under the root is handed a headersHelper naming the file a session reads, and one with none is handed none', async () => {
    const root = scratch('ae-state-root-');
    const folder = scratch('ae-state-folder-');
    const signed = serverWith('context');
    holdToken(root, 'github', signed, GRANT, FROM);
    const seen: Record<string, unknown>[] = [];
    const ask: McpStatusAsk = async (servers) => {
      seen.push(servers);
      return [];
    };
    await Effect.runPromise(mcpStateVerbOf(CLAUDE, root, undefined, ask)({ github: signed, other: serverWith('repos') }, folder));
    const [handed] = seen as { github: { headersHelper?: string }; other: { headersHelper?: string } }[];
    assert.ok(
      handed?.github.headersHelper?.includes(handedFileOf(tokenFileOf(root, 'github', signed))),
      String(handed?.github.headersHelper),
    );
    assert.equal(handed?.other.headersHelper, undefined);
  });
  test("two factories' servers of one name: the one not signed in leaves its entry in its own folder, and the signed-in one reads connected", async () => {
    const root = scratch('ae-state-root-');
    const [a, b] = [scratch('ae-state-a-'), scratch('ae-state-b-')];
    const { ask, folders } = claudeLike(['signed']);
    const read = (server: RemoteMcpServer, folder: string) =>
      Effect.runPromise(mcpStateVerbOf(CLAUDE, root, undefined, ask)({ github: server }, folder));
    assert.equal(statusOf(await read(serverWith('unsigned'), a)), 'needs-auth');
    assert.equal(statusOf(await read(serverWith('signed'), b)), 'connected', "the other factory's entry does not hold it");
    assert.deepEqual(folders, [a, b]);
    assert.ok(fs.existsSync(path.join(a, 'mcp-needs-auth-cache.json')));
    assert.equal(fs.existsSync(path.join(b, 'mcp-needs-auth-cache.json')), false);
  });
  test('the same two reads in one folder, as before the folders, leave the signed-in server needs-auth', async () => {
    const root = scratch('ae-state-root-');
    const shared = scratch('ae-state-shared-');
    const { ask } = claudeLike(['signed']);
    const read = (server: RemoteMcpServer) => Effect.runPromise(mcpStateVerbOf(CLAUDE, root, undefined, ask)({ github: server }, shared));
    await read(serverWith('unsigned'));
    assert.equal(statusOf(await read(serverWith('signed'))), 'needs-auth');
  });
  test('an entry a read left before the code was typed is forgotten once its token is held, and the entry of a server with none stays', async () => {
    const root = scratch('ae-state-root-');
    const folder = scratch('ae-state-folder-');
    const signed = serverWith('context');
    const cache = path.join(folder, 'mcp-needs-auth-cache.json');
    fs.writeFileSync(cache, JSON.stringify({ github: { timestamp: 1 }, other: { timestamp: 1 } }));
    const { ask } = claudeLike();
    const read = (record: Record<string, RemoteMcpServer>) =>
      Effect.runPromise(mcpStateVerbOf(CLAUDE, root, undefined, ask)(record, folder));
    assert.equal(statusOf(await read({ github: signed })), 'needs-auth');
    holdToken(root, 'github', signed, GRANT, FROM);
    fs.writeFileSync(cache, JSON.stringify({ github: { timestamp: 1 }, other: { timestamp: 1 } }));
    assert.equal(statusOf(await read({ github: signed })), 'connected');
    assert.deepEqual(Object.keys(JSON.parse(fs.readFileSync(cache, 'utf8'))), ['other']);
  });
});
