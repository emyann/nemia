/**
 * A remote server's header given from a secret, on each road that computes a sign-in's key: the bytes, and so the key, are those of the same
 * header in plain text, in a spawn's token file, a pass's refresh, a state read and a sign-out, and its value is in no argument of a command.
 */
import type { McpServerStatus } from '@anthropic-ai/claude-agent-sdk';
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import { Effect } from 'effect';
import { scratch } from 'test-kit/scratch';
import { fold } from '../core/index.ts';
import { TASK_LABEL } from '../core/labels.ts';
import { mcpKeyOf } from '../harness/claude/store.ts';
import { handedFileOf } from '../harness/mcp-handed.ts';
import type { McpCli } from '../harness/mcp-sign-in.ts';
import type { McpStatusAsk } from '../harness/mcp-state.ts';
import { holdToken, tokenFileOf } from '../harness/mcp-token.ts';
import { serversNow } from '../harness/secret-env.ts';
import type { RemoteMcpServer, RunnerOps, SpawnRequest } from '../harness/seam.ts';
import { heldSources } from './mcp-refresh.ts';
import { mcpSignInVerbsOf } from './mcp-sign-in.ts';
import { mcpStateVerbOf } from './mcp-state.ts';
import { runnersOf, type HarnessConfig } from './options.ts';

const CLAUDE: Record<string, HarnessConfig> = { claude: 'claude' };
const VALUE = 'a planted value';
const AT = { type: 'http', url: 'https://a.example/mcp', oauth: { clientId: 'cid', callbackPort: 8791 } } as const;
const PLAIN: RemoteMcpServer = { ...AT, headers: { 'A-First': '1', 'M-Team': VALUE, 'Z-Last': '2' } };
const NAMED: RemoteMcpServer = { ...AT, headers: { 'Z-Last': '2', 'A-First': '1' }, secretHeaders: { 'M-Team': 'secret/f/api/team' } };
const secrets = (name: string) => (name === 'secret/f/api/team' ? VALUE : undefined);
const FROM = { tokenEndpoint: 'https://provider.example/token', clientId: 'cid' };

/** A store with a token held for the server as its header in plain text names it. */
const heldFor = (server: RemoteMcpServer) => {
  const root = scratch('ae-secret-headers-');
  holdToken(root, 'a', server, { accessToken: 'at', refreshToken: 'rt', expiresInSeconds: 86_400, refreshExpiresInSeconds: null }, FROM);
  return { root, file: tokenFileOf(root, 'a', server) };
};

/** What a harness is asked to spawn by the engine's own wrappers, for a task whose server is `server`. */
const spawnedWith = async (root: string, server: RemoteMcpServer) => {
  const spawned: SpawnRequest[] = [];
  const hand = { spawn: (r: SpawnRequest) => Effect.sync(() => void spawned.push(r)) } as unknown as RunnerOps;
  const ops = runnersOf({ hand }, { root, secrets }).hand;
  assert.ok(ops);
  await Effect.runPromise(ops.spawn({ name: 'n', brief: '', cwd: root, config: { mcp: { a: server } }, resource: { [TASK_LABEL]: 't' } }));
  return spawned[0];
};

describe('a header given from a secret keeps the key of the same header in plain text', () => {
  test('its bytes with the value laid in are the plain server’s', () => {
    const { a } = serversNow(secrets, { a: NAMED }).servers;
    assert.equal(mcpKeyOf('a', a as RemoteMcpServer), mcpKeyOf('a', serversNow(undefined, { a: PLAIN }).servers.a as RemoteMcpServer));
  });

  test('a spawn is handed the token held for it, and its journalled config still names the secret alone', async () => {
    const { root, file } = heldFor(PLAIN);
    const spawned = await spawnedWith(root, NAMED);
    assert.deepEqual(spawned?.mcpTokenFiles, { a: handedFileOf(file) });
    assert.deepEqual(spawned?.config?.mcp, { a: NAMED });
  });

  test('a pass keeps that token fresh, and leaves out a server whose secret has no value', () => {
    const { root, file } = heldFor(PLAIN);
    const at = new Date(0).toISOString();
    const state = fold('t', [
      { kind: 'filed', at, brief: '', cwd: '/x', queued: false, config: { mcp: { a: NAMED } } },
      { kind: 'starting', at, attempt: 1 },
    ]);
    assert.deepEqual(
      heldSources(root, secrets)([{ state }]).map(({ id }) => id),
      [file],
    );
    assert.deepEqual(heldSources(root)([{ state }]), []);
  });

  test('a state read hands the harness the value and the token’s helper, and is refused where the secret has none', async () => {
    const { root } = heldFor(PLAIN);
    const asked: Record<string, RemoteMcpServer>[] = [];
    const ask: McpStatusAsk = async (servers) => {
      asked.push(servers);
      return [{ name: 'a', status: 'connected', tools: [] }] as readonly McpServerStatus[];
    };
    await Effect.runPromise(mcpStateVerbOf(CLAUDE, root, undefined, ask, undefined, secrets)({ a: NAMED }));
    assert.equal(mcpKeyOf('a', asked[0]?.a as RemoteMcpServer), mcpKeyOf('a', PLAIN));
    assert.ok('headersHelper' in (asked[0]?.a ?? {}));
    const refused = await Effect.runPromise(Effect.flip(mcpStateVerbOf(CLAUDE, root, undefined, ask)({ a: NAMED })));
    assert.equal(refused.reason, 'BadArgument');
    assert.equal(asked.length, 1);
  });

  test('a sign-out drops the token held for it; one Claude Code holds is cleared with the value in the environment alone', async () => {
    const { root } = heldFor(PLAIN);
    const calls: { args: readonly string[]; env: NodeJS.ProcessEnv }[] = [];
    const cli: McpCli = async (args, { env }) => {
      calls.push({ args, env });
      return { code: 0, out: '' };
    };
    const verbs = mcpSignInVerbsOf(CLAUDE, root, undefined, { cli }, undefined, secrets);
    await Effect.runPromise(verbs.mcpSignOut('a', NAMED));
    assert.equal(calls.length, 0, 'the token the runtime held was the one found');
    await Effect.runPromise(verbs.mcpSignOut('a', NAMED));
    const headers = calls[0]?.args.flatMap((arg, n, args) => (args[n - 1] === '--header' ? [arg] : []));
    assert.deepEqual(headers, ['A-First: 1', 'M-Team: ${AE_MCP_HEADER_1}', 'Z-Last: 2']);
    assert.equal(calls[0]?.env.AE_MCP_HEADER_1, VALUE);
    assert.ok(!JSON.stringify(calls.map(({ args }) => args)).includes(VALUE));
  });
});

describe('a server whose Authorization names a secret signs in by it alone', () => {
  const named: RemoteMcpServer = { ...AT, secretHeaders: { authorization: 'secret/f/api/team' } };
  test('no token file is handed for it', async () => {
    const { root } = heldFor({ ...AT, headers: { authorization: VALUE } });
    assert.equal((await spawnedWith(root, named))?.mcpTokenFiles, undefined);
  });
  test('a sign-in to it is refused', async () => {
    const verbs = mcpSignInVerbsOf(CLAUDE, scratch('ae-secret-headers-'), undefined, {}, undefined, secrets);
    assert.equal((await Effect.runPromise(Effect.flip(verbs.mcpSignIn('a', named)))).reason, 'BadArgument');
  });
});
