/**
 * Where a recorded write leads on the board (`writtenHref`): a run, a run's step and its session, a card of the default factory and of
 * another, a proposal, a factory's agent, a factory, the tokens, a factory's roles and the store-wide ones; the run or card a delete took a
 * part of; and none for a delete of the whole, a resource with no page and a write that names nothing.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { writtenHref } from '../src/lib/audit.ts';

test('a write leads to the page of what it wrote, where the board has one', () => {
  assert.deepEqual(writtenHref({ resource: 'runs', name: 'r-1', namespace: 'default' }, 'create'), {
    to: '/runs/$runId',
    params: { runId: 'r-1' },
  });
  assert.deepEqual(writtenHref({ resource: 'runs', name: 'r-1', step: 'build' }, 'create'), {
    to: '/runs/$runId/steps/$step',
    params: { runId: 'r-1', step: 'build' },
  });
  assert.deepEqual(
    writtenHref({ resource: 'runs', subresource: 'say', name: 'r-1', step: 'build' }, 'create'),
    { to: '/runs/$runId/steps/$step/session', params: { runId: 'r-1', step: 'build' } },
    'words said to a step lead to its conversation',
  );
  assert.deepEqual(writtenHref({ resource: 'runs', subresource: 'retry', name: 'r-1', step: 'build' }, 'create'), {
    to: '/runs/$runId/steps/$step',
    params: { runId: 'r-1', step: 'build' },
  });
  assert.deepEqual(writtenHref({ resource: 'cards', name: 'c', namespace: 'default' }, 'update'), {
    to: '/inbox/$name',
    params: { name: 'c' },
  });
  assert.deepEqual(writtenHref({ resource: 'cards', name: 'c', namespace: 'kit' }, 'update'), {
    to: '/factories/$factory/inbox/$name',
    params: { factory: 'kit', name: 'c' },
  });
  assert.deepEqual(writtenHref({ resource: 'proposals', name: 'p', namespace: 'kit' }, 'create'), {
    to: '/factories/$factory/proposals/$name',
    params: { factory: 'kit', name: 'p' },
  });
  assert.deepEqual(writtenHref({ resource: 'agents', name: 'a', namespace: 'kit' }, 'update'), {
    to: '/factories/$factory/agents/$agent',
    params: { factory: 'kit', agent: 'a' },
  });
  assert.deepEqual(writtenHref({ resource: 'factories', name: 'kit' }, 'update'), {
    to: '/factories/$factory/settings',
    params: { factory: 'kit' },
  });
  assert.deepEqual(writtenHref({ resource: 'tokens', name: 'laptop' }, 'create'), { to: '/tokens' });
  assert.deepEqual(writtenHref({ resource: 'rolebindings', name: 'b', namespace: 'kit' }, 'update'), {
    to: '/factories/$factory/roles',
    params: { factory: 'kit' },
  });
  assert.deepEqual(writtenHref({ resource: 'clusterroles', name: 'r' }, 'update'), { to: '/roles' });
});

test('a delete of a part leads to what it was part of', () => {
  assert.deepEqual(writtenHref({ resource: 'runs', subresource: 'hold', name: 'r-1' }, 'delete'), {
    to: '/runs/$runId',
    params: { runId: 'r-1' },
  });
  assert.deepEqual(writtenHref({ resource: 'cards', subresource: 'files', name: 'c', namespace: 'default' }, 'delete'), {
    to: '/inbox/$name',
    params: { name: 'c' },
  });
});

test('a delete, a resource with no page and a write that names nothing lead nowhere', () => {
  assert.equal(writtenHref({ resource: 'runs', name: 'r-1' }, 'delete'), null);
  assert.equal(writtenHref({ resource: 'volumes', name: 'v', namespace: 'kit' }, 'update'), null);
  assert.equal(writtenHref({ resource: 'runs' }, 'create'), null);
  assert.equal(writtenHref(undefined, 'create'), null);
});
