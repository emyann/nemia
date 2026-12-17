/**
 * A person checks a Volume PUT with `?dryRun=All` (factory/parts/volumes.ts): every refusal of the write comes the same, the Volume
 * the write would leave is answered, and the factory's file is as it was; and a real write refuses before it writes anything, a mark
 * flipped beside a refused switch included.
 */
import { root } from '../../../test/harness.ts';
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { addFactory, recordText } from 'agent-orchestrator/testing';
import { scratch } from 'test-kit/scratch';
import { app } from '../../app.ts';

const base = scratch('nemia-api-volumes-dry-');
const notes = path.join(base, 'notes');
const other = path.join(base, 'other');
fs.mkdirSync(notes);
fs.mkdirSync(other);
addFactory({ name: 'dryer', volumes: [`${notes}:ro`] });

const RECORD = '/registry/factories/dryer';
const url = (name: string, query = '') => `/api/namespaces/dryer/volumes/${name}${query}`;
const json = { 'content-type': 'application/json' };
const send = (method: string, at: string, body?: unknown) =>
  app.request(at, { method, headers: json, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
const held = () => recordText(root, RECORD) ?? '';
const spec = (over: Record<string, unknown>) => ({ metadata: {}, spec: { path: notes, readOnly: true, ...over } });

type Body = { reason?: string; details?: unknown; spec?: { readOnly: boolean; claudeMd?: boolean }; written?: { file: string } };
const body = async (res: Response) => (await res.json()) as Body;

describe('REFUSED: a dry run is refused as the write is, and writes nothing', () => {
  const cases: Array<[string, string, Record<string, unknown>, number]> = [
    ['a name other than the one it would be stored under', 'docs', { path: other }, 422],
    ['a dependency skills path that leaves the folder', 'notes', { dependencySkills: ['../x'] }, 422],
    ['a path that is no directory', 'nothing', { path: path.join(base, 'nothing') }, 422],
    ['a held volume given another path', 'notes', { path: other }, 422],
    ['a writable folder that is in no repository', 'notes', { readOnly: false }, 422],
    ['a mark flipped beside a refused dependency skills path', 'notes', { readOnly: false, dependencySkills: ['../x'] }, 422],
  ];
  for (const [title, name, over, status] of cases)
    test(title, async () => {
      const before = held();
      const dry = await send('PUT', url(name, '?dryRun=All'), spec(over));
      assert.equal(held(), before, 'a dry run writes nothing');
      const real = await send('PUT', url(name), spec(over));
      assert.equal(held(), before, 'a refused write leaves the factory as it was');
      assert.equal(dry.status, status);
      assert.equal(real.status, status);
      const [d, r] = [await body(dry), await body(real)];
      assert.deepEqual([d.reason, d.details], [r.reason, r.details]);
    });
  test('the default factory is a 409', async () => {
    const dry = await send('PUT', '/api/namespaces/default/volumes/notes?dryRun=All', spec({}));
    assert.equal(dry.status, 409);
  });
});

describe('a good dry run answers the Volume the write would leave, the file as it was', () => {
  test('a new read-only folder', async () => {
    const before = held();
    const dry = await send('PUT', url('other', '?dryRun=All'), spec({ path: other }));
    assert.equal(dry.status, 200);
    assert.equal((await body(dry)).spec?.readOnly, true);
    assert.equal(held(), before);
    assert.equal((await send('GET', url('other'))).status, 404);
  });
  test('a held volume whose switches change answers them changed', async () => {
    const before = held();
    const dry = await body(await send('PUT', url('notes', '?dryRun=All'), spec({ claudeMd: true })));
    assert.deepEqual([dry.spec?.readOnly, dry.spec?.claudeMd], [true, true]);
    assert.equal(held(), before);
    const kept = await body(await send('GET', url('notes')));
    assert.equal(kept.spec?.claudeMd, undefined);
  });
});
