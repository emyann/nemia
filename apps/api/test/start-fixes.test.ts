/**
 * A start or a filing that names what is not there answers with what is: a factory the store has none of, a workflow that is nowhere, and
 * a card queued with neither a factory nor a workflow, each asked over HTTP as a client asks it.
 */
import { root } from './harness.ts';
import { beforeAll, describe, test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import type { Card, Status } from 'objects';
import { plantFactory } from 'agent-orchestrator/testing';
import { app } from '../src/app.ts';

const send = (at: string, body: unknown = {}) =>
  app.request(`/api/namespaces/${at}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });

/** What a refusal's first way out calls again: the command, and the argument `key` as it is to be picked. */
const calledAgain = async (at: string, body: unknown, key: string) => {
  const { reason, details } = (await (await send(at, body)).json()) as Status;
  const way = details?.remedies?.[0];
  const again = way !== undefined && 'again' in way ? way.again : undefined;
  return [reason, details?.kind, again?.command, again?.args[key]];
};

describe('what is named and not there is refused with what can be named instead', () => {
  let loose = '';
  beforeAll(async () => {
    const repo = path.join(root, 'shop-repo');
    fs.mkdirSync(path.join(repo, 'workflows', 'mend'), { recursive: true });
    fs.writeFileSync(path.join(repo, 'workflows', 'mend', 'ready.md'), '---\nkind: wait\nwaitsFor: [tide]\n---\n');
    plantFactory(root, 'shop', JSON.stringify({ volumes: [{ path: repo, readOnly: false }], workflows: ['mend'] }));
    loose = ((await (await send('default/cards', { body: 'Loose idea' })).json()) as Card).metadata.name;
  });
  test('a run started in no such factory', async () => {
    assert.deepEqual(await calledAgain('ghost/runs', { workflow: 'mend', brief: 'x' }, 'factory'), [
      'NotFound',
      'Factory',
      'start',
      { choice: ['shop'] },
    ]);
  });
  test('a card filed in no such factory', async () => {
    assert.deepEqual(await calledAgain('ghost/cards', { body: 'x' }, 'factory'), [
      'NotFound',
      'Factory',
      'inbox add',
      { choice: ['shop'] },
    ]);
  });
  test('a run started of a workflow that is nowhere', async () => {
    assert.deepEqual(await calledAgain('shop/runs', { workflow: 'ghost', brief: 'x' }, 'workflows'), [
      'NotFound',
      'Workflow',
      'start',
      { choice: ['mend'] },
    ]);
  });
  test('a card of no factory queued on no workflow, which any may be named for', async () => {
    assert.deepEqual(await calledAgain(`default/cards/${loose}/queue`, {}, 'workflow'), [
      'Invalid',
      'Card',
      'inbox queue',
      { open: 'workflow' },
    ]);
  });
});
