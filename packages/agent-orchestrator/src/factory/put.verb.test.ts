/**
 * `PUT /api/factories/<name>` (put.verb.ts): a write that changes what the write leaves as served is Invalid, naming the Factory and each
 * spec field it changed as a cause; a name no factory has is NotFound, naming the Factory.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { scratch } from 'test-kit/scratch';
import { handled } from '../../test/typed.ts';
import { addFactoryAt } from '../../testing.ts';
import type { Env } from '../config/config.store.ts';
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
