/**
 * A recorded write as the board says it: what it did and to what (`writeWords`, `writtenWords`), and where it leads (`writtenHref`): a
 * run, a run's step, a card of the default factory and of another, a proposal, the tokens, a factory's roles and the store-wide ones;
 * and none for a delete, a resource with no page and a write that names nothing.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { writeWords, writtenHref, writtenWords } from '../src/lib/audit.ts';

test('a write leads to the page of what it wrote, where the board has one', () => {
  assert.deepEqual(writtenHref({ resource: 'runs', name: 'r-1', namespace: 'default' }, 'create'), {
    to: '/runs/$runId',
    params: { runId: 'r-1' },
  });
  assert.deepEqual(writtenHref({ resource: 'runs', name: 'r-1', step: 'build' }, 'create'), {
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
  assert.deepEqual(writtenHref({ resource: 'tokens', name: 'laptop' }, 'create'), { to: '/tokens' });
  assert.deepEqual(writtenHref({ resource: 'rolebindings', name: 'b', namespace: 'kit' }, 'update'), {
    to: '/factories/$factory/roles',
    params: { factory: 'kit' },
  });
  assert.deepEqual(writtenHref({ resource: 'clusterroles', name: 'r' }, 'update'), { to: '/roles' });
});

test('a delete, a resource with no page and a write that names nothing lead nowhere', () => {
  assert.equal(writtenHref({ resource: 'runs', name: 'r-1' }, 'delete'), null);
  assert.equal(writtenHref({ resource: 'volumes', name: 'v', namespace: 'kit' }, 'update'), null);
  assert.equal(writtenHref({ resource: 'runs' }, 'create'), null);
  assert.equal(writtenHref(undefined, 'create'), null);
});

test('a write is said as what was done, under the glyph of what it touched, and names its object after it', () => {
  const run = { resource: 'runs', name: 'r-1', step: 'design' };
  assert.deepEqual(writeWords({ endpoint: 'runs.approve', verb: 'create', requestURI: '/x', objectRef: run }), {
    glyph: 'runs',
    did: 'approved',
  });
  assert.equal(writtenWords(run), 'design of r-1');
  const pause = { endpoint: 'server.pause', verb: 'create', requestURI: '/api/pause', objectRef: { resource: 'pause' } };
  assert.deepEqual(writeWords(pause), { glyph: 'settings', did: 'paused the store' });
  assert.equal(writtenWords(pause.objectRef), '');
  const condition = {
    endpoint: 'runs.condition',
    verb: 'update',
    requestURI: '/api/namespaces/n/runs/r-1/steps/s/conditions/ci',
    objectRef: run,
  };
  assert.equal(writeWords(condition).did, 'wrote the condition ci on');
  const unknown = { endpoint: 'schedules.put', verb: 'update', requestURI: '/x', objectRef: { resource: 'schedules', name: 'nightly' } };
  assert.deepEqual(writeWords(unknown), { glyph: 'schedule', did: 'changed schedules' });
  assert.equal(writtenWords(unknown.objectRef), 'schedules/nightly');
});
