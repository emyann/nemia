/**
 * `PUT /api/factories/<name>` (put.verb.ts): a write that changes what the write leaves as served is Invalid, naming the Factory and each
 * spec field it changed as a cause; a name no factory has is NotFound, naming the Factory; and its settings are judged by the workflows the
 * write leaves attached.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { Effect } from 'effect';
import { scratch } from 'test-kit/scratch';
import { handled } from '../../test/typed.ts';
import { addFactoryAt, readFactoryAt } from '../../testing.ts';
import type { Env } from '../config/config.store.ts';
import { StoreRoot } from '../config/root.store.ts';
import { factoryObject } from './object/factory.verb.ts';
import { FACTORY_PUT } from './put.verb.ts';

const ROOT = scratch('wf-put-');
const ENV: Env = { ...process.env, WF_ROOT: ROOT };
const DATA = scratch('wf-put-data-');
const NOTES = path.join(DATA, 'notes');
fs.mkdirSync(NOTES);
addFactoryAt(ROOT, { name: 'mill', volumes: [`${NOTES}:ro`] });

const refusedAs = (run: Promise<unknown>) =>
  run.then(
    () => assert.fail('it was not refused'),
    (err: { _tag?: string; details?: unknown }) => ({ tag: err._tag, details: err.details }),
  );

test('REFUSED: a write that changes the hires and the volumes is Invalid, one cause for each field it changed', async () => {
  const refused = await refusedAs(
    handled(FACTORY_PUT, { factory: 'mill', spec: { hires: { 'make/plan': 'planner' }, volumes: [] } }, { env: ENV }),
  );
  assert.deepEqual(refused, {
    tag: 'Invalid',
    details: {
      kind: 'Factory',
      name: 'mill',
      causes: [
        { reason: 'FieldValueInvalid', field: 'spec.hires' },
        { reason: 'FieldValueInvalid', field: 'spec.volumes' },
      ],
    },
  });
});

test('REFUSED: a name no factory has is NotFound, naming the Factory', async () => {
  const refused = await refusedAs(handled(FACTORY_PUT, { factory: 'ghost', spec: { hires: {}, volumes: [] } }, { env: ENV }));
  assert.deepEqual(refused, { tag: 'NotFound', details: { kind: 'Factory', name: 'ghost' } });
});

test('settings are judged by the workflows as written: one declared by a workflow the write attaches is taken, and one with no default is not left out', async () => {
  const repo = scratch('wf-put-repo-');
  const page = path.join(repo, 'workflows', 'spending', 'WORKFLOW.md');
  fs.mkdirSync(path.dirname(page), { recursive: true });
  fs.writeFileSync(page, '---\ndescription: Spends.\nsettings:\n  budget: { type: number, description: Dollars a run. }\n---\n');
  fs.writeFileSync(path.join(path.dirname(page), 'spend.md'), '---\nkind: step\n---\nSpend it.\n');
  addFactoryAt(ROOT, { name: 'attaching', volumes: [`${repo}:rw`] });
  const served = () => handled({ handler: () => Effect.flatMap(StoreRoot, (home) => factoryObject(home, 'attaching')) }, {}, { env: ENV });
  const { spec } = await served();
  await handled(FACTORY_PUT, { factory: 'attaching', spec: { ...spec, workflows: ['spending'], settings: { budget: 5 } } }, { env: ENV });
  const { workflows, settings } = readFactoryAt(ROOT, 'attaching');
  assert.deepEqual([workflows, settings], [['spending'], { budget: 5 }]);
  const { settings: _held, ...without } = (await served()).spec;
  const refused = await refusedAs(handled(FACTORY_PUT, { factory: 'attaching', spec: without }, { env: ENV }));
  assert.deepEqual(refused.details, {
    kind: 'Factory',
    name: 'attaching',
    causes: [{ reason: 'FieldValueRequired', field: 'spec.settings.budget' }],
  });
});
