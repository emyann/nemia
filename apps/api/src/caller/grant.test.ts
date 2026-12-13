/**
 * What the roles' judgement reads of a request (`grantRequestOf`): the table's verb, resource and sub-resource, the name and factory
 * the path names, and the run it reaches.
 */
import { root } from '../../test/harness.ts';
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { grantAnswered, StoreRoot, type ProposalCaller } from 'agent-orchestrator';
import { Effect } from 'effect';
import { grantCallerOf, grantRequestOf } from './grant.ts';

const SESSION: ProposalCaller = {
  kind: 'agent',
  agent: 'implementer',
  holds: 'agent',
  factory: 'acme',
  run: 'r-1',
  workflow: 'build',
  step: 'implement',
};

test('a list whose query asks watch is a watch', () => {
  assert.equal(grantRequestOf('runs.list', { namespace: 'acme' }, { watch: 'true' }, SESSION)?.request.verb, 'watch');
  assert.equal(grantRequestOf('runs.list', { namespace: 'acme' }, {}, SESSION)?.request.verb, 'list');
});

test('a step’s read of the caller’s own run takes the caller’s factory and run', () => {
  const judged = grantRequestOf('steps.step', { runId: 'r-1', step: 'implement' }, {}, SESSION);
  assert.deepEqual(judged?.request, {
    verb: 'get',
    resource: 'runs',
    subresource: 'steps',
    name: 'r-1',
    factory: 'acme',
    run: 'r-1',
  });
  assert.equal(grantRequestOf('steps.step', { runId: 'r-2', step: 'implement' }, {}, SESSION)?.request.factory, null);
});

test('a retry is the runs resource, its retry sub-resource and the run as its name; the caller is read as the subject its token was minted for', () => {
  const judged = grantRequestOf('runs.retry', { namespace: 'acme', name: 'r-9' }, {}, SESSION);
  assert.deepEqual(judged?.request, { verb: 'create', resource: 'runs', subresource: 'retry', name: 'r-9', factory: 'acme', run: 'r-9' });
  assert.equal(judged?.command, 'retry');
  assert.deepEqual(grantCallerOf(SESSION), {
    kind: 'subject',
    holds: 'agent',
    name: 'implementer',
    factory: 'acme',
    run: 'r-1',
    step: 'implement',
    workflow: 'build',
  });
});

test('a factory read names the factory it reads, so the stats reviewer of that factory is granted it, and no other factory', async () => {
  const reviewer: ProposalCaller = { ...SESSION, agent: 'argus', workflow: 'stats-review', step: 'argus' };
  const judged = grantRequestOf('factories.get', { name: 'acme' }, {}, reviewer);
  assert.equal(judged?.request.factory, 'acme');
  const answer = (name: string) => {
    const read = grantRequestOf('factories.get', { name }, {}, reviewer);
    assert.ok(read);
    return Effect.runPromise(Effect.provideService(grantAnswered(read.request, grantCallerOf(reviewer)), StoreRoot, root));
  };
  assert.equal((await answer('acme')).decision, 'granted');
  assert.equal((await answer('other')).decision, 'ungranted');
});

test("a factory's own writes stay judged store-wide: a binding to admin in acme grants none of them on acme", async () => {
  const caller: ProposalCaller = { ...SESSION, agent: 'argus', workflow: 'stats-review', step: 'argus' };
  for (const endpoint of ['factories.delete', 'factories.setAccess', 'factories.put']) {
    const judged = grantRequestOf(endpoint, { name: 'acme' }, {}, caller);
    assert.ok(judged, endpoint);
    assert.equal(judged.request.factory, null, endpoint);
  }
});
