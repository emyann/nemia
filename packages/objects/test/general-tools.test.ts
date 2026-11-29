/**
 * The general verbs of the command table (`general`): a verb that is one lists as one tool whose endpoint is found at call time, with its
 * fixed input, its verb's method and the words that say how it calls; the reads a `get` reaches count as linked (`unlinkedReadsOf`);
 * and the routes of the `Api` a call is resolved against are read once (`kindRoutesOf`). Which route a call finds is proved by
 * `contracts/kind-route.contract.ts`, not restated here.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { Api, kindRoutesOf, RESOURCE_PLURALS, toolDescriptionOf, toolLinesOf, toolWordsOf, unlinkedReadsOf } from '../src/index.ts';

const entry = { name: 'get', usage: '<resource>', help: ['the objects of a resource'], general: 'get' as const };

test('a general verb lists one tool, of its verb, whose call says no endpoint of its own', () => {
  const [tool, ...more] = toolWordsOf([], [entry], Api);
  assert.equal(more.length, 0);
  assert.ok(tool && tool.words.kind === 'general');
  assert.equal(tool.words.method, 'GET');
  assert.ok(tool.words.inputSchema.required?.includes('resource'));
  const lines = toolLinesOf(entry, tool.words);
  assert.ok(!/^(GET|PUT|POST|DELETE) \//.test(lines.call), 'it calls no one method and path');
  assert.ok(toolDescriptionOf(entry, tool.words).includes('explain'), 'its words name the verb that lists the resources');
});

test('every key of a general tool says what it is', () => {
  for (const general of ['get', 'apply', 'delete', 'label', 'copy'] as const) {
    const [tool] = toolWordsOf([], [{ ...entry, name: general, general }], Api);
    assert.ok(tool && tool.words.kind === 'general');
    const said = tool.words.keys.map((k) => k.key);
    for (const key of Object.keys(tool.words.inputSchema.properties)) assert.ok(said.includes(key), `${general} says ${key}`);
  }
});

test('a table with a general get leaves no list or get of a kind unlinked, and the same table without it leaves them', () => {
  const asked = (entries: readonly { name: string; general?: 'get' }[]) => unlinkedReadsOf(Api, entries, {});
  assert.deepEqual(
    asked([{ name: 'get', general: 'get' }]).filter((line) => line.startsWith('runs.get ') || line.startsWith('cards.list ')),
    [],
  );
  assert.ok(
    asked([{ name: 'get' }]).some((line) => line.startsWith('runs.get ')),
    'without it, runs.get is a read no verb links',
  );
});

test('the routes of the Api are read beside their endpoints, a kind namespaced where a route is under a namespace', () => {
  const routes = kindRoutesOf(Api, Object.values(RESOURCE_PLURALS));
  assert.ok(routes.some((r) => r.endpoint === 'runs.get' && r.plural === 'runs' && r.item && r.namespaced));
  assert.ok(
    !routes.some((r) => ['health', 'metrics', 'models', 'folders', 'tokens'].includes(r.plural)),
    "a route of no kind is no kind's",
  );
  assert.ok(routes.some((r) => r.endpoint === 'runs.show' && r.plural === 'runs' && r.item && !r.namespaced));
});
