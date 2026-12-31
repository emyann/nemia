/**
 * A factory's MCP servers as objects (mcp-server.verb.ts): headers as recorded, the state carried or why it is unread; the builtin with no
 * namespace.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { Effect, Schema } from 'effect';
import { McpServer, McpServerList } from 'objects';
import { scratch } from 'test-kit/scratch';
import { StoreRoot } from '../../config/root.store.ts';
import { builtinServerList, mcpServerOf } from './mcp-server.verb.ts';

const home = scratch('nemia-mcp-server-object-');
const builtin = (query: Parameters<typeof builtinServerList>[0]) => builtinServerList(query).pipe(Effect.provideService(StoreRoot, home));
const HEADERS = { 'X-Toolsets': 'repos', Authorization: { valueFrom: { secretKeyRef: { name: 'docs', key: 'authorization' } } } };
const at = { stamp: () => '6', head: '6' };

test("a server's headers are as recorded, a Secret's key named, its state carried, and why the states are unread is its error", () => {
  const s = mcpServerOf(
    { name: 'docs', type: 'http', url: 'https://docs.example', headers: HEADERS, state: 'connected', tools: 3 },
    'mill',
    '2026-11-01T00:00:00.000Z',
    null,
    at,
  );
  assert.ok(Schema.is(McpServer)(s));
  assert.deepEqual(s.spec.headers, HEADERS);
  assert.deepEqual(s.status, { state: 'connected', tools: 3 });
  assert.equal(s.metadata.namespace, 'mill');
  assert.equal(s.metadata.resourceVersion, '6');
  const unread = mcpServerOf(
    { name: 'docs', type: 'sse', url: 'https://d', state: null },
    'mill',
    '2026-11-01T00:00:00.000Z',
    'no engine',
    at,
  );
  assert.deepEqual(unread.status, { error: 'no engine' });
});

test('the builtin servers are a McpServerList whose items carry a spec alone and no namespace', () => {
  const list = Effect.runSync(builtin({}));
  assert.ok(Schema.is(McpServerList)(list));
  assert.ok(list.items.length > 0, 'the package holds builtin servers');
  for (const s of list.items) {
    assert.equal(s.metadata.namespace, undefined);
    assert.equal(s.status, undefined);
  }
});

test('the builtin servers are sorted by name and paged by limit and continue, each once', () => {
  const whole = Effect.runSync(builtin({}));
  const names = whole.items.map((s) => s.metadata.name);
  assert.deepEqual(names, [...names].sort());
  const walked: string[] = [];
  let next: string | undefined;
  do {
    const page = Effect.runSync(builtin({ limit: 1, ...(next === undefined ? {} : { continue: next }) }));
    assert.ok(page.items.length <= 1);
    walked.push(...page.items.map((s) => s.metadata.name));
    next = page.metadata.continue;
  } while (next !== undefined);
  assert.deepEqual(walked, names);
  assert.equal(Effect.runSync(Effect.result(builtin({ limit: 0 })))._tag, 'Failure', 'a limit of 0 is refused');
});
