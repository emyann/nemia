/**
 * A factory's settings over HTTP (`GET /api/factories/:name?include=settings`): a factory made from no template, whose one workflow
 * declares a setting its step reads, answers it with its value and its reader, at the version of the Factory, which without `include`
 * holds none; a factory no store holds is a 404.
 */
import { root } from '../../test/harness.ts';
import { test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { scratch } from 'test-kit/scratch';
import { app } from '../app.ts';
import { plantFactory, removeFactory } from 'agent-orchestrator/testing';
import type { Factory, FactorySettings } from 'objects';

test("a factory's settings are answered with their value, their default and who reads each", async () => {
  const repo = scratch('nemia-api-settings-');
  const dir = path.join(repo, 'workflows', 'deliver');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(
    path.join(dir, 'WORKFLOW.md'),
    '---\ndescription: Delivers.\nsettings: { budget: { type: number, description: Dollars., default: 5 } }\n---\nDelivers.\n',
  );
  fs.writeFileSync(path.join(dir, 'draft.md'), '---\nkind: step\nplace: folder\nbudget: ${{ settings.budget }}\n---\nDraft it.\n');
  plantFactory(
    root,
    'settled',
    JSON.stringify({ volumes: [{ path: repo, readOnly: false }], workflows: ['deliver'], settings: { budget: 7.5 } }),
  );
  try {
    const res = await app.request('/api/factories/settled?include=settings');
    assert.equal(res.status, 200);
    const answer = (await res.json()) as Factory;
    const body: FactorySettings | undefined = answer.status.settings;
    const factory = (await (await app.request('/api/factories/settled')).json()) as Factory;
    assert.equal('settings' in factory.status, false);
    assert.equal(answer.metadata.resourceVersion, factory.metadata.resourceVersion);
    assert.deepEqual(body, {
      factory: 'settled',
      resourceVersion: factory.metadata.resourceVersion,
      savesApproved: true,
      settings: [
        {
          name: 'budget',
          type: 'number',
          description: 'Dollars.',
          group: null,
          default: 5,
          oneOf: null,
          value: 7.5,
          readers: [{ kind: 'step', name: 'draft', workflow: 'deliver' }],
        },
      ],
      unread: [],
    });
  } finally {
    removeFactory('settled');
  }
});

test('the settings of a factory no store holds are a 404', async () => {
  assert.equal((await app.request('/api/factories/nobody?include=settings')).status, 404);
});
