/**
 * What the roles' judgement reads of a request (`grantRequestOf`): the table's verb, resource and sub-resource, the name and factory
 * the path names, and the run it reaches.
 */
import { root } from '../../test/harness.ts';
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { grantAnswered, StoreRoot, type ProposalCaller } from 'agent-orchestrator';
import { Effect } from 'effect';
import { grantCallerOf, grantRequestOf, runNamedAlone, ungrantedWords } from './grant.ts';
import { ASKED_ENDPOINTS } from './reviewed.ts';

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
  assert.equal(grantRequestOf('runs.list', { namespace: 'acme' }, { watch: 'true' }, null)?.request.verb, 'watch');
  assert.equal(grantRequestOf('runs.list', { namespace: 'acme' }, {}, null)?.request.verb, 'list');
});

test('a read that names a run alone takes the factory of that run, and none where the store holds no such run', () => {
  const judged = grantRequestOf('steps.step', { runId: 'r-1', step: 'implement' }, {}, 'acme');
  assert.deepEqual(judged?.request, {
    verb: 'get',
    resource: 'runs',
    subresource: 'steps',
    name: 'r-1',
    factory: 'acme',
    run: 'r-1',
  });
  assert.equal(grantRequestOf('steps.step', { runId: 'r-2', step: 'implement' }, {}, null)?.request.factory, null);
});

/** The endpoints judged in the factory of the run their path names alone: reads, each of one run or of what it holds. */
const BY_RUN = [
  'runs.baseFile',
  'runs.changedFile',
  'runs.decision',
  'runs.record',
  'runs.show',
  'steps.checkOutput',
  'steps.file',
  'steps.gateFile',
  'steps.log',
  'steps.step',
  'steps.transcript',
  'steps.transcriptStream',
];

test('only the reads of a run named alone are judged in that run’s factory, and a factory the path names wins over it', () => {
  const named = ASKED_ENDPOINTS.filter(
    ({ endpoint, takes }) => runNamedAlone(endpoint, Object.fromEntries(takes.map((key) => [key, 'one']))) !== null,
  );
  assert.deepEqual(named.map(({ endpoint }) => endpoint).sort(), BY_RUN);
  assert.deepEqual([...new Set(named.map(({ method }) => method))], ['GET']);
  assert.equal(grantRequestOf('runs.get', { namespace: 'acme', name: 'r-1' }, {}, 'other')?.request.factory, 'acme');
  assert.equal(grantRequestOf('factories.get', { name: 'acme' }, {}, 'other')?.request.factory, 'acme');
  assert.equal(runNamedAlone('products.getAll', { name: 'r-1.7.0123456789abcdef' }), 'r-1', 'a product names its run');
});

test('a refusal offers a RoleBinding to a caller one can hold, and to a shared program where it does not serve what does hold it', () => {
  const request = grantRequestOf('cards.create', { namespace: 'yard' }, {}, null)?.request ?? assert.fail('a card is written in a factory');
  const said = (factory: string | null) => {
    const who = { kind: 'subject', holds: 'program', name: 'land', factory, run: null, step: null, workflow: null } as const;
    const words = ungrantedWords('POST /api/namespaces/yard/cards', request, 'card add', who, null, true);
    return ['nemia propose', 'nemia apply -f', 'ClusterRoleBinding'].map((one) => words.includes(one));
  };
  assert.deepEqual(said('mill'), [true, false, false]);
  assert.deepEqual(said(null), [false, true, true]);
});

test('a retry is the runs resource, its retry sub-resource and the run as its name; the caller is read as the subject its token was minted for', () => {
  const judged = grantRequestOf('runs.retry', { namespace: 'acme', name: 'r-9' }, {}, null);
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
  const judged = grantRequestOf('factories.get', { name: 'acme' }, {}, null);
  assert.equal(judged?.request.factory, 'acme');
  const answer = (name: string) => {
    const read = grantRequestOf('factories.get', { name }, {}, null);
    assert.ok(read);
    return Effect.runPromise(Effect.provideService(grantAnswered(read.request, grantCallerOf(reviewer)), StoreRoot, root));
  };
  assert.equal((await answer('acme')).decision, 'granted');
  assert.equal((await answer('other')).decision, 'ungranted');
});

test("a factory's own writes stay judged store-wide: a binding to admin in acme grants none of them on acme", async () => {
  for (const endpoint of ['factories.delete', 'factories.setAccess', 'factories.put']) {
    const judged = grantRequestOf(endpoint, { name: 'acme' }, {}, null);
    assert.ok(judged, endpoint);
    assert.equal(judged.request.factory, null, endpoint);
  }
});
