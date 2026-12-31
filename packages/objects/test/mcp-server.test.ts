/**
 * The McpServer (`src/mcp-server.ts`): a server and a page of them as the Api's endpoints answer them, every key kept, its headers
 * plain text or a key of a Secret; a builtin server, with no namespace and no status; its transport and state closed words; the write body
 * and the sign-in's answers as the Api's endpoints take and answer them.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { Schema } from 'effect';
import { API_VERSION, McpServer, McpServerWrite, SignInState, serverTarget } from 'objects';
import { answered, taken } from './served.ts';

const AUTHORIZATION = { valueFrom: { secretKeyRef: { name: 'github', key: 'authorization' } } } as const;

const github = {
  apiVersion: API_VERSION,
  kind: 'McpServer',
  metadata: { name: 'github', namespace: 'mill', creationTimestamp: '2026-11-04T00:00:00.000Z', resourceVersion: 's1' },
  spec: {
    type: 'http',
    url: 'https://api.githubcopilot.com/mcp/',
    headers: { 'X-MCP-Toolsets': 'actions,repos', Authorization: AUTHORIZATION },
    oauth: { clientId: 'abc', callbackPort: 8765 },
  },
  status: { state: 'needs-auth', tools: 12, error: 'sign in first' },
} as const;

/** A builtin server: spec only, no namespace, no status, no optional key. */
const builtin = {
  apiVersion: API_VERSION,
  kind: 'McpServer',
  metadata: { name: 'docs', creationTimestamp: '2026-11-04T00:00:00.000Z', resourceVersion: 'b1' },
  spec: { type: 'sse', url: 'https://docs.example/mcp' },
} as const;

test("the Api's get answers a server, its list and the builtin list a page of them, a builtin one with spec alone", () => {
  assert.deepEqual(answered('mcpservers', 'get', github), github);
  assert.deepEqual(answered('mcpservers', 'get', builtin), builtin);
  assert.deepEqual(answered('mcpservers', 'get', { ...github, status: {} }), { ...github, status: {} });
  const page = { apiVersion: API_VERSION, kind: 'McpServerList', metadata: {}, items: [builtin] };
  assert.deepEqual(answered('mcpservers', 'list', page), page);
  assert.deepEqual(answered('mcpservers', 'listLibrary', page), page);
  assert.equal(answered('mcpservers', 'get', { ...github, kind: 'Server' }), undefined);
  assert.equal(answered('mcpservers', 'listLibrary', { ...page, kind: 'ServerList' }), undefined);
});

test('the write takes a server read back, a header plain text or a key of a Secret, and refuses one that is neither', () => {
  const read = {
    type: 'http',
    url: 'https://api.githubcopilot.com/mcp/',
    headers: { 'X-MCP-Toolsets': 'actions', Authorization: AUTHORIZATION },
  };
  assert.deepEqual(taken('mcpservers', 'put', read), read);
  assert.deepEqual(taken('mcpservers', 'put', { url: 'https://x.example/mcp' }), { url: 'https://x.example/mcp' });
  const signedIn = { url: 'https://x.example/mcp', oauth: { clientId: 'abc' } };
  assert.deepEqual(taken('mcpservers', 'put', signedIn), signedIn);
  assert.equal(taken('mcpservers', 'put', { type: 'carrier-pigeon' }), undefined);
  for (const neither of [{ valueFrom: {} }, { valueFrom: { secretKeyRef: { name: 'github' } } }, 1])
    assert.equal(taken('mcpservers', 'put', { ...read, headers: { Authorization: neither } }), undefined);
});

const files = {
  type: 'stdio',
  package: { registryType: 'npm', identifier: '@acme/files', version: '1.2.3' },
  command: 'files',
  args: ['--root', '/srv'],
  env: { LOG_LEVEL: 'debug' },
} as const;

test('a local server is served with its package and its install, taken whole, and one line says what each server is', () => {
  const served = { ...github, spec: files, status: { install: { phase: 'failed', message: 'no such version' } } };
  assert.deepEqual(answered('mcpservers', 'get', served), served);
  assert.equal(answered('mcpservers', 'get', { ...served, status: { install: { phase: 'lost' } } }), undefined);
  assert.deepEqual(taken('mcpservers', 'put', files), files);
  assert.deepEqual(
    taken('mcpservers', 'put', { command: 'npx' }),
    { command: 'npx' },
    'a bare command reaches the refusal that says the fix',
  );
  assert.equal(serverTarget(files), '@acme/files@1.2.3');
  assert.equal(serverTarget(github.spec), github.spec.url);
});

test("the sign-in's answers are the Api's endpoints', both roads decode, and one endpoint's answer is not another's", () => {
  const byCode = {
    route: 'device',
    userCode: 'WDJB-MJHT',
    verificationUri: 'https://github.com/login/device',
    until: '2026-11-04T00:15:00.000Z',
  };
  const byBrowser = { route: 'browser', authUrl: 'https://github.com/login/oauth/authorize?x=1', until: '2026-11-04T00:05:00.000Z' };
  assert.deepEqual(answered('mcpservers', 'signIn', byCode), byCode);
  assert.deepEqual(answered('mcpservers', 'signIn', byBrowser), byBrowser);
  assert.deepEqual(answered('mcpservers', 'signInState', { state: 'none' }), { state: 'none' });
  const waiting = { state: 'waiting', until: byCode.until, started: byCode };
  assert.deepEqual(answered('mcpservers', 'signInState', waiting), waiting, 'a page opened later reads what the sign-in answered');
  const failed = { state: 'failed', until: '2026-11-04T00:05:00.000Z', why: 'denied' };
  assert.deepEqual(answered('mcpservers', 'signInState', failed), failed);
  assert.deepEqual(answered('mcpservers', 'signOut', { ended: 'cancelled' }), { ended: 'cancelled' });
  assert.equal(answered('mcpservers', 'signOut', byCode), undefined);
  assert.equal(answered('mcpservers', 'signIn', { ended: 'signed-out' }), undefined);
});

test('REFUSED: a sign-in by a code with no code, a road off its words, and an ending off its words', () => {
  assert.equal(
    answered('mcpservers', 'signIn', { route: 'device', verificationUri: 'https://github.com/login/device', until: 'x' }),
    undefined,
  );
  assert.equal(answered('mcpservers', 'signIn', { route: 'telepathy', authUrl: 'https://x.example', until: 'x' }), undefined);
  assert.equal(answered('mcpservers', 'signOut', { ended: 'vanished' }), undefined);
});

test('REFUSED: a transport, a state or a sign-in state off its words, and another kind', () => {
  const decode = Schema.decodeUnknownSync(McpServer);
  assert.throws(() => decode({ ...github, spec: { ...github.spec, type: 'ws' } }));
  assert.throws(() => decode({ ...github, status: { state: 'up' } }));
  assert.throws(() => decode({ ...github, kind: 'Server' }));
  assert.throws(() => Schema.decodeUnknownSync(SignInState)({ state: 'signed' }));
  assert.throws(() => Schema.decodeUnknownSync(McpServerWrite)({ url: 'https://x.example/mcp', type: 'ws' }));
});
