/**
 * What the roles' judgement reads of a request (`grantRequestOf`): the table's verb, resource and sub-resource, the name and factory
 * the path names, and the run it reaches.
 */
import '../../test/harness.ts';
import { test } from 'vitest';
import assert from 'node:assert/strict';
import type { ProposalCaller } from 'agent-orchestrator';
import { grantCallerOf, grantRequestOf } from './grant.ts';

const SESSION: ProposalCaller = {
  kind: 'agent',
  agent: 'implementer',
  holds: 'agent',
  factory: 'acme',
  run: 'r-1',
  workflow: 'build',
  step: 'implement',
  token: null,
  narrowed: null,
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
